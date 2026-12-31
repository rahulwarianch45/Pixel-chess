import React from 'react';
import { PieceColor } from '../game/chessEngine';
import { getRankTier, RankTierName } from '../game/ranking';
import { RankCrestSvg } from './RankBadge';

interface MobilePlayerRankStripProps {
  name: string;
  color: PieceColor;
  elo: number | null;
  fallbackRankLabel: string;
  isActiveTurn: boolean;
  isThinking?: boolean;
  inCheck?: boolean;
  slotPosition: 'top' | 'bottom';
}

const RANK_CONTAINER_STYLES: Record<
  RankTierName,
  { idle: string; active: string; text: string }
> = {
  'Bronze Squire': {
    idle: 'bg-[#251812]/95 border-[#8c532c]',
    active: 'bg-[#251812] border-[#d48b57]',
    text: 'text-[#d48b57]',
  },
  'Iron Vanguard': {
    idle: 'bg-[#1a2029]/95 border-[#5c6b7d]',
    active: 'bg-[#1a2029] border-[#9fb0c4]',
    text: 'text-[#9fb0c4]',
  },
  'Silver Tactician': {
    idle: 'bg-[#1f2430]/95 border-[#94a3b8]',
    active: 'bg-[#1f2430] border-[#e2e8f0]',
    text: 'text-[#e2e8f0]',
  },
  'Gold Knight': {
    idle: 'bg-[#2a2011]/95 border-[#b87d14]',
    active: 'bg-[#2a2011] border-[#f5b83d]',
    text: 'text-[#f5b83d]',
  },
  'Platinum Arcanist': {
    idle: 'bg-[#11252e]/95 border-[#0e8fa3]',
    active: 'bg-[#11252e] border-[#3be8ff]',
    text: 'text-[#3be8ff]',
  },
  'Diamond Warlord': {
    idle: 'bg-[#1a1b38]/95 border-[#4f46e5]',
    active: 'bg-[#1a1b38] border-[#818cf8]',
    text: 'text-[#818cf8]',
  },
  'Obsidian Master': {
    idle: 'bg-[#241436]/95 border-[#8b3fd9]',
    active: 'bg-[#241436] border-[#c084fc]',
    text: 'text-[#c084fc]',
  },
  'Aether Grandmaster': {
    idle: 'bg-[#301414]/95 border-[#d9381e]',
    active: 'bg-[#301414] border-[#ff6b4a]',
    text: 'text-[#ff6b4a]',
  },
};

export const MobilePlayerRankStrip: React.FC<MobilePlayerRankStripProps> = ({
  name,
  color,
  elo,
  fallbackRankLabel,
  isActiveTurn,
  isThinking = false,
  inCheck = false,
  slotPosition,
}) => {
  const hasRank = elo !== null && Number.isFinite(elo);
  const tier = hasRank ? getRankTier(elo) : null;
  const rankStyle = tier ? RANK_CONTAINER_STYLES[tier.name] : null;

  const boxClass = inCheck
    ? 'bg-[#34111b]/95 border-[#ff4d6d]'
    : rankStyle
    ? isActiveTurn
      ? rankStyle.active
      : rankStyle.idle
    : color === 'w'
    ? isActiveTurn
      ? 'bg-[#221b14]/95 border-[#f5b83d]'
      : 'bg-[#171324]/95 border-[#6b5320]'
    : isActiveTurn
    ? 'bg-[#201633]/95 border-[#b469ff]'
    : 'bg-[#141121]/95 border-[#4d3b70]';

  const sideDotClass = color === 'w' ? 'bg-[#faf5e8] border-[#d99b26]' : 'bg-[#8b3fd9] border-[#c084fc]';

  return (
    <div
      data-player-strip={slotPosition}
      data-rank-tier={tier ? tier.name : 'unranked'}
      aria-label={`${color === 'w' ? 'White' : 'Black'} player: ${name}${
        tier ? `, ${tier.name} ${Math.round(elo!)}` : `, ${fallbackRankLabel}`
      }`}
      className={`h-[34px] shrink-0 w-full px-2.5 border-2 flex items-center justify-between gap-2 shadow-[0_3px_0_#07050c] pointer-events-auto transition-colors ${boxClass}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span
          aria-hidden="true"
          className={`w-2.5 h-2.5 border shrink-0 ${sideDotClass}`}
        />
        <span className="font-display font-bold text-xs text-[#faf5e8] truncate">
          {name}
          {isThinking ? ' ...' : ''}
        </span>
        {inCheck && (
          <span className="text-[10px] font-mono-tabular font-bold uppercase text-[#ff6b81] shrink-0">
            CHECK
          </span>
        )}
      </div>

      {tier && rankStyle ? (
        <div className={`inline-flex items-center gap-1.5 font-mono-tabular whitespace-nowrap shrink-0 ${rankStyle.text}`}>
          <RankCrestSvg tier={tier} size={16} />
          <span className="text-[10.5px] font-bold tracking-wide">{tier.shortName}</span>
          <span className="text-[10.5px] font-bold text-[#faf5e8]">{Math.round(elo!)}</span>
        </div>
      ) : (
        <span
          className={`text-[10px] font-mono-tabular font-bold uppercase tracking-wider whitespace-nowrap shrink-0 ${
            color === 'w' ? 'text-[#d8c49a]' : 'text-[#c3b1e1]'
          }`}
        >
          {fallbackRankLabel}
        </span>
      )}
    </div>
  );
};
