import { type User } from 'firebase/auth';
import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type QueryConstraint,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  checkFirestoreReachable,
  db,
  handleFirestoreError,
  hasFirestoreFatalAssertion,
  isFirestoreInternalAssertionError,
  OperationType,
} from '../firebase';
import { BoardThemeId } from './boards';
import {
  BoardCoord,
  ChessMove,
  ChessState,
  PieceColor,
  PieceType,
  PowerId,
} from './chessEngine';
import { OnlineMatchActionRecord } from './onlineReplay';
import {
  calculateEloUpdate,
  generateRoomCode,
  getRankTier,
  INITIAL_ELO,
  isValidRoomCodeFormat,
  LIVE_MATCHMAKING_FRESHNESS_MS,
  normalizeRoomCode,
  RankTierName,
  sanitizeDisplayName,
  sanitizePhotoUrl,
  selectRandomMatchCandidates,
  spreadContentionCandidates,
  STALE_PUBLIC_ROOM_EXPIRE_MS,
} from './ranking';
import {
  ClockState,
  DEFAULT_TIME_CONTROL_ID,
  getTimeControlPreset,
  MAX_CLOCK_MS,
  TimeControlCategory,
  TimeControlId,
} from './timeControls';

export interface PlayerProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  elo: number;
  peakElo: number;
  tier: RankTierName;
  wins: number;
  losses: number;
  draws: number;
  gamesPlayed: number;
  streak: number;
  highestCampaignLevel: number;
  lastSettledMatchId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type OnlineMatchOutcome =
  | 'ongoing'
  | 'checkmate_w'
  | 'checkmate_b'
  | 'stalemate'
  | 'draw_insufficient'
  | 'draw_fifty_move'
  | 'resign_w'
  | 'resign_b'
  | 'timeout_w'
  | 'timeout_b';

export interface OnlineMatchDoc {
  roomCode: string;
  status: 'waiting' | 'active' | 'finished' | 'abandoned';
  lobbyState: 'public_waiting' | 'private_waiting' | 'active' | 'finished' | 'abandoned';
  isPublic: boolean;
  isRanked: boolean;
  boardTheme: BoardThemeId;
  backRank: PieceType[];
  startingMana: number;
  timeControlId?: TimeControlId;
  timeCategory?: TimeControlCategory;
  whiteClockMs?: number;
  blackClockMs?: number;
  whiteUid: string;
  whiteName: string;
  whiteElo: number;
  blackUid: string;
  blackName: string;
  blackElo: number;
  turn: PieceColor;
  moveCount: number;
  outcome: OnlineMatchOutcome;
  winnerUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface EloSettlementSummary {
  settledNow: boolean;
  result: 'win' | 'loss' | 'draw';
  delta: number;
  newElo: number;
  newTier: RankTierName;
  updatedProfile?: Partial<PlayerProfile>;
}

function isTransientOfflineError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    msg.includes('client is offline') ||
    msg.includes('unavailable') ||
    msg.includes('network')
  );
}

function isPermissionDeniedError(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code?.toLowerCase?.() ?? '';
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return code.includes('permission-denied') || msg.includes('permission') || msg.includes('insufficient permissions');
}

function clampElo(elo: number): number {
  return Math.max(100, Math.min(4000, Math.round(elo || INITIAL_ELO)));
}

let serverClockOffsetMs = 0;
let serverClockCalibrated = false;
let lastOwnServerWriteWallMs = 0;

/**
 * Calibrates local wall-clock offset against Firestore serverTimestamp() so players whose
 * device clock is ahead or behind still see live global opponents accurately.
 */
export function calibrateServerClock(serverMs: number): void {
  if (!Number.isFinite(serverMs) || serverMs <= 0) return;
  serverClockOffsetMs = serverMs - Date.now();
  serverClockCalibrated = true;
}

export function getEstimatedServerNowMs(): number {
  return Date.now() + serverClockOffsetMs;
}

export function isServerClockCalibrated(): boolean {
  return serverClockCalibrated;
}

function markOwnServerWrite(): void {
  lastOwnServerWriteWallMs = Date.now();
}

const OFFLINE_SERVER_MESSAGE =
  'Unable to reach the online match server right now. Check your internet connection or disable extensions/proxies blocking firestore.googleapis.com, then try again.';

const RELOAD_REQUIRED_MESSAGE =
  'Real-time sync connection needs a quick page reload to reconnect cleanly.';

function makeIdempotentUnsubscribe(unsub: Unsubscribe): Unsubscribe {
  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    try {
      unsub();
    } catch {
      // Ignore teardown error if Firestore client already entered failed state
    }
  };
}

async function withOnlineWakeRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  if (hasFirestoreFatalAssertion()) {
    throw new Error(RELOAD_REQUIRED_MESSAGE);
  }
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      if (isFirestoreInternalAssertionError(err)) {
        throw new Error(RELOAD_REQUIRED_MESSAGE);
      }
      if (!isTransientOfflineError(err) || attempt >= maxRetries) {
        throw err;
      }
      attempt++;
      // Exponential backoff with random jitter prevents synchronized reconnect storms
      const baseMs = attempt === 1 ? 450 : 1200;
      const jitterMs = Math.floor(Math.random() * (attempt === 1 ? 500 : 1000));
      await new Promise((resolve) => setTimeout(resolve, baseMs + jitterMs));
    }
  }
}

const PROFILE_CACHE_TTL_MS = 30_000;
const profileCache = new Map<string, { profile: PlayerProfile; fetchedAt: number }>();
const profileInFlight = new Map<string, Promise<PlayerProfile | null>>();

function cachePlayerProfile(profile: PlayerProfile): void {
  profileCache.set(profile.uid, { profile, fetchedAt: Date.now() });
}

export const LEADERBOARD_PAGE_SIZE = 20;

export interface LeaderboardCursor {
  elo: number;
  uid: string;
}

export interface LeaderboardPage {
  players: PlayerProfile[];
  nextCursor: LeaderboardCursor | null;
  hasMore: boolean;
}

const LEADERBOARD_CACHE_TTL_MS = 60_000;
let leaderboardCache: { page: LeaderboardPage; fetchedAt: number } | null = null;
let leaderboardInFlight: Promise<LeaderboardPage> | null = null;

export function invalidateLeaderboardCache(): void {
  leaderboardCache = null;
}

let hasHostedWaitingRoomInSession = false;

export function buildLocalFallbackProfile(
  user: User,
  localHighestCampaignLevel: number
): PlayerProfile {
  const clampedCampaign = Math.max(1, Math.min(30, Math.round(localHighestCampaignLevel || 1)));
  return {
    uid: user.uid,
    displayName: sanitizeDisplayName(user.displayName),
    photoURL: sanitizePhotoUrl(user.photoURL),
    elo: INITIAL_ELO,
    peakElo: INITIAL_ELO,
    tier: getRankTier(INITIAL_ELO).name,
    wins: 0,
    losses: 0,
    draws: 0,
    gamesPlayed: 0,
    streak: 0,
    highestCampaignLevel: clampedCampaign,
    lastSettledMatchId: '',
  };
}

/**
 * Ensures the signed-in Google user has a public competitive profile in /players/{uid}.
 */
export async function ensurePlayerProfile(
  user: User,
  localHighestCampaignLevel: number
): Promise<PlayerProfile> {
  const path = `players/${user.uid}`;
  const ref = doc(db, 'players', user.uid);
  const clampedCampaign = Math.max(1, Math.min(30, Math.round(localHighestCampaignLevel || 1)));
  const cleanName = sanitizeDisplayName(user.displayName);
  const cleanPhoto = sanitizePhotoUrl(user.photoURL);

  const attemptSync = async (): Promise<PlayerProfile> => {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const initialProfile: PlayerProfile = {
        uid: user.uid,
        displayName: cleanName,
        photoURL: cleanPhoto,
        elo: INITIAL_ELO,
        peakElo: INITIAL_ELO,
        tier: getRankTier(INITIAL_ELO).name,
        wins: 0,
        losses: 0,
        draws: 0,
        gamesPlayed: 0,
        streak: 0,
        highestCampaignLevel: clampedCampaign,
        lastSettledMatchId: '',
      };
      await setDoc(ref, {
        ...initialProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      cachePlayerProfile(initialProfile);
      return initialProfile;
    }

    let current = snap.data() as PlayerProfile;
    const mergedCampaign = Math.max(current.highestCampaignLevel || 1, clampedCampaign);
    if (
      current.displayName !== cleanName ||
      current.photoURL !== cleanPhoto ||
      mergedCampaign > (current.highestCampaignLevel || 1)
    ) {
      await updateDoc(ref, {
        displayName: cleanName,
        photoURL: cleanPhoto,
        highestCampaignLevel: mergedCampaign,
        updatedAt: serverTimestamp(),
      });
      current = {
        ...current,
        displayName: cleanName,
        photoURL: cleanPhoto,
        highestCampaignLevel: mergedCampaign,
      };
    }

    cachePlayerProfile(current);
    return current;
  };

  try {
    return await attemptSync();
  } catch (firstError) {
    if (isTransientOfflineError(firstError)) {
      let lastError: unknown = firstError;
      for (const delayMs of [1000, 2000]) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        try {
          return await attemptSync();
        } catch (retryError) {
          lastError = retryError;
          if (!isTransientOfflineError(retryError)) break;
        }
      }
      handleFirestoreError(lastError, OperationType.WRITE, path);
    }
    handleFirestoreError(firstError, OperationType.WRITE, path);
  }
}

export async function syncCampaignLevelToProfile(
  uid: string,
  level: number,
  currentProfile: PlayerProfile | null
): Promise<void> {
  const clamped = Math.max(1, Math.min(30, Math.round(level)));
  if (currentProfile && clamped <= currentProfile.highestCampaignLevel) return;
  if (!(await checkFirestoreReachable())) return;
  const path = `players/${uid}`;
  try {
    await updateDoc(doc(db, 'players', uid), {
      highestCampaignLevel: clamped,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isTransientOfflineError(error)) return;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * One-time read of a player's competitive profile with 30s TTL cache & in-flight deduplication
 * (avoids redundant reads when toggling Online Arena / Leaderboard modals under heavy load).
 */
export async function fetchPlayerProfile(
  uid: string,
  forceRefresh = false
): Promise<PlayerProfile | null> {
  if (hasFirestoreFatalAssertion()) return null;
  const cached = profileCache.get(uid);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < PROFILE_CACHE_TTL_MS) {
    return cached.profile;
  }
  const existingReq = profileInFlight.get(uid);
  if (!forceRefresh && existingReq) {
    return existingReq;
  }
  const path = `players/${uid}`;
  const req: Promise<PlayerProfile | null> = (async (): Promise<PlayerProfile | null> => {
    try {
      const snap = await getDoc(doc(db, 'players', uid));
      if (!snap.exists()) return null;
      const profile = snap.data() as PlayerProfile;
      cachePlayerProfile(profile);
      return profile;
    } catch (error) {
      if (isTransientOfflineError(error) || isFirestoreInternalAssertionError(error)) {
        return cached?.profile ?? null;
      }
      handleFirestoreError(error, OperationType.GET, path);
    }
  })().finally(() => {
    if (profileInFlight.get(uid) === req) {
      profileInFlight.delete(uid);
    }
  });
  profileInFlight.set(uid, req);
  return req;
}

/**
 * Paginated Global Leaderboard fetch ordered by (elo DESC, __name__ ASC) for deterministic
 * Firestore Enterprise cursor pagination. Page 1 uses a 60s TTL cache & in-flight deduplication;
 * fetches pageSize + 1 docs to detect whether another page exists without a separate count query.
 */
export async function fetchLeaderboardPage(
  cursor: LeaderboardCursor | null = null,
  forceRefresh = false,
  pageSize = LEADERBOARD_PAGE_SIZE
): Promise<LeaderboardPage> {
  if (hasFirestoreFatalAssertion()) {
    throw new Error(RELOAD_REQUIRED_MESSAGE);
  }
  const isFirstPage = cursor === null && pageSize === LEADERBOARD_PAGE_SIZE;
  if (
    isFirstPage &&
    !forceRefresh &&
    leaderboardCache &&
    Date.now() - leaderboardCache.fetchedAt < LEADERBOARD_CACHE_TTL_MS
  ) {
    return leaderboardCache.page;
  }
  if (isFirstPage && !forceRefresh && leaderboardInFlight) {
    return leaderboardInFlight;
  }

  const path = 'players';
  const constraints: QueryConstraint[] = [
    where('elo', '>=', 100),
    where('elo', '<=', 4000),
    orderBy('elo', 'desc'),
    orderBy(documentId(), 'asc'),
  ];
  if (cursor) {
    constraints.push(startAfter(cursor.elo, cursor.uid));
  }
  constraints.push(limit(pageSize + 1));

  const q = query(collection(db, 'players'), ...constraints);
  const req: Promise<LeaderboardPage> = (async (): Promise<LeaderboardPage> => {
    try {
      const snap = await withOnlineWakeRetry(() => getDocs(q));
      const hasMore = snap.docs.length > pageSize;
      const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
      const players = pageDocs.map((d) => d.data() as PlayerProfile);
      const lastDoc = pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null;
      const lastPlayer = players.length > 0 ? players[players.length - 1] : null;
      const page: LeaderboardPage = {
        players,
        hasMore,
        nextCursor:
          hasMore && lastDoc && lastPlayer
            ? { elo: lastPlayer.elo, uid: lastDoc.id }
            : null,
      };
      if (isFirstPage) {
        leaderboardCache = { page, fetchedAt: Date.now() };
      }
      return page;
    } catch (error) {
      if (isTransientOfflineError(error)) {
        if (isFirstPage && leaderboardCache) return leaderboardCache.page;
        throw new Error(OFFLINE_SERVER_MESSAGE);
      }
      if (isFirestoreInternalAssertionError(error)) {
        throw new Error(RELOAD_REQUIRED_MESSAGE);
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  })().finally(() => {
    if (isFirstPage && leaderboardInFlight === req) {
      leaderboardInFlight = null;
    }
  });
  if (isFirstPage) {
    leaderboardInFlight = req;
  }
  return req;
}

/**
 * Convenience wrapper returning the cached first leaderboard page (20 players).
 */
export async function fetchLeaderboard(forceRefresh = false): Promise<PlayerProfile[]> {
  const page = await fetchLeaderboardPage(null, forceRefresh, LEADERBOARD_PAGE_SIZE);
  return page.players;
}

const staleCleanupAttempted = new Set<string>();
let lastStaleCleanupSweepMs = 0;
const STALE_CLEANUP_SWEEP_COOLDOWN_MS = 30_000;

/**
 * Quietly retires abandoned public_waiting rooms whose heartbeat is older than 10+ minutes
 * (authorized by firestore.rules Action 7). Rate-limited to at most 2 cleanups per client
 * per 30s with random stagger so hundreds of concurrent lobby viewers never create write spikes.
 */
export function cleanupStalePublicWaitingRooms(
  matches: OnlineMatchDoc[],
  nowMs = getEstimatedServerNowMs()
): void {
  if (hasFirestoreFatalAssertion() || !isServerClockCalibrated()) return;
  const wallNow = Date.now();
  if (wallNow - lastStaleCleanupSweepMs < STALE_CLEANUP_SWEEP_COOLDOWN_MS) return;

  const thresholdMs = STALE_PUBLIC_ROOM_EXPIRE_MS + 15_000;
  const staleCandidates = matches.filter((m) => {
    if (
      m.status !== 'waiting' ||
      m.lobbyState !== 'public_waiting' ||
      m.blackUid !== '' ||
      staleCleanupAttempted.has(m.roomCode)
    ) {
      return false;
    }
    const lastActiveMs = Math.max(
      m.updatedAt?.toMillis?.() ?? 0,
      m.createdAt?.toMillis?.() ?? 0
    );
    return lastActiveMs > 0 && nowMs - lastActiveMs >= thresholdMs;
  });

  if (staleCandidates.length === 0) return;
  lastStaleCleanupSweepMs = wallNow;

  // Pick up to 2 random stale rooms with staggered delay so concurrent clients don't collide
  const shuffled = [...staleCandidates].sort(() => Math.random() - 0.5).slice(0, 2);
  for (const m of shuffled) {
    staleCleanupAttempted.add(m.roomCode);
    const staggerMs = Math.floor(Math.random() * 2500);
    window.setTimeout(() => {
      void updateDoc(doc(db, 'matches', m.roomCode), {
        status: 'abandoned',
        lobbyState: 'abandoned',
        updatedAt: serverTimestamp(),
      }).catch(() => {
        // Benign race or already retired by another client
      });
    }, staggerMs);
  }
}

/**
 * Refreshes a waiting room's updatedAt heartbeat so random players worldwide know the host is live.
 */
export async function refreshWaitingMatchHeartbeat(roomCode: string): Promise<void> {
  if (hasFirestoreFatalAssertion()) return;
  try {
    const ref = doc(db, 'matches', roomCode);
    markOwnServerWrite();
    await updateDoc(ref, {
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Benign if room already transitioned to active or abandoned
  }
}

/**
 * Cancels any stale/old waiting rooms previously created by this player in a single atomic batch.
 * Filtered server-side to status == 'waiting' so finished/abandoned rooms are never read.
 */
export async function abandonOwnWaitingRooms(
  myUid: string,
  excludeRoomCode?: string,
  forceQuery = false
): Promise<void> {
  if (hasFirestoreFatalAssertion()) return;
  if (!forceQuery && !hasHostedWaitingRoomInSession) return;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'matches'),
        where('whiteUid', '==', myUid),
        where('status', '==', 'waiting'),
        orderBy('updatedAt', 'desc'),
        limit(10)
      )
    );
    const toCancel = snap.docs
      .map((d) => d.data() as OnlineMatchDoc)
      .filter((m) => m.roomCode !== excludeRoomCode);
    if (toCancel.length > 0) {
      const batch = writeBatch(db);
      for (const m of toCancel) {
        batch.update(doc(db, 'matches', m.roomCode), {
          status: 'abandoned',
          lobbyState: 'abandoned',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    if (!excludeRoomCode) {
      hasHostedWaitingRoomInSession = false;
    }
  } catch {
    // Best-effort hygiene
  }
}

const OPEN_LOBBY_LIMIT = 20;

interface SharedLobbySubscriber {
  onData: (matches: OnlineMatchDoc[]) => void;
  onError?: (err: unknown) => void;
}

const sharedLobbySubscribers = new Set<SharedLobbySubscriber>();
let sharedLobbyUnsub: Unsubscribe | null = null;
let sharedLobbyLastList: OnlineMatchDoc[] | null = null;

function ensureSharedLobbyStream(): void {
  if (sharedLobbyUnsub || sharedLobbySubscribers.size === 0) return;
  const path = 'matches';
  const q = query(
    collection(db, 'matches'),
    where('lobbyState', '==', 'public_waiting'),
    orderBy('updatedAt', 'desc'),
    limit(OPEN_LOBBY_LIMIT)
  );
  sharedLobbyUnsub = makeIdempotentUnsubscribe(
    onSnapshot(
      q,
      (snap) => {
        const nowMs = getEstimatedServerNowMs();
        const calibrated = isServerClockCalibrated();
        const raw = snap.docs.map((d) => d.data() as OnlineMatchDoc);
        if (calibrated) {
          cleanupStalePublicWaitingRooms(raw, nowMs);
        }
        const list = raw
          .filter((m) => {
            if (!calibrated) return true;
            const lastBeat = Math.max(
              m.updatedAt?.toMillis?.() ?? 0,
              m.createdAt?.toMillis?.() ?? 0
            );
            // Hide dead zombie rooms older than 10 minutes from active lobby view
            return lastBeat === 0 || nowMs - lastBeat < STALE_PUBLIC_ROOM_EXPIRE_MS;
          })
          .sort((a, b) => {
            const at = Math.max(a.updatedAt?.toMillis?.() ?? 0, a.createdAt?.toMillis?.() ?? 0);
            const bt = Math.max(b.updatedAt?.toMillis?.() ?? 0, b.createdAt?.toMillis?.() ?? 0);
            return bt - at;
          });
        sharedLobbyLastList = list;
        sharedLobbySubscribers.forEach((sub) => sub.onData(list));
      },
      (error) => {
        if (sharedLobbySubscribers.size > 0) {
          let handled = false;
          sharedLobbySubscribers.forEach((sub) => {
            if (sub.onError) {
              sub.onError(error);
              handled = true;
            }
          });
          if (!handled) handleFirestoreError(error, OperationType.LIST, path);
        }
      }
    )
  );
}

/**
 * Shared ref-counted Open Public Lobby subscription (single Firestore Watch stream per tab,
 * ordered by freshest heartbeat and bounded to 20 rooms to minimize real-time fan-out).
 */
export function subscribeOpenLobby(
  onData: (matches: OnlineMatchDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (hasFirestoreFatalAssertion()) {
    onError?.(new Error(RELOAD_REQUIRED_MESSAGE));
    return () => {};
  }
  const subscriber: SharedLobbySubscriber = { onData, onError };
  sharedLobbySubscribers.add(subscriber);
  if (sharedLobbyLastList !== null) {
    onData(sharedLobbyLastList);
  }
  ensureSharedLobbyStream();

  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    sharedLobbySubscribers.delete(subscriber);
    if (sharedLobbySubscribers.size === 0 && sharedLobbyUnsub) {
      const unsub = sharedLobbyUnsub;
      sharedLobbyUnsub = null;
      sharedLobbyLastList = null;
      unsub();
    }
  };
}

/**
 * Subscribes to the user's own active or waiting matches (both as White and Black, bounded to 10 each).
 */
export function subscribeMyActiveMatches(
  uid: string,
  onData: (matches: OnlineMatchDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (hasFirestoreFatalAssertion()) {
    onError?.(new Error(RELOAD_REQUIRED_MESSAGE));
    return () => {};
  }
  let whiteMatches: OnlineMatchDoc[] = [];
  let blackMatches: OnlineMatchDoc[] = [];

  const emit = () => {
    const map = new Map<string, OnlineMatchDoc>();
    for (const m of [...whiteMatches, ...blackMatches]) {
      if (m.status === 'active' || m.status === 'waiting') {
        map.set(m.roomCode, m);
      }
    }
    const merged = Array.from(map.values()).sort((a, b) => {
      const at = a.updatedAt?.toMillis?.() ?? 0;
      const bt = b.updatedAt?.toMillis?.() ?? 0;
      return bt - at;
    });
    onData(merged);
  };

  const unsubW = makeIdempotentUnsubscribe(
    onSnapshot(
      query(
        collection(db, 'matches'),
        where('whiteUid', '==', uid),
        where('status', 'in', ['waiting', 'active']),
        orderBy('updatedAt', 'desc'),
        limit(10)
      ),
      (snap) => {
        whiteMatches = snap.docs.map((d) => d.data() as OnlineMatchDoc);
        emit();
      },
      (err) => {
        if (onError) onError(err);
        else handleFirestoreError(err, OperationType.LIST, 'matches');
      }
    )
  );

  const unsubB = makeIdempotentUnsubscribe(
    onSnapshot(
      query(
        collection(db, 'matches'),
        where('blackUid', '==', uid),
        where('status', 'in', ['waiting', 'active']),
        orderBy('updatedAt', 'desc'),
        limit(10)
      ),
      (snap) => {
        blackMatches = snap.docs.map((d) => d.data() as OnlineMatchDoc);
        emit();
      },
      (err) => {
        if (onError) onError(err);
        else handleFirestoreError(err, OperationType.LIST, 'matches');
      }
    )
  );

  return () => {
    unsubW();
    unsubB();
  };
}

/**
 * Creates a new Online Multiplayer room in Firestore keyed by a unique 6-character code.
 */
export async function createOnlineMatch(params: {
  profile: PlayerProfile;
  boardTheme: BoardThemeId;
  backRank: PieceType[];
  startingMana: number;
  isPublic: boolean;
  isRanked: boolean;
  timeControlId?: TimeControlId;
}): Promise<OnlineMatchDoc> {
  const { profile, boardTheme, backRank, startingMana, isPublic, isRanked } = params;
  const preset = getTimeControlPreset(params.timeControlId ?? DEFAULT_TIME_CONTROL_ID);

  for (let attempt = 0; attempt < 6; attempt++) {
    const roomCode = generateRoomCode();
    const path = `matches/${roomCode}`;
    const ref = doc(db, 'matches', roomCode);
    try {
      const existing = await withOnlineWakeRetry(() => getDoc(ref));
      if (existing.exists()) continue;

      const matchData: OnlineMatchDoc = {
        roomCode,
        status: 'waiting',
        lobbyState: isPublic ? 'public_waiting' : 'private_waiting',
        isPublic,
        isRanked,
        boardTheme,
        backRank: [...backRank],
        startingMana: Math.max(0, Math.min(6, Math.round(startingMana))),
        timeControlId: preset.id,
        timeCategory: preset.category,
        whiteClockMs: preset.initialMs,
        blackClockMs: preset.initialMs,
        whiteUid: profile.uid,
        whiteName: sanitizeDisplayName(profile.displayName),
        whiteElo: clampElo(profile.elo),
        blackUid: '',
        blackName: '',
        blackElo: 0,
        turn: 'w',
        moveCount: 0,
        outcome: 'ongoing',
        winnerUid: '',
      };

      markOwnServerWrite();
      await withOnlineWakeRetry(() =>
        setDoc(ref, {
          ...matchData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      hasHostedWaitingRoomInSession = true;
      return matchData;
    } catch (error) {
      if (isTransientOfflineError(error)) {
        throw new Error(OFFLINE_SERVER_MESSAGE);
      }
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  throw new Error('Unable to allocate a unique match room code. Please try again.');
}

/**
 * Joins an existing waiting match room by 6-character code as Black.
 */
export async function joinOnlineMatchByCode(
  rawCode: string,
  profile: PlayerProfile
): Promise<OnlineMatchDoc> {
  const roomCode = normalizeRoomCode(rawCode);
  if (!isValidRoomCodeFormat(roomCode)) {
    throw new Error('Enter a valid 6-character room code (letters & numbers).');
  }
  const path = `matches/${roomCode}`;
  const ref = doc(db, 'matches', roomCode);
  const cleanName = sanitizeDisplayName(profile.displayName);
  const cleanElo = clampElo(profile.elo);

  try {
    return await withOnlineWakeRetry(() =>
      runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) {
          throw new Error(`Room "${roomCode}" was not found.`);
        }
        const data = snap.data() as OnlineMatchDoc;

        // Rejoin if already a participant in an active match; prevent confusing self-join on own waiting room
        if (data.whiteUid === profile.uid && data.status === 'waiting') {
          throw new Error(
            `You created room "${roomCode}". Sign in with a different Google account on another device to join as opponent.`
          );
        }
        if (data.whiteUid === profile.uid || data.blackUid === profile.uid) {
          return data;
        }

        if (data.status !== 'waiting' || data.blackUid !== '') {
          throw new Error(`Room "${roomCode}" is already full or finished.`);
        }

        markOwnServerWrite();
        tx.update(ref, {
          blackUid: profile.uid,
          blackName: cleanName,
          blackElo: cleanElo,
          status: 'active',
          lobbyState: 'active',
          updatedAt: serverTimestamp(),
        });

        return {
          ...data,
          blackUid: profile.uid,
          blackName: cleanName,
          blackElo: cleanElo,
          status: 'active' as const,
          lobbyState: 'active' as const,
          updatedAt: Timestamp.now(),
        };
      })
    );
  } catch (error) {
    if (isTransientOfflineError(error)) {
      throw new Error(OFFLINE_SERVER_MESSAGE);
    }
    if (
      error instanceof Error &&
      (error.message.includes('not found') ||
        error.message.includes('already full') ||
        error.message.includes('You created room') ||
        error.message.includes('valid 6-character') ||
        error.message.includes('page reload'))
    ) {
      throw error;
    }
    if (isPermissionDeniedError(error)) {
      throw new Error(`Room "${roomCode}" is already full or unavailable.`);
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface QuickMatchResult {
  match: OnlineMatchDoc;
  role: 'joined' | 'queued';
}

export type ClaimPublicMatchResult =
  | { status: 'claimed'; match: OnlineMatchDoc }
  | { status: 'own_room_joined'; match: OnlineMatchDoc }
  | { status: 'unavailable' };

/**
 * Atomically claims an open public waiting room as Black via a two-document Firestore
 * runTransaction. When ownWaitingRoomCode is provided, reads and updates both rooms atomically:
 * - If an opponent already joined ownWaitingRoomCode, aborts claiming target and returns own_room_joined.
 * - Otherwise claims targetRef as active AND abandons ownWaitingRoomCode in the same transaction,
 *   making simultaneous two-player split-brain deadlocks mathematically impossible.
 */
export async function claimPublicWaitingMatch(
  roomCode: string,
  profile: PlayerProfile,
  ownWaitingRoomCode?: string
): Promise<ClaimPublicMatchResult> {
  if (hasFirestoreFatalAssertion()) return { status: 'unavailable' };
  const targetRef = doc(db, 'matches', roomCode);
  const ownRef =
    ownWaitingRoomCode && ownWaitingRoomCode !== roomCode
      ? doc(db, 'matches', ownWaitingRoomCode)
      : null;
  try {
    return await runTransaction(db, async (tx) => {
      const targetSnap = await tx.get(targetRef);
      const ownSnap = ownRef ? await tx.get(ownRef) : null;

      if (ownSnap && ownSnap.exists()) {
        const ownData = ownSnap.data() as OnlineMatchDoc;
        if (
          ownData.whiteUid === profile.uid &&
          ownData.status === 'active' &&
          ownData.blackUid !== ''
        ) {
          return { status: 'own_room_joined' as const, match: ownData };
        }
      }

      if (!targetSnap.exists()) return { status: 'unavailable' as const };
      const fresh = targetSnap.data() as OnlineMatchDoc;
      if (
        fresh.status !== 'waiting' ||
        fresh.lobbyState !== 'public_waiting' ||
        fresh.blackUid !== '' ||
        fresh.whiteUid === profile.uid ||
        !fresh.timeControlId
      ) {
        return { status: 'unavailable' as const };
      }

      const cleanName = sanitizeDisplayName(profile.displayName);
      const cleanElo = clampElo(profile.elo);
      markOwnServerWrite();
      tx.update(targetRef, {
        blackUid: profile.uid,
        blackName: cleanName,
        blackElo: cleanElo,
        status: 'active',
        lobbyState: 'active',
        updatedAt: serverTimestamp(),
      });

      if (ownRef && ownSnap && ownSnap.exists()) {
        const ownData = ownSnap.data() as OnlineMatchDoc;
        if (ownData.whiteUid === profile.uid && ownData.status === 'waiting') {
          tx.update(ownRef, {
            status: 'abandoned',
            lobbyState: 'abandoned',
            updatedAt: serverTimestamp(),
          });
        }
      }

      return {
        status: 'claimed' as const,
        match: {
          ...fresh,
          blackUid: profile.uid,
          blackName: cleanName,
          blackElo: cleanElo,
          status: 'active' as const,
          lobbyState: 'active' as const,
          updatedAt: Timestamp.now(),
        },
      };
    });
  } catch (err) {
    console.warn('claimPublicWaitingMatch unavailable:', err);
    return { status: 'unavailable' };
  }
}

/**
 * Random Online Player Battle (Quick Match) matchmaking.
 * 1. Queries open public waiting rooms (up to 50) & auto-cleans 10+ minute abandoned ghost rooms.
 * 2. Filters strictly to LIVE active hosts (heartbeat within 120s using server-calibrated time, or 5m prior to first calibration).
 * 3. Sorts candidates by closest ELO distance (FIFO tie-break), matching preferred speed first (or any speed when enabled).
 * 4. Atomically claims the Black seat via Firestore runTransaction (race-safe & deadlock-free).
 * 5. If no live opponent is waiting, cleans up old waiting rooms and enters a live-heartbeat queue room.
 */
export async function findOrCreateRandomOnlineMatch(params: {
  profile: PlayerProfile;
  isRanked: boolean;
  boardTheme: BoardThemeId;
  backRank: PieceType[];
  startingMana: number;
  timeControlId?: TimeControlId;
  allowAnySpeed?: boolean;
}): Promise<QuickMatchResult> {
  const { profile, isRanked, boardTheme, backRank, startingMana, allowAnySpeed = false } = params;
  const preset = getTimeControlPreset(params.timeControlId ?? DEFAULT_TIME_CONTROL_ID);
  const lobbyQuery = query(
    collection(db, 'matches'),
    where('lobbyState', '==', 'public_waiting'),
    orderBy('updatedAt', 'desc'),
    limit(OPEN_LOBBY_LIMIT)
  );

  let openDocs: OnlineMatchDoc[] = [];
  if (sharedLobbyLastList !== null) {
    openDocs = sharedLobbyLastList;
  } else {
    try {
      const snap = await withOnlineWakeRetry(() => getDocs(lobbyQuery));
      openDocs = snap.docs.map((d) => d.data() as OnlineMatchDoc);
    } catch (error) {
      if (isTransientOfflineError(error)) {
        throw new Error(OFFLINE_SERVER_MESSAGE);
      }
      handleFirestoreError(error, OperationType.LIST, 'matches');
    }
  }

  const nowMs = getEstimatedServerNowMs();
  const calibrated = isServerClockCalibrated();
  // When local wall clock is not yet calibrated against Firestore serverTimestamp(), do not
  // falsely exclude live global opponents due to device clock skew.
  const initialFreshnessOpts = calibrated
    ? { nowMs, maxAgeMs: LIVE_MATCHMAKING_FRESHNESS_MS }
    : undefined;
  if (calibrated) {
    cleanupStalePublicWaitingRooms(openDocs, nowMs);
  }

  const normalizedPool = openDocs.map((m) => ({
    ...m,
    timeCategory: m.timeCategory ?? getTimeControlPreset(m.timeControlId).category,
    createdAtMs: m.createdAt?.toMillis?.() ?? 0,
    updatedAtMs: m.updatedAt?.toMillis?.() ?? m.createdAt?.toMillis?.() ?? 0,
  }));

  // Pass 1: Live opponents in the exact same speed category + Ranked/Casual mode
  const exactSpeedCandidates = spreadContentionCandidates(
    selectRandomMatchCandidates(
      normalizedPool,
      profile.uid,
      profile.elo,
      isRanked,
      preset.category,
      initialFreshnessOpts
    ),
    profile.elo
  );

  // Pass 2 (optional when allowAnySpeed is enabled): Live opponents in any speed + same Ranked/Casual mode
  const anySpeedCandidates = allowAnySpeed
    ? spreadContentionCandidates(
        selectRandomMatchCandidates(
          normalizedPool,
          profile.uid,
          profile.elo,
          isRanked,
          undefined,
          initialFreshnessOpts
        ).filter((c) => !exactSpeedCandidates.some((e) => e.roomCode === c.roomCode)),
        profile.elo
      )
    : [];

  // Cap claim attempts to prevent runaway transaction retries under extreme join contention
  const MAX_CLAIM_ATTEMPTS = 5;
  const rankedCandidates = [...exactSpeedCandidates, ...anySpeedCandidates].slice(
    0,
    MAX_CLAIM_ATTEMPTS
  );

  // Atomically try to claim a contention-spread closest-ELO live opponent room
  for (const candidate of rankedCandidates) {
    const claimRes = await claimPublicWaitingMatch(candidate.roomCode, profile);
    if (claimRes.status === 'claimed') {
      void abandonOwnWaitingRooms(profile.uid);
      return { match: claimRes.match, role: 'joined' };
    }
  }

  // Reuse an existing public waiting room hosted by this player with matching mode & speed
  // ONLY after verifying its live state from Firestore (in case a challenger just joined it!)
  const existingOwnRoom = openDocs.find(
    (m) =>
      m.whiteUid === profile.uid &&
      m.status === 'waiting' &&
      m.lobbyState === 'public_waiting' &&
      m.isRanked === isRanked &&
      (m.timeControlId ?? DEFAULT_TIME_CONTROL_ID) === preset.id
  );
  if (existingOwnRoom) {
    try {
      const freshOwnSnap = await getDoc(doc(db, 'matches', existingOwnRoom.roomCode));
      if (freshOwnSnap.exists()) {
        const freshOwn = freshOwnSnap.data() as OnlineMatchDoc;
        if (freshOwn.status === 'active' && freshOwn.blackUid !== '') {
          void abandonOwnWaitingRooms(profile.uid, freshOwn.roomCode);
          return { match: freshOwn, role: 'joined' };
        }
        if (freshOwn.status === 'waiting' && freshOwn.lobbyState === 'public_waiting') {
          void refreshWaitingMatchHeartbeat(freshOwn.roomCode);
          void abandonOwnWaitingRooms(profile.uid, freshOwn.roomCode);
          return {
            match: { ...freshOwn, updatedAt: Timestamp.now() },
            role: 'queued',
          };
        }
      }
    } catch {
      // Fall through to hosting a clean new room
    }
  }

  // Host a new public matchmaking room immediately, then retire any older waiting rooms in the background
  const created = await createOnlineMatch({
    profile,
    boardTheme,
    backRank,
    startingMana,
    isPublic: true,
    isRanked,
    timeControlId: preset.id,
  });
  void abandonOwnWaitingRooms(profile.uid, created.roomCode);
  return { match: created, role: 'queued' };
}

export async function cancelWaitingOnlineMatch(
  roomCode: string
): Promise<'abandoned' | 'already_active' | 'missing'> {
  if (hasFirestoreFatalAssertion()) return 'missing';
  const path = `matches/${roomCode}`;
  const ref = doc(db, 'matches', roomCode);
  try {
    return await withOnlineWakeRetry(async () => {
      const snap = await getDoc(ref);
      if (!snap.exists()) return 'missing';
      const data = snap.data() as OnlineMatchDoc;
      if (data.status === 'active' && data.blackUid !== '') return 'already_active';
      if (data.status !== 'waiting') return 'missing';
      await updateDoc(ref, {
        status: 'abandoned',
        lobbyState: 'abandoned',
        updatedAt: serverTimestamp(),
      });
      return 'abandoned';
    });
  } catch (error) {
    // Benign race if an opponent joined or room was already abandoned simultaneously
    if (isPermissionDeniedError(error)) {
      const snap = await getDoc(ref).catch(() => null);
      const fresh = snap?.exists() ? (snap.data() as OnlineMatchDoc) : null;
      return fresh?.status === 'active' ? 'already_active' : 'abandoned';
    }
    if (isTransientOfflineError(error)) {
      throw new Error(OFFLINE_SERVER_MESSAGE);
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * One-time authoritative fetch of an Online Match document (used for resync & settlement).
 */
export async function fetchOnlineMatch(roomCode: string): Promise<OnlineMatchDoc | null> {
  if (hasFirestoreFatalAssertion()) return null;
  const path = `matches/${roomCode}`;
  try {
    const snap = await withOnlineWakeRetry(() => getDoc(doc(db, 'matches', roomCode)));
    return snap.exists() ? (snap.data() as OnlineMatchDoc) : null;
  } catch (error) {
    if (isTransientOfflineError(error) || isFirestoreInternalAssertionError(error)) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * One-time authoritative fetch of sequential actions for an Online Match (ordered by seq ascending).
 * Pass afterSeq to perform an incremental catch-up read instead of re-reading full match history.
 */
export async function fetchOnlineMatchMoves(
  roomCode: string,
  myColor: PieceColor,
  myUid: string,
  afterSeq = 0
): Promise<OnlineMatchActionRecord[]> {
  if (hasFirestoreFatalAssertion()) return [];
  const path = `matches/${roomCode}/moves`;
  const field = myColor === 'w' ? 'whiteUid' : 'blackUid';
  const constraints: QueryConstraint[] = [where(field, '==', myUid)];
  if (afterSeq > 0) {
    constraints.push(where('seq', '>', afterSeq));
  }
  constraints.push(orderBy('seq', 'asc'), limit(1000));
  const q = query(collection(db, 'matches', roomCode, 'moves'), ...constraints);
  try {
    const snap = await withOnlineWakeRetry(() => getDocs(q));
    return snap.docs.map((d) => d.data() as OnlineMatchActionRecord);
  } catch (error) {
    if (isTransientOfflineError(error) || isFirestoreInternalAssertionError(error)) {
      return [];
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeOnlineMatch(
  roomCode: string,
  onData: (match: OnlineMatchDoc | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (hasFirestoreFatalAssertion()) {
    onError?.(new Error(RELOAD_REQUIRED_MESSAGE));
    return () => {};
  }
  const path = `matches/${roomCode}`;
  return makeIdempotentUnsubscribe(
    onSnapshot(
      doc(db, 'matches', roomCode),
      (snap) => {
        if (!snap.exists()) {
          onData(null);
          return;
        }
        const data = snap.data() as OnlineMatchDoc;
        const myUid = auth.currentUser?.uid;
        if (
          !snap.metadata.hasPendingWrites &&
          lastOwnServerWriteWallMs > 0 &&
          Date.now() - lastOwnServerWriteWallMs <= 15_000 &&
          (data.whiteUid === myUid || data.blackUid === myUid)
        ) {
          const serverMs = data.updatedAt?.toMillis?.();
          if (serverMs) {
            calibrateServerClock(serverMs);
          }
        }
        onData(data);
      },
      (error) => {
        if (onError) onError(error);
        else handleFirestoreError(error, OperationType.GET, path);
      }
    )
  );
}

/**
 * Streams sequential move & power actions for an active online match ordered by seq ascending
 * using O(1) incremental docChanges() updates and a hard limit(1000) cap. Pass afterSeq to
 * subscribe strictly to moves newer than the client's already-applied sequence number.
 */
export function subscribeOnlineMatchMoves(
  roomCode: string,
  myColor: PieceColor,
  myUid: string,
  onData: (actions: OnlineMatchActionRecord[]) => void,
  onError?: (err: unknown) => void,
  afterSeq = 0
): Unsubscribe {
  if (hasFirestoreFatalAssertion()) {
    onError?.(new Error(RELOAD_REQUIRED_MESSAGE));
    return () => {};
  }
  const path = `matches/${roomCode}/moves`;
  const field = myColor === 'w' ? 'whiteUid' : 'blackUid';
  const constraints: QueryConstraint[] = [where(field, '==', myUid)];
  if (afterSeq > 0) {
    constraints.push(where('seq', '>', afterSeq));
  }
  constraints.push(orderBy('seq', 'asc'), limit(1000));
  const q = query(collection(db, 'matches', roomCode, 'moves'), ...constraints);
  const actionsBySeq = new Map<number, OnlineMatchActionRecord>();

  return makeIdempotentUnsubscribe(
    onSnapshot(
      q,
      (snap) => {
        const changes = snap.docChanges();
        if (changes.length === 0 && actionsBySeq.size > 0) return;
        for (const change of changes) {
          const record = change.doc.data() as OnlineMatchActionRecord;
          if (change.type === 'removed') {
            actionsBySeq.delete(record.seq);
          } else {
            actionsBySeq.set(record.seq, record);
          }
        }
        const ordered = Array.from(actionsBySeq.values()).sort((a, b) => a.seq - b.seq);
        onData(ordered);
      },
      (error) => {
        if (onError) onError(error);
        else handleFirestoreError(error, OperationType.LIST, path);
      }
    )
  );
}

function computeWinnerUidFromState(match: OnlineMatchDoc, nextState: ChessState): string {
  if (nextState.outcome === 'ongoing') return '';
  if (nextState.outcome === 'checkmate_w') return match.whiteUid;
  if (nextState.outcome === 'checkmate_b') return match.blackUid;
  return 'draw';
}

function clampClockMs(ms: number): number {
  return Math.max(0, Math.min(MAX_CLOCK_MS, Math.round(ms)));
}

/**
 * Atomically writes a move action document AND advances the parent match document + clocks.
 */
export async function commitOnlineMoveAction(params: {
  match: OnlineMatchDoc;
  actorUid: string;
  actorColor: PieceColor;
  move: ChessMove;
  nextState: ChessState;
  nextClocks?: ClockState;
  seqOverride?: number;
}): Promise<void> {
  const { match, actorUid, actorColor, move, nextState, nextClocks, seqOverride } = params;
  const nextSeq = seqOverride ?? match.moveCount + 1;
  const movePath = `matches/${match.roomCode}/moves/${nextSeq}`;
  const isFinished = nextState.outcome !== 'ongoing';
  const winnerUid = computeWinnerUidFromState(match, nextState);
  const finalizedSan = nextState.history[nextState.history.length - 1]?.san || move.san || 'Move';
  const cleanSan = finalizedSan.trim().slice(0, 32) || 'Move';

  try {
    const batch = writeBatch(db);
    const moveRef = doc(db, 'matches', match.roomCode, 'moves', String(nextSeq));
    const matchRef = doc(db, 'matches', match.roomCode);

    batch.set(moveRef, {
      seq: nextSeq,
      actorUid,
      whiteUid: match.whiteUid,
      blackUid: match.blackUid,
      color: actorColor,
      kind: 'move',
      fromRow: move.from.row,
      fromCol: move.from.col,
      toRow: move.to.row,
      toCol: move.to.col,
      promotion: move.promotion ? String(move.promotion).slice(0, 2) : '',
      powerId: '',
      san: cleanSan,
      createdAt: serverTimestamp(),
    });

    const matchPatch: Record<string, unknown> = {
      turn: nextState.turn,
      moveCount: nextSeq,
      outcome: nextState.outcome,
      winnerUid,
      status: isFinished ? 'finished' : 'active',
      lobbyState: isFinished ? 'finished' : 'active',
      updatedAt: serverTimestamp(),
    };
    if (nextClocks) {
      matchPatch.whiteClockMs = clampClockMs(nextClocks.w);
      matchPatch.blackClockMs = clampClockMs(nextClocks.b);
    }

    batch.update(matchRef, matchPatch);

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, movePath);
  }
}

/**
 * Atomically writes an Arcane Power cast action AND advances the parent match document + clocks.
 */
export async function commitOnlinePowerAction(params: {
  match: OnlineMatchDoc;
  actorUid: string;
  actorColor: PieceColor;
  powerId: PowerId;
  targetCoord: BoardCoord;
  destCoord?: BoardCoord;
  san: string;
  nextState: ChessState;
  nextClocks?: ClockState;
  seqOverride?: number;
}): Promise<void> {
  const {
    match,
    actorUid,
    actorColor,
    powerId,
    targetCoord,
    destCoord,
    san,
    nextState,
    nextClocks,
    seqOverride,
  } = params;
  const nextSeq = seqOverride ?? match.moveCount + 1;
  const movePath = `matches/${match.roomCode}/moves/${nextSeq}`;
  const isFinished = nextState.outcome !== 'ongoing';
  const winnerUid = computeWinnerUidFromState(match, nextState);
  const cleanSan = (san || powerId).trim().slice(0, 32) || powerId;

  try {
    const batch = writeBatch(db);
    const moveRef = doc(db, 'matches', match.roomCode, 'moves', String(nextSeq));
    const matchRef = doc(db, 'matches', match.roomCode);

    batch.set(moveRef, {
      seq: nextSeq,
      actorUid,
      whiteUid: match.whiteUid,
      blackUid: match.blackUid,
      color: actorColor,
      kind: 'power',
      fromRow: targetCoord.row,
      fromCol: targetCoord.col,
      toRow: destCoord ? destCoord.row : -1,
      toCol: destCoord ? destCoord.col : -1,
      promotion: '',
      powerId,
      san: cleanSan,
      createdAt: serverTimestamp(),
    });

    const matchPatch: Record<string, unknown> = {
      turn: nextState.turn,
      moveCount: nextSeq,
      outcome: nextState.outcome,
      winnerUid,
      status: isFinished ? 'finished' : 'active',
      lobbyState: isFinished ? 'finished' : 'active',
      updatedAt: serverTimestamp(),
    };
    if (nextClocks) {
      matchPatch.whiteClockMs = clampClockMs(nextClocks.w);
      matchPatch.blackClockMs = clampClockMs(nextClocks.b);
    }

    batch.update(matchRef, matchPatch);

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, movePath);
  }
}

export async function resignOnlineMatch(
  match: OnlineMatchDoc,
  myUid: string
): Promise<void> {
  if (hasFirestoreFatalAssertion()) return;
  const path = `matches/${match.roomCode}`;
  const ref = doc(db, 'matches', match.roomCode);
  const isWhite = match.whiteUid === myUid;
  const outcome: OnlineMatchOutcome = isWhite ? 'resign_w' : 'resign_b';
  const winnerUid = isWhite ? match.blackUid : match.whiteUid;

  try {
    await withOnlineWakeRetry(async () => {
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const fresh = snap.data() as OnlineMatchDoc;
      if (fresh.status !== 'active') return;
      await updateDoc(ref, {
        outcome,
        winnerUid,
        status: 'finished',
        lobbyState: 'finished',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    // Benign race if match already finished simultaneously via checkmate/timeout/opponent resign
    if (isPermissionDeniedError(error)) {
      return;
    }
    if (isTransientOfflineError(error)) {
      throw new Error(OFFLINE_SERVER_MESSAGE);
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function claimOnlineMatchTimeout(
  match: OnlineMatchDoc,
  flaggedColor: PieceColor
): Promise<'claimed' | 'retry' | 'error'> {
  if (hasFirestoreFatalAssertion()) return 'error';
  const path = `matches/${match.roomCode}`;
  const ref = doc(db, 'matches', match.roomCode);

  try {
    // Read latest authoritative clocks first so incoming().whiteClockMs / blackClockMs
    // matches Firestore's exact stored values and never fails rules due to stale client state.
    const snap = await getDoc(ref);
    if (!snap.exists()) return 'error';
    const fresh = snap.data() as OnlineMatchDoc;
    if (fresh.status !== 'active' || fresh.turn !== flaggedColor) {
      return 'claimed';
    }

    const outcome: OnlineMatchOutcome = flaggedColor === 'w' ? 'timeout_w' : 'timeout_b';
    const winnerUid = flaggedColor === 'w' ? fresh.blackUid : fresh.whiteUid;

    markOwnServerWrite();
    await updateDoc(ref, {
      outcome,
      winnerUid,
      status: 'finished',
      lobbyState: 'finished',
      whiteClockMs: flaggedColor === 'w' ? 0 : clampClockMs(fresh.whiteClockMs ?? 0),
      blackClockMs: flaggedColor === 'b' ? 0 : clampClockMs(fresh.blackClockMs ?? 0),
      updatedAt: serverTimestamp(),
    });
    return 'claimed';
  } catch (error) {
    // Benign race if opponent moved simultaneously or server request.time is slightly behind local clock
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (msg.includes('permission') || isTransientOfflineError(error)) {
      return 'retry';
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
    return 'error';
  }
}

/**
 * Atomically settles a finished ranked online match for the signed-in player.
 * Idempotent: checks players/{uid}/matchHistory/{roomCode} before writing.
 */
export async function settleOnlineMatchElo(
  match: OnlineMatchDoc,
  profile: PlayerProfile
): Promise<EloSettlementSummary | null> {
  if (!match.isRanked || match.status !== 'finished') return null;
  const isWhite = match.whiteUid === profile.uid;
  const isBlack = match.blackUid === profile.uid;
  if (!isWhite && !isBlack) return null;

  const historyPath = `players/${profile.uid}/matchHistory/${match.roomCode}`;
  const historyRef = doc(db, 'players', profile.uid, 'matchHistory', match.roomCode);
  const playerRef = doc(db, 'players', profile.uid);

  try {
    const [existingRecord, initialPlayerSnap] = await Promise.all([
      getDoc(historyRef),
      getDoc(playerRef),
    ]);
    if (existingRecord.exists()) {
      const rec = existingRecord.data();
      return {
        settledNow: false,
        result: rec.result,
        delta: rec.eloDelta,
        newElo: rec.eloAfter,
        newTier: getRankTier(rec.eloAfter).name,
      };
    }

    let authoritativeProfile: PlayerProfile | null = initialPlayerSnap.exists()
      ? (initialPlayerSnap.data() as PlayerProfile)
      : null;

    // If user signed in while offline and only had a local fallback profile, create cloud profile first
    if (!authoritativeProfile && auth.currentUser && auth.currentUser.uid === profile.uid) {
      authoritativeProfile = await ensurePlayerProfile(
        auth.currentUser,
        profile.highestCampaignLevel || 1
      );
    }
    if (!authoritativeProfile) {
      return null;
    }

    if (authoritativeProfile.lastSettledMatchId === match.roomCode) {
      return {
        settledNow: false,
        result:
          match.winnerUid === profile.uid
            ? 'win'
            : match.winnerUid === 'draw'
            ? 'draw'
            : 'loss',
        delta: 0,
        newElo: authoritativeProfile.elo,
        newTier: authoritativeProfile.tier,
      };
    }

    let result: 'win' | 'loss' | 'draw' = 'draw';
    if (match.winnerUid === profile.uid) result = 'win';
    else if (match.winnerUid === 'draw') result = 'draw';
    else result = 'loss';

    const opponentName = sanitizeDisplayName(isWhite ? match.blackName : match.whiteName);
    const opponentElo = clampElo(isWhite ? match.blackElo : match.whiteElo);

    const { newElo, delta } = calculateEloUpdate({
      playerElo: authoritativeProfile.elo,
      opponentElo,
      result,
      gamesPlayed: authoritativeProfile.gamesPlayed,
    });

    const newTier = getRankTier(newElo).name;
    const newPeak = Math.max(authoritativeProfile.peakElo, newElo);
    const nextWins = authoritativeProfile.wins + (result === 'win' ? 1 : 0);
    const nextLosses = authoritativeProfile.losses + (result === 'loss' ? 1 : 0);
    const nextDraws = authoritativeProfile.draws + (result === 'draw' ? 1 : 0);
    const nextGames = authoritativeProfile.gamesPlayed + 1;
    const nextStreak =
      result === 'win'
        ? authoritativeProfile.streak >= 0
          ? authoritativeProfile.streak + 1
          : 1
        : result === 'loss'
        ? authoritativeProfile.streak <= 0
          ? authoritativeProfile.streak - 1
          : -1
        : 0;

    const batch = writeBatch(db);
    batch.set(historyRef, {
      matchId: match.roomCode,
      playerUid: profile.uid,
      opponentName,
      opponentElo,
      result,
      eloDelta: delta,
      eloAfter: newElo,
      createdAt: serverTimestamp(),
    });
    batch.update(playerRef, {
      elo: newElo,
      peakElo: newPeak,
      tier: newTier,
      wins: nextWins,
      losses: nextLosses,
      draws: nextDraws,
      gamesPlayed: nextGames,
      streak: nextStreak,
      lastSettledMatchId: match.roomCode,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    const updatedFullProfile: PlayerProfile = {
      ...authoritativeProfile,
      elo: newElo,
      peakElo: newPeak,
      tier: newTier,
      wins: nextWins,
      losses: nextLosses,
      draws: nextDraws,
      gamesPlayed: nextGames,
      streak: nextStreak,
      lastSettledMatchId: match.roomCode,
    };
    cachePlayerProfile(updatedFullProfile);
    invalidateLeaderboardCache();

    return {
      settledNow: true,
      result,
      delta,
      newElo,
      newTier,
      updatedProfile: {
        elo: newElo,
        peakElo: newPeak,
        tier: newTier,
        wins: nextWins,
        losses: nextLosses,
        draws: nextDraws,
        gamesPlayed: nextGames,
        streak: nextStreak,
        lastSettledMatchId: match.roomCode,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, historyPath);
  }
}
