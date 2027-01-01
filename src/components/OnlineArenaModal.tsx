import React, { useEffect, useState } from 'react';
import { checkFirestoreReachable, waitForVisibleDocument } from '../firebase';
import { BoardThemeId, getBoardTheme } from '../game/boards';
import { PieceType } from '../game/chessEngine';
import {
  cancelWaitingOnlineMatch,
  createOnlineMatch,
  findOrCreateRandomOnlineMatch,
  getEstimatedServerNowMs,
  isServerClockCalibrated,
  joinOnlineMatchByCode,
  OnlineMatchDoc,
  PlayerProfile,
  subscribeMyActiveMatches,
  subscribeOpenLobby,
} from '../game/onlineMultiplayer';
import {
  LIVE_MATCHMAKING_FRESHNESS_MS,
  normalizeRoomCode,
} from '../game/ranking';
import {
  DEFAULT_TIME_CONTROL_ID,
  getTimeControlPreset,
  TimeControlId,
} from '../game/timeControls';
import { RankBadge } from './RankBadge';
import { TimeControlPicker } from './TimeControlPicker';
import { AdCornerSlot, AdSlotCreative } from './AdCornerSlot';

interface OnlineArenaModalProps {
  currentProfile: PlayerProfile | null;
  authLoading: boolean;
  boardThemeId: BoardThemeId;
  customBackRank: PieceType[];
  initialTimeControlId: TimeControlId;
  initialRoomCode?: string;
  onSignIn: () => void;
  onEnterMatch: (
    match: OnlineMatchDoc,
    opts?: { isQuickMatch?: boolean; allowAnySpeed?: boolean }
  ) => void;
  onInspectSponsor?: (creative: AdSlotCreative) => void;
  isInActiveMatch?: boolean;
  onClose: () => void;
}

export const OnlineArenaModal: React.FC<OnlineArenaModalProps> = ({
  currentProfile,
  authLoading,
  boardThemeId,
  customBackRank,
  initialTimeControlId,
  initialRoomCode,
  onSignIn,
  onEnterMatch,
  onInspectSponsor,
  isInActiveMatch = false,
  onClose,
}) => {
  const [openMatches, setOpenMatches] = useState<OnlineMatchDoc[]>([]);
  const [myMatches, setMyMatches] = useState<OnlineMatchDoc[]>([]);
  const [joinCodeInput, setJoinCodeInput] = useState(() =>
    initialRoomCode ? normalizeRoomCode(initialRoomCode) : ''
  );
  const [isPublic, setIsPublic] = useState(true);
  const [isRanked, setIsRanked] = useState(true);
  const [allowAnySpeed, setAllowAnySpeed] = useState(true);
  const [startingMana, setStartingMana] = useState(3);
  const [selectedTimeControlId, setSelectedTimeControlId] = useState<TimeControlId>(() =>
    initialTimeControlId === 'untimed' ? DEFAULT_TIME_CONTROL_ID : initialTimeControlId
  );
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lobbyNowMs, setLobbyNowMs] = useState<number>(() => getEstimatedServerNowMs());
  const activeTimeControl = getTimeControlPreset(selectedTimeControlId);

  const currentUid = currentProfile?.uid ?? null;

  useEffect(() => {
    if (initialRoomCode) {
      setJoinCodeInput(normalizeRoomCode(initialRoomCode));
    }
  }, [initialRoomCode]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setLobbyNowMs(getEstimatedServerNowMs());
    }, 10_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!currentUid) {
      setOpenMatches([]);
      setMyMatches([]);
      return;
    }

    let cancelled = false;
    let unsubLobby: (() => void) | null = null;
    let unsubMine: (() => void) | null = null;

    const detachStreams = () => {
      if (unsubLobby) {
        unsubLobby();
        unsubLobby = null;
      }
      if (unsubMine) {
        unsubMine();
        unsubMine = null;
      }
    };

    const attachStreams = async () => {
      if (cancelled || document.hidden) return;
      if (unsubLobby && unsubMine) return;

      const ok = await checkFirestoreReachable(false);
      const reachable = ok ? true : cancelled ? false : await checkFirestoreReachable(true);
      if (cancelled || document.hidden) return;
      if (!reachable) {
        setErrorMsg(
          'Unable to reach the online arena server right now. Check your internet connection, VPN, or reload the page.'
        );
        return;
      }
      setErrorMsg(null);
      if (!unsubLobby) {
        unsubLobby = subscribeOpenLobby(
          (list) => {
            if (!cancelled) setOpenMatches(list);
          },
          () => {
            if (!cancelled) setErrorMsg('Unable to stream open lobby right now.');
          }
        );
      }
      if (!unsubMine) {
        unsubMine = subscribeMyActiveMatches(
          currentUid,
          (list) => {
            if (!cancelled) setMyMatches(list);
          },
          () => {}
        );
      }
    };

    void waitForVisibleDocument().then(() => attachStreams());

    const handleVisibility = () => {
      if (document.hidden) {
        // Release active Firestore Watch streams while tab is backgrounded
        detachStreams();
      } else if (!cancelled) {
        void attachStreams();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      detachStreams();
    };
  }, [currentUid]);

  const handleQuickMatch = async (rankedMode: boolean) => {
    if (!currentProfile || busyAction !== null) return;
    setErrorMsg(null);
    setBusyAction('quickmatch');
    try {
      const result = await findOrCreateRandomOnlineMatch({
        profile: currentProfile,
        isRanked: rankedMode,
        boardTheme: boardThemeId,
        backRank: customBackRank,
        startingMana,
        timeControlId: selectedTimeControlId,
        allowAnySpeed,
      });
      onEnterMatch(result.match, {
        isQuickMatch: result.role === 'queued',
        allowAnySpeed,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to start random matchmaking right now.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateRoom = async () => {
    if (!currentProfile || busyAction !== null) return;
    setErrorMsg(null);
    setBusyAction('create');
    try {
      const created = await createOnlineMatch({
        profile: currentProfile,
        boardTheme: boardThemeId,
        backRank: customBackRank,
        startingMana,
        isPublic,
        isRanked: false,
        timeControlId: selectedTimeControlId,
      });
      onEnterMatch(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create online match.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoinCode = async (codeOverride?: string) => {
    if (!currentProfile || busyAction !== null) return;
    const targetCode = normalizeRoomCode(codeOverride ?? joinCodeInput);
    if (targetCode.length !== 6) {
      setErrorMsg('Enter a valid 6-character room code (e.g. K7M4P9).');
      return;
    }
    setErrorMsg(null);
    setBusyAction(`join:${targetCode}`);
    try {
      const joined = await joinOnlineMatchByCode(targetCode, currentProfile);
      onEnterMatch(joined);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to join match room.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelRoom = async (roomCode: string) => {
    if (busyAction !== null) return;
    setBusyAction(`cancel:${roomCode}`);
    setErrorMsg(null);
    try {
      await cancelWaitingOnlineMatch(roomCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to cancel room.');
    } finally {
      setBusyAction(null);
    }
  };

  const boardMeta = getBoardTheme(boardThemeId);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="online-arena-title"
      className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 lg:p-5 bg-black/80 overflow-y-auto"
    >
      <div className="w-full max-w-[840px] max-h-[90vh] sm:max-h-[88vh] flex flex-col bg-[#141022] border-2 border-[#3be8ff] shadow-[0_14px_0_#07050c] overflow-hidden my-auto">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#1b1530] border-b-2 border-[#352d4f] flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-mono-tabular font-semibold uppercase tracking-widest text-[#3be8ff]">
              REAL-TIME MULTIPLAYER SANCTUM
            </div>
            <h2
              id="online-arena-title"
              className="font-display font-extrabold text-xl text-[#faf5e8]"
            >
              Online Arena &amp; Ranked Duels
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Online Arena"
            className="px-3 py-1.5 bg-[#231d38] hover:bg-[#322952] border border-[#5a4c82] text-xs font-semibold text-[#faf5e8] cursor-pointer whitespace-nowrap shrink-0"
          >
            Close [Esc]
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          {!currentProfile ? (
            <div className="py-8 px-4 text-center bg-[#181329] border-2 border-[#383052] space-y-4">
              <div className="font-display font-extrabold text-lg text-[#faf5e8]">
                Sign in with Google to Enter the Online Arena
              </div>
              <p className="text-xs text-[#bfb399] max-w-[420px] mx-auto leading-relaxed">
                Battle real players live with synced pixel-art moves &amp; Arcane Powers,
                create shareable 6-character duel rooms, earn FIDE-style ELO ratings, and
                climb the Global Sanctum Leaderboard.
              </p>
              <button
                type="button"
                disabled={authLoading}
                onClick={onSignIn}
                className="px-6 py-3 bg-[#d99b26] hover:bg-[#f5b83d] text-[#09070f] font-display font-extrabold text-sm uppercase tracking-widest border-2 border-[#fff3c4] shadow-[0_5px_0_#6b4409] cursor-pointer disabled:opacity-50"
              >
                {authLoading ? 'Connecting...' : 'Sign in with Google'}
              </button>
            </div>
          ) : (
            <>
              {/* Signed-In Commander Banner */}
              <div className="p-3 bg-[#1a152b] border border-[#3a3159] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  {currentProfile.photoURL ? (
                    <img
                      src={currentProfile.photoURL}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 border border-[#f5b83d] object-cover"
                    />
                  ) : (
                    <div className="w-8 h-8 bg-[#282042] border border-[#f5b83d] flex items-center justify-center font-display font-bold text-sm text-[#f5b83d]">
                      {currentProfile.displayName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <div className="font-display font-bold text-sm text-[#faf5e8]">
                      {currentProfile.displayName}
                    </div>
                    <div className="text-[11px] font-mono-tabular text-[#a69474]">
                      {currentProfile.wins}W · {currentProfile.losses}L · {currentProfile.draws}D
                    </div>
                  </div>
                </div>
                <RankBadge elo={currentProfile.elo} />
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="px-3 py-2 bg-[#2b141a] border border-[#ff5c39] text-xs text-[#ffd1c7]"
                >
                  {errorMsg}
                </div>
              )}

              {/* Quick Match — Random Online Player Battle Hero Card */}
              <div className="p-4 bg-[#142033] border-2 border-[#3be8ff] shadow-[0_6px_0_#07050c] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono-tabular font-bold uppercase tracking-widest text-[#3be8ff]">
                      RANDOM ONLINE BATTLE · ELO MATCHMAKING
                    </div>
                    <div className="font-display font-extrabold text-base text-[#faf5e8] mt-0.5">
                      Quick Match vs Random Opponent
                    </div>
                  </div>
                  <div className="flex items-center gap-1 bg-[#0e1524] p-0.5 border border-[#2a4566]">
                    <button
                      type="button"
                      onClick={() => setIsRanked(true)}
                      className={`px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        isRanked
                          ? 'bg-[#d99b26] text-[#09070f]'
                          : 'text-[#bfb399] hover:text-[#faf5e8]'
                      }`}
                    >
                      Ranked (ELO)
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsRanked(false)}
                      className={`px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        !isRanked
                          ? 'bg-[#3be8ff] text-[#09070f]'
                          : 'text-[#bfb399] hover:text-[#faf5e8]'
                      }`}
                    >
                      Casual
                    </button>
                  </div>
                </div>
                <TimeControlPicker
                  selectedId={selectedTimeControlId}
                  onChange={setSelectedTimeControlId}
                  allowUntimed={false}
                  compact
                />
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
                  <span className="text-[#9fb6cf]">
                    Global Match Pool:{' '}
                    <strong className="font-mono-tabular text-[#3be8ff]">
                      {
                        openMatches.filter((m) => {
                          if (m.whiteUid === currentProfile.uid) return false;
                          if (!isServerClockCalibrated()) return true;
                          const beat = Math.max(
                            m.updatedAt?.toMillis?.() ?? 0,
                            m.createdAt?.toMillis?.() ?? 0
                          );
                          return beat === 0 || lobbyNowMs - beat <= LIVE_MATCHMAKING_FRESHNESS_MS;
                        }).length
                      }{' '}
                      live
                    </strong>
                  </span>
                  <div className="flex items-center gap-1 bg-[#0e1524] p-0.5 border border-[#2a4566]">
                    <button
                      type="button"
                      onClick={() => setAllowAnySpeed(true)}
                      className={`px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                        allowAnySpeed
                          ? 'bg-[#3be8ff] text-[#09070f]'
                          : 'text-[#bfb399] hover:text-[#faf5e8]'
                      }`}
                    >
                      Any Speed (Fastest)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllowAnySpeed(false)}
                      className={`px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                        !allowAnySpeed
                          ? 'bg-[#d99b26] text-[#09070f]'
                          : 'text-[#bfb399] hover:text-[#faf5e8]'
                      }`}
                    >
                      {activeTimeControl.categoryLabel} Only
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-[#c7d6e8] leading-snug max-w-[340px]">
                    {allowAnySpeed ? (
                      <>
                        Prioritizes{' '}
                        <strong style={{ color: activeTimeControl.accentColor }}>
                          {activeTimeControl.categoryLabel} ({activeTimeControl.shortLabel})
                        </strong>{' '}
                        first, or connects immediately with any live{' '}
                        {isRanked ? 'Ranked' : 'Casual'} player worldwide.
                      </>
                    ) : (
                      <>
                        Pairs you strictly with the closest-rated{' '}
                        <strong style={{ color: activeTimeControl.accentColor }}>
                          {activeTimeControl.categoryLabel} ({activeTimeControl.shortLabel})
                        </strong>{' '}
                        player online, or opens a live global queue slot.
                      </>
                    )}
                  </p>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleQuickMatch(isRanked)}
                    className="px-5 py-2.5 bg-[#d99b26] hover:bg-[#f5b83d] disabled:opacity-50 text-[#09070f] font-display font-extrabold text-xs uppercase tracking-widest border-2 border-[#fff3c4] shadow-[0_4px_0_#6b4409] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {busyAction === 'quickmatch'
                      ? 'Searching...'
                      : `Find ${allowAnySpeed ? 'Random' : activeTimeControl.categoryLabel} ${
                          isRanked ? 'Ranked' : 'Casual'
                        }`}
                  </button>
                </div>
              </div>

              {/* My Active / Waiting Rooms */}
              {myMatches.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-mono-tabular font-semibold uppercase tracking-widest text-[#f5b83d]">
                    Your Active &amp; Waiting Rooms
                  </div>
                  <div className="space-y-1.5">
                    {myMatches.map((m) => {
                      const roomTc = getTimeControlPreset(m.timeControlId);
                      return (
                      <div
                        key={m.roomCode}
                        className="p-2.5 bg-[#1d1733] border border-[#4a3f6b] flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-mono-tabular font-extrabold text-[#3be8ff] mr-2">
                            {m.roomCode}
                          </span>
                          <span className="text-[#faf5e8] font-semibold">
                            {m.status === 'waiting'
                              ? 'Waiting for challenger...'
                              : `${m.whiteName} vs ${m.blackName}`}
                          </span>
                          <span className="ml-2 text-[10px] font-mono-tabular text-[#a69474]">
                            <span style={{ color: roomTc.accentColor }}>
                              {roomTc.categoryLabel} {roomTc.shortLabel}
                            </span>{' '}
                            · {m.isRanked ? 'Ranked' : 'Casual'} · {getBoardTheme(m.boardTheme).name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onEnterMatch(m, {
                                isQuickMatch: m.status === 'waiting' && m.isPublic,
                                allowAnySpeed,
                              })
                            }
                            className="px-3 py-1 bg-[#d99b26] hover:bg-[#f5b83d] text-[#09070f] font-display font-bold text-[11px] uppercase cursor-pointer"
                          >
                            {m.status === 'waiting' ? 'Open Room' : 'Resume Duel'}
                          </button>
                          {m.status === 'waiting' && m.whiteUid === currentProfile.uid && (
                            <button
                              type="button"
                              disabled={busyAction === `cancel:${m.roomCode}`}
                              onClick={() => handleCancelRoom(m.roomCode)}
                              className="px-2.5 py-1 bg-[#291724] hover:bg-[#3d1e32] border border-[#ff5c39] text-[11px] text-[#ffb8a8] cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Create Match + Join by Code Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Create New Room */}
                <div className="p-3.5 bg-[#171326] border-2 border-[#352d4f] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-display font-bold text-[#faf5e8]">
                      Create New Duel Room
                    </div>
                    <span
                      className="text-[11px] font-mono-tabular font-bold"
                      style={{ color: activeTimeControl.accentColor }}
                    >
                      {activeTimeControl.categoryLabel} {activeTimeControl.shortLabel}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#a69474]">
                    Realm: <span className="text-[#dfd3b8]">{boardMeta.name}</span> · Uses your
                    active Switchable Army loadout &amp; clock above.
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#a69474]">Visibility:</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setIsPublic(true)}
                        className={`px-2.5 py-1 border cursor-pointer ${
                          isPublic
                            ? 'bg-[#162933] border-[#3be8ff] text-[#3be8ff] font-bold'
                            : 'bg-[#120e1e] border-[#322a47] text-[#a69474] hover:text-[#faf5e8]'
                        }`}
                      >
                        Public Lobby
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsPublic(false)}
                        className={`px-2.5 py-1 border cursor-pointer ${
                          !isPublic
                            ? 'bg-[#2a2240] border-[#f5b83d] text-[#f5b83d] font-bold'
                            : 'bg-[#120e1e] border-[#322a47] text-[#a69474] hover:text-[#faf5e8]'
                        }`}
                      >
                        Private Code
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#a69474]">Starting Mana:</span>
                    <div className="flex items-center gap-1">
                      {[2, 3, 4].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setStartingMana(m)}
                          className={`px-2 py-0.5 border font-mono-tabular cursor-pointer ${
                            startingMana === m
                              ? 'bg-[#162933] border-[#3be8ff] text-[#faf5e8] font-bold'
                              : 'bg-[#120e1e] border-[#322a47] text-[#8c8068]'
                          }`}
                        >
                          {m}M
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleCreateRoom}
                    className="w-full py-2.5 bg-[#d99b26] hover:bg-[#f5b83d] text-[#09070f] font-display font-extrabold text-xs uppercase tracking-widest border-2 border-[#fff3c4] cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === 'create' ? 'Forging Room...' : 'Create Match Room'}
                  </button>
                </div>

                {/* Join by Room Code */}
                <div className="p-3.5 bg-[#171326] border-2 border-[#352d4f] flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <div className="text-xs font-display font-bold text-[#faf5e8]">
                      Join Friend by Room Code
                    </div>
                    <p className="text-[11px] text-[#a69474]">
                      Enter a 6-character code shared by a challenger to enter as Umbralis (Black).
                    </p>
                    <label htmlFor="room-code-input" className="sr-only">
                      6-Character Room Code
                    </label>
                    <input
                      id="room-code-input"
                      type="text"
                      maxLength={6}
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(normalizeRoomCode(e.target.value))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleJoinCode();
                      }}
                      placeholder="E.G. K7M4P9"
                      className="w-full px-3 py-2 bg-[#0f0c1a] border-2 border-[#4a3f6b] focus:border-[#3be8ff] focus:outline-none font-mono-tabular font-bold text-base tracking-[0.25em] uppercase text-[#faf5e8] placeholder:text-[#5c5175]"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null || joinCodeInput.length !== 6}
                    onClick={() => void handleJoinCode()}
                    className="w-full py-2.5 bg-[#1b2d3b] hover:bg-[#234054] text-[#e0faff] font-display font-extrabold text-xs uppercase tracking-widest border-2 border-[#3be8ff] cursor-pointer disabled:opacity-45"
                  >
                    {busyAction?.startsWith('join:') ? 'Joining Room...' : 'Join Duel Room'}
                  </button>
                </div>
              </div>

              {/* Open Public Lobby Browser */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono-tabular font-semibold uppercase tracking-widest text-[#3be8ff]">
                    Open Public Challengers ({openMatches.filter((m) => m.whiteUid !== currentProfile.uid).length})
                  </span>
                  <span className="text-[10px] font-mono-tabular text-[#8c8068]">
                    Live Firestore Sync
                  </span>
                </div>

                {openMatches.filter((m) => m.whiteUid !== currentProfile.uid).length === 0 ? (
                  <div className="p-4 text-center bg-[#120e1e] border border-[#2c2442] text-xs text-[#8c8068]">
                    No public rooms waiting right now. Create a Public Lobby room above or share a
                    Private Code with a friend!
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {openMatches
                      .filter((m) => m.whiteUid !== currentProfile.uid)
                      .map((m) => {
                        const roomTc = getTimeControlPreset(m.timeControlId);
                        return (
                        <div
                          key={m.roomCode}
                          className="p-2.5 bg-[#171326] border border-[#352d4f] hover:border-[#3be8ff] flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <RankBadge elo={m.whiteElo} compact />
                            <div className="min-w-0">
                              <div className="font-semibold text-[#faf5e8] truncate flex items-center gap-1.5">
                                <span className="truncate">{m.whiteName}</span>
                                {(() => {
                                  const beat = Math.max(
                                    m.updatedAt?.toMillis?.() ?? 0,
                                    m.createdAt?.toMillis?.() ?? 0
                                  );
                                  const isLiveNow =
                                    beat === 0 || lobbyNowMs - beat <= LIVE_MATCHMAKING_FRESHNESS_MS;
                                  return isLiveNow ? (
                                    <span className="text-[10px] font-mono-tabular font-bold uppercase text-[#3be8ff] shrink-0">
                                      · Live
                                    </span>
                                  ) : null;
                                })()}
                              </div>
                              <div className="text-[10px] font-mono-tabular text-[#a69474]">
                                <span
                                  className="font-bold"
                                  style={{ color: roomTc.accentColor }}
                                >
                                  {roomTc.categoryLabel} {roomTc.shortLabel}
                                </span>{' '}
                                · {getBoardTheme(m.boardTheme).name} · {m.startingMana}M ·{' '}
                                {m.isRanked ? 'Ranked' : 'Casual'} · {m.roomCode}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => void handleJoinCode(m.roomCode)}
                            className="px-3.5 py-1.5 bg-[#d99b26] hover:bg-[#f5b83d] text-[#09070f] font-display font-extrabold text-[11px] uppercase tracking-wider cursor-pointer disabled:opacity-50"
                          >
                            Accept Duel
                          </button>
                        </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Dedicated Online Lobby Ad Footer (cleanly separated from matchmaking controls) */}
        {!isInActiveMatch && (
          <div className="px-3 sm:px-4 lg:px-8 py-3 bg-[#100d1b] border-t-2 border-[#352d4f] flex flex-col items-center shrink-0">
            <div className="w-full px-1 lg:px-0 text-[11px] font-mono-tabular text-[#8c8068] text-center sm:text-left">
              Lobby placement · Automatically locked during active matches
            </div>
            <AdCornerSlot
              placement="online_lobby_corner"
              variant="modal"
              lockedForMatch={isInActiveMatch}
              onInspectSlot={onInspectSponsor}
              className="w-full"
            />
          </div>
        )}
      </div>
    </div>
  );
};
