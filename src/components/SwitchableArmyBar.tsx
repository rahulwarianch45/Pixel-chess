import React, { useState } from 'react';
import {
  FANTASY_UNIT_LORE,
  PIECE_VALUES,
  PieceType,
  SWITCHABLE_SLOT_OPTIONS,
} from '../game/chessEngine';
import { ARMY_PRESETS } from '../game/levels';
import { MiniPieceIconSvg } from './TitleLockupSvg';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const FANTASY_TYPES = new Set<PieceType>(['c', 'v', 's', 'a', 'l', 'd']);

interface SwitchableArmyBarProps {
  backRank: PieceType[];
  onCycleSlot: (col: number) => void;
  onSelectPreset: (rank: PieceType[]) => void;
}

export const SwitchableArmyBar: React.FC<SwitchableArmyBarProps> = ({
  backRank,
  onCycleSlot,
  onSelectPreset,
}) => {
  const [hoveredCol, setHoveredCol] = useState<number | null>(null);

  const totalPoints =
    8 + backRank.reduce((sum, pt) => sum + PIECE_VALUES[pt], 0);

  const activeCol = hoveredCol !== null ? hoveredCol : 2;
  const activeType = backRank[activeCol] ?? 'c';
  const activeMeta = FANTASY_UNIT_LORE.w[activeType];

  return (
    <div className="w-full space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-widest text-[#a69474]">
          Switchable Pieces ·{' '}
          <span className="font-mono-tabular text-[#34d399]">
            {totalPoints} vs {totalPoints} PT
          </span>
        </span>
        <div className="flex flex-wrap items-center justify-end gap-1 text-[10px]">
          {ARMY_PRESETS.map((preset) => {
            const matches = preset.backRank.every((p, idx) => backRank[idx] === p);
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.backRank)}
                className={`px-1.5 py-0.5 border cursor-pointer whitespace-nowrap transition-colors ${
                  matches
                    ? 'bg-[#2a2240] border-[#f5b83d] text-[#faf5e8] font-bold'
                    : 'bg-[#14111f]/90 border-[#322a47] text-[#a69474] hover:text-[#faf5e8]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 8-Slot Interactive Back-Rank Piece Switcher */}
      <div
        role="group"
        aria-label="Customize Switchable Back-Rank Pieces"
        className="grid grid-cols-8 gap-1"
      >
        {backRank.map((pieceType, col) => {
          const isKing = pieceType === 'k';
          const isFantasy = FANTASY_TYPES.has(pieceType);
          const meta = FANTASY_UNIT_LORE.w[pieceType];
          const optionsCount = SWITCHABLE_SLOT_OPTIONS[col]?.length ?? 1;

          return (
            <button
              key={col}
              type="button"
              disabled={isKing}
              onClick={() => onCycleSlot(col)}
              onMouseEnter={() => setHoveredCol(col)}
              onFocus={() => setHoveredCol(col)}
              aria-label={
                isKing
                  ? `File ${FILES[col]} King (Fixed)`
                  : `Switch file ${FILES[col]} piece: currently ${meta.title} (${meta.value} pt)`
              }
              title={
                isKing
                  ? 'Sovereign (Fixed)'
                  : `Click to switch (${optionsCount} balanced classes): ${meta.title} — ${meta.moveClue}`
              }
              className={`py-1.5 px-1 border-2 flex flex-col items-center gap-0.5 transition-colors ${
                isKing
                  ? 'bg-[#1b1629] border-[#4a3f6b] opacity-80 cursor-default'
                  : isFantasy
                  ? 'bg-[#1f1a33] border-[#3be8ff] hover:border-[#f5b83d] cursor-pointer'
                  : 'bg-[#14111f]/95 border-[#322a47] hover:border-[#f5b83d] cursor-pointer'
              }`}
            >
              <span className="text-[9px] font-mono-tabular uppercase text-[#8c8068]">
                {FILES[col]}
              </span>
              <MiniPieceIconSvg type={pieceType} color="w" />
              <span
                className={`text-[10px] font-mono-tabular font-bold leading-none ${
                  isFantasy ? 'text-[#3be8ff]' : 'text-[#faf5e8]'
                }`}
              >
                {pieceType.toUpperCase()}
                {meta.value > 0 ? meta.value : ''}
              </span>
            </button>
          );
        })}
      </div>

      {/* Live Unit Clue Line */}
      <div className="text-[11px] text-[#dfd3b8] px-2 py-1 bg-[#141121]/90 border border-[#2d2642] flex items-center justify-between gap-2">
        <span className="truncate">
          <strong className="text-[#f5b83d]">{activeMeta.title}</strong>
          <span className="text-[#8c8068]"> · </span>
          <span className="text-[#3be8ff]">{activeMeta.moveClue}</span>
        </span>
        <span className="text-[10px] text-[#a69474] whitespace-nowrap shrink-0">
          Click slot to switch
        </span>
      </div>
    </div>
  );
};
