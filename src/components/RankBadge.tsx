import React from 'react';
import { getRankTier, RankTierInfo } from '../game/ranking';

interface RankBadgeProps {
  elo: number;
  compact?: boolean;
  showElo?: boolean;
}

export const RankCrestSvg: React.FC<{ tier: RankTierInfo; size?: number }> = ({
  tier,
  size = 20,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 20 20"
    fill="none"
    shapeRendering="crispEdges"
    aria-hidden="true"
    className="shrink-0"
  >
    <path
      d="M10 1L17 4V11C17 15 13.5 17.5 10 19C6.5 17.5 3 15 3 11V4L10 1Z"
      fill={tier.bgTint}
      stroke={tier.color}
      strokeWidth="1.5"
    />
    <path d="M10 3.5L14.5 5.5V10.5C14.5 13.2 12.3 15.1 10 16.3" stroke={tier.borderColor} strokeWidth="1" />
    <text
      x="10"
      y="12.5"
      textAnchor="middle"
      fill={tier.color}
      fontSize={tier.crestGlyph.length > 2 ? '6' : '7.2'}
      fontWeight="800"
      fontFamily="monospace"
    >
      {tier.crestGlyph}
    </text>
  </svg>
);

export const RankBadge: React.FC<RankBadgeProps> = ({
  elo,
  compact = false,
  showElo = true,
}) => {
  const tier = getRankTier(elo);
  return (
    <span
      className="inline-flex items-center gap-1.5 border px-1.5 py-0.5 font-mono-tabular whitespace-nowrap shrink-0"
      style={{
        backgroundColor: tier.bgTint,
        borderColor: tier.borderColor,
        color: tier.color,
      }}
      title={`${tier.name} (${Math.round(elo)} ELO)`}
    >
      <RankCrestSvg tier={tier} size={compact ? 16 : 18} />
      <span className="text-[10.5px] font-bold tracking-wide">
        {compact ? tier.shortName : tier.name}
      </span>
      {showElo && (
        <span className="text-[10.5px] text-[#faf5e8] font-bold">
          {Math.round(elo)}
        </span>
      )}
    </span>
  );
};
