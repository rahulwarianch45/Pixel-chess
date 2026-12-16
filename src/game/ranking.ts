export type RankTierName =
  | 'Bronze Squire'
  | 'Iron Vanguard'
  | 'Silver Tactician'
  | 'Gold Knight'
  | 'Platinum Arcanist'
  | 'Diamond Warlord'
  | 'Obsidian Master'
  | 'Aether Grandmaster';

export interface RankTierInfo {
  name: RankTierName;
  shortName: string;
  minElo: number;
  maxElo: number | null;
  color: string;
  borderColor: string;
  bgTint: string;
  crestGlyph: string;
}

export const INITIAL_ELO = 800;
export const MIN_ELO = 100;
export const MAX_ELO = 4000;

export const RANK_TIERS: RankTierInfo[] = [
  {
    name: 'Bronze Squire',
    shortName: 'Bronze',
    minElo: 0,
    maxElo: 999,
    color: '#d48b57',
    borderColor: '#8c532c',
    bgTint: '#251812',
    crestGlyph: 'I',
  },
  {
    name: 'Iron Vanguard',
    shortName: 'Iron',
    minElo: 1000,
    maxElo: 1149,
    color: '#9fb0c4',
    borderColor: '#5c6b7d',
    bgTint: '#1a2029',
    crestGlyph: 'II',
  },
  {
    name: 'Silver Tactician',
    shortName: 'Silver',
    minElo: 1150,
    maxElo: 1299,
    color: '#e2e8f0',
    borderColor: '#94a3b8',
    bgTint: '#1f2430',
    crestGlyph: 'III',
  },
  {
    name: 'Gold Knight',
    shortName: 'Gold',
    minElo: 1300,
    maxElo: 1499,
    color: '#f5b83d',
    borderColor: '#b87d14',
    bgTint: '#2a2011',
    crestGlyph: 'IV',
  },
  {
    name: 'Platinum Arcanist',
    shortName: 'Platinum',
    minElo: 1500,
    maxElo: 1699,
    color: '#3be8ff',
    borderColor: '#0e8fa3',
    bgTint: '#11252e',
    crestGlyph: 'V',
  },
  {
    name: 'Diamond Warlord',
    shortName: 'Diamond',
    minElo: 1700,
    maxElo: 1899,
    color: '#818cf8',
    borderColor: '#4f46e5',
    bgTint: '#1a1b38',
    crestGlyph: 'VI',
  },
  {
    name: 'Obsidian Master',
    shortName: 'Master',
    minElo: 1900,
    maxElo: 2099,
    color: '#c084fc',
    borderColor: '#8b3fd9',
    bgTint: '#241436',
    crestGlyph: 'VII',
  },
  {
    name: 'Aether Grandmaster',
    shortName: 'Grandmaster',
    minElo: 2100,
    maxElo: null,
    color: '#ff6b4a',
    borderColor: '#d9381e',
    bgTint: '#301414',
    crestGlyph: 'GM',
  },
];

export function getRankTier(elo: number): RankTierInfo {
  const clamped = Math.max(0, Math.round(elo));
  for (let i = RANK_TIERS.length - 1; i >= 0; i--) {
    if (clamped >= RANK_TIERS[i].minElo) {
      return RANK_TIERS[i];
    }
  }
  return RANK_TIERS[0];
}

export function getNextRankTier(elo: number): {
  nextTier: RankTierInfo | null;
  pointsNeeded: number;
  progressPct: number;
} {
  const current = getRankTier(elo);
  const idx = RANK_TIERS.findIndex((t) => t.name === current.name);
  if (idx < 0 || idx === RANK_TIERS.length - 1) {
    return { nextTier: null, pointsNeeded: 0, progressPct: 100 };
  }
  const next = RANK_TIERS[idx + 1];
  const span = Math.max(1, next.minElo - current.minElo);
  const progress = Math.max(0, Math.min(100, Math.round(((elo - current.minElo) / span) * 100)));
  return {
    nextTier: next,
    pointsNeeded: Math.max(0, next.minElo - Math.round(elo)),
    progressPct: progress,
  };
}

/**
 * Standard FIDE-style Chess ELO rating calculation.
 * K-factor scales by experience/rating: 32 (<30 games), 24 (<2000), 16 (>=2000).
 * Result score: 1 = win, 0.5 = draw, 0 = loss.
 */
export function calculateEloUpdate(params: {
  playerElo: number;
  opponentElo: number;
  result: 'win' | 'loss' | 'draw';
  gamesPlayed: number;
}): { newElo: number; delta: number; kFactor: number } {
  const { playerElo, opponentElo, result, gamesPlayed } = params;
  const kFactor = gamesPlayed < 30 ? 32 : playerElo < 2000 ? 24 : 16;
  const expectedScore = 1 / (1 + Math.pow(10, (opponentElo - playerElo) / 400));
  const actualScore = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0;
  let delta = Math.round(kFactor * (actualScore - expectedScore));
  // Guarantee at least +1 on win against much weaker foe and -1 on loss against much stronger foe
  if (result === 'win' && delta < 1) delta = 1;
  if (result === 'loss' && delta > -1) delta = -1;
  // Enforce Firestore security-rule safety bound [-64, 64]
  delta = Math.max(-64, Math.min(64, delta));

  const newElo = Math.max(MIN_ELO, Math.min(MAX_ELO, Math.round(playerElo + delta)));
  return {
    newElo,
    delta: newElo - Math.round(playerElo),
    kFactor,
  };
}

// Excludes visually ambiguous characters (0, O, 1, I)
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(): string {
  let out = '';
  for (let i = 0; i < 6; i++) {
    const idx = Math.floor(Math.random() * ROOM_ALPHABET.length);
    out += ROOM_ALPHABET[idx];
  }
  return out;
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function isValidRoomCodeFormat(code: string): boolean {
  return /^[A-Z0-9]{6}$/.test(code);
}

// Defensive sanitizers matching firebase-blueprint.json verbatim maxLength constraints
export function sanitizeDisplayName(name: string | null | undefined): string {
  const trimmed = (name || 'Arcane Tactician').trim().replace(/\s+/g, ' ');
  return (trimmed.length > 0 ? trimmed : 'Arcane Tactician').slice(0, 48);
}

export function sanitizePhotoUrl(url: string | null | undefined): string {
  const clean = (url || '').trim();
  return clean.length <= 512 ? clean : '';
}

export const LIVE_MATCHMAKING_FRESHNESS_MS = 120_000;
export const STALE_PUBLIC_ROOM_EXPIRE_MS = 600_000;

export interface RandomMatchCandidate {
  roomCode: string;
  whiteUid: string;
  blackUid: string;
  whiteElo: number;
  isRanked: boolean;
  status: string;
  lobbyState: string;
  timeCategory?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface RandomMatchFilterOptions {
  nowMs?: number;
  maxAgeMs?: number;
  anyRankedMode?: boolean;
}

/**
 * Pure ELO-proximity random battle matchmaking selector.
 * Filters open public waiting rooms hosted by other LIVE players with matching ranked mode
 * (and optional timeCategory: bullet, blitz, rapid, daily), excludes stale/abandoned rooms
 * when maxAgeMs/nowMs are provided, then sorts by closest ELO distance first and FIFO on ties.
 */
export function selectRandomMatchCandidates<T extends RandomMatchCandidate>(
  candidates: T[],
  myUid: string,
  myElo: number,
  isRanked: boolean,
  desiredTimeCategory?: string,
  options?: RandomMatchFilterOptions
): T[] {
  const nowMs = options?.nowMs;
  const maxAgeMs = options?.maxAgeMs;
  const anyRankedMode = options?.anyRankedMode ?? false;

  return candidates
    .filter((c) => {
      if (
        c.status !== 'waiting' ||
        c.lobbyState !== 'public_waiting' ||
        c.blackUid !== '' ||
        c.whiteUid === myUid
      ) {
        return false;
      }
      if (!anyRankedMode && c.isRanked !== isRanked) {
        return false;
      }
      if (desiredTimeCategory && (c.timeCategory ?? 'rapid') !== desiredTimeCategory) {
        return false;
      }
      if (nowMs !== undefined && maxAgeMs !== undefined) {
        const lastActiveMs = Math.max(c.updatedAtMs ?? 0, c.createdAtMs ?? 0);
        if (lastActiveMs > 0 && nowMs - lastActiveMs > maxAgeMs) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => {
      if (anyRankedMode) {
        const modeA = a.isRanked === isRanked ? 0 : 1;
        const modeB = b.isRanked === isRanked ? 0 : 1;
        if (modeA !== modeB) return modeA - modeB;
      }
      const diffA = Math.abs(a.whiteElo - myElo);
      const diffB = Math.abs(b.whiteElo - myElo);
      if (diffA !== diffB) return diffA - diffB;
      return (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0);
    });
}

/**
 * Deterministic tie-breaker for two players simultaneously searching in the Quick Match queue:
 * - Higher UID claims immediately so two simultaneous seekers never deadlock or double-claim.
 * - Lower UID waits 1 second (allowing another Quick Match seeker to claim them first), then
 *   claims anyway so they can also match against manual Public Lobby hosts quickly.
 */
export function shouldClaimCandidateInQueue(
  myUid: string,
  candidateWhiteUid: string,
  myQueueElapsedSec: number
): boolean {
  if (!myUid || !candidateWhiteUid || myUid === candidateWhiteUid) return false;
  if (myUid > candidateWhiteUid) return true;
  return myQueueElapsedSec >= 1;
}

/**
 * High-concurrency matchmaking contention spreader:
 * When many players click Quick Match simultaneously, shuffles only within the tight top
 * ELO-proximity band (within `bandWidth` of the closest candidate's ELO distance) so concurrent
 * transactions distribute across open rooms instead of colliding on the same #1 hot document.
 */
export function spreadContentionCandidates<T extends RandomMatchCandidate>(
  sortedCandidates: T[],
  myElo: number,
  bandWidth = 75,
  rng: () => number = Math.random
): T[] {
  if (sortedCandidates.length <= 1) return [...sortedCandidates];
  const bestDiff = Math.abs(sortedCandidates[0].whiteElo - myElo);
  const maxBandDiff = bestDiff + Math.max(0, bandWidth);

  let splitIdx = 1;
  while (
    splitIdx < sortedCandidates.length &&
    Math.abs(sortedCandidates[splitIdx].whiteElo - myElo) <= maxBandDiff
  ) {
    splitIdx++;
  }

  const topBand = sortedCandidates.slice(0, splitIdx);
  for (let i = topBand.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [topBand[i], topBand[j]] = [topBand[j], topBand[i]];
  }

  return [...topBand, ...sortedCandidates.slice(splitIdx)];
}
