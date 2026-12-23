import React, { useCallback, useEffect, useState } from 'react';
import { checkFirestoreReachable } from '../firebase';
import {
  fetchLeaderboardPage,
  LeaderboardCursor,
  PlayerProfile,
} from '../game/onlineMultiplayer';
import { getNextRankTier, getRankTier, RANK_TIERS } from '../game/ranking';
import { RankBadge, RankCrestSvg } from './RankBadge';

interface LeaderboardModalProps {
  currentUserUid: string | null;
  currentProfile: PlayerProfile | null;
  authLoading: boolean;
  onSignIn: () => void;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  currentUserUid,
  currentProfile,
  authLoading,
  onSignIn,
  onClose,
}) => {
  const [tab, setTab] = useState<'ladder' | 'tiers'>('ladder');
  const [players, setPlayers] = useState<PlayerProfile[]>([]);
  const [nextCursor, setNextCursor] = useState<LeaderboardCursor | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadLeaderboard = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setErrorMsg(null);
    const reachable = await checkFirestoreReachable(forceRefresh);
    if (!reachable) {
      setLoading(false);
      setErrorMsg(
        'Unable to reach the online server right now. Check your internet connection, VPN, or reload the page.'
      );
      return;
    }
    try {
      const page = await fetchLeaderboardPage(null, forceRefresh);
      setPlayers(page.players);
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load leaderboard.';
      setErrorMsg(
        msg.includes('Quota exceeded')
          ? 'Firestore daily quota exceeded. Try again tomorrow.'
          : msg.includes('reload')
          ? msg
          : 'Unable to fetch global rankings right now.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMoreLeaderboard = useCallback(async () => {
    if (!nextCursor || loadingMore || loading) return;
    setLoadingMore(true);
    setErrorMsg(null);
    try {
      const page = await fetchLeaderboardPage(nextCursor, false);
      setPlayers((prev) => {
        const seen = new Set(prev.map((p) => p.uid));
        const uniqueNext = page.players.filter((p) => !seen.has(p.uid));
        return [...prev, ...uniqueNext];
      });
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load more rankings.';
      setErrorMsg(
        msg.includes('Quota exceeded')
          ? 'Firestore daily quota exceeded. Try again tomorrow.'
          : msg.includes('reload')
          ? msg
          : 'Unable to load more rankings right now.'
      );
    } finally {
      setLoadingMore(false);
    }
  }, [nextCursor, loadingMore, loading]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);

    void (async () => {
      const ok = await checkFirestoreReachable(false);
      const reachable = ok ? true : active ? await checkFirestoreReachable(true) : false;
      if (!active) return;
      if (!reachable) {
        setLoading(false);
        setErrorMsg(
          'Unable to reach the online server right now. Check your internet connection, VPN, or reload the page.'
        );
        return;
      }
      try {
        const page = await fetchLeaderboardPage(null, false);
        if (active) {
          setPlayers(page.players);
          setNextCursor(page.nextCursor);
          setHasMore(page.hasMore);
        }
      } catch (err) {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Unable to load leaderboard.';
        setErrorMsg(
          msg.includes('Quota exceeded')
            ? 'Firestore daily quota exceeded. Try again tomorrow.'
            : msg.includes('reload')
            ? msg
            : 'Unable to fetch global rankings right now.'
        );
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const myRankIndex = currentUserUid
    ? players.findIndex((p) => p.uid === currentUserUid)
    : -1;
  const myNext = currentProfile ? getNextRankTier(currentProfile.elo) : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="leaderboard-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/80"
    >
      <div className="w-full max-w-[660px] max-h-[88vh] flex flex-col bg-[#141022] border-2 border-[#f5b83d] shadow-[0_14px_0_#07050c] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#1b1530] border-b-2 border-[#352d4f] flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-mono-tabular font-semibold uppercase tracking-widest text-[#f5b83d]">
              AETHERIA GRAND SANCTUM LADDER
            </div>
            <h2
              id="leaderboard-modal-title"
              className="font-display font-extrabold text-xl text-[#faf5e8]"
            >
              Global Chess Leaderboard
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Leaderboard"
            className="px-3 py-1.5 bg-[#231d38] hover:bg-[#322952] border border-[#5a4c82] text-xs font-semibold text-[#faf5e8] cursor-pointer whitespace-nowrap shrink-0"
          >
            Close [Esc]
          </button>
        </div>

        {/* Sub-nav Tabs + Personal Rank Strip */}
        <div className="px-5 py-2.5 bg-[#120e1e] border-b border-[#2c2442] flex flex-wrap items-center justify-between gap-2">
          <div role="tablist" aria-label="Leaderboard Sections" className="flex items-center gap-1.5">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'ladder'}
              onClick={() => setTab('ladder')}
              className={`px-3 py-1 text-xs font-semibold border cursor-pointer ${
                tab === 'ladder'
                  ? 'bg-[#2a2240] border-[#f5b83d] text-[#faf5e8]'
                  : 'bg-[#171326] border-[#2e2644] text-[#a69474] hover:text-[#faf5e8]'
              }`}
            >
              Top Tacticians ({players.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'tiers'}
              onClick={() => setTab('tiers')}
              className={`px-3 py-1 text-xs font-semibold border cursor-pointer ${
                tab === 'tiers'
                  ? 'bg-[#2a2240] border-[#f5b83d] text-[#faf5e8]'
                  : 'bg-[#171326] border-[#2e2644] text-[#a69474] hover:text-[#faf5e8]'
              }`}
            >
              8 Rank Tiers
            </button>
            {tab === 'ladder' && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void loadLeaderboard(true)}
                className="px-2.5 py-1 text-xs font-semibold border border-[#3a3159] bg-[#171326] hover:bg-[#241d3b] text-[#bfb399] hover:text-[#faf5e8] cursor-pointer disabled:opacity-50"
              >
                {loading ? 'Refreshing...' : 'Refresh'}
              </button>
            )}
          </div>

          {currentProfile ? (
            <div className="flex items-center gap-2 text-xs">
              <RankBadge elo={currentProfile.elo} compact />
              <span className="font-mono-tabular text-[#dfd3b8]">
                {myRankIndex >= 0 ? `#${myRankIndex + 1}` : 'Ranked'}
              </span>
            </div>
          ) : (
            <button
              type="button"
              disabled={authLoading}
              onClick={onSignIn}
              className="px-3 py-1 bg-[#d99b26] hover:bg-[#f5b83d] text-[#09070f] font-display font-bold text-[11px] uppercase tracking-wider border border-[#fff3c4] cursor-pointer disabled:opacity-50"
            >
              Sign in with Google to Compete
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {/* Personal ELO Progress Card when signed in */}
          {currentProfile && myNext && (
            <div className="p-3 bg-[#1a152b] border border-[#3a3159] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <RankCrestSvg tier={getRankTier(currentProfile.elo)} size={28} />
                <div>
                  <div className="text-xs font-display font-bold text-[#faf5e8]">
                    {currentProfile.displayName}{' '}
                    <span className="text-[#f5b83d] font-mono-tabular">
                      ({currentProfile.elo} ELO)
                    </span>
                  </div>
                  <div className="text-[11px] text-[#bfb399] font-mono-tabular">
                    {currentProfile.wins}W · {currentProfile.losses}L · {currentProfile.draws}D · Peak {currentProfile.peakElo} · Campaign LVL {currentProfile.highestCampaignLevel}/30
                  </div>
                </div>
              </div>
              <div className="min-w-[160px] space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono-tabular text-[#a69474]">
                  <span>
                    {myNext.nextTier ? `Next: ${myNext.nextTier.shortName}` : 'Max Rank'}
                  </span>
                  <span className="text-[#3be8ff]">
                    {myNext.nextTier ? `${myNext.pointsNeeded} ELO` : 'Apex'}
                  </span>
                </div>
                <div className="w-full h-2 bg-[#0d0a16] border border-[#352d4f]">
                  <div
                    className="h-full bg-[#f5b83d] transition-all"
                    style={{ width: `${myNext.progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'ladder' && (
            <>
              {loading ? (
                <div className="py-12 text-center text-xs font-mono-tabular text-[#a69474]">
                  Summoning Grand Sanctum Rankings...
                </div>
              ) : errorMsg ? (
                <div className="py-10 text-center text-xs text-[#ff6b4a] bg-[#241317] border border-[#6e2a2a] p-4">
                  {errorMsg}
                </div>
              ) : players.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <div className="font-display font-bold text-sm text-[#faf5e8]">
                    The Sanctum Ladder Awaits Its First Champion
                  </div>
                  <div className="text-xs text-[#a69474]">
                    Sign in with Google to register your 800 ELO Bronze Squire rank and battle online.
                  </div>
                </div>
              ) : (
                <div className="border border-[#322a47] bg-[#120e1e]">
                  <div className="grid grid-cols-12 px-3 py-2 text-[10px] font-mono-tabular uppercase tracking-wider text-[#a69474] border-b border-[#29223d] bg-[#171326]">
                    <span className="col-span-1">#</span>
                    <span className="col-span-4">Tactician</span>
                    <span className="col-span-3">Rank Tier</span>
                    <span className="col-span-2 text-right">W / L / D</span>
                    <span className="col-span-2 text-right">ELO</span>
                  </div>
                  <div className="divide-y divide-[#231d36]">
                    {players.map((p, idx) => {
                      const isMe = currentUserUid === p.uid;
                      const rankNum = idx + 1;
                      const medalColor =
                        rankNum === 1
                          ? '#f5b83d'
                          : rankNum === 2
                          ? '#e2e8f0'
                          : rankNum === 3
                          ? '#d48b57'
                          : '#8c8068';
                      return (
                        <div
                          key={p.uid}
                          className={`grid grid-cols-12 items-center px-3 py-2 text-xs ${
                            isMe ? 'bg-[#261f3d]' : 'hover:bg-[#191429]'
                          }`}
                        >
                          <span
                            className="col-span-1 font-mono-tabular font-extrabold"
                            style={{ color: medalColor }}
                          >
                            {rankNum}
                          </span>
                          <div className="col-span-4 flex items-center gap-2 min-w-0 pr-2">
                            {p.photoURL ? (
                              <img
                                src={p.photoURL}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="w-6 h-6 border border-[#4a3f6b] object-cover shrink-0"
                              />
                            ) : (
                              <span className="w-6 h-6 bg-[#261f3b] border border-[#4a3f6b] flex items-center justify-center text-[10px] font-display font-bold text-[#f5b83d] shrink-0">
                                {p.displayName.charAt(0).toUpperCase()}
                              </span>
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold text-[#faf5e8] truncate">
                                {p.displayName}
                                {isMe && (
                                  <span className="ml-1 text-[10px] text-[#3be8ff]">(You)</span>
                                )}
                              </div>
                              <div className="text-[10px] text-[#8c8068] font-mono-tabular">
                                Campaign LVL {p.highestCampaignLevel}/30
                              </div>
                            </div>
                          </div>
                          <div className="col-span-3">
                            <RankBadge elo={p.elo} compact showElo={false} />
                          </div>
                          <span className="col-span-2 text-right font-mono-tabular text-[11px] text-[#bfb399]">
                            {p.wins}-{p.losses}-{p.draws}
                          </span>
                          <span className="col-span-2 text-right font-mono-tabular font-extrabold text-[#f5b83d]">
                            {p.elo}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {hasMore && (
                    <div className="p-2.5 border-t border-[#29223d] bg-[#171326] text-center">
                      <button
                        type="button"
                        disabled={loadingMore}
                        onClick={() => void loadMoreLeaderboard()}
                        className="px-4 py-1.5 bg-[#231d38] hover:bg-[#322952] border border-[#5a4c82] text-xs font-semibold text-[#faf5e8] cursor-pointer disabled:opacity-50"
                      >
                        {loadingMore ? 'Loading more...' : 'Load More Rankings'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {tab === 'tiers' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {RANK_TIERS.map((t) => {
                const isCurrent = currentProfile
                  ? getRankTier(currentProfile.elo).name === t.name
                  : false;
                return (
                  <div
                    key={t.name}
                    className="p-3 border-2 flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: isCurrent ? t.bgTint : '#161224',
                      borderColor: isCurrent ? t.color : '#2e2644',
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <RankCrestSvg tier={t} size={26} />
                      <div>
                        <div className="font-display font-bold text-xs" style={{ color: t.color }}>
                          {t.name}
                        </div>
                        <div className="text-[11px] font-mono-tabular text-[#bfb399]">
                          {t.maxElo !== null ? `${t.minElo} – ${t.maxElo} ELO` : `${t.minElo}+ ELO`}
                        </div>
                      </div>
                    </div>
                    {isCurrent && (
                      <span className="text-[10px] font-mono-tabular font-bold uppercase text-[#faf5e8] px-1.5 py-0.5 bg-[#0e0b18] border border-[#f5b83d]">
                        Current
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
