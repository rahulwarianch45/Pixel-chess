/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ARCANE_POWERS,
  BoardCoord,
  castPower,
  ChessMove,
  ChessState,
  cloneState,
  computeAiPowerAction,
  computeBestMove,
  coordsEqual,
  coordToAlgebraic,
  createInitialState,
  cycleSlotPiece,
  DifficultyMode,
  executeMove,
  FANTASY_UNIT_LORE,
  getLegalMovesForSquare,
  getMaterialBalance,
  getPowerAvailability,
  getPowerMeta,
  getPowerTargetSquares,
  getRevivablePiece,
  getSwapPartnerSquares,
  getTacticalHint,
  PieceColor,
  PieceType,
  PowerId,
  TacticalHint,
} from './game/chessEngine';
import { BOARD_THEMES, BoardThemeId, getBoardTheme } from './game/boards';
import {
  CAMPAIGN_LEVELS,
  getCampaignLevel,
  loadHighestUnlockedLevel,
  saveHighestUnlockedLevel,
  TOTAL_CAMPAIGN_LEVELS,
} from './game/levels';
import { AmbientPreset, soundEngine } from './game/soundEngine';
import {
  buildRoomInviteUrl,
  canToggleFullscreen,
  parseAndClearAppLaunchParams,
  registerPgnFileLaunchConsumer,
  setMatchScreenWakeLock,
  setTurnAppBadge,
  shareNativeContent,
  toggleAppFullscreen,
  triggerHaptic,
} from './game/appCapabilities';
import {
  auth,
  checkFirestoreReachable,
  signInWithGoogle,
  signOutAccount,
  waitForVisibleDocument,
} from './firebase';
import {
  buildLocalFallbackProfile,
  cancelWaitingOnlineMatch,
  claimOnlineMatchTimeout,
  claimPublicWaitingMatch,
  commitOnlineMoveAction,
  commitOnlinePowerAction,
  EloSettlementSummary,
  ensurePlayerProfile,
  fetchOnlineMatch,
  fetchOnlineMatchMoves,
  fetchPlayerProfile,
  getEstimatedServerNowMs,
  isServerClockCalibrated,
  OnlineMatchDoc,
  PlayerProfile,
  refreshWaitingMatchHeartbeat,
  resignOnlineMatch,
  settleOnlineMatchElo,
  subscribeOnlineMatch,
  subscribeOnlineMatchMoves,
  subscribeOpenLobby,
  syncCampaignLevelToProfile,
} from './game/onlineMultiplayer';
import {
  LIVE_MATCHMAKING_FRESHNESS_MS,
  selectRandomMatchCandidates,
  shouldClaimCandidateInQueue,
} from './game/ranking';
import {
  applyTurnClockTransition,
  ClockState,
  computeLiveClockSnapshot,
  createInitialClocks,
  DEFAULT_TIME_CONTROL_ID,
  formatChessClock,
  getTimeControlPreset,
  TimeControlId,
} from './game/timeControls';
import {
  findMatchingLegalMove,
  OnlineMatchActionRecord,
  replayOnlineMatchState,
} from './game/onlineReplay';
import {
  ChronicleSpecialIconSvg,
  FactionPortraitSvg,
  HudSvgIcons,
  ManaCrystalSvg,
  MiniPieceIconSvg,
  PowerIconSvg,
  TitleLockupSvg,
  VitalityPipSvg,
} from './components/TitleLockupSvg';
import {
  ActiveMoveAnim,
  ActivePowerAnim,
  BoardLayoutRect,
  PixelChessCanvas,
} from './components/PixelChessCanvas';
import { TitleSetupPanel } from './components/TitleSetupPanel';
import { TutorialModal } from './components/TutorialModal';
import { MoveHistoryModal } from './components/MoveHistoryModal';
import { OnlineArenaModal } from './components/OnlineArenaModal';
import { PromotionModal } from './components/PromotionModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { RankBadge } from './components/RankBadge';
import { MobilePlayerRankStrip } from './components/MobilePlayerRankStrip';
import { AdCornerSlot, AdSlotCreative, SponsorInfoModal } from './components/AdCornerSlot';
import { OfflineIndicator } from './components/PWAInstallButton';
import { useMediaQuery } from './hooks/useMediaQuery';

type ShellState = 'title' | 'playing' | 'paused' | 'gameover';

interface FrozenRunStats {
  outcomeLabel: string;
  subLabel: string;
  isVictory: boolean;
  totalMoves: number;
  whiteCaptures: number;
  blackCaptures: number;
  netAdvantage: number;
  levelClearedId: number | null;
  unlockedNextLevel: number | null;
}

interface UndoSnapshot {
  state: ChessState;
  clocks: ClockState;
}

export default function App() {
  const initialAutostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1';
  }, []);

  const [gameState, setGameState] = useState<ShellState>(
    initialAutostart ? 'playing' : 'title'
  );

  // Campaign Levels, Boards, & Switchable Piece Loadout State
  const [selectedLevelId, setSelectedLevelId] = useState<number>(1);
  const [highestUnlockedLevel, setHighestUnlockedLevel] = useState<number>(() =>
    loadHighestUnlockedLevel()
  );
  const [isPassAndPlay, setIsPassAndPlay] = useState<boolean>(false);
  const [customBackRank, setCustomBackRank] = useState<PieceType[]>(() => [
    ...getCampaignLevel(1).backRank,
  ]);
  const [boardThemeId, setBoardThemeId] = useState<BoardThemeId>('obsidian_sanctum');
  const [selectedTimeControlId, setSelectedTimeControlId] = useState<TimeControlId>(
    DEFAULT_TIME_CONTROL_ID
  );

  const activeLevel = useMemo(
    () => getCampaignLevel(selectedLevelId),
    [selectedLevelId]
  );
  const activeBoardTheme = useMemo(
    () => getBoardTheme(boardThemeId),
    [boardThemeId]
  );
  const effectiveDifficulty: DifficultyMode = isPassAndPlay
    ? 'pass_and_play'
    : activeLevel.difficulty;

  const [chessState, setChessState] = useState<ChessState>(() => {
    const lvl1 = getCampaignLevel(1);
    return createInitialState({
      backRank: lvl1.backRank,
      startingMana: lvl1.startingMana,
    });
  });
  const [stateSnapshots, setStateSnapshots] = useState<UndoSnapshot[]>([]);

  // Board Selection, Navigation, & Armed Arcane Power Targeting
  const [selectedSquare, setSelectedSquare] = useState<BoardCoord | null>(null);
  const [cursorSquare, setCursorSquare] = useState<BoardCoord>({ row: 6, col: 4 }); // e2
  const [hoveredSquare, setHoveredSquare] = useState<BoardCoord | null>(null);
  const [tacticalHint, setTacticalHint] = useState<TacticalHint | null>(null);
  const [flipped, setFlipped] = useState(false);

  const [armedPower, setArmedPower] = useState<PowerId | null>(null);
  const [swapSourceSquare, setSwapSourceSquare] = useState<BoardCoord | null>(null);
  const [powerNotice, setPowerNotice] = useState<string | null>(null);

  // Tutorial, Firebase Auth, Online Multiplayer, Leaderboard, & Sponsor Modal State
  const [showTutorial, setShowTutorial] = useState(false);
  const [showMoveHistory, setShowMoveHistory] = useState(false);
  const [showOnlineArena, setShowOnlineArena] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [inspectedSponsor, setInspectedSponsor] = useState<AdSlotCreative | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    color: PieceColor;
    moves: ChessMove[];
  } | null>(null);
  const [boardLayout, setBoardLayout] = useState<BoardLayoutRect | null>(null);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [playerProfile, setPlayerProfile] = useState<PlayerProfile | null>(null);
  const [activeOnlineMatch, setActiveOnlineMatch] = useState<OnlineMatchDoc | null>(null);
  const [onlineSessionNonce, setOnlineSessionNonce] = useState(0);
  const [onlineEloSummary, setOnlineEloSummary] = useState<EloSettlementSummary | null>(null);
  const [isSettlingOnlineElo, setIsSettlingOnlineElo] = useState(false);
  const [isResigningOnline, setIsResigningOnline] = useState(false);
  const [copiedRoomCode, setCopiedRoomCode] = useState(false);
  const [isQuickMatchQueue, setIsQuickMatchQueue] = useState(false);
  const [quickMatchAnySpeed, setQuickMatchAnySpeed] = useState(true);
  const [queueElapsedSec, setQueueElapsedSec] = useState(0);
  const [queueLivePoolCount, setQueueLivePoolCount] = useState(0);
  const [queueAlternateRoom, setQueueAlternateRoom] = useState<OnlineMatchDoc | null>(null);
  const [isClaimingAlternate, setIsClaimingAlternate] = useState(false);
  const [clocksMs, setClocksMs] = useState<ClockState>(() =>
    createInitialClocks(DEFAULT_TIME_CONTROL_ID)
  );

  const [isMuted, setIsMuted] = useState(false);
  const [ambientPreset, setAmbientPreset] = useState<AmbientPreset>('sanctum_hearth');
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [frozenStats, setFrozenStats] = useState<FrozenRunStats | null>(null);
  const [deepLinkRoomCode, setDeepLinkRoomCode] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const activeAnimRef = useRef<ActiveMoveAnim | null>(null);
  const activePowerAnimRef = useRef<ActivePowerAnim | null>(null);
  const botTimeoutRef = useRef<number | null>(null);
  const noticeTimeoutRef = useRef<number | null>(null);
  const gameOverTimeoutRef = useRef<number | null>(null);
  const moveListEndRef = useRef<HTMLDivElement | null>(null);

  const onlineMatchRef = useRef<OnlineMatchDoc | null>(null);
  const playerProfileRef = useRef<PlayerProfile | null>(null);
  const chessStateRef = useRef<ChessState>(chessState);
  const settledMatchRef = useRef<string | null>(null);
  const appliedOnlineSeqRef = useRef<number>(0);
  const onlineCommitChainRef = useRef<Promise<void>>(Promise.resolve());
  const pendingOnlineCommitsRef = useRef<number>(0);
  const finishedFallbackTimerRef = useRef<number | null>(null);
  const moveCatchupTimerRef = useRef<number | null>(null);

  const baseTurnClocksRef = useRef<ClockState>(createInitialClocks(DEFAULT_TIME_CONTROL_ID));
  const clocksRef = useRef<ClockState>(createInitialClocks(DEFAULT_TIME_CONTROL_ID));
  const turnStartedAtRef = useRef<number>(Date.now());
  const timeoutClaimedRef = useRef<boolean>(false);
  const timeoutRetryCountRef = useRef<number>(0);
  const timeoutRetryTimerRef = useRef<number | null>(null);
  const recoverOnlineMatchRef = useRef<
    ((roomCode: string, myColor: PieceColor, myUid: string) => Promise<void>) | null
  >(null);
  const lastOnlineClockAnchorKeyRef = useRef<string>('');
  const lastLowTickSecRef = useRef<number>(-1);
  const queuePoolRef = useRef<OnlineMatchDoc[]>([]);
  const claimingQueueMatchRef = useRef<boolean>(false);
  const queueElapsedSecRef = useRef<number>(0);
  const quickMatchAnySpeedRef = useRef<boolean>(true);
  const autoExpandedSpeedRef = useRef<boolean>(false);

  // Converts a server updatedAt timestamp into a local wall-clock turn anchor without letting
  // device clock skew falsely deduct minutes or trigger instant flag-fall that blocks moves.
  const computeSyncedTurnAnchorMs = useCallback(
    (updatedMs: number | undefined, isFreshTransition: boolean): number => {
      const now = Date.now();
      if (isFreshTransition || !updatedMs) return now;
      if (isServerClockCalibrated()) {
        const serverElapsed = Math.max(0, getEstimatedServerNowMs() - updatedMs);
        return now - serverElapsed;
      }
      const boundedElapsed = Math.max(0, Math.min(15_000, now - updatedMs));
      return now - boundedElapsed;
    },
    []
  );

  const setSyncedOnlineMatch = useCallback((next: OnlineMatchDoc | null) => {
    onlineMatchRef.current = next;
    setActiveOnlineMatch(next);
  }, []);

  const activeTimeControl = useMemo(
    () => getTimeControlPreset(activeOnlineMatch?.timeControlId ?? selectedTimeControlId),
    [activeOnlineMatch?.timeControlId, selectedTimeControlId]
  );
  const activeTimeControlRef = useRef(activeTimeControl);
  useEffect(() => {
    activeTimeControlRef.current = activeTimeControl;
  }, [activeTimeControl]);

  useEffect(() => {
    playerProfileRef.current = playerProfile;
  }, [playerProfile]);

  useEffect(() => {
    chessStateRef.current = chessState;
  }, [chessState]);

  const isOnlineMode = activeOnlineMatch !== null;
  const myOnlineColor: PieceColor | null = useMemo(() => {
    if (!activeOnlineMatch || !authUser) return null;
    if (activeOnlineMatch.whiteUid === authUser.uid) return 'w';
    if (activeOnlineMatch.blackUid === authUser.uid) return 'b';
    return null;
  }, [activeOnlineMatch, authUser]);

  const isWaitingForOpponent = Boolean(
    activeOnlineMatch && activeOnlineMatch.status === 'waiting'
  );
  const isMatchActivelyPlaying = gameState === 'playing' && !isWaitingForOpponent;
  const handleBoardLayoutChange = useCallback((next: BoardLayoutRect) => {
    setBoardLayout((prev) =>
      prev &&
      prev.x === next.x &&
      prev.y === next.y &&
      prev.size === next.size &&
      prev.frameInset === next.frameInset &&
      prev.viewportWidth === next.viewportWidth &&
      prev.viewportHeight === next.viewportHeight
        ? prev
        : next
    );
  }, []);
  const mobileTopAdRef = useRef<HTMLDivElement | null>(null);
  const mobileBottomBarRef = useRef<HTMLDivElement | null>(null);
  const [mobileReserves, setMobileReserves] = useState({ top: 120, bottom: 152 });
  const isDesktopMatchHud = useMediaQuery('(min-width: 1024px)');

  useEffect(() => {
    if (gameState === 'title') return;
    const measure = () => {
      if (window.innerWidth >= 1024) return;
      const topEl = mobileTopAdRef.current;
      const bottomEl = mobileBottomBarRef.current;
      // Add outer container padding (12px on <768, 16px on >=768) + breathing room around board frame
      const outerPad = window.innerWidth >= 768 ? 16 : 12;
      const nextTop = topEl
        ? Math.ceil(topEl.getBoundingClientRect().height) + outerPad + 8
        : 120;
      const nextBottom = bottomEl
        ? Math.ceil(bottomEl.getBoundingClientRect().height) + outerPad + 6
        : 152;
      setMobileReserves((prev) =>
        Math.abs(prev.top - nextTop) <= 1 && Math.abs(prev.bottom - nextBottom) <= 1
          ? prev
          : { top: nextTop, bottom: nextBottom }
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (mobileTopAdRef.current) ro.observe(mobileTopAdRef.current);
    if (mobileBottomBarRef.current) ro.observe(mobileBottomBarRef.current);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [gameState, isOnlineMode, activeTimeControl.clockMode]);

  const boardSideMetrics = useMemo(() => {
    if (!boardLayout) {
      return {
        showSideAds: false,
        spacerWidth: 0,
      };
    }
    const { size, frameInset, viewportWidth } = boardLayout;
    const hasSideDocks = viewportWidth >= 1024;
    const outerPad = viewportWidth >= 768 ? 16 : 12;
    const leftDockW = hasSideDocks ? (viewportWidth >= 1280 ? 260 : 248) : 0;
    const rightDockW = hasSideDocks ? (viewportWidth >= 1280 ? 268 : 256) : 0;
    const boardOuterW = size + frameInset * 2;
    const middleW = viewportWidth - outerPad * 2 - leftDockW - rightDockW;
    const gutterWidth = Math.floor((middleW - boardOuterW) / 2);
    const showSideAds = hasSideDocks ? gutterWidth >= 88 : gutterWidth >= 132;
    return {
      showSideAds,
      spacerWidth: boardOuterW,
    };
  }, [boardLayout]);
  const isLocalClockPaused =
    !isOnlineMode &&
    (gameState !== 'playing' ||
      showTutorial ||
      showMoveHistory ||
      showOnlineArena ||
      showLeaderboard ||
      inspectedSponsor !== null);
  const isClockActivelyTicking =
    activeTimeControl.clockMode !== 'none' &&
    chessState.outcome === 'ongoing' &&
    (isOnlineMode
      ? !isWaitingForOpponent &&
        activeOnlineMatch?.status === 'active' &&
        (gameState === 'playing' || gameState === 'paused')
      : !isLocalClockPaused);
  const canControlActiveTurn = useMemo(() => {
    if (isOnlineMode) {
      return (
        !isWaitingForOpponent &&
        activeOnlineMatch?.status === 'active' &&
        myOnlineColor !== null &&
        chessState.turn === myOnlineColor
      );
    }
    if (effectiveDifficulty === 'pass_and_play') return true;
    return chessState.turn === 'w';
  }, [
    isOnlineMode,
    isWaitingForOpponent,
    activeOnlineMatch?.status,
    myOnlineColor,
    chessState.turn,
    effectiveDifficulty,
  ]);

  // Sync document.body.dataset.state with gameState
  useEffect(() => {
    document.body.dataset.state = gameState;
  }, [gameState]);

  // Auto-scroll move chronicle
  useEffect(() => {
    if (chessState.history.length > 0) {
      moveListEndRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [chessState.history.length]);

  // Firebase Auth listener + one-time public PlayerProfile sync (no idle Watch stream)
  useEffect(() => {
    let cancelled = false;
    let currentSignedInUser: User | null = null;
    let cloudProfileSynced = false;

    const syncUserProfile = async (user: User, forceCheck = false) => {
      await waitForVisibleDocument();
      if (cancelled) return;
      const reachable = await checkFirestoreReachable(forceCheck);
      if (cancelled) return;
      if (!reachable) {
        cloudProfileSynced = false;
        setPlayerProfile((prev) =>
          prev?.uid === user.uid
            ? prev
            : buildLocalFallbackProfile(user, loadHighestUnlockedLevel())
        );
        setAuthLoading(false);
        return;
      }
      await waitForVisibleDocument();
      if (cancelled) return;
      try {
        const ensured = await ensurePlayerProfile(user, loadHighestUnlockedLevel());
        if (cancelled) return;
        cloudProfileSynced = true;
        setPlayerProfile(ensured);
        if (ensured.highestCampaignLevel > loadHighestUnlockedLevel()) {
          const synced = saveHighestUnlockedLevel(ensured.highestCampaignLevel);
          setHighestUnlockedLevel(synced);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
        const isOffline =
          msg.includes('client is offline') ||
          msg.includes('unavailable') ||
          msg.includes('network');
        if (isOffline) {
          cloudProfileSynced = false;
          if (!cancelled) {
            setPlayerProfile((prev) =>
              prev?.uid === user.uid
                ? prev
                : buildLocalFallbackProfile(user, loadHighestUnlockedLevel())
            );
          }
        } else {
          console.error('Failed to sync player profile:', err);
        }
      } finally {
        if (!cancelled) setAuthLoading(false);
      }
    };

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      currentSignedInUser = user;
      cloudProfileSynced = false;
      setAuthUser(user);
      if (!user) {
        setPlayerProfile(null);
        setAuthLoading(false);
        return;
      }
      void syncUserProfile(user);
    });

    const handleOnlineReconnect = () => {
      if (currentSignedInUser && !cloudProfileSynced) {
        void syncUserProfile(currentSignedInUser, true);
      }
    };
    window.addEventListener('online', handleOnlineReconnect);

    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnlineReconnect);
      unsubAuth();
    };
  }, []);

  // Refresh signed-in player's ELO/stats via one-time read when opening Online Arena or Leaderboard
  const authUserUid = authUser?.uid ?? null;
  useEffect(() => {
    if (!authUserUid || (!showOnlineArena && !showLeaderboard)) return;
    let active = true;
    void fetchPlayerProfile(authUserUid)
      .then((fresh) => {
        if (!active) return;
        if (fresh) {
          setPlayerProfile(fresh);
        } else if (auth.currentUser && auth.currentUser.uid === authUserUid) {
          void ensurePlayerProfile(auth.currentUser, loadHighestUnlockedLevel())
            .then((created) => {
              if (active) setPlayerProfile(created);
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [authUserUid, showOnlineArena, showLeaderboard]);

  const showTemporaryNotice = useCallback((msg: string) => {
    setPowerNotice(msg);
    if (noticeTimeoutRef.current !== null) {
      window.clearTimeout(noticeTimeoutRef.current);
    }
    noticeTimeoutRef.current = window.setTimeout(() => {
      setPowerNotice(null);
    }, 2400);
  }, []);

  const legalMovesForSelected = useMemo(() => {
    if (!selectedSquare || gameState !== 'playing' || armedPower || !canControlActiveTurn) {
      return [];
    }
    return getLegalMovesForSquare(chessState, selectedSquare);
  }, [chessState, selectedSquare, gameState, armedPower, canControlActiveTurn]);

  const powerTargetSquares = useMemo(() => {
    if (!armedPower || gameState !== 'playing' || !canControlActiveTurn) return [];
    return getPowerTargetSquares(chessState, armedPower);
  }, [armedPower, chessState, gameState, canControlActiveTurn]);

  const swapPartnerSquares = useMemo(() => {
    if (
      armedPower !== 'shadow_swap' ||
      !swapSourceSquare ||
      gameState !== 'playing' ||
      !canControlActiveTurn
    ) {
      return [];
    }
    return getSwapPartnerSquares(chessState, swapSourceSquare);
  }, [armedPower, swapSourceSquare, chessState, gameState, canControlActiveTurn]);

  const revivablePreviewPiece = useMemo(() => {
    if (armedPower !== 'soul_revive') return null;
    return getRevivablePiece(chessState, chessState.turn);
  }, [armedPower, chessState]);

  const materialBalance = useMemo(() => getMaterialBalance(chessState), [chessState]);

  // Clear timers on unmount
  useEffect(() => {
    return () => {
      if (botTimeoutRef.current !== null) window.clearTimeout(botTimeoutRef.current);
      if (noticeTimeoutRef.current !== null) window.clearTimeout(noticeTimeoutRef.current);
      if (timeoutRetryTimerRef.current !== null) window.clearTimeout(timeoutRetryTimerRef.current);
      if (gameOverTimeoutRef.current !== null) window.clearTimeout(gameOverTimeoutRef.current);
      if (finishedFallbackTimerRef.current !== null) {
        window.clearTimeout(finishedFallbackTimerRef.current);
      }
      if (moveCatchupTimerRef.current !== null) {
        window.clearTimeout(moveCatchupTimerRef.current);
      }
      soundEngine.stopAmbient();
    };
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    setAuthLoading(true);
    try {
      const signedInUser = await signInWithGoogle();
      if (signedInUser) {
        soundEngine.playLevelStart();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        showTemporaryNotice('Google sign-in could not be completed. Please try again.');
      }
      setAuthLoading(false);
    }
  }, [showTemporaryNotice]);

  const cancelOwnWaitingRoomIfAny = useCallback(() => {
    const currentMatch = onlineMatchRef.current;
    const uid = auth.currentUser?.uid;
    if (currentMatch && currentMatch.status === 'waiting' && uid && currentMatch.whiteUid === uid) {
      void cancelWaitingOnlineMatch(currentMatch.roomCode).catch(() => {});
    }
  }, []);

  const handleGoogleSignOut = useCallback(async () => {
    try {
      cancelOwnWaitingRoomIfAny();
      await signOutAccount();
      pendingOnlineCommitsRef.current = 0;
      onlineCommitChainRef.current = Promise.resolve();
      setSyncedOnlineMatch(null);
      setShowOnlineArena(false);
      soundEngine.playSelect();
    } catch (err) {
      console.error('Sign out error:', err);
    }
  }, [cancelOwnWaitingRoomIfAny, setSyncedOnlineMatch]);

  const settleOnlineGameOver = useCallback(
    async (match: OnlineMatchDoc, next: ChessState) => {
      if (settledMatchRef.current === match.roomCode) return;
      settledMatchRef.current = match.roomCode;

      const bal = getMaterialBalance(next);
      const myUid = auth.currentUser?.uid ?? '';
      const didIWin = match.winnerUid === myUid;
      const isDraw = match.winnerUid === 'draw';

      let outcomeLabel = 'Sanctum Draw';
      let subLabel = match.isRanked
        ? 'The ranked online duel ends in equilibrium.'
        : 'The online duel ends in equilibrium.';
      if (match.outcome === 'timeout_w' || match.outcome === 'timeout_b') {
        const flaggedName =
          match.outcome === 'timeout_w' ? match.whiteName : match.blackName;
        outcomeLabel = didIWin ? 'Victory on Time!' : 'Defeat on Time';
        subLabel = `${flaggedName} ran out of time (${getTimeControlPreset(match.timeControlId).categoryLabel} ${getTimeControlPreset(match.timeControlId).shortLabel}).`;
      } else if (match.outcome === 'resign_w' || match.outcome === 'resign_b') {
        const resignedName =
          match.outcome === 'resign_w' ? match.whiteName : match.blackName;
        outcomeLabel = didIWin ? 'Victory by Forfeit' : 'Match Resigned';
        subLabel = `${resignedName} resigned the online duel.`;
      } else if (didIWin) {
        outcomeLabel = 'Online Victory!';
        subLabel = `You defeated ${
          match.whiteUid === myUid ? match.blackName : match.whiteName
        } by Checkmate!`;
      } else if (!isDraw) {
        outcomeLabel = 'Online Defeat';
        subLabel = `${
          match.whiteUid === myUid ? match.blackName : match.whiteName
        } claimed victory by Checkmate.`;
      }

      setPendingPromotion(null);
      setArmedPower(null);
      setSwapSourceSquare(null);
      setSelectedSquare(null);
      soundEngine.playOutcome(didIWin);
      triggerHaptic(didIWin ? 'victory' : 'defeat', soundEngine.getMuted());
      setFrozenStats({
        outcomeLabel,
        subLabel,
        isVictory: didIWin,
        totalMoves: next.history.length,
        whiteCaptures: next.capturedByWhite.length,
        blackCaptures: next.capturedByBlack.length,
        netAdvantage: bal.netWhiteAdvantage,
        levelClearedId: null,
        unlockedNextLevel: null,
      });

      // Open the Game Over modal promptly without freezing behind network ELO settlement
      if (gameOverTimeoutRef.current !== null) {
        window.clearTimeout(gameOverTimeoutRef.current);
      }
      gameOverTimeoutRef.current = window.setTimeout(() => {
        gameOverTimeoutRef.current = null;
        document.body.dataset.state = 'gameover';
        setGameState('gameover');
      }, 360);

      const prof = playerProfileRef.current;
      if (prof && match.isRanked) {
        setIsSettlingOnlineElo(true);
        try {
          // Wait for any in-flight local move/power commit to mark matches/{roomCode}.status = 'finished'
          await onlineCommitChainRef.current.catch(() => {});
          const summary = await settleOnlineMatchElo(match, prof).catch(async () => {
            await new Promise((resolve) => setTimeout(resolve, 650));
            const freshMatch = await fetchOnlineMatch(match.roomCode);
            const targetMatch =
              freshMatch && freshMatch.status === 'finished' ? freshMatch : match;
            return await settleOnlineMatchElo(targetMatch, prof);
          });
          if (settledMatchRef.current !== match.roomCode) return;
          if (summary) {
            setOnlineEloSummary(summary);
            if (summary.updatedProfile) {
              setPlayerProfile((prev) =>
                prev && prev.uid === prof.uid
                  ? { ...prev, ...summary.updatedProfile }
                  : prev
              );
            }
          }
        } catch (err) {
          console.error('ELO settlement error:', err);
        } finally {
          if (settledMatchRef.current === match.roomCode) {
            setIsSettlingOnlineElo(false);
          }
        }
      }
    },
    []
  );

  const finalizeOutcomeCheck = useCallback(
    (next: ChessState) => {
      if (next.outcome === 'ongoing') {
        if (next.inCheck) {
          soundEngine.playCheck();
          triggerHaptic('check', soundEngine.getMuted());
        }
        return;
      }

      if (onlineMatchRef.current) {
        const finishedMatch: OnlineMatchDoc = {
          ...onlineMatchRef.current,
          status: 'finished',
          lobbyState: 'finished',
          outcome: next.outcome,
          winnerUid:
            next.outcome === 'checkmate_w'
              ? onlineMatchRef.current.whiteUid
              : next.outcome === 'checkmate_b'
              ? onlineMatchRef.current.blackUid
              : 'draw',
        };
        void settleOnlineGameOver(finishedMatch, next);
        return;
      }

      const bal = getMaterialBalance(next);
      let outcomeLabel = 'Sanctum Draw';
      let subLabel = 'The battle concludes in equilibrium.';
      let isVictory = false;
      let unlockedNextLevel: number | null = null;

      if (next.outcome === 'checkmate_w') {
        const isFinalLevel = !isPassAndPlay && activeLevel.id === TOTAL_CAMPAIGN_LEVELS;
        outcomeLabel = isPassAndPlay
          ? 'Solaris Triumph'
          : isFinalLevel
          ? 'Campaign Conquered'
          : `Level ${activeLevel.id} Cleared`;
        subLabel = isPassAndPlay
          ? 'King Aurelius IV claims the Obsidian Crown by Checkmate!'
          : isFinalLevel
          ? `All ${TOTAL_CAMPAIGN_LEVELS} Realms conquered! ${activeLevel.bossName} falls by Checkmate!`
          : `${activeLevel.bossName} falls by Checkmate!`;
        isVictory = true;
        if (!isPassAndPlay && activeLevel.id < CAMPAIGN_LEVELS.length) {
          const nextId = activeLevel.id + 1;
          const updated = saveHighestUnlockedLevel(nextId);
          setHighestUnlockedLevel(updated);
          unlockedNextLevel = nextId;
          if (auth.currentUser) {
            void syncCampaignLevelToProfile(
              auth.currentUser.uid,
              updated,
              playerProfileRef.current
            ).catch(() => {});
            setPlayerProfile((prev) =>
              prev && updated > prev.highestCampaignLevel
                ? { ...prev, highestCampaignLevel: updated }
                : prev
            );
          }
        }
      } else if (next.outcome === 'checkmate_b') {
        outcomeLabel = 'Umbralis Dominion';
        subLabel = `${activeLevel.bossName} conquers the Sanctum by Checkmate.`;
        isVictory = false;
      } else if (next.outcome === 'stalemate') {
        outcomeLabel = 'Arcane Stalemate';
        subLabel = 'No legal maneuvers remain for the active sovereign.';
      }

      soundEngine.playOutcome(isVictory);
      triggerHaptic(isVictory ? 'victory' : 'defeat', soundEngine.getMuted());
      setFrozenStats({
        outcomeLabel,
        subLabel,
        isVictory,
        totalMoves: next.history.length,
        whiteCaptures: next.capturedByWhite.length,
        blackCaptures: next.capturedByBlack.length,
        netAdvantage: bal.netWhiteAdvantage,
        levelClearedId: isVictory && !isPassAndPlay ? activeLevel.id : null,
        unlockedNextLevel,
      });
      if (gameOverTimeoutRef.current !== null) {
        window.clearTimeout(gameOverTimeoutRef.current);
      }
      gameOverTimeoutRef.current = window.setTimeout(() => {
        gameOverTimeoutRef.current = null;
        document.body.dataset.state = 'gameover';
        setGameState('gameover');
      }, 420);
    },
    [activeLevel, isPassAndPlay, settleOnlineGameOver]
  );

  const startOrResetGame = useCallback(
    (overrideOpts?: {
      levelId?: number;
      boardId?: BoardThemeId;
      backRank?: PieceType[];
      local2P?: boolean;
    }) => {
      if (botTimeoutRef.current !== null) {
        window.clearTimeout(botTimeoutRef.current);
        botTimeoutRef.current = null;
      }
      if (timeoutRetryTimerRef.current !== null) {
        window.clearTimeout(timeoutRetryTimerRef.current);
        timeoutRetryTimerRef.current = null;
      }
      if (gameOverTimeoutRef.current !== null) {
        window.clearTimeout(gameOverTimeoutRef.current);
        gameOverTimeoutRef.current = null;
      }
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      activeAnimRef.current = null;
      activePowerAnimRef.current = null;

      const targetLevelId = overrideOpts?.levelId ?? selectedLevelId;
      const lvl = getCampaignLevel(targetLevelId);
      const targetBackRank =
        overrideOpts?.backRank ??
        (overrideOpts?.levelId ? [...lvl.backRank] : customBackRank);
      const targetBoard =
        overrideOpts?.boardId ?? (overrideOpts?.levelId ? lvl.boardTheme : boardThemeId);
      const target2P = overrideOpts?.local2P ?? isPassAndPlay;

      cancelOwnWaitingRoomIfAny();
      setSelectedLevelId(lvl.id);
      setBoardThemeId(targetBoard);
      setCustomBackRank([...targetBackRank]);
      setIsPassAndPlay(target2P);
      setSyncedOnlineMatch(null);
      setOnlineEloSummary(null);
      setIsSettlingOnlineElo(false);
      setIsResigningOnline(false);
      setIsClaimingAlternate(false);
      setCopiedRoomCode(false);
      setPendingPromotion(null);
      setIsQuickMatchQueue(false);
      setQueueElapsedSec(0);
      setQueueLivePoolCount(0);
      setQueueAlternateRoom(null);
      claimingQueueMatchRef.current = false;
      settledMatchRef.current = null;
      appliedOnlineSeqRef.current = 0;
      pendingOnlineCommitsRef.current = 0;
      onlineCommitChainRef.current = Promise.resolve();
      if (finishedFallbackTimerRef.current !== null) {
        window.clearTimeout(finishedFallbackTimerRef.current);
        finishedFallbackTimerRef.current = null;
      }
      if (moveCatchupTimerRef.current !== null) {
        window.clearTimeout(moveCatchupTimerRef.current);
        moveCatchupTimerRef.current = null;
      }
      lastOnlineClockAnchorKeyRef.current = '';

      const fresh = createInitialState({
        backRank: targetBackRank,
        startingMana: lvl.startingMana,
      });

      const freshClocks = createInitialClocks(selectedTimeControlId);
      baseTurnClocksRef.current = freshClocks;
      clocksRef.current = freshClocks;
      turnStartedAtRef.current = Date.now();
      timeoutClaimedRef.current = false;
      timeoutRetryCountRef.current = 0;
      lastLowTickSecRef.current = -1;
      setClocksMs(freshClocks);

      chessStateRef.current = fresh;
      setChessState(fresh);
      setStateSnapshots([]);
      setSelectedSquare(null);
      setArmedPower(null);
      setSwapSourceSquare(null);
      setFlipped(false);
      setCursorSquare({ row: 6, col: 4 });
      setTacticalHint(null);
      setPowerNotice(null);
      setIsAiThinking(false);
      setFrozenStats(null);
      setShowTutorial(false);
      setShowOnlineArena(false);
      setShowLeaderboard(false);
      setInspectedSponsor(null);
      document.body.dataset.state = 'playing';
      setGameState('playing');
      soundEngine.startAmbient();
      soundEngine.playLevelStart();
    },
    [
      cancelOwnWaitingRoomIfAny,
      selectedLevelId,
      customBackRank,
      boardThemeId,
      isPassAndPlay,
      selectedTimeControlId,
      setSyncedOnlineMatch,
    ]
  );

  const handleReturnToTitle = useCallback(
    (opts?: { openOnlineArena?: boolean; openLeaderboard?: boolean }) => {
      if (botTimeoutRef.current !== null) {
        window.clearTimeout(botTimeoutRef.current);
        botTimeoutRef.current = null;
      }
      if (timeoutRetryTimerRef.current !== null) {
        window.clearTimeout(timeoutRetryTimerRef.current);
        timeoutRetryTimerRef.current = null;
      }
      if (gameOverTimeoutRef.current !== null) {
        window.clearTimeout(gameOverTimeoutRef.current);
        gameOverTimeoutRef.current = null;
      }
      activeAnimRef.current = null;
      activePowerAnimRef.current = null;
      lastOnlineClockAnchorKeyRef.current = '';
      timeoutClaimedRef.current = false;
      timeoutRetryCountRef.current = 0;
      lastLowTickSecRef.current = -1;

      const freshClocks = createInitialClocks(selectedTimeControlId);
      baseTurnClocksRef.current = freshClocks;
      clocksRef.current = freshClocks;
      turnStartedAtRef.current = Date.now();
      setClocksMs(freshClocks);

      setIsAiThinking(false);
      setIsQuickMatchQueue(false);
      setQueueElapsedSec(0);
      setQueueLivePoolCount(0);
      setQueueAlternateRoom(null);
      setIsClaimingAlternate(false);
      setIsResigningOnline(false);
      setIsSettlingOnlineElo(false);
      setOnlineEloSummary(null);
      setCopiedRoomCode(false);
      setPendingPromotion(null);
      claimingQueueMatchRef.current = false;
      setFlipped(false);
      setSelectedSquare(null);
      setArmedPower(null);
      setSwapSourceSquare(null);
      setTacticalHint(null);
      setInspectedSponsor(null);
      cancelOwnWaitingRoomIfAny();
      settledMatchRef.current = null;
      appliedOnlineSeqRef.current = 0;
      pendingOnlineCommitsRef.current = 0;
      onlineCommitChainRef.current = Promise.resolve();
      if (finishedFallbackTimerRef.current !== null) {
        window.clearTimeout(finishedFallbackTimerRef.current);
        finishedFallbackTimerRef.current = null;
      }
      if (moveCatchupTimerRef.current !== null) {
        window.clearTimeout(moveCatchupTimerRef.current);
        moveCatchupTimerRef.current = null;
      }
      setSyncedOnlineMatch(null);
      soundEngine.stopAmbient();
      document.body.dataset.state = 'title';
      setGameState('title');
      if (opts?.openOnlineArena) setShowOnlineArena(true);
      if (opts?.openLeaderboard) setShowLeaderboard(true);
    },
    [cancelOwnWaitingRoomIfAny, selectedTimeControlId, setSyncedOnlineMatch]
  );

  const claimOnlineTimeoutWithRetry = useCallback(
    (liveMatch: OnlineMatchDoc, flaggedColor: PieceColor) => {
      if (timeoutRetryTimerRef.current !== null) {
        window.clearTimeout(timeoutRetryTimerRef.current);
        timeoutRetryTimerRef.current = null;
      }
      void claimOnlineMatchTimeout(liveMatch, flaggedColor).then((status) => {
        if (status === 'retry') {
          timeoutRetryCountRef.current += 1;
          if (timeoutRetryCountRef.current <= 5) {
            const backoffMs = 550 * timeoutRetryCountRef.current + Math.floor(Math.random() * 400);
            timeoutRetryTimerRef.current = window.setTimeout(() => {
              timeoutRetryTimerRef.current = null;
              const latest = onlineMatchRef.current;
              if (
                latest &&
                latest.roomCode === liveMatch.roomCode &&
                latest.status === 'active' &&
                latest.moveCount === liveMatch.moveCount &&
                latest.turn === flaggedColor
              ) {
                timeoutClaimedRef.current = false;
              }
            }, backoffMs);
          } else {
            // Exhausted retries: resync authoritative clocks & move state from Firestore
            const uid = auth.currentUser?.uid;
            if (uid && recoverOnlineMatchRef.current) {
              const color: PieceColor = liveMatch.whiteUid === uid ? 'w' : 'b';
              void recoverOnlineMatchRef.current(liveMatch.roomCode, color, uid);
            }
          }
        } else {
          timeoutRetryCountRef.current = 0;
        }
      });
    },
    []
  );

  const handleLocalFlagFall = useCallback(
    (flaggedColor: PieceColor) => {
      if (botTimeoutRef.current !== null) {
        window.clearTimeout(botTimeoutRef.current);
        botTimeoutRef.current = null;
      }
      if (timeoutRetryTimerRef.current !== null) {
        window.clearTimeout(timeoutRetryTimerRef.current);
        timeoutRetryTimerRef.current = null;
      }
      activeAnimRef.current = null;
      activePowerAnimRef.current = null;
      setIsAiThinking(false);
      setSelectedSquare(null);
      setArmedPower(null);
      setSwapSourceSquare(null);
      setTacticalHint(null);
      const cur = chessStateRef.current;
      const bal = getMaterialBalance(cur);
      const tc = activeTimeControlRef.current;
      const didWhiteWin = flaggedColor === 'b';
      let outcomeLabel = didWhiteWin ? 'Victory on Time!' : 'Defeat on Time';
      let subLabel = didWhiteWin
        ? `${isPassAndPlay ? 'Umbralis (Black)' : activeLevel.bossName} ran out of time (${tc.categoryLabel} ${tc.shortLabel}).`
        : `Order of Solaris ran out of time (${tc.categoryLabel} ${tc.shortLabel}).`;
      let unlockedNextLevel: number | null = null;

      if (didWhiteWin && !isPassAndPlay) {
        const isFinalLevel = activeLevel.id === TOTAL_CAMPAIGN_LEVELS;
        outcomeLabel = isFinalLevel
          ? 'Campaign Conquered'
          : `Level ${activeLevel.id} Cleared`;
        if (activeLevel.id < CAMPAIGN_LEVELS.length) {
          const nextId = activeLevel.id + 1;
          const updated = saveHighestUnlockedLevel(nextId);
          setHighestUnlockedLevel(updated);
          unlockedNextLevel = nextId;
          if (auth.currentUser) {
            void syncCampaignLevelToProfile(
              auth.currentUser.uid,
              updated,
              playerProfileRef.current
            );
            setPlayerProfile((prev) =>
              prev && updated > prev.highestCampaignLevel
                ? { ...prev, highestCampaignLevel: updated }
                : prev
            );
          }
        }
      }

      soundEngine.playOutcome(didWhiteWin);
      setFrozenStats({
        outcomeLabel,
        subLabel,
        isVictory: didWhiteWin,
        totalMoves: cur.history.length,
        whiteCaptures: cur.capturedByWhite.length,
        blackCaptures: cur.capturedByBlack.length,
        netAdvantage: bal.netWhiteAdvantage,
        levelClearedId: didWhiteWin && !isPassAndPlay ? activeLevel.id : null,
        unlockedNextLevel,
      });
      document.body.dataset.state = 'gameover';
      setGameState('gameover');
    },
    [activeLevel, isPassAndPlay]
  );

  // Live 100ms Bullet / Blitz / Rapid / Daily chess clock ticker
  useEffect(() => {
    if (!isClockActivelyTicking) {
      return;
    }

    const tick = () => {
      const liveState = chessStateRef.current;
      if (liveState.outcome !== 'ongoing') return;
      // Do not tick or flag while a committed move/power animation is in flight
      if (activeAnimRef.current !== null || activePowerAnimRef.current !== null) return;

      const activeTurn = liveState.turn;
      const elapsed = Math.max(0, Date.now() - turnStartedAtRef.current);
      const { clocks: nextDisplay, remainingMs: remaining } = computeLiveClockSnapshot(
        baseTurnClocksRef.current,
        activeTurn,
        elapsed
      );
      clocksRef.current = nextDisplay;
      setClocksMs(nextDisplay);

      // Subtle low-time audio tick during final 10 seconds (aligned with <10S visual flash)
      if (remaining > 0 && remaining < 10_000) {
        const secBucket = Math.ceil(remaining / 1000);
        if (secBucket !== lastLowTickSecRef.current) {
          lastLowTickSecRef.current = secBucket;
          soundEngine.playClockTick();
        }
      }

      if (remaining <= 0 && !timeoutClaimedRef.current) {
        timeoutClaimedRef.current = true;
        const liveMatch = onlineMatchRef.current;
        if (liveMatch && liveMatch.status === 'active') {
          claimOnlineTimeoutWithRetry(liveMatch, activeTurn);
        } else if (!liveMatch) {
          handleLocalFlagFall(activeTurn);
        }
      }
    };

    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [
    isClockActivelyTicking,
    chessState.turn,
    claimOnlineTimeoutWithRetry,
    handleLocalFlagFall,
  ]);

  // Freeze/resume local clock accurately when pausing or opening Tutorial/Arena/Leaderboard modals
  const prevLocalPausedRef = useRef<boolean>(isLocalClockPaused);
  useEffect(() => {
    const wasPaused = prevLocalPausedRef.current;
    prevLocalPausedRef.current = isLocalClockPaused;
    if (onlineMatchRef.current || activeTimeControl.clockMode === 'none') return;

    if (!wasPaused && isLocalClockPaused) {
      // Freeze exact wall-clock elapsed ms unless an animation already committed the turn clock
      if (
        chessStateRef.current.outcome === 'ongoing' &&
        activeAnimRef.current === null &&
        activePowerAnimRef.current === null
      ) {
        const elapsed = Math.max(0, Date.now() - turnStartedAtRef.current);
        const { clocks: frozenClocks } = computeLiveClockSnapshot(
          baseTurnClocksRef.current,
          chessStateRef.current.turn,
          elapsed
        );
        baseTurnClocksRef.current = frozenClocks;
        clocksRef.current = frozenClocks;
        setClocksMs(frozenClocks);
      }
    } else if (wasPaused && !isLocalClockPaused) {
      turnStartedAtRef.current = Date.now();
    }
  }, [isLocalClockPaused, activeTimeControl.clockMode]);

  useEffect(() => {
    queueElapsedSecRef.current = queueElapsedSec;
  }, [queueElapsedSec]);

  useEffect(() => {
    quickMatchAnySpeedRef.current = quickMatchAnySpeed;
  }, [quickMatchAnySpeed]);

  // Live elapsed timer while searching for a random online opponent
  useEffect(() => {
    if (!(gameState === 'playing' && isWaitingForOpponent && isQuickMatchQueue)) {
      setQueueElapsedSec(0);
      setQueueLivePoolCount(0);
      setQueueAlternateRoom(null);
      claimingQueueMatchRef.current = false;
      autoExpandedSpeedRef.current = false;
      queuePoolRef.current = [];
      return;
    }
    const id = window.setInterval(() => {
      setQueueElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [gameState, isWaitingForOpponent, isQuickMatchQueue]);

  // Keep hosted waiting room alive with a scalable 45s + jitter heartbeat (pauses while tab hidden)
  const waitingHostedRoomCode =
    isWaitingForOpponent &&
    activeOnlineMatch &&
    authUserUid &&
    activeOnlineMatch.whiteUid === authUserUid
      ? activeOnlineMatch.roomCode
      : null;

  useEffect(() => {
    if (!waitingHostedRoomCode) return;
    let lastBeatWallMs = Date.now();
    let timerId: number | null = null;
    let cancelled = false;

    const sendBeat = () => {
      if (cancelled || document.hidden) return;
      if (onlineMatchRef.current?.status === 'waiting') {
        lastBeatWallMs = Date.now();
        void refreshWaitingMatchHeartbeat(waitingHostedRoomCode);
      }
    };

    const scheduleNextBeat = () => {
      if (cancelled) return;
      const delayMs = 45_000 + Math.floor(Math.random() * 8_000);
      timerId = window.setTimeout(() => {
        sendBeat();
        scheduleNextBeat();
      }, delayMs);
    };

    scheduleNextBeat();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastBeatWallMs >= 25_000) {
        sendBeat();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [waitingHostedRoomCode]);

  const handleEnterOnlineMatch = useCallback(
    (
      match: OnlineMatchDoc,
      opts?: { isQuickMatch?: boolean; allowAnySpeed?: boolean }
    ) => {
      if (botTimeoutRef.current !== null) {
        window.clearTimeout(botTimeoutRef.current);
        botTimeoutRef.current = null;
      }
      if (timeoutRetryTimerRef.current !== null) {
        window.clearTimeout(timeoutRetryTimerRef.current);
        timeoutRetryTimerRef.current = null;
      }
      if (gameOverTimeoutRef.current !== null) {
        window.clearTimeout(gameOverTimeoutRef.current);
        gameOverTimeoutRef.current = null;
      }
      activeAnimRef.current = null;
      activePowerAnimRef.current = null;
      settledMatchRef.current = null;
      appliedOnlineSeqRef.current = 0;
      pendingOnlineCommitsRef.current = 0;
      onlineCommitChainRef.current = Promise.resolve();
      if (finishedFallbackTimerRef.current !== null) {
        window.clearTimeout(finishedFallbackTimerRef.current);
        finishedFallbackTimerRef.current = null;
      }
      if (moveCatchupTimerRef.current !== null) {
        window.clearTimeout(moveCatchupTimerRef.current);
        moveCatchupTimerRef.current = null;
      }

      const matchPreset = getTimeControlPreset(match.timeControlId);
      const syncedClocks: ClockState = {
        w: match.whiteClockMs ?? matchPreset.initialMs,
        b: match.blackClockMs ?? matchPreset.initialMs,
      };
      baseTurnClocksRef.current = syncedClocks;
      const now = Date.now();
      const updatedMs = match.updatedAt?.toMillis?.();
      const anchorMs = computeSyncedTurnAnchorMs(
        updatedMs,
        match.status !== 'active' || match.moveCount === 0
      );
      turnStartedAtRef.current = anchorMs;
      lastOnlineClockAnchorKeyRef.current = `${match.roomCode}:${match.status}:${match.moveCount}:${match.turn}`;
      timeoutClaimedRef.current = false;
      timeoutRetryCountRef.current = 0;
      lastLowTickSecRef.current = -1;

      const initialDisplay =
        matchPreset.clockMode !== 'none' && match.status === 'active'
          ? computeLiveClockSnapshot(syncedClocks, match.turn, Math.max(0, now - anchorMs)).clocks
          : syncedClocks;
      clocksRef.current = initialDisplay;
      setClocksMs(initialDisplay);

      setBoardThemeId(match.boardTheme);
      setCustomBackRank([...match.backRank]);
      setSyncedOnlineMatch(match);
      setOnlineSessionNonce((n) => n + 1);
      setIsQuickMatchQueue(Boolean(opts?.isQuickMatch && match.status === 'waiting'));
      if (typeof opts?.allowAnySpeed === 'boolean') {
        setQuickMatchAnySpeed(opts.allowAnySpeed);
      }
      setQueueElapsedSec(0);
      setQueueLivePoolCount(0);
      setQueueAlternateRoom(null);
      setIsClaimingAlternate(false);
      setIsResigningOnline(false);
      setIsSettlingOnlineElo(false);
      setCopiedRoomCode(false);
      setPendingPromotion(null);
      claimingQueueMatchRef.current = false;
      setOnlineEloSummary(null);
      setFrozenStats(null);
      setSelectedSquare(null);
      setArmedPower(null);
      setSwapSourceSquare(null);
      setTacticalHint(null);
      setPowerNotice(null);
      setStateSnapshots([]);
      setIsAiThinking(false);
      setShowOnlineArena(false);
      setShowTutorial(false);
      setShowLeaderboard(false);
      setInspectedSponsor(null);

      const fresh = createInitialState({
        backRank: match.backRank,
        startingMana: match.startingMana,
      });
      chessStateRef.current = fresh;
      setChessState(fresh);

      const uid = auth.currentUser?.uid;
      const isBlack = uid !== undefined && match.blackUid === uid;
      setFlipped(isBlack);
      setCursorSquare(isBlack ? { row: 1, col: 4 } : { row: 6, col: 4 });

      document.body.dataset.state = 'playing';
      setGameState('playing');
      soundEngine.startAmbient();
      soundEngine.playLevelStart();
    },
    [computeSyncedTurnAnchorMs, setSyncedOnlineMatch]
  );

  const handleCopyRoomCode = useCallback(() => {
    if (!activeOnlineMatch) return;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(activeOnlineMatch.roomCode);
    }
    setCopiedRoomCode(true);
    soundEngine.playSelect();
    triggerHaptic('select', soundEngine.getMuted());
    showTemporaryNotice(`Room code ${activeOnlineMatch.roomCode} copied!`);
    window.setTimeout(() => setCopiedRoomCode(false), 1800);
  }, [activeOnlineMatch, showTemporaryNotice]);

  const handleShareRoomInvite = useCallback(async () => {
    if (!activeOnlineMatch) return;
    soundEngine.playSelect();
    triggerHaptic('select', soundEngine.getMuted());
    const inviteUrl = buildRoomInviteUrl(activeOnlineMatch.roomCode);
    const result = await shareNativeContent({
      title: 'Aetheria Gambit — Chess Duel Invite',
      text: `Join my Aetheria Gambit match! Room Code: ${activeOnlineMatch.roomCode}`,
      url: inviteUrl,
    });
    if (result === 'shared') {
      showTemporaryNotice('Duel invite shared!');
    } else if (result === 'copied') {
      showTemporaryNotice(`Invite link for room ${activeOnlineMatch.roomCode} copied!`);
    }
  }, [activeOnlineMatch, showTemporaryNotice]);

  const handleShareMatchResult = useCallback(async () => {
    if (!frozenStats) return;
    soundEngine.playSelect();
    triggerHaptic('select', soundEngine.getMuted());
    const eloNote = onlineEloSummary
      ? ` (${onlineEloSummary.delta >= 0 ? `+${onlineEloSummary.delta}` : onlineEloSummary.delta} ELO → ${onlineEloSummary.newElo})`
      : '';
    const result = await shareNativeContent({
      title: `Aetheria Gambit — ${frozenStats.outcomeLabel}`,
      text: `${frozenStats.outcomeLabel}${eloNote}! ${frozenStats.subLabel} (${frozenStats.totalMoves} ply). Challenge me in Aetheria Gambit:`,
      url: typeof window !== 'undefined' ? window.location.origin : undefined,
    });
    if (result === 'shared') {
      showTemporaryNotice('Match chronicle shared!');
    } else if (result === 'copied') {
      showTemporaryNotice('Match result copied to clipboard!');
    }
  }, [frozenStats, onlineEloSummary, showTemporaryNotice]);

  const handleToggleFullscreen = useCallback(async () => {
    soundEngine.playSelect();
    triggerHaptic('select', soundEngine.getMuted());
    const next = await toggleAppFullscreen();
    setIsFullscreen(next);
  }, []);

  // Parse home-screen shortcuts, Web Share Target (?action=share), & invite deep links (?room= / web+aetheria://)
  useEffect(() => {
    const { action, roomCode, sharedText } = parseAndClearAppLaunchParams();
    if (roomCode) {
      setDeepLinkRoomCode(roomCode);
      setShowOnlineArena(true);
    } else if (action === 'online') {
      setShowOnlineArena(true);
    } else if (action === 'leaderboard') {
      setShowLeaderboard(true);
    } else if (action === 'share' && sharedText) {
      setShowOnlineArena(true);
      showTemporaryNotice('Opened shared invite in Online Arena.');
    }

    // File Handling API: handle .pgn chess files opened via the OS
    registerPgnFileLaunchConsumer((fileName) => {
      showTemporaryNotice(`Loaded chess chronicle: ${fileName}`);
    });
  }, [showTemporaryNotice]);

  // Keep mobile screen awake during live chess matches (Screen Wake Lock API)
  useEffect(() => {
    setMatchScreenWakeLock(gameState === 'playing');
    return () => {
      setMatchScreenWakeLock(false);
    };
  }, [gameState]);

  // App Badging API: badge installed PWA icon when it's your turn online while backgrounded
  useEffect(() => {
    const myColor: PieceColor | null =
      activeOnlineMatch && authUser
        ? activeOnlineMatch.whiteUid === authUser.uid
          ? 'w'
          : activeOnlineMatch.blackUid === authUser.uid
          ? 'b'
          : null
        : null;
    const isMyOnlineTurn =
      Boolean(activeOnlineMatch) &&
      activeOnlineMatch?.status === 'active' &&
      myColor !== null &&
      chessState.turn === myColor;

    const syncBadge = () => {
      if (isMyOnlineTurn && typeof document !== 'undefined' && document.hidden) {
        setTurnAppBadge(1);
      } else {
        setTurnAppBadge(0);
      }
    };

    syncBadge();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', syncBadge);
    }
    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', syncBadge);
      }
      setTurnAppBadge(0);
    };
  }, [activeOnlineMatch, authUser, chessState.turn]);

  // Sync fullscreen state with browser fullscreenchange events
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleCancelWaitingRoom = useCallback(async () => {
    if (!activeOnlineMatch) return;
    const code = activeOnlineMatch.roomCode;
    try {
      const cancelStatus = await cancelWaitingOnlineMatch(code);
      if (cancelStatus === 'already_active') {
        const fresh = await fetchOnlineMatch(code);
        if (fresh && fresh.status === 'active') {
          setSyncedOnlineMatch(fresh);
          setIsQuickMatchQueue(false);
          showTemporaryNotice(`${fresh.blackName} joined your Sanctum! Duel begins.`);
          return;
        }
      }
    } catch (err) {
      console.error('Cancel waiting room error:', err);
    }
    if (onlineMatchRef.current?.roomCode === code) {
      onlineMatchRef.current = null;
    }
    handleReturnToTitle();
  }, [activeOnlineMatch, handleReturnToTitle, setSyncedOnlineMatch, showTemporaryNotice]);

  const handleJoinAlternateFromQueue = useCallback(
    async (targetRoom: OnlineMatchDoc) => {
      const myProfile = playerProfileRef.current;
      const myOwnRoom = onlineMatchRef.current;
      if (!myProfile || !myOwnRoom || myOwnRoom.status !== 'waiting' || isClaimingAlternate) return;
      setIsClaimingAlternate(true);
      claimingQueueMatchRef.current = true;
      try {
        const claimRes = await claimPublicWaitingMatch(
          targetRoom.roomCode,
          myProfile,
          myOwnRoom.roomCode
        );
        if (claimRes.status === 'claimed') {
          handleEnterOnlineMatch(claimRes.match, { isQuickMatch: false });
          showTemporaryNotice(`Matched with ${claimRes.match.whiteName}! Duel begins.`);
        } else if (claimRes.status === 'own_room_joined') {
          const cur = onlineMatchRef.current;
          if (cur && cur.roomCode === claimRes.match.roomCode && cur.status === 'active') {
            setIsQuickMatchQueue(false);
          } else {
            handleEnterOnlineMatch(claimRes.match, { isQuickMatch: false });
            showTemporaryNotice(`${claimRes.match.blackName} joined your Sanctum! Duel begins.`);
          }
        } else {
          setQueueAlternateRoom(null);
          showTemporaryNotice('That opponent just entered a match — still searching...');
        }
      } finally {
        setIsClaimingAlternate(false);
        claimingQueueMatchRef.current = false;
      }
    },
    [handleEnterOnlineMatch, isClaimingAlternate, showTemporaryNotice]
  );

  // Two-way live global matchmaking watcher while actively searching in Quick Match queue:
  // Eliminates simultaneous-search deadlocks by pairing two waiting players deterministically via runTransaction.
  const isLiveQueueSearching = Boolean(
    gameState === 'playing' &&
      isWaitingForOpponent &&
      isQuickMatchQueue &&
      waitingHostedRoomCode &&
      authUserUid
  );

  const evaluateLiveQueuePool = useCallback(() => {
    if (claimingQueueMatchRef.current) return;
    const myRoom = onlineMatchRef.current;
    const myProfile = playerProfileRef.current;
    if (!myRoom || myRoom.status !== 'waiting' || !myProfile) return;

    const nowMs = getEstimatedServerNowMs();
    const freshnessOpts = isServerClockCalibrated()
      ? { nowMs, maxAgeMs: LIVE_MATCHMAKING_FRESHNESS_MS }
      : { nowMs };
    const pool = queuePoolRef.current;
    const normalized = pool.map((m) => ({
      ...m,
      timeCategory: m.timeCategory ?? getTimeControlPreset(m.timeControlId).category,
      createdAtMs: m.createdAt?.toMillis?.() ?? 0,
      updatedAtMs: m.updatedAt?.toMillis?.() ?? m.createdAt?.toMillis?.() ?? 0,
    }));

    const allLiveOpponents = selectRandomMatchCandidates(
      normalized,
      myProfile.uid,
      myProfile.elo,
      myRoom.isRanked,
      undefined,
      { ...freshnessOpts, anyRankedMode: true }
    );
    setQueueLivePoolCount(allLiveOpponents.length);

    const myCategory =
      myRoom.timeCategory ?? getTimeControlPreset(myRoom.timeControlId).category;
    const elapsed = queueElapsedSecRef.current;
    const canMatchAnySpeed = quickMatchAnySpeedRef.current;

    // Priority 1: Same Ranked/Casual mode + exact same speed category
    const exactCandidates = selectRandomMatchCandidates(
      normalized,
      myProfile.uid,
      myProfile.elo,
      myRoom.isRanked,
      myCategory,
      freshnessOpts
    );

    // Priority 2: Same Ranked/Casual mode + ANY speed (immediate if Any Speed ON, or auto-expanded after 10s)
    const broadenedCandidates = canMatchAnySpeed
      ? selectRandomMatchCandidates(
          normalized,
          myProfile.uid,
          myProfile.elo,
          myRoom.isRanked,
          undefined,
          freshnessOpts
        ).filter((c) => !exactCandidates.some((e) => e.roomCode === c.roomCode))
      : [];

    const autoCandidates = [...exactCandidates, ...broadenedCandidates];
    const claimable = autoCandidates.find((c) =>
      shouldClaimCandidateInQueue(myProfile.uid, c.whiteUid, elapsed)
    );

    if (claimable) {
      claimingQueueMatchRef.current = true;
      const ownCode = myRoom.roomCode;
      void claimPublicWaitingMatch(claimable.roomCode, myProfile, ownCode)
        .then((claimRes) => {
          if (claimRes.status === 'claimed') {
            handleEnterOnlineMatch(claimRes.match, { isQuickMatch: false });
            showTemporaryNotice(
              `Random opponent found: ${claimRes.match.whiteName}! Duel begins.`
            );
          } else if (claimRes.status === 'own_room_joined') {
            const cur = onlineMatchRef.current;
            if (cur && cur.roomCode === claimRes.match.roomCode && cur.status === 'active') {
              setIsQuickMatchQueue(false);
              claimingQueueMatchRef.current = false;
            } else {
              handleEnterOnlineMatch(claimRes.match, { isQuickMatch: false });
              showTemporaryNotice(
                `${claimRes.match.blackName} joined your Sanctum! Duel begins.`
              );
            }
          } else {
            claimingQueueMatchRef.current = false;
          }
        })
        .catch(() => {
          claimingQueueMatchRef.current = false;
        });
      return;
    }

    // If a live opponent is waiting in a different mode (e.g. Casual vs Ranked) or locked speed,
    // offer a 1-click button so players anywhere in the world can connect immediately.
    const alternate =
      allLiveOpponents.find((c) => !autoCandidates.some((a) => a.roomCode === c.roomCode)) ?? null;
    setQueueAlternateRoom(alternate);
  }, [handleEnterOnlineMatch, showTemporaryNotice]);

  const evaluateLiveQueuePoolRef = useRef(evaluateLiveQueuePool);
  useEffect(() => {
    evaluateLiveQueuePoolRef.current = evaluateLiveQueuePool;
  }, [evaluateLiveQueuePool]);

  // Subscribe once to public_waiting while in Quick Match queue (primitive deps only -> zero listener churn)
  useEffect(() => {
    if (!isLiveQueueSearching || !waitingHostedRoomCode || !authUserUid) return;
    const unsub = subscribeOpenLobby(
      (list) => {
        queuePoolRef.current = list;
        evaluateLiveQueuePoolRef.current();
      },
      () => {
        // Non-fatal: own room listener still catches challengers joining directly
      }
    );
    return () => {
      unsub();
    };
  }, [isLiveQueueSearching, waitingHostedRoomCode, authUserUid]);

  // Auto-expand to Any Speed once at 10s if no exact-speed opponent was found (user can still toggle freely)
  useEffect(() => {
    if (
      isLiveQueueSearching &&
      queueElapsedSec >= 10 &&
      !quickMatchAnySpeed &&
      !autoExpandedSpeedRef.current
    ) {
      autoExpandedSpeedRef.current = true;
      setQuickMatchAnySpeed(true);
    }
  }, [isLiveQueueSearching, queueElapsedSec, quickMatchAnySpeed]);

  // Re-evaluate tie-breaker (3s) & cross-speed expansion each second while queued
  useEffect(() => {
    if (!isLiveQueueSearching) return;
    evaluateLiveQueuePoolRef.current();
  }, [isLiveQueueSearching, queueElapsedSec, quickMatchAnySpeed]);

  const recoverOnlineMatchState = useCallback(
    async (roomCode: string, myColor: PieceColor, myUid: string) => {
      try {
        const [freshMatch, freshActions] = await Promise.all([
          fetchOnlineMatch(roomCode),
          fetchOnlineMatchMoves(roomCode, myColor, myUid),
        ]);
        if (!freshMatch || onlineMatchRef.current?.roomCode !== roomCode) return;

        setSyncedOnlineMatch(freshMatch);
        const replayed = replayOnlineMatchState(
          {
            backRank: freshMatch.backRank,
            startingMana: freshMatch.startingMana,
          },
          freshActions
        );
        const latestSeq =
          freshActions.length > 0 ? freshActions[freshActions.length - 1].seq : 0;
        appliedOnlineSeqRef.current = latestSeq;
        activeAnimRef.current = null;
        activePowerAnimRef.current = null;
        chessStateRef.current = replayed;
        setChessState(replayed);

        const matchPreset = getTimeControlPreset(freshMatch.timeControlId);
        if (matchPreset.clockMode !== 'none') {
          const syncedClocks: ClockState = {
            w: freshMatch.whiteClockMs ?? matchPreset.initialMs,
            b: freshMatch.blackClockMs ?? matchPreset.initialMs,
          };
          const now = Date.now();
          const updatedMs = freshMatch.updatedAt?.toMillis?.();
          const anchorMs = computeSyncedTurnAnchorMs(
            updatedMs,
            freshMatch.status !== 'active' || freshMatch.moveCount === 0
          );
          baseTurnClocksRef.current = syncedClocks;
          turnStartedAtRef.current = anchorMs;
          lastOnlineClockAnchorKeyRef.current = `${freshMatch.roomCode}:${freshMatch.status}:${freshMatch.moveCount}:${freshMatch.turn}`;
          const display =
            freshMatch.status === 'active'
              ? computeLiveClockSnapshot(syncedClocks, freshMatch.turn, Math.max(0, now - anchorMs))
                  .clocks
              : syncedClocks;
          clocksRef.current = display;
          setClocksMs(display);
        }

        if (freshMatch.status === 'finished' && settledMatchRef.current !== freshMatch.roomCode) {
          void settleOnlineGameOver(freshMatch, replayed);
        } else {
          showTemporaryNotice('Online board synced with server.');
        }
      } catch {
        showTemporaryNotice('Unable to refresh online board state right now.');
      }
    },
    [computeSyncedTurnAnchorMs, setSyncedOnlineMatch, settleOnlineGameOver, showTemporaryNotice]
  );

  useEffect(() => {
    recoverOnlineMatchRef.current = recoverOnlineMatchState;
  }, [recoverOnlineMatchState]);

  const handleResignOnlineMatch = useCallback(async () => {
    if (!activeOnlineMatch || !auth.currentUser || isResigningOnline) return;
    if (activeOnlineMatch.status !== 'active') return;
    setIsResigningOnline(true);
    try {
      await resignOnlineMatch(activeOnlineMatch, auth.currentUser.uid);
    } catch (err) {
      console.error('Resign error:', err);
      showTemporaryNotice('Could not resign match right now.');
    } finally {
      setIsResigningOnline(false);
    }
  }, [activeOnlineMatch, isResigningOnline, showTemporaryNotice]);

  const triggerMoveWithAnimation = useCallback(
    (
      move: ChessMove,
      snapshotBeforeMove: ChessState,
      opts?: { fromRemote?: boolean }
    ) => {
      if (activeAnimRef.current !== null || activePowerAnimRef.current !== null) {
        return;
      }
      // Advance Bullet/Blitz/Rapid/Daily chess clock for the moving side and verify no flag fall
      const clockPreset = activeTimeControlRef.current;
      let nextClocksForCommit: ClockState | undefined;
      let preMoveClocksForUndo: ClockState = { ...clocksRef.current };

      if (clockPreset.clockMode !== 'none' && !opts?.fromRemote) {
        const elapsed = Math.max(0, Date.now() - turnStartedAtRef.current);
        preMoveClocksForUndo = computeLiveClockSnapshot(
          baseTurnClocksRef.current,
          snapshotBeforeMove.turn,
          elapsed
        ).clocks;
        const { nextClocks, flagged } = applyTurnClockTransition({
          clocks: baseTurnClocksRef.current,
          mover: snapshotBeforeMove.turn,
          elapsedMs: elapsed,
          preset: clockPreset,
        });
        if (flagged) {
          baseTurnClocksRef.current = nextClocks;
          clocksRef.current = nextClocks;
          setClocksMs(nextClocks);
          if (!timeoutClaimedRef.current) {
            timeoutClaimedRef.current = true;
            const liveMatch = onlineMatchRef.current;
            if (liveMatch && liveMatch.status === 'active') {
              claimOnlineTimeoutWithRetry(liveMatch, snapshotBeforeMove.turn);
            } else if (!liveMatch) {
              handleLocalFlagFall(snapshotBeforeMove.turn);
            }
          }
          return;
        }
        baseTurnClocksRef.current = nextClocks;
        clocksRef.current = nextClocks;
        turnStartedAtRef.current = Date.now();
        lastLowTickSecRef.current = -1;
        timeoutClaimedRef.current = false;
        if (timeoutRetryTimerRef.current !== null) {
          window.clearTimeout(timeoutRetryTimerRef.current);
          timeoutRetryTimerRef.current = null;
        }
        setClocksMs(nextClocks);
        nextClocksForCommit = nextClocks;
      }

      setSelectedSquare(null);
      setPendingPromotion(null);
      setArmedPower(null);
      setSwapSourceSquare(null);
      setTacticalHint(null);
      if (!onlineMatchRef.current) {
        setStateSnapshots((prev) => [
          ...prev,
          { state: cloneState(snapshotBeforeMove), clocks: preMoveClocksForUndo },
        ]);
      }

      if (move.promotion) {
        soundEngine.playPromotion();
        triggerHaptic('promotion', soundEngine.getMuted());
      } else if (move.captured) {
        soundEngine.playCapture();
        triggerHaptic('capture', soundEngine.getMuted());
      } else {
        soundEngine.playMove(Boolean(move.isCastleKingside || move.isCastleQueenside));
        triggerHaptic('move', soundEngine.getMuted());
      }

      // If local player executed a move in an Online Match, commit sequentially & atomically to Firestore
      const liveMatch = onlineMatchRef.current;
      const uid = auth.currentUser?.uid;
      if (liveMatch && uid && !opts?.fromRemote && liveMatch.status === 'active') {
        const nextState = executeMove(snapshotBeforeMove, move);
        const actorColor: PieceColor = liveMatch.whiteUid === uid ? 'w' : 'b';
        const nextSeq = Math.max(liveMatch.moveCount, appliedOnlineSeqRef.current) + 1;
        const isFinished = nextState.outcome !== 'ongoing';
        const optimisticWinner = !isFinished
          ? ''
          : nextState.outcome === 'checkmate_w'
          ? liveMatch.whiteUid
          : nextState.outcome === 'checkmate_b'
          ? liveMatch.blackUid
          : 'draw';

        appliedOnlineSeqRef.current = nextSeq;
        const optimisticMatch: OnlineMatchDoc = {
          ...liveMatch,
          moveCount: nextSeq,
          turn: nextState.turn,
          outcome: nextState.outcome,
          winnerUid: optimisticWinner,
          status: isFinished ? 'finished' : 'active',
          lobbyState: isFinished ? 'finished' : 'active',
          whiteClockMs: nextClocksForCommit ? nextClocksForCommit.w : liveMatch.whiteClockMs,
          blackClockMs: nextClocksForCommit ? nextClocksForCommit.b : liveMatch.blackClockMs,
        };
        setSyncedOnlineMatch(optimisticMatch);
        lastOnlineClockAnchorKeyRef.current = `${liveMatch.roomCode}:${
          isFinished ? 'finished' : 'active'
        }:${nextSeq}:${nextState.turn}`;

        const roomCode = liveMatch.roomCode;
        const matchSnapshotForCommit = liveMatch;
        pendingOnlineCommitsRef.current += 1;
        const prevChain = onlineCommitChainRef.current;
        onlineCommitChainRef.current = prevChain
          .catch(() => {})
          .then(() =>
            commitOnlineMoveAction({
              match: matchSnapshotForCommit,
              actorUid: uid,
              actorColor,
              move,
              nextState,
              nextClocks: nextClocksForCommit,
              seqOverride: nextSeq,
            })
          )
          .catch(async (commitErr) => {
            console.error('Online move commit failed:', commitErr);
            showTemporaryNotice('Move sync interrupted — resyncing board...');
            await recoverOnlineMatchState(roomCode, actorColor, uid);
          })
          .finally(() => {
            pendingOnlineCommitsRef.current = Math.max(0, pendingOnlineCommitsRef.current - 1);
            const curMatch = onlineMatchRef.current;
            if (
              pendingOnlineCommitsRef.current === 0 &&
              curMatch &&
              curMatch.roomCode === roomCode &&
              curMatch.moveCount > appliedOnlineSeqRef.current &&
              moveCatchupTimerRef.current === null
            ) {
              const targetSeq = curMatch.moveCount;
              moveCatchupTimerRef.current = window.setTimeout(() => {
                moveCatchupTimerRef.current = null;
                if (
                  onlineMatchRef.current?.roomCode === roomCode &&
                  appliedOnlineSeqRef.current < targetSeq &&
                  pendingOnlineCommitsRef.current === 0
                ) {
                  void recoverOnlineMatchState(roomCode, actorColor, uid);
                }
              }, 450);
            }
          });
      }

      activeAnimRef.current = {
        move,
        elapsed: 0,
        duration: move.captured ? 0.34 : 0.22,
        impactTriggered: false,
      };
    },
    [
      claimOnlineTimeoutWithRetry,
      handleLocalFlagFall,
      recoverOnlineMatchState,
      setSyncedOnlineMatch,
      showTemporaryNotice,
    ]
  );

  const triggerPowerWithAnimation = useCallback(
    (
      powerId: PowerId,
      targetCoord: BoardCoord,
      snapshotBeforeCast: ChessState,
      destCoord?: BoardCoord,
      opts?: { fromRemote?: boolean }
    ) => {
      // Compute resulting state first so we know whether this power is legal and ends the turn
      const castPreview = castPower(snapshotBeforeCast, powerId, targetCoord, destCoord);
      if (!castPreview) return;

      const clockPreset = activeTimeControlRef.current;
      let nextClocksForCommit: ClockState | undefined;
      let preCastClocksForUndo: ClockState = { ...clocksRef.current };

      if (clockPreset.clockMode !== 'none' && !opts?.fromRemote) {
        const elapsed = Math.max(0, Date.now() - turnStartedAtRef.current);
        const liveBeforeCast = computeLiveClockSnapshot(
          baseTurnClocksRef.current,
          snapshotBeforeCast.turn,
          elapsed
        );
        preCastClocksForUndo = liveBeforeCast.clocks;
        if (liveBeforeCast.remainingMs <= 0) {
          baseTurnClocksRef.current = liveBeforeCast.clocks;
          clocksRef.current = liveBeforeCast.clocks;
          setClocksMs(liveBeforeCast.clocks);
          if (!timeoutClaimedRef.current) {
            timeoutClaimedRef.current = true;
            const liveMatch = onlineMatchRef.current;
            if (liveMatch && liveMatch.status === 'active') {
              claimOnlineTimeoutWithRetry(liveMatch, snapshotBeforeCast.turn);
            } else if (!liveMatch) {
              handleLocalFlagFall(snapshotBeforeCast.turn);
            }
          }
          return;
        }

        const turnEnded = castPreview.nextState.turn !== snapshotBeforeCast.turn;
        const nextClocks = turnEnded
          ? applyTurnClockTransition({
              clocks: baseTurnClocksRef.current,
              mover: snapshotBeforeCast.turn,
              elapsedMs: elapsed,
              preset: clockPreset,
            }).nextClocks
          : liveBeforeCast.clocks;
        baseTurnClocksRef.current = nextClocks;
        clocksRef.current = nextClocks;
        turnStartedAtRef.current = Date.now();
        if (turnEnded) {
          lastLowTickSecRef.current = -1;
          timeoutClaimedRef.current = false;
          if (timeoutRetryTimerRef.current !== null) {
            window.clearTimeout(timeoutRetryTimerRef.current);
            timeoutRetryTimerRef.current = null;
          }
        }
        setClocksMs(nextClocks);
        nextClocksForCommit = nextClocks;
      }

      setSelectedSquare(null);
      setArmedPower(null);
      setSwapSourceSquare(null);
      setTacticalHint(null);
      if (!onlineMatchRef.current) {
        setStateSnapshots((prev) => [
          ...prev,
          { state: cloneState(snapshotBeforeCast), clocks: preCastClocksForUndo },
        ]);
      }

      if (powerId === 'aegis_ward') soundEngine.playPowerAegis();
      else if (powerId === 'transmute') soundEngine.playPowerTransmute();
      else if (powerId === 'frost_bind') soundEngine.playPowerFrost();
      else if (powerId === 'shadow_swap') soundEngine.playPowerSwap();
      else if (powerId === 'soul_revive') soundEngine.playPowerRevive();
      else if (powerId === 'meteor_strike') soundEngine.playPowerMeteor();
      triggerHaptic('power', soundEngine.getMuted());

      const targetPiece = snapshotBeforeCast.board[targetCoord.row]?.[targetCoord.col] ?? undefined;
      const pMeta = getPowerMeta(powerId);
      const casterLabel = onlineMatchRef.current
        ? snapshotBeforeCast.turn === 'w'
          ? onlineMatchRef.current.whiteName
          : onlineMatchRef.current.blackName
        : snapshotBeforeCast.turn === 'w'
        ? 'Solaris'
        : 'Umbralis';
      showTemporaryNotice(`${casterLabel} cast ${pMeta.name}!`);

      // If local player cast a power in an Online Match, commit sequentially & atomically to Firestore
      const liveMatch = onlineMatchRef.current;
      const uid = auth.currentUser?.uid;
      if (liveMatch && uid && !opts?.fromRemote && liveMatch.status === 'active') {
        const actorColor: PieceColor = liveMatch.whiteUid === uid ? 'w' : 'b';
        const nextSeq = Math.max(liveMatch.moveCount, appliedOnlineSeqRef.current) + 1;
        const isFinished = castPreview.nextState.outcome !== 'ongoing';
        const optimisticWinner = !isFinished
          ? ''
          : castPreview.nextState.outcome === 'checkmate_w'
          ? liveMatch.whiteUid
          : castPreview.nextState.outcome === 'checkmate_b'
          ? liveMatch.blackUid
          : 'draw';

        appliedOnlineSeqRef.current = nextSeq;
        const optimisticMatch: OnlineMatchDoc = {
          ...liveMatch,
          moveCount: nextSeq,
          turn: castPreview.nextState.turn,
          outcome: castPreview.nextState.outcome,
          winnerUid: optimisticWinner,
          status: isFinished ? 'finished' : 'active',
          lobbyState: isFinished ? 'finished' : 'active',
          whiteClockMs: nextClocksForCommit ? nextClocksForCommit.w : liveMatch.whiteClockMs,
          blackClockMs: nextClocksForCommit ? nextClocksForCommit.b : liveMatch.blackClockMs,
        };
        setSyncedOnlineMatch(optimisticMatch);
        lastOnlineClockAnchorKeyRef.current = `${liveMatch.roomCode}:${
          isFinished ? 'finished' : 'active'
        }:${nextSeq}:${castPreview.nextState.turn}`;

        const roomCode = liveMatch.roomCode;
        const matchSnapshotForCommit = liveMatch;
        pendingOnlineCommitsRef.current += 1;
        const prevChain = onlineCommitChainRef.current;
        onlineCommitChainRef.current = prevChain
          .catch(() => {})
          .then(() =>
            commitOnlinePowerAction({
              match: matchSnapshotForCommit,
              actorUid: uid,
              actorColor,
              powerId,
              targetCoord,
              destCoord,
              san: castPreview.san,
              nextState: castPreview.nextState,
              nextClocks: nextClocksForCommit,
              seqOverride: nextSeq,
            })
          )
          .catch(async (commitErr) => {
            console.error('Online power commit failed:', commitErr);
            showTemporaryNotice('Power sync interrupted — resyncing board...');
            await recoverOnlineMatchState(roomCode, actorColor, uid);
          })
          .finally(() => {
            pendingOnlineCommitsRef.current = Math.max(0, pendingOnlineCommitsRef.current - 1);
            const curMatch = onlineMatchRef.current;
            if (
              pendingOnlineCommitsRef.current === 0 &&
              curMatch &&
              curMatch.roomCode === roomCode &&
              curMatch.moveCount > appliedOnlineSeqRef.current &&
              moveCatchupTimerRef.current === null
            ) {
              const targetSeq = curMatch.moveCount;
              moveCatchupTimerRef.current = window.setTimeout(() => {
                moveCatchupTimerRef.current = null;
                if (
                  onlineMatchRef.current?.roomCode === roomCode &&
                  appliedOnlineSeqRef.current < targetSeq &&
                  pendingOnlineCommitsRef.current === 0
                ) {
                  void recoverOnlineMatchState(roomCode, actorColor, uid);
                }
              }, 450);
            }
          });
      }

      activePowerAnimRef.current = {
        powerId,
        casterColor: snapshotBeforeCast.turn,
        targetCoord,
        destCoord,
        targetPiece: targetPiece ? { ...targetPiece } : undefined,
        elapsed: 0,
        duration:
          powerId === 'meteor_strike' ? 0.58 : powerId === 'soul_revive' ? 0.48 : 0.44,
        impactTriggered: false,
      };
    },
    [
      showTemporaryNotice,
      claimOnlineTimeoutWithRetry,
      handleLocalFlagFall,
      recoverOnlineMatchState,
      setSyncedOnlineMatch,
    ]
  );

  // Keep latest callbacks in a ref so active match Firestore subscriptions never churn mid-match
  const onlineSyncCallbacksRef = useRef({
    settleOnlineGameOver,
    showTemporaryNotice,
    triggerMoveWithAnimation,
    triggerPowerWithAnimation,
    finalizeOutcomeCheck,
    recoverOnlineMatchState,
    computeSyncedTurnAnchorMs,
  });
  useEffect(() => {
    onlineSyncCallbacksRef.current = {
      settleOnlineGameOver,
      showTemporaryNotice,
      triggerMoveWithAnimation,
      triggerPowerWithAnimation,
      finalizeOutcomeCheck,
      recoverOnlineMatchState,
      computeSyncedTurnAnchorMs,
    };
  }, [
    settleOnlineGameOver,
    showTemporaryNotice,
    triggerMoveWithAnimation,
    triggerPowerWithAnimation,
    finalizeOutcomeCheck,
    recoverOnlineMatchState,
    computeSyncedTurnAnchorMs,
  ]);

  // Live Firestore subscriptions for active Online Multiplayer match + moves stream
  // Strictly keyed by primitives so callbacks or object updates never tear down & recreate targets
  const activeOnlineRoomCode = activeOnlineMatch?.roomCode ?? null;
  const isOnlineMatchLive =
    activeOnlineMatch?.status === 'active' || activeOnlineMatch?.status === 'finished';

  useEffect(() => {
    if (!activeOnlineRoomCode || !authUserUid || !myOnlineColor) return;
    let cancelled = false;

    const unsubMatch = subscribeOnlineMatch(
      activeOnlineRoomCode,
      (updated) => {
        if (cancelled || !updated) return;
        const prev = onlineMatchRef.current;
        if (!prev || prev.roomCode !== activeOnlineRoomCode) return;

        // Ignore the transient 'abandoned' snapshot of our own waiting room while an atomic
        // matchmaking claim is simultaneously transitioning us into the claimed opponent's room.
        if (
          claimingQueueMatchRef.current &&
          prev.status === 'waiting' &&
          updated.status === 'abandoned'
        ) {
          return;
        }

        // Ignore stale pre-commit echoes while our own move/power write is still in flight.
        const isStaleOptimisticEcho =
          pendingOnlineCommitsRef.current > 0 &&
          prev.roomCode === updated.roomCode &&
          updated.status !== 'finished' &&
          updated.moveCount < prev.moveCount;
        if (isStaleOptimisticEcho) {
          return;
        }

        onlineMatchRef.current = updated;
        setActiveOnlineMatch(updated);

        // Once serverTimestamp() resolves on our own waiting room, re-evaluate queue with calibrated server clock
        if (updated.status === 'waiting' && updated.whiteUid === authUserUid) {
          evaluateLiveQueuePoolRef.current();
        }

        // Reset timeout claim lock whenever the match advances or finishes
        if (
          updated.status !== 'active' ||
          updated.moveCount !== prev.moveCount ||
          updated.turn !== prev.turn
        ) {
          timeoutClaimedRef.current = false;
          timeoutRetryCountRef.current = 0;
          if (timeoutRetryTimerRef.current !== null) {
            window.clearTimeout(timeoutRetryTimerRef.current);
            timeoutRetryTimerRef.current = null;
          }
        }

        // Keep online clocks synchronized without skew jumps or duplicate-snapshot jitter
        const matchPreset = getTimeControlPreset(updated.timeControlId);
        if (matchPreset.clockMode !== 'none') {
          const syncedClocks: ClockState = {
            w: updated.whiteClockMs ?? matchPreset.initialMs,
            b: updated.blackClockMs ?? matchPreset.initialMs,
          };
          const syncKey = `${updated.roomCode}:${updated.status}:${updated.moveCount}:${updated.turn}`;

          if (updated.status !== 'active') {
            baseTurnClocksRef.current = syncedClocks;
            clocksRef.current = syncedClocks;
            turnStartedAtRef.current = Date.now();
            lastOnlineClockAnchorKeyRef.current = syncKey;
            setClocksMs(syncedClocks);
          } else if (syncKey !== lastOnlineClockAnchorKeyRef.current) {
            const isLiveTransition =
              prev.roomCode === updated.roomCode &&
              (prev.status === 'waiting' || prev.moveCount !== updated.moveCount);
            const now = Date.now();
            const updatedMs = updated.updatedAt?.toMillis?.();
            const anchorMs = onlineSyncCallbacksRef.current.computeSyncedTurnAnchorMs(
              updatedMs,
              isLiveTransition || updated.moveCount === 0
            );

            baseTurnClocksRef.current = syncedClocks;
            turnStartedAtRef.current = anchorMs;
            lastOnlineClockAnchorKeyRef.current = syncKey;
            if (updated.turn !== prev.turn) {
              lastLowTickSecRef.current = -1;
            }
            const displayClocks = computeLiveClockSnapshot(
              syncedClocks,
              updated.turn,
              Math.max(0, now - anchorMs)
            ).clocks;
            clocksRef.current = displayClocks;
            setClocksMs(displayClocks);
          } else {
            // Same move/turn confirmation snapshot: refresh authoritative base clocks only
            baseTurnClocksRef.current = syncedClocks;
          }
        }

        // Safety catch-up: if parent match moveCount advances ahead of applied moves stream,
        // fetch & replay moves automatically after 450ms so neither player ever gets stuck waiting.
        if (
          (updated.status === 'active' || updated.status === 'finished') &&
          updated.moveCount > appliedOnlineSeqRef.current &&
          pendingOnlineCommitsRef.current === 0
        ) {
          if (moveCatchupTimerRef.current !== null) {
            window.clearTimeout(moveCatchupTimerRef.current);
          }
          const targetSeq = updated.moveCount;
          const targetRoom = updated.roomCode;
          moveCatchupTimerRef.current = window.setTimeout(() => {
            moveCatchupTimerRef.current = null;
            if (
              onlineMatchRef.current?.roomCode === targetRoom &&
              appliedOnlineSeqRef.current < targetSeq &&
              pendingOnlineCommitsRef.current === 0
            ) {
              void onlineSyncCallbacksRef.current.recoverOnlineMatchState(
                targetRoom,
                myOnlineColor,
                authUserUid
              );
            }
          }, 450);
        }

        if (prev.status === 'waiting' && updated.status === 'active') {
          setIsQuickMatchQueue(false);
          setQueueAlternateRoom(null);
          timeoutClaimedRef.current = false;
          timeoutRetryCountRef.current = 0;
          soundEngine.playLevelStart();
          onlineSyncCallbacksRef.current.showTemporaryNotice(
            `${updated.blackName} joined the Sanctum! Duel begins.`
          );
        }

        if (updated.status === 'finished' && settledMatchRef.current !== updated.roomCode) {
          const isImmediateTerminal =
            updated.outcome === 'resign_w' ||
            updated.outcome === 'resign_b' ||
            updated.outcome === 'timeout_w' ||
            updated.outcome === 'timeout_b' ||
            chessStateRef.current.outcome !== 'ongoing';

          if (isImmediateTerminal) {
            void onlineSyncCallbacksRef.current.settleOnlineGameOver(
              updated,
              chessStateRef.current
            );
          } else if (finishedFallbackTimerRef.current === null) {
            // Allow winning move animation to land first, then guarantee settlement if not yet triggered
            finishedFallbackTimerRef.current = window.setTimeout(() => {
              finishedFallbackTimerRef.current = null;
              if (
                onlineMatchRef.current?.roomCode === updated.roomCode &&
                settledMatchRef.current !== updated.roomCode
              ) {
                void onlineSyncCallbacksRef.current.settleOnlineGameOver(
                  updated,
                  chessStateRef.current
                );
              }
            }, 900);
          }
        }
      },
      () => {
        if (!cancelled) {
          onlineSyncCallbacksRef.current.showTemporaryNotice(
            'Online match connection interrupted.'
          );
        }
      }
    );

    return () => {
      cancelled = true;
      if (finishedFallbackTimerRef.current !== null) {
        window.clearTimeout(finishedFallbackTimerRef.current);
        finishedFallbackTimerRef.current = null;
      }
      if (moveCatchupTimerRef.current !== null) {
        window.clearTimeout(moveCatchupTimerRef.current);
        moveCatchupTimerRef.current = null;
      }
      unsubMatch();
    };
  }, [activeOnlineRoomCode, authUserUid, myOnlineColor, onlineSessionNonce]);

  // Open the /moves subcollection stream only once the match is active or finished (never idle while waiting)
  useEffect(() => {
    if (!activeOnlineRoomCode || !isOnlineMatchLive || !authUserUid || !myOnlineColor) return;
    let cancelled = false;

    const unsubMoves = subscribeOnlineMatchMoves(
      activeOnlineRoomCode,
      myOnlineColor,
      authUserUid,
      (actions: OnlineMatchActionRecord[]) => {
        if (cancelled) return;
        const live = onlineMatchRef.current;
        if (!live || live.roomCode !== activeOnlineRoomCode) return;
        const latestSeq = actions.length > 0 ? actions[actions.length - 1].seq : 0;
        if (latestSeq >= live.moveCount && moveCatchupTimerRef.current !== null) {
          window.clearTimeout(moveCatchupTimerRef.current);
          moveCatchupTimerRef.current = null;
        }
        if (latestSeq <= appliedOnlineSeqRef.current) return;

        // If exactly 1 new action arrived from the opponent and no animation is playing, animate it!
        const newActions = actions.filter((a) => a.seq > appliedOnlineSeqRef.current);
        if (
          newActions.length === 1 &&
          newActions[0].actorUid !== authUserUid &&
          activeAnimRef.current === null &&
          activePowerAnimRef.current === null &&
          chessStateRef.current.turn === newActions[0].color
        ) {
          const act = newActions[0];
          const cur = chessStateRef.current;

          if (act.kind === 'move') {
            const from: BoardCoord = { row: act.fromRow, col: act.fromCol };
            const to: BoardCoord = { row: act.toRow, col: act.toCol };
            const legal = getLegalMovesForSquare(cur, from);
            const matched = findMatchingLegalMove(legal, to, act.promotion);
            if (matched) {
              appliedOnlineSeqRef.current = act.seq;
              onlineSyncCallbacksRef.current.triggerMoveWithAnimation(matched, cur, {
                fromRemote: true,
              });
              return;
            }
          } else if (act.kind === 'power' && act.powerId) {
            const target: BoardCoord = { row: act.fromRow, col: act.fromCol };
            const dest: BoardCoord | undefined =
              act.toRow >= 0 && act.toCol >= 0
                ? { row: act.toRow, col: act.toCol }
                : undefined;
            if (castPower(cur, act.powerId as PowerId, target, dest)) {
              appliedOnlineSeqRef.current = act.seq;
              onlineSyncCallbacksRef.current.triggerPowerWithAnimation(
                act.powerId as PowerId,
                target,
                cur,
                dest,
                { fromRemote: true }
              );
              return;
            }
          }
        }

        // Otherwise (reconnect, resume, or multiple queued actions), deterministically replay full state
        const replayed = replayOnlineMatchState(
          {
            backRank: live.backRank,
            startingMana: live.startingMana,
          },
          actions
        );
        appliedOnlineSeqRef.current = latestSeq;
        activeAnimRef.current = null;
        activePowerAnimRef.current = null;
        chessStateRef.current = replayed;
        setChessState(replayed);
        if (replayed.outcome !== 'ongoing') {
          onlineSyncCallbacksRef.current.finalizeOutcomeCheck(replayed);
        }
      },
      () => {
        if (!cancelled) {
          onlineSyncCallbacksRef.current.showTemporaryNotice(
            'Unable to stream online match moves.'
          );
        }
      }
    );

    return () => {
      cancelled = true;
      unsubMoves();
    };
  }, [activeOnlineRoomCode, isOnlineMatchLive, authUserUid, myOnlineColor, onlineSessionNonce]);

  const handleMoveAnimationComplete = useCallback(
    (completedMove: ChessMove) => {
      const current = chessStateRef.current;
      const originPiece = current.board[completedMove.from.row]?.[completedMove.from.col];
      if (
        !originPiece ||
        originPiece.id !== completedMove.piece.id ||
        originPiece.color !== completedMove.piece.color ||
        current.turn !== completedMove.piece.color
      ) {
        return;
      }
      const next = executeMove(current, completedMove);
      chessStateRef.current = next;
      if (!onlineMatchRef.current) {
        // Start next player's local clock cleanly once the animation finishes
        turnStartedAtRef.current = Date.now();
      }
      setChessState(next);
      finalizeOutcomeCheck(next);
    },
    [finalizeOutcomeCheck]
  );

  const handlePowerAnimationComplete = useCallback(
    (anim: ActivePowerAnim) => {
      const current = chessStateRef.current;
      if (
        current.turn !== anim.casterColor ||
        current.usedPowers[anim.casterColor].includes(anim.powerId)
      ) {
        return;
      }
      const result = castPower(current, anim.powerId, anim.targetCoord, anim.destCoord);
      if (!result) return;
      chessStateRef.current = result.nextState;
      if (!onlineMatchRef.current) {
        // Resume/start local clock cleanly once the spell animation finishes
        turnStartedAtRef.current = Date.now();
      }
      setChessState(result.nextState);
      finalizeOutcomeCheck(result.nextState);
    },
    [finalizeOutcomeCheck]
  );

  // Trigger AI Bot turn automatically when it is Black's turn in campaign/AI modes
  useEffect(() => {
    if (
      gameState !== 'playing' ||
      isOnlineMode ||
      isLocalClockPaused ||
      effectiveDifficulty === 'pass_and_play' ||
      chessState.turn !== 'b' ||
      chessState.outcome !== 'ongoing' ||
      activeAnimRef.current !== null ||
      activePowerAnimRef.current !== null
    ) {
      return;
    }

    setIsAiThinking(true);
    botTimeoutRef.current = window.setTimeout(() => {
      // On Levels with AI powers enabled, AI Bosses may tactically cast an Arcane Power first
      if (activeLevel.aiCanCastPowers && !chessState.powerUsedThisTurn) {
        const powerDecision = computeAiPowerAction(chessState);
        if (powerDecision) {
          setIsAiThinking(false);
          triggerPowerWithAnimation(
            powerDecision.powerId,
            powerDecision.targetCoord,
            chessState,
            powerDecision.destCoord
          );
          return;
        }
      }

      const aiMove = computeBestMove(chessState, effectiveDifficulty);
      setIsAiThinking(false);
      if (aiMove) {
        triggerMoveWithAnimation(aiMove, chessState);
      }
    }, 340);

    return () => {
      if (botTimeoutRef.current !== null) {
        window.clearTimeout(botTimeoutRef.current);
        botTimeoutRef.current = null;
      }
      setIsAiThinking(false);
    };
  }, [
    gameState,
    isOnlineMode,
    isLocalClockPaused,
    effectiveDifficulty,
    activeLevel.aiCanCastPowers,
    chessState,
    triggerMoveWithAnimation,
    triggerPowerWithAnimation,
  ]);

  const handleArmPower = useCallback(
    (powerId: PowerId) => {
      if (
        gameState !== 'playing' ||
        pendingPromotion !== null ||
        isAiThinking ||
        activeAnimRef.current !== null ||
        activePowerAnimRef.current !== null ||
        !canControlActiveTurn
      ) {
        return;
      }

      if (armedPower === powerId) {
        setArmedPower(null);
        setSwapSourceSquare(null);
        soundEngine.playPowerCancel();
        return;
      }
      const avail = getPowerAvailability(chessState, powerId, chessState.turn);
      if (!avail.canCast) {
        const meta = getPowerMeta(powerId);
        soundEngine.playInvalid();
        if (avail.reason === 'already_used') {
          showTemporaryNotice(`${meta.name} can only be used once per match.`);
        } else if (avail.reason === 'turn_locked') {
          showTemporaryNotice(
            `${meta.name} unlocks on Turn ${avail.minTurn} (${avail.turnsRemaining} ${
              avail.turnsRemaining === 1 ? 'turn' : 'turns'
            } left).`
          );
        } else if (avail.reason === 'turn_limit') {
          showTemporaryNotice('1 Arcane Power allowed per turn.');
        } else {
          showTemporaryNotice(`Requires ${meta.manaCost} Mana to cast ${meta.name}.`);
        }
        return;
      }
      const targets = getPowerTargetSquares(chessState, powerId);
      if (targets.length === 0) {
        soundEngine.playInvalid();
        showTemporaryNotice(
          powerId === 'soul_revive'
            ? 'No fallen ally (val ≤5) or empty home square for Soul Revive.'
            : `No valid targets for ${getPowerMeta(powerId).name}.`
        );
        return;
      }

      setSelectedSquare(null);
      setSwapSourceSquare(null);
      setArmedPower(powerId);
      soundEngine.playPowerArm();
    },
    [
      gameState,
      pendingPromotion,
      isAiThinking,
      canControlActiveTurn,
      chessState,
      armedPower,
      showTemporaryNotice,
    ]
  );

  const handleSquareInteraction = useCallback(
    (coord: BoardCoord) => {
      if (
        gameState !== 'playing' ||
        pendingPromotion !== null ||
        activeAnimRef.current !== null ||
        activePowerAnimRef.current !== null ||
        isAiThinking
      ) {
        return;
      }

      if (!canControlActiveTurn) {
        const liveMatch = onlineMatchRef.current;
        if (
          liveMatch &&
          liveMatch.status === 'active' &&
          chessState.outcome === 'ongoing' &&
          chessState.board[coord.row]?.[coord.col]
        ) {
          const turnName = chessState.turn === 'w' ? liveMatch.whiteName : liveMatch.blackName;
          const turnColor = chessState.turn === 'w' ? 'White' : 'Black';
          showTemporaryNotice(`Waiting for ${turnName} (${turnColor}) to move...`);
        }
        return;
      }

      setCursorSquare(coord);

      // 0. Handle Armed Arcane Power Targeting
      if (armedPower) {
        if (armedPower === 'shadow_swap') {
          if (swapSourceSquare) {
            if (swapPartnerSquares.some((d) => coordsEqual(d, coord))) {
              triggerPowerWithAnimation('shadow_swap', swapSourceSquare, chessState, coord);
              return;
            }
            if (coordsEqual(swapSourceSquare, coord)) {
              setSwapSourceSquare(null);
              soundEngine.playPowerCancel();
              return;
            }
            if (powerTargetSquares.some((t) => coordsEqual(t, coord))) {
              setSwapSourceSquare(coord);
              soundEngine.playSelect();
              return;
            }
            setSwapSourceSquare(null);
            soundEngine.playPowerCancel();
            return;
          } else {
            if (powerTargetSquares.some((t) => coordsEqual(t, coord))) {
              setSwapSourceSquare(coord);
              soundEngine.playSelect();
              return;
            }
            setArmedPower(null);
            soundEngine.playPowerCancel();
            return;
          }
        } else {
          if (powerTargetSquares.some((t) => coordsEqual(t, coord))) {
            triggerPowerWithAnimation(armedPower, coord, chessState);
            return;
          }
          setArmedPower(null);
          soundEngine.playPowerCancel();
          return;
        }
      }

      // 1. Check if clicked square is a legal destination for the currently selected piece
      if (selectedSquare) {
        const matchingMoves = legalMovesForSelected.filter((m) => coordsEqual(m.to, coord));
        if (matchingMoves.length > 0) {
          if (matchingMoves.length > 1 && matchingMoves.some((m) => Boolean(m.promotion))) {
            setPendingPromotion({
              color: chessState.turn,
              moves: matchingMoves,
            });
            soundEngine.playSelect();
            return;
          }
          triggerMoveWithAnimation(matchingMoves[0], chessState);
          return;
        }
      }

      // 2. Otherwise, if clicked square contains a friendly piece, select it
      const clickedPiece = chessState.board[coord.row][coord.col];
      if (clickedPiece && clickedPiece.color === chessState.turn) {
        if (clickedPiece.frozenTurns && clickedPiece.frozenTurns > 0) {
          soundEngine.playInvalid();
          showTemporaryNotice('This unit is Frostbound and cannot move this turn!');
          return;
        }
        if (coordsEqual(selectedSquare, coord)) {
          setSelectedSquare(null);
          soundEngine.playPowerCancel();
        } else {
          setSelectedSquare(coord);
          soundEngine.playSelect();
        }
      } else {
        if (selectedSquare) soundEngine.playInvalid();
        setSelectedSquare(null);
      }
    },
    [
      gameState,
      isAiThinking,
      canControlActiveTurn,
      chessState,
      armedPower,
      swapSourceSquare,
      swapPartnerSquares,
      powerTargetSquares,
      selectedSquare,
      legalMovesForSelected,
      triggerMoveWithAnimation,
      triggerPowerWithAnimation,
      showTemporaryNotice,
      pendingPromotion,
    ]
  );

  const handleRequestHint = useCallback(() => {
    if (
      gameState !== 'playing' ||
      isOnlineMode ||
      pendingPromotion !== null ||
      chessState.outcome !== 'ongoing' ||
      isAiThinking ||
      activeAnimRef.current !== null ||
      activePowerAnimRef.current !== null ||
      !canControlActiveTurn
    ) {
      return;
    }
    setArmedPower(null);
    setSwapSourceSquare(null);
    const hint = getTacticalHint(chessState);
    if (hint) {
      setTacticalHint(hint);
      setSelectedSquare(hint.move.from);
      setCursorSquare(hint.move.to);
      soundEngine.playHint();
    }
  }, [gameState, isOnlineMode, pendingPromotion, chessState, isAiThinking, canControlActiveTurn]);

  const handleUndoMove = useCallback(() => {
    if (
      gameState !== 'playing' ||
      isOnlineMode ||
      pendingPromotion !== null ||
      stateSnapshots.length === 0 ||
      activeAnimRef.current !== null ||
      activePowerAnimRef.current !== null
    ) {
      return;
    }
    if (botTimeoutRef.current !== null) {
      window.clearTimeout(botTimeoutRef.current);
      botTimeoutRef.current = null;
    }
    setIsAiThinking(false);
    setSelectedSquare(null);
    setArmedPower(null);
    setSwapSourceSquare(null);
    setTacticalHint(null);

    const popCount =
      effectiveDifficulty !== 'pass_and_play' &&
      chessState.turn === 'w' &&
      stateSnapshots.length >= 2
        ? 2
        : 1;
    const targetIndex = Math.max(0, stateSnapshots.length - popCount);
    const restored = stateSnapshots[targetIndex];
    const clonedState = cloneState(restored.state);
    const restoredClocks: ClockState = { ...restored.clocks };
    chessStateRef.current = clonedState;
    baseTurnClocksRef.current = restoredClocks;
    clocksRef.current = restoredClocks;
    turnStartedAtRef.current = Date.now();
    timeoutClaimedRef.current = false;
    lastLowTickSecRef.current = -1;
    if (timeoutRetryTimerRef.current !== null) {
      window.clearTimeout(timeoutRetryTimerRef.current);
      timeoutRetryTimerRef.current = null;
    }
    setStateSnapshots(stateSnapshots.slice(0, targetIndex));
    setClocksMs(restoredClocks);
    setChessState(clonedState);
    soundEngine.playUndo();
  }, [
    gameState,
    isOnlineMode,
    pendingPromotion,
    stateSnapshots,
    effectiveDifficulty,
    chessState.turn,
  ]);

  const handleCycleBoardTheme = useCallback(() => {
    setBoardThemeId((prev) => {
      const idx = BOARD_THEMES.findIndex((b) => b.id === prev);
      const nextTheme = BOARD_THEMES[(idx + 1) % BOARD_THEMES.length];
      showTemporaryNotice(`Board Realm: ${nextTheme.name}`);
      return nextTheme.id;
    });
    soundEngine.playBoardSwitch();
  }, [showTemporaryNotice]);

  const handleToggleFlip = useCallback(() => {
    setFlipped((f) => !f);
    soundEngine.playFlipBoard();
  }, []);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const handleTogglePause = useCallback(() => {
    if (onlineMatchRef.current?.status === 'waiting') return;
    setGameState((prev) => {
      if (prev === 'playing') {
        soundEngine.playPauseToggle(true);
        soundEngine.stopAmbient();
        return 'paused';
      }
      if (prev === 'paused') {
        soundEngine.playPauseToggle(false);
        soundEngine.startAmbient();
        return 'playing';
      }
      return prev;
    });
  }, []);

  // Unified Window Keyboard Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;

      // Ignore global hotkeys while typing in room-code inputs
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') {
        if (e.code === 'Escape') {
          setShowOnlineArena(false);
        }
        return;
      }

      if (e.code === 'Escape') {
        if (pendingPromotion) {
          e.preventDefault();
          setPendingPromotion(null);
          soundEngine.playPowerCancel();
          return;
        }
        if (inspectedSponsor) {
          e.preventDefault();
          setInspectedSponsor(null);
          soundEngine.playPowerCancel();
          return;
        }
        if (showMoveHistory) {
          e.preventDefault();
          setShowMoveHistory(false);
          soundEngine.playPowerCancel();
          return;
        }
        if (showTutorial) {
          e.preventDefault();
          setShowTutorial(false);
          soundEngine.playPowerCancel();
          return;
        }
        if (showOnlineArena) {
          e.preventDefault();
          setShowOnlineArena(false);
          soundEngine.playPowerCancel();
          return;
        }
        if (showLeaderboard) {
          e.preventDefault();
          setShowLeaderboard(false);
          soundEngine.playPowerCancel();
          return;
        }
        if (armedPower) {
          e.preventDefault();
          setArmedPower(null);
          setSwapSourceSquare(null);
          soundEngine.playPowerCancel();
          return;
        }
        if (gameState === 'playing' || gameState === 'paused') {
          e.preventDefault();
          handleTogglePause();
        }
        return;
      }

      if (pendingPromotion) return;

      if (e.code === 'KeyT' || (e.shiftKey && e.code === 'Slash')) {
        if (!showOnlineArena && !showLeaderboard && !showMoveHistory && !inspectedSponsor) {
          e.preventDefault();
          setShowTutorial((prev) => !prev);
          soundEngine.playTutorialStep();
        }
        return;
      }

      if (showTutorial || showMoveHistory || showOnlineArena || showLeaderboard || inspectedSponsor) return;

      if (gameState === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          const focusedControl = (e.target as HTMLElement | null)?.closest(
            'button, a, [role="tab"], [role="radio"]'
          );
          if (focusedControl) return;
          e.preventDefault();
          startOrResetGame();
        }
        return;
      }

      if (e.code === 'KeyP') {
        if (gameState === 'playing' || gameState === 'paused') {
          e.preventDefault();
          handleTogglePause();
        }
        return;
      }

      if (e.code === 'KeyM') {
        e.preventDefault();
        handleToggleMute();
        return;
      }

      if (e.code === 'KeyR' && !isOnlineMode && (gameState === 'playing' || gameState === 'paused')) {
        e.preventDefault();
        startOrResetGame();
        return;
      }

      if (gameState !== 'playing') return;

      if (e.code === 'KeyB') {
        e.preventDefault();
        handleCycleBoardTheme();
        return;
      }
      if (e.code === 'Digit1') {
        e.preventDefault();
        handleArmPower('aegis_ward');
        return;
      }
      if (e.code === 'Digit2') {
        e.preventDefault();
        handleArmPower('transmute');
        return;
      }
      if (e.code === 'Digit3') {
        e.preventDefault();
        handleArmPower('frost_bind');
        return;
      }
      if (e.code === 'Digit4') {
        e.preventDefault();
        handleArmPower('shadow_swap');
        return;
      }
      if (e.code === 'Digit5') {
        e.preventDefault();
        handleArmPower('soul_revive');
        return;
      }
      if (e.code === 'Digit6') {
        e.preventDefault();
        handleArmPower('meteor_strike');
        return;
      }
      if (e.code === 'KeyH') {
        e.preventDefault();
        handleRequestHint();
        return;
      }
      if (e.code === 'KeyZ') {
        e.preventDefault();
        handleUndoMove();
        return;
      }
      if (e.code === 'KeyF') {
        e.preventDefault();
        handleToggleFlip();
        return;
      }

      // Board Cursor Navigation via Arrow Keys / WASD
      const dirDelta = flipped ? -1 : 1;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        setCursorSquare((c) => ({ ...c, row: Math.max(0, Math.min(7, c.row - dirDelta)) }));
        soundEngine.playCursorStep();
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        setCursorSquare((c) => ({ ...c, row: Math.max(0, Math.min(7, c.row + dirDelta)) }));
        soundEngine.playCursorStep();
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        setCursorSquare((c) => ({ ...c, col: Math.max(0, Math.min(7, c.col - dirDelta)) }));
        soundEngine.playCursorStep();
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        setCursorSquare((c) => ({ ...c, col: Math.max(0, Math.min(7, c.col + dirDelta)) }));
        soundEngine.playCursorStep();
      } else if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleSquareInteraction(cursorSquare);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    gameState,
    isOnlineMode,
    showTutorial,
    showMoveHistory,
    showOnlineArena,
    showLeaderboard,
    inspectedSponsor,
    pendingPromotion,
    armedPower,
    flipped,
    cursorSquare,
    startOrResetGame,
    handleTogglePause,
    handleToggleMute,
    handleToggleFlip,
    handleCycleBoardTheme,
    handleArmPower,
    handleRequestHint,
    handleUndoMove,
    handleSquareInteraction,
  ]);

  // Clear pending pawn promotion chooser if the match pauses, ends, resets, or turn changes
  useEffect(() => {
    if (!pendingPromotion) return;
    if (
      gameState !== 'playing' ||
      chessState.outcome !== 'ongoing' ||
      !canControlActiveTurn ||
      chessState.turn !== pendingPromotion.color
    ) {
      setPendingPromotion(null);
    }
  }, [pendingPromotion, gameState, chessState.outcome, chessState.turn, canControlActiveTurn]);

  // Android APK / TWA hardware & gesture Back button support:
  // Dismiss active modals or toggle Pause instead of abruptly closing the app mid-match.
  const backGuardActiveRef = useRef(false);
  const hasBackDismissibleLayer = Boolean(
    pendingPromotion ||
      inspectedSponsor ||
      showLeaderboard ||
      showOnlineArena ||
      showMoveHistory ||
      showTutorial ||
      gameState === 'playing' ||
      gameState === 'paused'
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (hasBackDismissibleLayer && !backGuardActiveRef.current) {
      try {
        window.history.pushState({ aetheriaBackGuard: true }, '');
        backGuardActiveRef.current = true;
      } catch {
        // Ignore restricted history contexts
      }
    } else if (!hasBackDismissibleLayer) {
      backGuardActiveRef.current = false;
    }
  }, [hasBackDismissibleLayer]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      backGuardActiveRef.current = false;
      if (pendingPromotion) {
        setPendingPromotion(null);
        soundEngine.playPowerCancel();
        return;
      }
      if (inspectedSponsor) {
        setInspectedSponsor(null);
        soundEngine.playPowerCancel();
        return;
      }
      if (showLeaderboard) {
        setShowLeaderboard(false);
        soundEngine.playPowerCancel();
        return;
      }
      if (showOnlineArena) {
        setShowOnlineArena(false);
        soundEngine.playPowerCancel();
        return;
      }
      if (showMoveHistory) {
        setShowMoveHistory(false);
        soundEngine.playPowerCancel();
        return;
      }
      if (showTutorial) {
        setShowTutorial(false);
        soundEngine.playPowerCancel();
        return;
      }
      if (gameState === 'playing' || gameState === 'paused') {
        handleTogglePause();
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [
    pendingPromotion,
    inspectedSponsor,
    showLeaderboard,
    showOnlineArena,
    showMoveHistory,
    showTutorial,
    gameState,
    handleTogglePause,
  ]);

  // Pair move history into full turns
  const pairedMoveHistory = useMemo(() => {
    const pairs: { turnNum: number; white?: ChessMove; black?: ChessMove }[] = [];
    for (let i = 0; i < chessState.history.length; i += 2) {
      pairs.push({
        turnNum: Math.floor(i / 2) + 1,
        white: chessState.history[i],
        black: chessState.history[i + 1],
      });
    }
    return pairs;
  }, [chessState.history]);

  const inspectedSquare = selectedSquare || hoveredSquare || cursorSquare;
  const inspectedPiece = chessState.board[inspectedSquare.row]?.[inspectedSquare.col] || null;
  const inspectedLore = inspectedPiece
    ? FANTASY_UNIT_LORE[inspectedPiece.color][inspectedPiece.type]
    : null;

  const startingMaterialMax = useMemo(() => {
    const baseState = createInitialState({ backRank: customBackRank });
    return Math.max(39, getMaterialBalance(baseState).whitePoints);
  }, [customBackRank]);

  const renderVitalityPips = (points: number, color: 'w' | 'b') => {
    const ratio = points / startingMaterialMax;
    return Array.from({ length: 5 }, (_, idx) => {
      const threshold = (idx + 1) / 5;
      const prevThreshold = idx / 5;
      let pipState: 'full' | 'damaged' | 'empty' = 'empty';
      if (ratio >= threshold - 0.05) pipState = 'full';
      else if (ratio > prevThreshold + 0.04) pipState = 'damaged';
      return <VitalityPipSvg key={idx} state={pipState} color={color} />;
    });
  };

  const renderManaCrystals = (mana: number, maxMana: number, color: 'w' | 'b') => {
    return Array.from({ length: maxMana }, (_, idx) => (
      <ManaCrystalSvg key={idx} filled={idx < mana} color={color} />
    ));
  };

  const armedPowerMeta = armedPower ? getPowerMeta(armedPower) : null;

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden select-none bg-[#0b0a10] text-[#f4ecd8]">
      {/* Isolated 60fps 2D Pixel-Art Canvas Layer */}
      <PixelChessCanvas
        gameState={gameState}
        chessState={chessState}
        boardTheme={activeBoardTheme}
        previewBackRank={customBackRank}
        selectedSquare={selectedSquare}
        legalMovesForSelected={legalMovesForSelected}
        armedPower={armedPower}
        powerTargetSquares={powerTargetSquares}
        swapSourceSquare={swapSourceSquare}
        swapPartnerSquares={swapPartnerSquares}
        cursorSquare={cursorSquare}
        hintMove={tacticalHint?.move || null}
        flipped={flipped}
        activeAnimRef={activeAnimRef}
        activePowerAnimRef={activePowerAnimRef}
        onSquareClick={handleSquareInteraction}
        onHoverSquare={setHoveredSquare}
        onMoveAnimationComplete={handleMoveAnimationComplete}
        onPowerAnimationComplete={handlePowerAnimationComplete}
        onBoardLayoutChange={handleBoardLayoutChange}
        mobileTopReserve={mobileReserves.top}
        mobileBottomReserve={mobileReserves.bottom}
      />

      {/* =====================================================================
          STATE 1: TITLE SCREEN OVERLAY (30 Levels, Online PvP, Ranks, Tutorial)
         ===================================================================== */}
      {gameState === 'title' && (
        <section
          aria-label="Title Screen"
          className="fixed inset-0 z-20 flex flex-col justify-between gap-3 safe-area-pad sm:p-5 md:p-8 overflow-y-auto overflow-x-hidden overscroll-y-contain pointer-events-auto"
        >
          {/* Top-Right Account, Online PvP, & Leaderboard Bar */}
          <div className="w-full flex items-center justify-end gap-2 pointer-events-auto flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowOnlineArena(true);
                soundEngine.playSelect();
              }}
              className="px-3.5 py-2 bg-[#162033]/95 hover:bg-[#1e2d47] text-[#3be8ff] font-display font-bold text-xs uppercase tracking-wider border-2 border-[#3be8ff] shadow-[0_4px_0_#07050c] flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <HudSvgIcons.OnlineDuel />
              <span>Online PvP</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowLeaderboard(true);
                soundEngine.playSelect();
              }}
              className="px-3.5 py-2 bg-[#1b152d]/95 hover:bg-[#271f40] text-[#f5b83d] font-display font-bold text-xs uppercase tracking-wider border-2 border-[#6b5320] hover:border-[#f5b83d] shadow-[0_4px_0_#07050c] flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <HudSvgIcons.TrophyCup />
              <span>Leaderboard</span>
            </button>

            {playerProfile ? (
              <div className="flex items-center gap-2 px-2.5 py-1.5 bg-[#141121]/95 border-2 border-[#3d3458] shadow-[0_4px_0_#07050c]">
                {playerProfile.photoURL ? (
                  <img
                    src={playerProfile.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 border border-[#f5b83d] object-cover shrink-0"
                  />
                ) : (
                  <div className="w-6 h-6 bg-[#2a2240] border border-[#f5b83d] flex items-center justify-center text-[11px] font-bold text-[#f5b83d] shrink-0">
                    {playerProfile.displayName.charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="text-xs font-display font-bold text-[#faf5e8] max-w-[110px] truncate">
                  {playerProfile.displayName}
                </span>
                <RankBadge elo={playerProfile.elo} compact />
                <button
                  type="button"
                  onClick={handleGoogleSignOut}
                  className="ml-1 px-2 py-0.5 text-[11px] text-[#bfb399] hover:text-[#faf5e8] bg-[#211b35] border border-[#3d3458] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={authLoading}
                className="px-3.5 py-2 bg-[#f4ecd8] hover:bg-[#ffffff] disabled:opacity-60 text-[#120e1c] font-display font-bold text-xs uppercase tracking-wider border-2 border-[#d99b26] shadow-[0_4px_0_#07050c] flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <HudSvgIcons.GoogleGlyph />
                <span>{authLoading ? 'Loading...' : 'Google Sign In'}</span>
              </button>
            )}
          </div>

          <div className="my-auto shrink-0 w-full flex items-end justify-between gap-6 pointer-events-none">
            <div className="w-full max-w-[512px] flex flex-col items-start gap-3.5 pointer-events-auto">
              <div className="w-full max-w-[400px]">
                <TitleLockupSvg />
              </div>

              <TitleSetupPanel
                activeLevel={activeLevel}
                highestUnlockedLevel={highestUnlockedLevel}
                isPassAndPlay={isPassAndPlay}
                customBackRank={customBackRank}
                boardThemeId={boardThemeId}
                activeBoardTheme={activeBoardTheme}
                timeControlId={selectedTimeControlId}
                onSelectMode={(local2P) => {
                  setIsPassAndPlay(local2P);
                  if (!local2P && selectedLevelId > highestUnlockedLevel) {
                    const fallbackLvl = getCampaignLevel(highestUnlockedLevel);
                    setSelectedLevelId(fallbackLvl.id);
                    setBoardThemeId(fallbackLvl.boardTheme);
                    setCustomBackRank([...fallbackLvl.backRank]);
                  }
                  soundEngine.playSelect();
                }}
                onSelectLevel={(lvl) => {
                  if (lvl.id !== selectedLevelId) {
                    setSelectedLevelId(lvl.id);
                    setBoardThemeId(lvl.boardTheme);
                    setCustomBackRank([...lvl.backRank]);
                  }
                  soundEngine.playSelect();
                }}
                onStartLevel={(lvl) => {
                  if (!isPassAndPlay && lvl.id > highestUnlockedLevel) return;
                  if (lvl.id === selectedLevelId) {
                    startOrResetGame();
                  } else {
                    startOrResetGame({ levelId: lvl.id });
                  }
                }}
                onCycleSlot={(col) => {
                  setCustomBackRank((prev) => cycleSlotPiece(prev, col));
                  soundEngine.playSelect();
                }}
                onSelectPreset={(rank) => {
                  setCustomBackRank([...rank]);
                  soundEngine.playSelect();
                }}
                onSelectBoard={(boardId) => {
                  setBoardThemeId(boardId);
                  soundEngine.playBoardSwitch();
                }}
                onSelectTimeControl={(tcId) => {
                  setSelectedTimeControlId(tcId);
                  const freshClocks = createInitialClocks(tcId);
                  baseTurnClocksRef.current = freshClocks;
                  clocksRef.current = freshClocks;
                  setClocksMs(freshClocks);
                  soundEngine.playSelect();
                }}
              />

              {/* Primary Start & Tutorial Actions */}
              <div className="flex items-stretch sm:items-center gap-2.5 sm:gap-3 w-full">
                <button
                  type="button"
                  data-start="true"
                  onClick={() => startOrResetGame()}
                  className="flex-1 sm:flex-none justify-center px-3 sm:px-7 py-3 bg-[#d99b26] hover:bg-[#f5b83d] active:translate-y-0.5 text-[#09070f] font-display font-extrabold text-[13px] sm:text-base tracking-wide sm:tracking-widest uppercase border-2 border-[#fff3c4] shadow-[0_6px_0_#6b4409,0_12px_24px_rgba(0,0,0,0.8)] transition-all duration-150 cursor-pointer whitespace-nowrap"
                >
                  Enter Level {activeLevel.id}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowTutorial(true);
                    soundEngine.playTutorialStep();
                  }}
                  className="flex-1 sm:flex-none justify-center px-3 sm:px-4 py-3 bg-[#1a152c] hover:bg-[#272042] text-[#faf5e8] font-display font-bold text-xs sm:text-sm uppercase tracking-wide sm:tracking-wider border-2 border-[#4f4275] hover:border-[#f5b83d] shadow-[0_6px_0_#07050c] flex items-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap"
                >
                  <HudSvgIcons.TutorialBook />
                  <span>Tutorial [T]</span>
                </button>
              </div>
            </div>
          </div>

          {/* Full-width Centered Responsive Lobby Mondiad Banner (728x90 PC / 300x100 Mobile) */}
          {!showOnlineArena && (
            <div className="relative w-full flex items-center justify-center shrink-0 pointer-events-auto">
              <AdCornerSlot
                placement="lobby_bottom_left"
                variant="lobby_bar"
                lockedForMatch={false}
                onInspectSlot={setInspectedSponsor}
                className="w-full"
              />
            </div>
          )}

          {/* Bottom Lobby Row: Control Hint (Bottom-Left) + PC Bottom-Right Horizontal Ad Box */}
          <div className="w-full flex flex-col lg:flex-row lg:items-end justify-between gap-4 pointer-events-none shrink-0">
            <div className="flex-1 min-w-0 text-xs text-[#a69474] tracking-wide font-mono-tabular">
              Click / WASD Select &amp; Move · 1–6 Arcane Powers · B Switch Board · T Tutorial · H Hint · Z Undo · P / Esc Pause
            </div>

            <div className="hidden lg:block w-[340px] xl:w-[400px] shrink-0 pointer-events-auto">
              <AdCornerSlot
                placement="lobby_corner"
                variant="lobby_bar"
                lockedForMatch={false}
                onInspectSlot={setInspectedSponsor}
                className="w-full"
              />
            </div>
          </div>
        </section>
      )}

      {/* =====================================================================
          STATE 2: WORLD-MATCHED PERIMETER PLAYING HUD (>= 85% clear playfield)
         ===================================================================== */}
      {gameState !== 'title' && (
        <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 md:p-4">
          {/* Mobile Top Stack (< 1024px): Mondiad Banner + Opponent Name & Rank Strip directly above Rank 8 */}
          <div
            ref={mobileTopAdRef}
            className="relative flex flex-col lg:hidden shrink-0 w-full items-center gap-1.5 pointer-events-auto"
          >
            {!isDesktopMatchHud && (
              <AdCornerSlot
                placement="ingame_mobile_top"
                variant="banner"
                lockedForMatch={false}
                className="w-full"
              />
            )}
            {(() => {
              const bottomSide: PieceColor = activeOnlineMatch ? myOnlineColor ?? 'w' : 'w';
              const topSide: PieceColor = bottomSide === 'w' ? 'b' : 'w';
              const topPlayer = activeOnlineMatch
                ? topSide === 'w'
                  ? {
                      name: activeOnlineMatch.whiteName || 'White',
                      elo: activeOnlineMatch.whiteUid ? activeOnlineMatch.whiteElo : null,
                      fallback: 'HOST',
                    }
                  : {
                      name: activeOnlineMatch.blackName || 'Awaiting Opponent...',
                      elo: activeOnlineMatch.blackUid ? activeOnlineMatch.blackElo : null,
                      fallback: 'CHALLENGER',
                    }
                : {
                    name: isPassAndPlay ? 'Player 2' : activeLevel.bossName,
                    elo: null,
                    fallback: isPassAndPlay
                      ? 'LOCAL 2P'
                      : `LVL ${activeLevel.id} · ${activeLevel.difficulty.toUpperCase()}`,
                  };
              return (
                <MobilePlayerRankStrip
                  slotPosition="top"
                  color={topSide}
                  name={topPlayer.name}
                  elo={topPlayer.elo}
                  fallbackRankLabel={topPlayer.fallback}
                  isActiveTurn={chessState.turn === topSide && chessState.outcome === 'ongoing'}
                  isThinking={!activeOnlineMatch && !isPassAndPlay && topSide === 'b' && isAiThinking}
                  inCheck={chessState.inCheck && chessState.turn === topSide && chessState.outcome === 'ongoing'}
                />
              );
            })()}
          </div>

          {/* Desktop Top Perimeter Bar (>= 1024px) */}
          <div className="hidden lg:flex items-start justify-between gap-4 w-full">
            {/* Top-Left Column: Level / Turn Plaque + PC Top-Left Ad Box directly underneath */}
            <div className="flex flex-col items-start gap-2.5">
              <div className="pointer-events-auto bg-[#141121]/95 border-2 border-[#383052] px-3.5 py-2 shadow-[0_4px_0_#07050c] flex items-center gap-3">
                <div className="flex flex-col">
                  <span className="text-[10px] font-mono-tabular font-semibold uppercase tracking-widest text-[#a69474]">
                    {activeOnlineMatch
                      ? `${activeOnlineMatch.isRanked ? 'ONLINE RANKED' : 'ONLINE CASUAL'} · ${activeTimeControl.categoryLabel.toUpperCase()} ${activeTimeControl.shortLabel} · ROOM ${
                          activeOnlineMatch.roomCode
                        } · TURN ${chessState.fullMoveNumber}`
                      : `LVL ${activeLevel.id}/${TOTAL_CAMPAIGN_LEVELS} · ${activeTimeControl.categoryLabel.toUpperCase()} ${activeTimeControl.shortLabel} · ${activeBoardTheme.name} · TURN ${chessState.fullMoveNumber}`}
                  </span>
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-display font-bold text-sm tracking-wide ${
                        chessState.turn === 'w' ? 'text-[#f5b83d]' : 'text-[#b469ff]'
                      }`}
                    >
                      {activeOnlineMatch
                        ? isWaitingForOpponent
                          ? 'Awaiting Challenger...'
                          : chessState.turn === 'w'
                          ? `${activeOnlineMatch.whiteName} (White)${
                              myOnlineColor === 'w' ? ' · YOUR TURN' : ''
                            }`
                          : `${activeOnlineMatch.blackName} (Black)${
                              myOnlineColor === 'b' ? ' · YOUR TURN' : ''
                            }`
                        : chessState.turn === 'w'
                        ? 'Order of Solaris (White)'
                        : isAiThinking
                        ? `${activeLevel.bossName} Pondering...`
                        : `${activeLevel.bossName} (Black)`}
                    </span>
                    {chessState.inCheck && chessState.outcome === 'ongoing' && (
                      <span className="text-xs font-mono-tabular font-bold text-[#ff4d6d] uppercase tracking-wider">
                        · IN CHECK!
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Center Top Contextual Banner (Armed Power Targeting or Cast Notice) */}
            {(armedPowerMeta || powerNotice) && (
              <div
                role="status"
                className="hidden md:flex items-center gap-2.5 pointer-events-auto bg-[#141121]/95 border-2 px-3.5 py-2 shadow-[0_4px_0_#07050c] text-xs"
                style={{
                  borderColor: armedPowerMeta ? armedPowerMeta.accentColor : '#f5b83d',
                }}
              >
                {armedPowerMeta ? (
                  <>
                    <PowerIconSvg powerId={armedPowerMeta.id} />
                    <div>
                      <span className="font-display font-bold text-[#faf5e8]">
                        {armedPowerMeta.name}:
                      </span>{' '}
                      <span className="text-[#dfd3b8]">
                        {armedPower === 'shadow_swap' && swapSourceSquare
                          ? 'Now select a second friendly non-King unit to swap positions.'
                          : armedPower === 'soul_revive' && revivablePreviewPiece
                          ? `Select an empty home tile to revive ${
                              FANTASY_UNIT_LORE[chessState.turn][revivablePreviewPiece.piece.type]
                                .title
                            }.`
                          : armedPowerMeta.targetingHint}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setArmedPower(null);
                        setSwapSourceSquare(null);
                        soundEngine.playPowerCancel();
                      }}
                      className="ml-2 px-2 py-0.5 bg-[#2a2240] text-[#faf5e8] border border-[#6e5d8f] cursor-pointer text-[11px]"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <span className="font-semibold text-[#f5b83d]">{powerNotice}</span>
                )}
              </div>
            )}

            {/* Top-Right Column: Utility Buttons + Mobile Top-Right Horizontal Ad Rectangle */}
            <div className="flex flex-col items-end gap-2.5 min-w-0 flex-1 lg:flex-initial">
              {/* Top-Right Utility Icon Buttons: Tutorial [T], Board Theme [B], Ambience, Mute [M], Pause [P], Restart [R] */}
              <div className="pointer-events-auto flex items-center justify-end gap-1.5 sm:gap-2">
              <button
                type="button"
                tabIndex={-1}
                aria-label="Open Sanctum Tutorial [T]"
                title="Open Sanctum Tutorial [T]"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowTutorial(true);
                  soundEngine.playTutorialStep();
                }}
                className="w-9 h-9 flex items-center justify-center bg-[#141121]/95 border-2 border-[#383052] hover:border-[#f5b83d] shadow-[0_4px_0_#07050c] cursor-pointer"
              >
                <HudSvgIcons.TutorialBook />
              </button>

              <button
                type="button"
                tabIndex={-1}
                aria-label={`Switch Board Theme [B] (${activeBoardTheme.name})`}
                title={`Switch Board Theme [B] (${activeBoardTheme.name})`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleCycleBoardTheme();
                }}
                className="h-9 px-2.5 flex items-center gap-1.5 bg-[#141121]/95 border-2 border-[#383052] hover:border-[#f5b83d] shadow-[0_4px_0_#07050c] cursor-pointer text-xs text-[#dfd3b8] whitespace-nowrap shrink-0"
              >
                <HudSvgIcons.BoardPalette />
                <span className="hidden xl:inline">{activeBoardTheme.name.split(' ')[0]}</span>
              </button>

              <div className="hidden sm:flex items-center bg-[#141121]/95 border-2 border-[#383052] p-0.5 shadow-[0_4px_0_#07050c]">
                <span className="px-2 text-[#f5b83d]" title="Sanctum Ambience">
                  <HudSvgIcons.HearthFlame />
                </span>
                {(
                  [
                    { id: 'sanctum_hearth', label: 'Hearth' },
                    { id: 'arcane_observatory', label: 'Astral' },
                    { id: 'silent', label: 'Off' },
                  ] as { id: AmbientPreset; label: string }[]
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setAmbientPreset(preset.id);
                      soundEngine.setAmbientPreset(preset.id);
                    }}
                    className={`px-2 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      ambientPreset === preset.id
                        ? 'bg-[#d99b26] text-[#09070f] font-bold'
                        : 'text-[#bfb399] hover:text-[#faf5e8]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                tabIndex={-1}
                aria-label={isMuted ? 'Unmute Audio [M]' : 'Mute Audio [M]'}
                title={isMuted ? 'Unmute Audio [M]' : 'Mute Audio [M]'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleToggleMute();
                }}
                className="w-9 h-9 flex items-center justify-center bg-[#141121]/95 border-2 border-[#383052] hover:border-[#f5b83d] shadow-[0_4px_0_#07050c] cursor-pointer"
              >
                <HudSvgIcons.Mute muted={isMuted} />
              </button>

              <button
                type="button"
                tabIndex={-1}
                disabled={isWaitingForOpponent}
                aria-label="Pause Game [P]"
                title="Pause Game [P]"
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleTogglePause();
                }}
                className="w-9 h-9 flex items-center justify-center bg-[#141121]/95 border-2 border-[#383052] hover:border-[#f5b83d] disabled:opacity-40 disabled:cursor-not-allowed shadow-[0_4px_0_#07050c] cursor-pointer"
              >
                <HudSvgIcons.Pause />
              </button>

              {!isOnlineMode && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Restart Match [R]"
                  title="Restart Match [R]"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    startOrResetGame();
                  }}
                  className="w-9 h-9 flex items-center justify-center bg-[#141121]/95 border-2 border-[#383052] hover:border-[#f5b83d] shadow-[0_4px_0_#07050c] cursor-pointer"
                >
                  <HudSvgIcons.Restart />
                </button>
              )}
              </div>
            </div>
          </div>

          {/* Desktop Active Board Top Centered 728x90 Mondiad Leaderboard Banner (>= 1024px) */}
          {isDesktopMatchHud && (
            <div className="hidden lg:flex w-full justify-center shrink-0 mt-1.5 mb-1 pointer-events-auto">
              <AdCornerSlot
                placement="ingame_pc_top_left"
                variant="banner"
                lockedForMatch={false}
                onInspectSlot={setInspectedSponsor}
                className="w-full max-w-[768px]"
              />
            </div>
          )}

          {/* Middle Perimeter Row: Side HUD Docks + Two Empty Board-Side Vertical Ad Corridors */}
          <div className="flex items-center justify-between w-full my-auto min-h-0 pointer-events-none">
            {/* Left Sovereign, Mana, & Unit Inspector Dock */}
            <aside
              aria-label="Sovereign Status and Unit Lore"
              className="hidden lg:flex w-[248px] xl:w-[260px] shrink-0 max-h-full overflow-y-auto flex-col gap-2.5 pointer-events-auto"
            >
              {/* Black Sovereign Plaque */}
              <div
                className={`p-3 bg-[#141121]/95 border-2 transition-colors shadow-[0_4px_0_#07050c] ${
                  chessState.turn === 'b' ? 'border-[#b469ff]' : 'border-[#322a47]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <FactionPortraitSvg
                    color="b"
                    isTurn={chessState.turn === 'b'}
                    inCheck={chessState.inCheck && chessState.turn === 'b'}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-semibold uppercase tracking-widest text-[#b469ff] flex items-center justify-between gap-1">
                      <span className="truncate">
                        {activeOnlineMatch
                          ? myOnlineColor === 'b'
                            ? 'UMBRALIS (YOU)'
                            : 'UMBRALIS CHALLENGER'
                          : activeLevel.bossTitle}
                      </span>
                      {activeOnlineMatch && activeOnlineMatch.blackUid && (
                        <RankBadge elo={activeOnlineMatch.blackElo} compact />
                      )}
                    </div>
                    <div className="font-display font-bold text-sm text-[#faf5e8] truncate">
                      {activeOnlineMatch
                        ? activeOnlineMatch.blackName || 'Awaiting Opponent...'
                        : activeLevel.bossName}
                    </div>
                    <div className="flex items-center gap-1 mt-1">
                      {renderVitalityPips(materialBalance.blackPoints, 'b')}
                      <span className="ml-1 text-xs font-mono-tabular font-bold text-[#dfd3b8]">
                        {materialBalance.blackPoints} PT
                      </span>
                    </div>
                  </div>
                </div>

                {/* Black Live Chess Clock */}
                {activeTimeControl.clockMode !== 'none' && (() => {
                  const isBlackFlagged = clocksMs.b === 0;
                  const isBlackCritical = clocksMs.b > 0 && clocksMs.b < 10_000;
                  const isBlackCriticalActive =
                    isBlackCritical && chessState.turn === 'b' && isClockActivelyTicking;
                  const isBlackLow = clocksMs.b <= activeTimeControl.lowTimeThresholdMs;
                  return (
                    <div
                      aria-label={`Black Clock: ${formatChessClock(clocksMs.b, activeTimeControl)}`}
                      className={`mt-2 px-2.5 py-1.5 border flex items-center justify-between transition-colors ${
                        isBlackCriticalActive
                          ? 'clock-critical-flash border-[#ef4444]'
                          : isBlackCritical || isBlackFlagged
                          ? 'bg-[#2f0d16] border-[#ef4444]'
                          : chessState.turn === 'b' && isBlackLow
                          ? 'bg-[#2b1218] border-[#ff5c39]'
                          : chessState.turn === 'b'
                          ? 'bg-[#211938] border-[#b469ff]'
                          : 'bg-[#100d1a] border-[#29223b]'
                      }`}
                    >
                      <span className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#bfb399]">
                        {activeTimeControl.categoryLabel}
                        {isBlackFlagged ? (
                          <span className="ml-1.5 font-extrabold text-[#ff4d6d]">FLAG</span>
                        ) : isBlackCritical ? (
                          <span
                            className={`ml-1.5 font-extrabold ${
                              isBlackCriticalActive ? 'clock-critical-text' : 'text-[#ff4d6d]'
                            }`}
                          >
                            &lt;10S
                          </span>
                        ) : (
                          chessState.turn === 'b' &&
                          isBlackLow && (
                            <span className="ml-1.5 font-bold text-[#ff6b4a]">LOW</span>
                          )
                        )}
                      </span>
                      <span
                        className={`font-mono-tabular font-extrabold text-base tracking-wider leading-none ${
                          isBlackCriticalActive
                            ? 'clock-critical-text'
                            : isBlackCritical || isBlackFlagged
                            ? 'text-[#ff4d6d]'
                            : isBlackLow
                            ? 'text-[#ff6b4a]'
                            : chessState.turn === 'b'
                            ? 'text-[#faf5e8]'
                            : 'text-[#9e9278]'
                        }`}
                      >
                        {formatChessClock(clocksMs.b, activeTimeControl)}
                      </span>
                    </div>
                  );
                })()}

                {/* Black Mana Bar */}
                <div className="mt-2 pt-1.5 border-t border-[#29223b] flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-wider text-[#9e9278]">
                    MANA
                  </span>
                  <div className="flex items-center gap-1">
                    {renderManaCrystals(chessState.mana.b, chessState.maxMana, 'b')}
                    <span className="ml-1 text-[11px] font-mono-tabular font-bold text-[#c084fc]">
                      {chessState.mana.b}/{chessState.maxMana}
                    </span>
                  </div>
                </div>

                <div className="mt-1.5 pt-1.5 border-t border-[#29223b] flex items-center justify-between text-xs">
                  <span className="text-[10px] uppercase tracking-wider text-[#9e9278]">
                    TROPHIES ({chessState.capturedByBlack.length})
                  </span>
                  <div className="flex items-center gap-0.5 overflow-hidden">
                    {chessState.capturedByBlack.slice(-8).map((p, idx) => (
                      <MiniPieceIconSvg key={idx} type={p.type} color={p.color} />
                    ))}
                  </div>
                </div>
              </div>

              {/* Tactical Unit Inspector Card */}
              <div className="p-3 bg-[#141121]/95 border-2 border-[#383052] shadow-[0_4px_0_#07050c]">
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-widest text-[#a69474]">
                  <span>SANCTUM INSPECTOR</span>
                  <span className="font-mono-tabular text-[#f5b83d]">
                    [{coordToAlgebraic(inspectedSquare).toUpperCase()}]
                  </span>
                </div>
                {inspectedPiece && inspectedLore ? (
                  <div className="mt-1.5 space-y-1">
                    <div className="font-display font-bold text-sm text-[#faf5e8] flex items-center justify-between">
                      <span className="truncate">{inspectedLore.title}</span>
                      <span className="text-xs font-mono-tabular text-[#f5b83d] shrink-0">
                        {inspectedLore.value > 0 ? `${inspectedLore.value} VAL` : 'CROWN'}
                      </span>
                    </div>
                    <div className="text-xs text-[#bfb399]">
                      {inspectedLore.role} ·{' '}
                      <span className="text-[#3be8ff]">{inspectedLore.moveClue}</span>
                    </div>
                    {((inspectedPiece.shieldTurns ?? 0) > 0 ||
                      (inspectedPiece.frozenTurns ?? 0) > 0) && (
                      <div className="text-[11px] font-semibold pt-0.5">
                        {(inspectedPiece.shieldTurns ?? 0) > 0 && (
                          <span className="text-[#f5b83d]">⛨ Aegis Shielded </span>
                        )}
                        {(inspectedPiece.frozenTurns ?? 0) > 0 && (
                          <span className="text-[#67d4ff]">❄ Frostbound</span>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mt-1.5 text-xs text-[#8c8068]">
                    Empty Tile · Select a unit or arm an Arcane Power [1–6].
                  </div>
                )}
              </div>

              {/* Solaris (White) Sovereign Plaque */}
              <div
                className={`p-3 bg-[#141121]/95 border-2 transition-colors shadow-[0_4px_0_#07050c] ${
                  chessState.turn === 'w' ? 'border-[#f5b83d]' : 'border-[#322a47]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <FactionPortraitSvg
                    color="w"
                    isTurn={chessState.turn === 'w'}
                    inCheck={chessState.inCheck && chessState.turn === 'w'}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-semibold uppercase tracking-widest text-[#f5b83d] flex items-center justify-between gap-1">
                      <span className="truncate">
                        {activeOnlineMatch
                          ? myOnlineColor === 'w'
                            ? 'SOLARIS (YOU)'
                            : 'SOLARIS HOST'
                          : 'ORDER OF SOLARIS'}
                      </span>
                      {activeOnlineMatch && (
                        <RankBadge elo={activeOnlineMatch.whiteElo} compact />
                      )}
                    </div>
                    <div className="font-display font-bold text-sm text-[#faf5e8] truncate">
                      {activeOnlineMatch
                        ? activeOnlineMatch.whiteName
                        : playerProfile
                        ? playerProfile.displayName
                        : 'King Aurelius IV'}
                    </div>
                    <div className="flex items-center gap-1 mt-1">
                      {renderVitalityPips(materialBalance.whitePoints, 'w')}
                      <span className="ml-1 text-xs font-mono-tabular font-bold text-[#dfd3b8]">
                        {materialBalance.whitePoints} PT
                      </span>
                    </div>
                  </div>
                </div>

                {/* White Live Chess Clock */}
                {activeTimeControl.clockMode !== 'none' && (() => {
                  const isWhiteFlagged = clocksMs.w === 0;
                  const isWhiteCritical = clocksMs.w > 0 && clocksMs.w < 10_000;
                  const isWhiteCriticalActive =
                    isWhiteCritical && chessState.turn === 'w' && isClockActivelyTicking;
                  const isWhiteLow = clocksMs.w <= activeTimeControl.lowTimeThresholdMs;
                  return (
                    <div
                      aria-label={`White Clock: ${formatChessClock(clocksMs.w, activeTimeControl)}`}
                      className={`mt-2 px-2.5 py-1.5 border flex items-center justify-between transition-colors ${
                        isWhiteCriticalActive
                          ? 'clock-critical-flash border-[#ef4444]'
                          : isWhiteCritical || isWhiteFlagged
                          ? 'bg-[#2f0d16] border-[#ef4444]'
                          : chessState.turn === 'w' && isWhiteLow
                          ? 'bg-[#2b1218] border-[#ff5c39]'
                          : chessState.turn === 'w'
                          ? 'bg-[#261f38] border-[#f5b83d]'
                          : 'bg-[#100d1a] border-[#29223b]'
                      }`}
                    >
                      <span className="text-[10px] font-mono-tabular uppercase tracking-wider text-[#bfb399]">
                        {activeTimeControl.categoryLabel}
                        {isWhiteFlagged ? (
                          <span className="ml-1.5 font-extrabold text-[#ff4d6d]">FLAG</span>
                        ) : isWhiteCritical ? (
                          <span
                            className={`ml-1.5 font-extrabold ${
                              isWhiteCriticalActive ? 'clock-critical-text' : 'text-[#ff4d6d]'
                            }`}
                          >
                            &lt;10S
                          </span>
                        ) : (
                          chessState.turn === 'w' &&
                          isWhiteLow && (
                            <span className="ml-1.5 font-bold text-[#ff6b4a]">LOW</span>
                          )
                        )}
                      </span>
                      <span
                        className={`font-mono-tabular font-extrabold text-base tracking-wider leading-none ${
                          isWhiteCriticalActive
                            ? 'clock-critical-text'
                            : isWhiteCritical || isWhiteFlagged
                            ? 'text-[#ff4d6d]'
                            : isWhiteLow
                            ? 'text-[#ff6b4a]'
                            : chessState.turn === 'w'
                            ? 'text-[#faf5e8]'
                            : 'text-[#9e9278]'
                        }`}
                      >
                        {formatChessClock(clocksMs.w, activeTimeControl)}
                      </span>
                    </div>
                  );
                })()}

                {/* White Mana Bar */}
                <div className="mt-2 pt-1.5 border-t border-[#29223b] flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-wider text-[#9e9278]">
                    MANA
                  </span>
                  <div className="flex items-center gap-1">
                    {renderManaCrystals(chessState.mana.w, chessState.maxMana, 'w')}
                    <span className="ml-1 text-[11px] font-mono-tabular font-bold text-[#3be8ff]">
                      {chessState.mana.w}/{chessState.maxMana}
                    </span>
                  </div>
                </div>

                <div className="mt-1.5 pt-1.5 border-t border-[#29223b] flex items-center justify-between text-xs">
                  <span className="text-[10px] uppercase tracking-wider text-[#9e9278]">
                    TROPHIES ({chessState.capturedByWhite.length})
                  </span>
                  <div className="flex items-center gap-0.5 overflow-hidden">
                    {chessState.capturedByWhite.slice(-8).map((p, idx) => (
                      <MiniPieceIconSvg key={idx} type={p.type} color={p.color} />
                    ))}
                  </div>
                </div>
              </div>
            </aside>

            {/* Two Empty Board-Side Vertical Ad Boxes (strictly clear of chessboard & HUD) */}
            <div className="flex-1 min-w-0 flex items-center justify-center pointer-events-none">
              {boardSideMetrics.showSideAds && (
                <>
                  <div className="flex-1 min-w-0 flex items-center justify-center px-2 lg:px-3">
                    <AdCornerSlot
                      placement="ingame_board_left"
                      variant="side"
                      lockedForMatch={isMatchActivelyPlaying}
                      onInspectSlot={setInspectedSponsor}
                      className="w-full max-w-[180px] xl:max-w-[200px] h-[clamp(220px,56vh,520px)]"
                    />
                  </div>
                  <div
                    aria-hidden="true"
                    className="shrink-0 pointer-events-none"
                    style={{ width: boardSideMetrics.spacerWidth }}
                  />
                  <div className="flex-1 min-w-0 flex items-center justify-center px-2 lg:px-3">
                    <AdCornerSlot
                      placement="ingame_board_right"
                      variant="side"
                      lockedForMatch={isMatchActivelyPlaying}
                      onInspectSlot={setInspectedSponsor}
                      className="w-full max-w-[180px] xl:max-w-[200px] h-[clamp(220px,56vh,520px)]"
                    />
                  </div>
                </>
              )}
            </div>

            {/* Right Arcane Powers Deck, Battle Chronicle, & Tactical Commands */}
            <aside
              aria-label="Arcane Powers and Battle Chronicle"
              className="hidden lg:flex w-[256px] xl:w-[268px] shrink-0 flex-col gap-2.5 pointer-events-auto"
            >
              {/* Arcane Powers Deck */}
              <div className="p-2.5 bg-[#141121]/95 border-2 border-[#383052] shadow-[0_4px_0_#07050c]">
                <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-[#29223b]">
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-[#3be8ff]">
                    POWERS (1×/MATCH)
                  </span>
                  <span className="text-[11px] font-mono-tabular font-bold text-[#3be8ff]">
                    {chessState.mana[myOnlineColor ?? (isPassAndPlay ? chessState.turn : 'w')]}/
                    {chessState.maxMana} MANA
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {ARCANE_POWERS.map((pwr) => {
                    const viewerColor: PieceColor =
                      myOnlineColor ?? (isPassAndPlay ? chessState.turn : 'w');
                    const avail = getPowerAvailability(chessState, pwr.id, viewerColor);
                    const affordable =
                      avail.canCast && canControlActiveTurn && !isAiThinking;
                    const isArmed = armedPower === pwr.id;
                    const tooltipText = avail.isUsed
                      ? `${pwr.name} — Already used this match (1× per match).`
                      : avail.isTurnLocked
                      ? `${pwr.name} (${pwr.manaCost}M) — Unlocks on Turn ${avail.minTurn} (${avail.turnsRemaining} turns remaining).`
                      : `${pwr.name} (${pwr.manaCost} Mana · 1×/match) — ${pwr.targetingHint}`;
                    return (
                      <button
                        key={pwr.id}
                        type="button"
                        onClick={() => handleArmPower(pwr.id)}
                        disabled={!affordable && !isArmed}
                        aria-pressed={isArmed}
                        title={tooltipText}
                        className={`p-2 text-left border-2 transition-colors cursor-pointer disabled:cursor-not-allowed ${
                          isArmed
                            ? 'bg-[#281f42] text-[#ffffff]'
                            : avail.isUsed
                            ? 'bg-[#100d1a] border-[#251f38] text-[#78708a] opacity-55'
                            : avail.isTurnLocked
                            ? 'bg-[#1a1426] border-[#42322a] text-[#cfc2a8] opacity-60'
                            : 'bg-[#1a152b] border-[#322a47] hover:border-[#6e5d8f] text-[#faf5e8] disabled:opacity-45'
                        }`}
                        style={{
                          borderColor: isArmed ? pwr.accentColor : undefined,
                        }}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1 min-w-0">
                            <PowerIconSvg powerId={pwr.id} />
                            <span
                              className={`font-display font-bold text-[11px] truncate ${
                                avail.isUsed ? 'line-through' : ''
                              }`}
                            >
                              {pwr.name.split(' ')[0]}
                            </span>
                          </div>
                          {avail.isUsed ? (
                            <span className="text-[9px] font-mono-tabular font-bold uppercase text-[#8c809e] shrink-0">
                              USED
                            </span>
                          ) : avail.isTurnLocked ? (
                            <span className="text-[10px] font-mono-tabular font-bold text-[#f5b83d] shrink-0">
                              T{avail.minTurn}
                            </span>
                          ) : (
                            <span className="text-[10px] font-mono-tabular font-bold text-[#3be8ff] shrink-0">
                              {pwr.manaCost}M
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[#bfb399] mt-0.5 whitespace-nowrap truncate">
                          {avail.isUsed
                            ? `[${pwr.hotkey}] Used`
                            : avail.isTurnLocked
                            ? `[${pwr.hotkey}] Unlocks T${avail.minTurn}`
                            : `[${pwr.hotkey}] ${pwr.shortDesc}`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Algebraic Move Chronicle */}
              <div className="p-2.5 bg-[#141121]/95 border-2 border-[#383052] shadow-[0_4px_0_#07050c] flex flex-col h-[146px]">
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#29223b]">
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-[#a69474]">
                    BATTLE CHRONICLE
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs font-mono-tabular font-bold text-[#f5b83d]">
                      {chessState.history.length} PLY
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoveHistory(true);
                        soundEngine.playSelect();
                      }}
                      aria-label="Show Move History"
                      title="Open full Move History"
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#231d38] hover:bg-[#322952] border border-[#5a4c82] hover:border-[#f5b83d] text-[10px] font-semibold uppercase tracking-wider text-[#faf5e8] cursor-pointer whitespace-nowrap"
                    >
                      <HudSvgIcons.MoveHistory />
                      <span>History</span>
                    </button>
                  </div>
                </div>

                <div
                  data-testid="move-chronicle"
                  className="flex-1 overflow-y-auto py-1 space-y-0.5 text-xs font-mono-tabular"
                >
                  {pairedMoveHistory.length === 0 ? (
                    <div className="text-[#8c8068] text-xs py-5 text-center font-sans">
                      Awaiting opening decree...
                    </div>
                  ) : (
                    pairedMoveHistory.map((pair) => {
                      const renderMoveCell = (move: ChessMove | undefined, baseTextClass: string) => {
                        if (!move) {
                          return <span className={`col-span-3 ${baseTextClass}`} />;
                        }
                        const powerMeta = move.powerId ? getPowerMeta(move.powerId) : null;
                        const isCastle = Boolean(move.isCastleKingside || move.isCastleQueenside);
                        const isPromotion = Boolean(move.promotion);
                        const isEnPassant = Boolean(move.isEnPassant);
                        const isCheckmate = Boolean(move.resultsInCheckmate || move.san.endsWith('#'));

                        let iconNode: React.ReactNode = null;
                        let actionTitle = move.san;
                        let toneClass = baseTextClass;

                        if (powerMeta && move.powerId) {
                          iconNode = <PowerIconSvg powerId={move.powerId} className="w-3 h-3 shrink-0" />;
                          actionTitle = `Arcane Power: ${powerMeta.name} (${move.san})`;
                          toneClass = 'text-[#67e8f9] font-semibold';
                        } else if (isPromotion) {
                          iconNode = <ChronicleSpecialIconSvg kind="promotion" className="w-3 h-3 shrink-0" />;
                          actionTitle = `Pawn Promotion (${move.san})`;
                          toneClass = 'text-[#fde047] font-semibold';
                        } else if (isCastle) {
                          iconNode = <ChronicleSpecialIconSvg kind="castle" className="w-3 h-3 shrink-0" />;
                          actionTitle = move.isCastleQueenside
                            ? `Queenside Castling (${move.san})`
                            : `Kingside Castling (${move.san})`;
                          toneClass = 'text-[#f5b83d] font-semibold';
                        } else if (isEnPassant) {
                          iconNode = <ChronicleSpecialIconSvg kind="en_passant" className="w-3 h-3 shrink-0" />;
                          actionTitle = `En Passant (${move.san})`;
                          toneClass = 'text-[#3be8ff] font-medium';
                        } else if (isCheckmate) {
                          iconNode = <ChronicleSpecialIconSvg kind="checkmate" className="w-3 h-3 shrink-0" />;
                          actionTitle = `Checkmate (${move.san})`;
                          toneClass = 'text-[#ff6b81] font-bold';
                        }

                        return (
                          <span
                            title={actionTitle}
                            className={`col-span-3 inline-flex items-center gap-1 min-w-0 ${toneClass}`}
                          >
                            {iconNode}
                            <span className="truncate">{move.san}</span>
                          </span>
                        );
                      };

                      return (
                        <div
                          key={pair.turnNum}
                          className="grid grid-cols-7 items-center px-1.5 py-0.5 odd:bg-[#1b172b]/60"
                        >
                          <span className="col-span-1 text-[#8c8068]">{pair.turnNum}.</span>
                          {renderMoveCell(pair.white, 'text-[#faf5e8] font-medium')}
                          {renderMoveCell(pair.black, 'text-[#b469ff] font-medium')}
                        </div>
                      );
                    })
                  )}
                  <div ref={moveListEndRef} />
                </div>
              </div>

              {/* Tactical Oracle Hint Readout */}
              {tacticalHint && !isOnlineMode && (
                <div
                  role="status"
                  className="p-2 bg-[#13222e]/95 border-2 border-[#3be8ff] text-xs text-[#e0faff] shadow-[0_4px_0_#07050c]"
                >
                  <div className="text-[10px] font-bold uppercase tracking-widest text-[#3be8ff]">
                    ASTRAL ORACLE DECREE
                  </div>
                  <div className="mt-0.5 leading-snug">{tacticalHint.reason}</div>
                </div>
              )}

              {/* Tactical Action Buttons */}
              {isOnlineMode ? (
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyRoomCode}
                    className="flex flex-col items-center justify-center gap-1 py-2 px-2 bg-[#141121]/95 border-2 border-[#383052] hover:border-[#3be8ff] text-xs font-medium text-[#faf5e8] shadow-[0_4px_0_#07050c] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <HudSvgIcons.OnlineDuel />
                    <span>{copiedRoomCode ? 'Copied' : activeOnlineMatch?.roomCode}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResignOnlineMatch}
                    disabled={isResigningOnline || activeOnlineMatch?.status !== 'active'}
                    className="flex flex-col items-center justify-center gap-1 py-2 px-2 bg-[#21111d]/95 border-2 border-[#6e2d42] hover:border-[#ff4d6d] disabled:opacity-40 text-xs font-medium text-[#ff9bb0] shadow-[0_4px_0_#07050c] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <HudSvgIcons.ResignFlag />
                    <span>Resign</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleFlip}
                    className="flex flex-col items-center justify-center gap-1 py-2 px-2 bg-[#141121]/95 border-2 border-[#383052] hover:border-[#f5b83d] text-xs font-medium text-[#faf5e8] shadow-[0_4px_0_#07050c] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <HudSvgIcons.FlipBoard />
                    <span>Flip [F]</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={handleRequestHint}
                    disabled={isAiThinking || chessState.outcome !== 'ongoing'}
                    className="flex flex-col items-center justify-center gap-1 py-2 px-2 bg-[#141121]/95 border-2 border-[#383052] hover:border-[#3be8ff] disabled:opacity-40 text-xs font-medium text-[#faf5e8] shadow-[0_4px_0_#07050c] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <HudSvgIcons.HintScroll />
                    <span>Hint [H]</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleUndoMove}
                    disabled={stateSnapshots.length === 0 || isAiThinking}
                    className="flex flex-col items-center justify-center gap-1 py-2 px-2 bg-[#141121]/95 border-2 border-[#383052] hover:border-[#f5b83d] disabled:opacity-40 text-xs font-medium text-[#faf5e8] shadow-[0_4px_0_#07050c] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <HudSvgIcons.UndoHourglass />
                    <span>Undo [Z]</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleFlip}
                    className="flex flex-col items-center justify-center gap-1 py-2 px-2 bg-[#141121]/95 border-2 border-[#383052] hover:border-[#f5b83d] text-xs font-medium text-[#faf5e8] shadow-[0_4px_0_#07050c] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <HudSvgIcons.FlipBoard />
                    <span>Flip [F]</span>
                  </button>
                </div>
              )}
            </aside>
          </div>

          {/* PC Bottom-Left Ad Box (below White Sovereign card, strictly clear of chessboard) */}
          <div className="hidden lg:flex [@media(max-height:650px)]:hidden items-end justify-start w-full pointer-events-none">
            <AdCornerSlot
              placement="ingame_pc_bottom_left"
              variant="pc_box"
              lockedForMatch={isMatchActivelyPlaying}
              onInspectSlot={setInspectedSponsor}
              className="w-[248px] xl:w-[260px]"
            />
          </div>

          {/* Mobile / Tablet Bottom Zone (< 1024px): Player Name & Rank Strip + 5 Icon Buttons + Timer/Action Bar + 6 Ability Slots */}
          <div
            ref={mobileBottomBarRef}
            className="flex lg:hidden flex-col w-full shrink-0 pointer-events-none"
          >
            {/* Player Name & Rank Strip directly below A-H coordinate labels */}
            {(() => {
              const bottomSide: PieceColor = activeOnlineMatch ? myOnlineColor ?? 'w' : 'w';
              const bottomPlayer = activeOnlineMatch
                ? bottomSide === 'w'
                  ? {
                      name: activeOnlineMatch.whiteName || 'White',
                      elo: activeOnlineMatch.whiteUid ? activeOnlineMatch.whiteElo : null,
                      fallback: 'HOST',
                    }
                  : {
                      name: activeOnlineMatch.blackName || 'Black',
                      elo: activeOnlineMatch.blackUid ? activeOnlineMatch.blackElo : null,
                      fallback: 'CHALLENGER',
                    }
                : {
                    name: playerProfile
                      ? playerProfile.displayName
                      : isPassAndPlay
                      ? 'Player 1'
                      : 'Order of Solaris',
                    elo: playerProfile ? playerProfile.elo : null,
                    fallback: isPassAndPlay ? 'LOCAL 1P' : 'UNRANKED',
                  };
              return (
                <MobilePlayerRankStrip
                  slotPosition="bottom"
                  color={bottomSide}
                  name={bottomPlayer.name}
                  elo={bottomPlayer.elo}
                  fallbackRankLabel={bottomPlayer.fallback}
                  isActiveTurn={chessState.turn === bottomSide && chessState.outcome === 'ongoing'}
                  inCheck={chessState.inCheck && chessState.turn === bottomSide && chessState.outcome === 'ongoing'}
                />
              );
            })()}
            {/* Compact Centered Row of 5 Utility Icon Buttons directly below player strip */}
            <div className="h-[42px] shrink-0 my-[6px] flex items-center justify-center gap-3 pointer-events-auto">
              <button
                type="button"
                tabIndex={-1}
                aria-label="Open Sanctum Tutorial [T]"
                title="Open Sanctum Tutorial [T]"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowTutorial(true);
                  soundEngine.playTutorialStep();
                }}
                className="w-10 h-10 flex items-center justify-center bg-[#141121]/95 border-2 border-[#383052] hover:border-[#f5b83d] shadow-[0_3px_0_#07050c] cursor-pointer shrink-0"
              >
                <HudSvgIcons.TutorialBook />
              </button>

              <button
                type="button"
                tabIndex={-1}
                aria-label={`Switch Board Theme [B] (${activeBoardTheme.name})`}
                title={`Switch Board Theme [B] (${activeBoardTheme.name})`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleCycleBoardTheme();
                }}
                className="w-10 h-10 flex items-center justify-center bg-[#141121]/95 border-2 border-[#383052] hover:border-[#f5b83d] shadow-[0_3px_0_#07050c] cursor-pointer shrink-0"
              >
                <HudSvgIcons.BoardPalette />
              </button>

              <button
                type="button"
                tabIndex={-1}
                aria-label={isMuted ? 'Unmute Audio [M]' : 'Mute Audio [M]'}
                title={isMuted ? 'Unmute Audio [M]' : 'Mute Audio [M]'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleToggleMute();
                }}
                className="w-10 h-10 flex items-center justify-center bg-[#141121]/95 border-2 border-[#383052] hover:border-[#f5b83d] shadow-[0_3px_0_#07050c] cursor-pointer shrink-0"
              >
                <HudSvgIcons.Mute muted={isMuted} />
              </button>

              <button
                type="button"
                tabIndex={-1}
                disabled={isWaitingForOpponent}
                aria-label="Pause Game [P]"
                title="Pause Game [P]"
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleTogglePause();
                }}
                className="w-10 h-10 flex items-center justify-center bg-[#141121]/95 border-2 border-[#383052] hover:border-[#f5b83d] disabled:opacity-40 disabled:cursor-not-allowed shadow-[0_3px_0_#07050c] cursor-pointer shrink-0"
              >
                <HudSvgIcons.Pause />
              </button>

              {!isOnlineMode && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Restart Match [R]"
                  title="Restart Match [R]"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    startOrResetGame();
                  }}
                  className="w-10 h-10 flex items-center justify-center bg-[#141121]/95 border-2 border-[#383052] hover:border-[#f5b83d] shadow-[0_3px_0_#07050c] cursor-pointer shrink-0"
                >
                  <HudSvgIcons.Restart />
                </button>
              )}
            </div>

            {/* Compact Bottom Bar for Mobile / Tablet (< 1024px) */}
            <div className="flex flex-col gap-1.5 pointer-events-auto bg-[#141121]/95 border-2 border-[#383052] px-2 sm:px-2.5 py-2 shadow-[0_4px_0_#07050c]">
              <div className="flex items-center justify-between gap-1 sm:gap-2 min-w-0">
                <div className="flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs font-mono-tabular shrink-0">
                  {activeTimeControl.clockMode !== 'none' && (() => {
                    const wCrit = clocksMs.w > 0 && clocksMs.w < 10_000;
                    const wCritActive = wCrit && chessState.turn === 'w' && isClockActivelyTicking;
                    const bCrit = clocksMs.b > 0 && clocksMs.b < 10_000;
                    const bCritActive = bCrit && chessState.turn === 'b' && isClockActivelyTicking;
                    return (
                      <>
                        <span
                          className={`font-bold px-0.5 sm:px-1 py-0.5 ${
                            wCritActive
                              ? 'border border-[#ef4444] clock-critical-flash clock-critical-text'
                              : wCrit || clocksMs.w === 0
                              ? 'bg-[#2f0d16] border border-[#ef4444] text-[#ff4d6d]'
                              : clocksMs.w <= activeTimeControl.lowTimeThresholdMs
                              ? 'text-[#ff6b4a]'
                              : 'text-[#f5b83d]'
                          }`}
                        >
                          W {formatChessClock(clocksMs.w, activeTimeControl)}
                        </span>
                        <span
                          className={`font-bold px-0.5 sm:px-1 py-0.5 ${
                            bCritActive
                              ? 'border border-[#ef4444] clock-critical-flash clock-critical-text'
                              : bCrit || clocksMs.b === 0
                              ? 'bg-[#2f0d16] border border-[#ef4444] text-[#ff4d6d]'
                              : clocksMs.b <= activeTimeControl.lowTimeThresholdMs
                              ? 'text-[#ff6b4a]'
                              : 'text-[#b469ff]'
                          }`}
                        >
                          B {formatChessClock(clocksMs.b, activeTimeControl)}
                        </span>
                      </>
                    );
                  })()}
                  <span className="text-[#3be8ff] font-bold">
                    M:{chessState.mana[myOnlineColor ?? (isPassAndPlay ? chessState.turn : 'w')]}/
                    {chessState.maxMana}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMoveHistory(true);
                      soundEngine.playSelect();
                    }}
                    aria-label="Show Move History"
                    className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-1 bg-[#1b162d] border border-[#5a4c82] hover:border-[#f5b83d] text-[11px] sm:text-xs text-[#faf5e8] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <HudSvgIcons.MoveHistory />
                    <span>Moves</span>
                  </button>
                  {isOnlineMode ? (
                    <button
                      type="button"
                      onClick={handleResignOnlineMatch}
                      disabled={isResigningOnline || activeOnlineMatch?.status !== 'active'}
                      className="px-1.5 sm:px-2 py-1 bg-[#2a1520] border border-[#ff4d6d] disabled:opacity-40 text-[11px] sm:text-xs text-[#ff9bb0] whitespace-nowrap shrink-0"
                    >
                      Resign
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={handleRequestHint}
                        disabled={isAiThinking || chessState.outcome !== 'ongoing'}
                        className="px-1.5 sm:px-2 py-1 bg-[#1b162d] border border-[#3be8ff] disabled:opacity-40 text-[11px] sm:text-xs text-[#e0faff] whitespace-nowrap shrink-0"
                      >
                        Hint
                      </button>
                      <button
                        type="button"
                        onClick={handleUndoMove}
                        disabled={stateSnapshots.length === 0 || isAiThinking}
                        className="px-1.5 sm:px-2 py-1 bg-[#231d36] border border-[#f5b83d] disabled:opacity-40 text-[11px] sm:text-xs text-[#faf5e8] whitespace-nowrap shrink-0"
                      >
                        Undo
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between gap-1 pt-1 border-t border-[#29223b]">
                {ARCANE_POWERS.map((pwr) => {
                  const viewerColor: PieceColor =
                    myOnlineColor ?? (isPassAndPlay ? chessState.turn : 'w');
                  const avail = getPowerAvailability(chessState, pwr.id, viewerColor);
                  const canCast = avail.canCast && canControlActiveTurn && !isAiThinking;
                  return (
                    <button
                      key={pwr.id}
                      type="button"
                      onClick={() => handleArmPower(pwr.id)}
                      disabled={!canCast && armedPower !== pwr.id}
                      aria-label={
                        avail.isUsed
                          ? `${pwr.name} (Used)`
                          : avail.isTurnLocked
                          ? `${pwr.name} (Unlocks Turn ${avail.minTurn})`
                          : pwr.name
                      }
                      className={`relative flex-1 flex items-center justify-center p-1.5 border disabled:opacity-35 ${
                        armedPower === pwr.id
                          ? 'bg-[#2a2240] border-[#f5b83d]'
                          : avail.isUsed
                          ? 'bg-[#100d1a] border-[#251f38]'
                          : 'bg-[#1a152b] border-[#383052]'
                      }`}
                    >
                      <PowerIconSvg powerId={pwr.id} />
                      {avail.isTurnLocked && !avail.isUsed && (
                        <span className="absolute -top-1 -right-1 px-0.5 bg-[#1a1426] border border-[#f5b83d] text-[8px] font-mono-tabular font-bold text-[#f5b83d] leading-tight">
                          T{avail.minTurn}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          ONLINE WAITING ROOM / RANDOM MATCHMAKING SEARCH OVERLAY
         ===================================================================== */}
      {gameState === 'playing' && isWaitingForOpponent && activeOnlineMatch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="waiting-room-title"
          className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/75"
        >
          <div className="w-full max-w-[430px] bg-[#151124] border-2 border-[#3be8ff] p-6 shadow-[0_12px_0_#07050c] space-y-4 text-center">
            <div className="text-[11px] font-mono-tabular font-bold uppercase tracking-widest text-[#3be8ff]">
              {isQuickMatchQueue
                ? `RANDOM ${activeOnlineMatch.isRanked ? 'RANKED' : 'CASUAL'} MATCHMAKING`
                : `${activeOnlineMatch.isRanked ? 'RANKED ONLINE DUEL' : 'CASUAL ONLINE DUEL'} · ${
                    activeOnlineMatch.isPublic ? 'PUBLIC LOBBY' : 'PRIVATE ROOM'
                  }`}
            </div>
            <h2
              id="waiting-room-title"
              className="font-display font-extrabold text-2xl text-[#faf5e8]"
            >
              {isQuickMatchQueue ? 'Searching for Opponent...' : 'Awaiting Challenger'}
            </h2>

            {isQuickMatchQueue ? (
              <>
                <div className="py-3 px-4 bg-[#142033] border-2 border-[#3be8ff] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-left">
                    <span className="w-3 h-3 bg-[#3be8ff] animate-pulse shrink-0" />
                    <div>
                      <div className="text-xs font-display font-bold text-[#faf5e8]">
                        {activeOnlineMatch.whiteName}
                      </div>
                      <div className="mt-0.5">
                        <RankBadge elo={activeOnlineMatch.whiteElo} compact />
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-[#94b8d8]">
                      ELAPSED
                    </div>
                    <div className="font-mono-tabular font-extrabold text-xl text-[#3be8ff]">
                      {Math.floor(queueElapsedSec / 60)}:
                      {String(queueElapsedSec % 60).padStart(2, '0')}
                    </div>
                  </div>
                </div>

                {/* Live global matchmaking status + speed expansion control */}
                <div className="px-3 py-2 bg-[#120e1e] border border-[#2f274a] flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
                  <span className="text-[#bfb399] text-left">
                    {quickMatchAnySpeed
                      ? `Global pool · Any Speed · ${queueLivePoolCount} other live`
                      : `${getTimeControlPreset(activeOnlineMatch.timeControlId).categoryLabel} only · ${
                          !autoExpandedSpeedRef.current && queueElapsedSec < 10
                            ? `Auto-expand in ${Math.max(1, 10 - queueElapsedSec)}s`
                            : `${queueLivePoolCount} other live`
                        }`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      autoExpandedSpeedRef.current = true;
                      setQuickMatchAnySpeed((v) => !v);
                    }}
                    className={`px-2 py-0.5 border text-[10px] font-bold uppercase cursor-pointer shrink-0 ${
                      quickMatchAnySpeed
                        ? 'bg-[#132933] border-[#3be8ff] text-[#3be8ff]'
                        : 'bg-[#1d1733] border-[#4a3f6b] text-[#dfd3b8] hover:border-[#f5b83d]'
                    }`}
                  >
                    {quickMatchAnySpeed ? 'Any Speed ON' : 'Match Any Speed'}
                  </button>
                </div>

                {/* 1-click connect if a live player is online in another mode (e.g. Casual vs Ranked) */}
                {queueAlternateRoom && (
                  <div className="p-2.5 bg-[#1b162d] border border-[#f5b83d] flex items-center justify-between gap-2 text-left">
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono-tabular font-bold uppercase tracking-wider text-[#f5b83d]">
                        LIVE PLAYER READY NOW
                      </div>
                      <div className="text-xs font-semibold text-[#faf5e8] truncate">
                        {queueAlternateRoom.whiteName} ·{' '}
                        {queueAlternateRoom.isRanked ? 'Ranked' : 'Casual'} ·{' '}
                        {getTimeControlPreset(queueAlternateRoom.timeControlId).categoryLabel}{' '}
                        {getTimeControlPreset(queueAlternateRoom.timeControlId).shortLabel}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isClaimingAlternate}
                      onClick={() => void handleJoinAlternateFromQueue(queueAlternateRoom)}
                      className="px-3 py-1.5 bg-[#d99b26] hover:bg-[#f5b83d] disabled:opacity-50 text-[#09070f] font-display font-extrabold text-[11px] uppercase tracking-wider cursor-pointer shrink-0"
                    >
                      {isClaimingAlternate ? 'Joining...' : 'Play Now'}
                    </button>
                  </div>
                )}

                <p className="text-xs text-[#bfb399] leading-relaxed">
                  You are live in the global matchmaking pool with automatic two-way pairing. Your
                  duel begins automatically the instant another player searches from anywhere.
                </p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleCancelWaitingRoom}
                    className="px-5 py-2.5 bg-[#2a1520] hover:bg-[#3a1b2b] text-[#ff9bb0] font-display font-extrabold text-xs uppercase tracking-wider border-2 border-[#6e2d42] cursor-pointer"
                  >
                    Cancel Search
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-xs text-[#bfb399]">
                  Share this 6-character Sanctum Room Code with an opponent, or wait for a
                  challenger from the Open Public Lobby.
                </p>
                <div className="py-3 px-4 bg-[#1c1730] border-2 border-[#f5b83d] font-mono-tabular font-extrabold text-3xl tracking-[0.28em] text-[#f5b83d]">
                  {activeOnlineMatch.roomCode}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyRoomCode}
                    className="px-4 py-2.5 bg-[#3be8ff] hover:bg-[#7ef0ff] text-[#09070f] font-display font-extrabold text-xs uppercase tracking-wider border-2 border-[#d8fbff] cursor-pointer"
                  >
                    {copiedRoomCode ? 'Code Copied!' : 'Copy Code'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareRoomInvite()}
                    className="px-4 py-2.5 bg-[#d99b26] hover:bg-[#f5b83d] text-[#09070f] font-display font-extrabold text-xs uppercase tracking-wider border-2 border-[#fff3c4] cursor-pointer"
                  >
                    Share Invite
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelWaitingRoom}
                    className="px-4 py-2.5 bg-[#231d36] hover:bg-[#331a29] text-[#ff9bb0] font-display font-bold text-xs uppercase tracking-wider border-2 border-[#6e2d42] cursor-pointer"
                  >
                    Cancel Room
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          STATE 3: PAUSED MODAL CARD (with quick Board Realm switcher)
         ===================================================================== */}
      {gameState === 'paused' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-modal-title"
          className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/75"
        >
          <div className="w-full max-w-[440px] bg-[#151124] border-2 border-[#d99b26] p-6 shadow-[0_12px_0_#07050c] space-y-4">
            <div className="text-center space-y-1">
              <div className="text-xs font-mono-tabular font-semibold uppercase tracking-widest text-[#f5b83d]">
                {activeOnlineMatch
                  ? `ONLINE ROOM ${activeOnlineMatch.roomCode} · ${
                      activeOnlineMatch.isRanked ? 'RANKED' : 'CASUAL'
                    }`
                  : `LEVEL ${activeLevel.id} OF ${TOTAL_CAMPAIGN_LEVELS} · ${activeLevel.name}`}
              </div>
              <h2 id="pause-modal-title" className="font-display font-extrabold text-2xl text-[#faf5e8]">
                Chronicle Paused
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="p-2.5 bg-[#1d1830] border border-[#383052]">
                <div className="text-[10px] uppercase tracking-wider text-[#a69474]">MOVES</div>
                <div className="font-mono-tabular font-bold text-lg text-[#faf5e8] mt-0.5">
                  {chessState.history.length}
                </div>
              </div>
              <div className="p-2.5 bg-[#1d1830] border border-[#383052]">
                <div className="text-[10px] uppercase tracking-wider text-[#a69474]">BALANCE</div>
                <div className="font-mono-tabular font-bold text-lg text-[#f5b83d] mt-0.5">
                  {materialBalance.netWhiteAdvantage >= 0
                    ? `+${materialBalance.netWhiteAdvantage}`
                    : materialBalance.netWhiteAdvantage}
                </div>
              </div>
              <div className="p-2.5 bg-[#1d1830] border border-[#383052]">
                <div className="text-[10px] uppercase tracking-wider text-[#a69474]">MANA</div>
                <div className="font-mono-tabular font-bold text-lg text-[#3be8ff] mt-0.5">
                  {chessState.mana[myOnlineColor ?? 'w']}/{chessState.maxMana}
                </div>
              </div>
            </div>

            {/* Quick Board Theme Picker inside Pause Menu (All 8 Realms) */}
            <div className="space-y-1.5">
              <div className="text-[10px] uppercase tracking-widest text-[#a69474]">
                Chessboard Realm ({activeBoardTheme.name})
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {BOARD_THEMES.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setBoardThemeId(b.id);
                      soundEngine.playBoardSwitch();
                    }}
                    className={`p-1.5 border text-[10px] text-center cursor-pointer truncate ${
                      boardThemeId === b.id
                        ? 'bg-[#2a2240] border-[#f5b83d] text-[#faf5e8] font-bold'
                        : 'bg-[#1a152b] border-[#383052] text-[#a69474]'
                    }`}
                  >
                    {b.name.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleTogglePause}
                className="w-full py-3 bg-[#d99b26] hover:bg-[#f5b83d] text-[#09070f] font-display font-extrabold text-sm uppercase tracking-widest border-2 border-[#fff3c4] cursor-pointer"
              >
                Resume Battle [P]
              </button>
              {isOnlineMode ? (
                <button
                  type="button"
                  onClick={handleResignOnlineMatch}
                  disabled={isResigningOnline || activeOnlineMatch?.status !== 'active'}
                  className="w-full py-2.5 bg-[#2a1520] hover:bg-[#3a1b2b] text-[#ff9bb0] font-display font-bold text-sm uppercase tracking-wider border-2 border-[#6e2d42] disabled:opacity-40 cursor-pointer"
                >
                  Resign Online Match
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startOrResetGame()}
                  className="w-full py-2.5 bg-[#231d36] hover:bg-[#2e2647] text-[#faf5e8] font-display font-bold text-sm uppercase tracking-wider border-2 border-[#4a3f6b] cursor-pointer"
                >
                  Restart Level [R]
                </button>
              )}
              {canToggleFullscreen() && (
                <button
                  type="button"
                  onClick={() => void handleToggleFullscreen()}
                  className="w-full py-2.5 bg-[#1b162d] hover:bg-[#272040] text-[#dfd3b8] font-display font-bold text-xs uppercase tracking-wider border border-[#4a3f6b] cursor-pointer"
                >
                  {isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleReturnToTitle()}
                className="w-full py-2.5 bg-[#141121] hover:bg-[#1f1a30] text-[#bfb399] font-display font-bold text-xs uppercase tracking-wider border border-[#322a47] cursor-pointer"
              >
                Return to Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          STATE 4: VICTORY / GAME OVER MODAL CARD (Campaign Unlock & Online ELO)
         ===================================================================== */}
      {gameState === 'gameover' && frozenStats && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gameover-modal-title"
          className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/80"
        >
          <div className="w-full max-w-[440px] bg-[#151124] border-2 border-[#f5b83d] p-6 shadow-[0_12px_0_#07050c] space-y-5">
            <div className="text-center space-y-1.5">
              <div className="text-xs font-semibold uppercase tracking-widest text-[#f5b83d]">
                {frozenStats.isVictory ? 'VICTORY DECREE' : 'SANCTUM FALLEN'}
              </div>
              <h2
                id="gameover-modal-title"
                className="font-display font-extrabold text-2xl text-[#faf5e8]"
              >
                {frozenStats.outcomeLabel}
              </h2>
              <p className="text-xs text-[#dfd3b8]">{frozenStats.subLabel}</p>
            </div>

            {onlineEloSummary ? (
              <div className="p-3 bg-[#1c1630] border-2 border-[#3be8ff] flex items-center justify-between gap-3">
                <div>
                  <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-[#3be8ff]">
                    RANKED ELO SETTLEMENT
                  </div>
                  <div className="mt-1">
                    <RankBadge elo={onlineEloSummary.newElo} />
                  </div>
                </div>
                <div
                  className={`font-mono-tabular font-extrabold text-2xl ${
                    onlineEloSummary.delta >= 0 ? 'text-[#34d399]' : 'text-[#ff5c7a]'
                  }`}
                >
                  {onlineEloSummary.delta >= 0
                    ? `+${onlineEloSummary.delta}`
                    : onlineEloSummary.delta}{' '}
                  ELO
                </div>
              </div>
            ) : isOnlineMode && activeOnlineMatch?.isRanked && isSettlingOnlineElo ? (
              <div className="p-3 bg-[#1c1630] border border-[#3be8ff]/50 flex items-center justify-between gap-3">
                <div className="text-[10px] font-mono-tabular uppercase tracking-widest text-[#3be8ff]">
                  SETTLING RANKED ELO...
                </div>
                <div className="text-xs font-mono-tabular text-[#b8ab96]">Syncing</div>
              </div>
            ) : null}

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="p-2.5 bg-[#1d1830] border border-[#383052]">
                <div className="text-[10px] uppercase tracking-wider text-[#a69474]">TOTAL PLY</div>
                <div className="font-mono-tabular font-bold text-lg text-[#faf5e8] mt-0.5">
                  {frozenStats.totalMoves}
                </div>
              </div>
              <div className="p-2.5 bg-[#1d1830] border border-[#383052]">
                <div className="text-[10px] uppercase tracking-wider text-[#a69474]">
                  {isOnlineMode ? 'YOUR CAPTURES' : 'SOLARIS KILLS'}
                </div>
                <div className="font-mono-tabular font-bold text-lg text-[#f5b83d] mt-0.5">
                  {myOnlineColor === 'b'
                    ? frozenStats.blackCaptures
                    : frozenStats.whiteCaptures}
                </div>
              </div>
              <div className="p-2.5 bg-[#1d1830] border border-[#383052]">
                <div className="text-[10px] uppercase tracking-wider text-[#a69474]">NET SCORE</div>
                <div className="font-mono-tabular font-bold text-lg text-[#3be8ff] mt-0.5">
                  {(() => {
                    const viewerNet =
                      myOnlineColor === 'b'
                        ? -frozenStats.netAdvantage
                        : frozenStats.netAdvantage;
                    return viewerNet >= 0 ? `+${viewerNet}` : viewerNet;
                  })()}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              {isOnlineMode ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleReturnToTitle({ openOnlineArena: true })}
                    className="w-full py-3 bg-[#3be8ff] hover:bg-[#7ef0ff] text-[#09070f] font-display font-extrabold text-sm uppercase tracking-widest border-2 border-[#d8fbff] cursor-pointer"
                  >
                    Return to Online Arena
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReturnToTitle({ openLeaderboard: true })}
                    className="w-full py-2.5 bg-[#231d36] hover:bg-[#2e2647] text-[#f5b83d] font-display font-bold text-sm uppercase tracking-wider border-2 border-[#6b5320] cursor-pointer"
                  >
                    View Global Leaderboard
                  </button>
                </>
              ) : (
                <>
                  {frozenStats.unlockedNextLevel && (
                    <button
                      type="button"
                      data-start="true"
                      onClick={() =>
                        startOrResetGame({ levelId: frozenStats.unlockedNextLevel! })
                      }
                      className="w-full py-3 bg-[#d99b26] hover:bg-[#f5b83d] text-[#09070f] font-display font-extrabold text-sm uppercase tracking-widest border-2 border-[#fff3c4] cursor-pointer"
                    >
                      Advance to Level {frozenStats.unlockedNextLevel}
                    </button>
                  )}
                  <button
                    type="button"
                    data-start={frozenStats.unlockedNextLevel ? undefined : 'true'}
                    onClick={() => startOrResetGame()}
                    className={`w-full py-3 font-display font-extrabold text-sm uppercase tracking-widest border-2 cursor-pointer ${
                      frozenStats.unlockedNextLevel
                        ? 'bg-[#231d36] hover:bg-[#2e2647] text-[#faf5e8] border-[#4a3f6b]'
                        : 'bg-[#d99b26] hover:bg-[#f5b83d] text-[#09070f] border-[#fff3c4]'
                    }`}
                  >
                    Play Again
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowMoveHistory(true);
                  soundEngine.playSelect();
                }}
                className="w-full py-2.5 bg-[#231d38] hover:bg-[#322952] text-[#faf5e8] font-display font-bold text-xs uppercase tracking-wider border border-[#5a4c82] hover:border-[#f5b83d] cursor-pointer flex items-center justify-center gap-2"
              >
                <HudSvgIcons.MoveHistory />
                <span>View Move History</span>
              </button>
              <button
                type="button"
                onClick={() => void handleShareMatchResult()}
                className="w-full py-2.5 bg-[#1b162d] hover:bg-[#272040] text-[#3be8ff] font-display font-bold text-xs uppercase tracking-wider border border-[#3be8ff]/50 cursor-pointer"
              >
                Share Match Result
              </button>
              <button
                type="button"
                onClick={() => handleReturnToTitle()}
                className="w-full py-2.5 bg-[#141121] hover:bg-[#1f1a30] text-[#bfb399] font-display font-bold text-xs uppercase tracking-wider border border-[#322a47] cursor-pointer"
              >
                Return to Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          INTERACTIVE TUTORIAL, ONLINE MULTIPLAYER ARENA, & LEADERBOARD MODALS
         ===================================================================== */}
      {showTutorial && (
        <TutorialModal
          isInMatch={gameState !== 'title'}
          onClose={() => {
            setShowTutorial(false);
            soundEngine.playPowerCancel();
          }}
          onStartMatch={() => {
            setShowTutorial(false);
            startOrResetGame();
          }}
        />
      )}

      {showMoveHistory && (
        <MoveHistoryModal
          pairs={pairedMoveHistory}
          totalPly={chessState.history.length}
          whiteLabel={
            activeOnlineMatch
              ? activeOnlineMatch.whiteName
              : playerProfile
              ? playerProfile.displayName
              : 'White (Solaris)'
          }
          blackLabel={
            activeOnlineMatch
              ? activeOnlineMatch.blackName || 'Black'
              : activeLevel.bossName
          }
          onClose={() => {
            setShowMoveHistory(false);
            soundEngine.playPowerCancel();
          }}
        />
      )}

      {showOnlineArena && (
        <OnlineArenaModal
          currentProfile={playerProfile}
          authLoading={authLoading}
          boardThemeId={boardThemeId}
          customBackRank={customBackRank}
          initialTimeControlId={selectedTimeControlId}
          initialRoomCode={deepLinkRoomCode}
          onSignIn={handleGoogleSignIn}
          onEnterMatch={(match, opts) => {
            setDeepLinkRoomCode('');
            handleEnterOnlineMatch(match, opts);
          }}
          onInspectSponsor={setInspectedSponsor}
          isInActiveMatch={gameState !== 'title'}
          onClose={() => {
            setDeepLinkRoomCode('');
            setShowOnlineArena(false);
            soundEngine.playPowerCancel();
          }}
        />
      )}

      {showLeaderboard && (
        <LeaderboardModal
          currentUserUid={authUser?.uid ?? null}
          currentProfile={playerProfile}
          authLoading={authLoading}
          onSignIn={handleGoogleSignIn}
          onClose={() => {
            setShowLeaderboard(false);
            soundEngine.playPowerCancel();
          }}
        />
      )}

      {pendingPromotion && (
        <PromotionModal
          color={pendingPromotion.color}
          moves={pendingPromotion.moves}
          onChoose={(chosenMove) => {
            setPendingPromotion(null);
            const liveState = chessStateRef.current;
            const origin = liveState.board[chosenMove.from.row]?.[chosenMove.from.col];
            if (
              !origin ||
              origin.color !== liveState.turn ||
              liveState.outcome !== 'ongoing' ||
              activeAnimRef.current !== null ||
              activePowerAnimRef.current !== null
            ) {
              return;
            }
            triggerMoveWithAnimation(chosenMove, liveState);
          }}
          onCancel={() => {
            setPendingPromotion(null);
            soundEngine.playPowerCancel();
          }}
        />
      )}

      {inspectedSponsor && (
        <SponsorInfoModal
          creative={inspectedSponsor}
          onClose={() => {
            setInspectedSponsor(null);
            soundEngine.playPowerCancel();
          }}
        />
      )}

      <OfflineIndicator />
    </main>
  );
}
