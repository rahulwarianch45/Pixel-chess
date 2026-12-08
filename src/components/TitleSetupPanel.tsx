import React, { useEffect, useMemo, useState } from 'react';
import { BOARD_THEMES, BoardTheme, BoardThemeId, getBoardTheme } from '../game/boards';
import { PIECE_VALUES, PieceType } from '../game/chessEngine';
import {
  CAMPAIGN_CHAPTERS,
  CampaignLevel,
  getChapterForLevel,
  getLevelsByChapter,
  TOTAL_CAMPAIGN_LEVELS,
} from '../game/levels';
import { SwitchableArmyBar } from './SwitchableArmyBar';
import { TimeControlPicker } from './TimeControlPicker';
import { getTimeControlPreset, TimeControlId } from '../game/timeControls';

type SetupTab = 'campaign' | 'army' | 'boards';

interface TitleSetupPanelProps {
  activeLevel: CampaignLevel;
  highestUnlockedLevel: number;
  isPassAndPlay: boolean;
  customBackRank: PieceType[];
  boardThemeId: BoardThemeId;
  activeBoardTheme: BoardTheme;
  timeControlId: TimeControlId;
  onSelectMode: (local2P: boolean) => void;
  onSelectLevel: (level: CampaignLevel) => void;
  onStartLevel: (level: CampaignLevel) => void;
  onCycleSlot: (col: number) => void;
  onSelectPreset: (rank: PieceType[]) => void;
  onSelectBoard: (boardId: BoardThemeId) => void;
  onSelectTimeControl: (id: TimeControlId) => void;
}

export const TitleSetupPanel: React.FC<TitleSetupPanelProps> = ({
  activeLevel,
  highestUnlockedLevel,
  isPassAndPlay,
  customBackRank,
  boardThemeId,
  activeBoardTheme,
  timeControlId,
  onSelectMode,
  onSelectLevel,
  onStartLevel,
  onCycleSlot,
  onSelectPreset,
  onSelectBoard,
  onSelectTimeControl,
}) => {
  const activeTimeControl = getTimeControlPreset(timeControlId);
  const [activeTab, setActiveTab] = useState<SetupTab>('campaign');
  const [selectedChapter, setSelectedChapter] = useState<number>(() =>
    getChapterForLevel(activeLevel.id)
  );

  // Keep chapter view synced when level changes externally
  useEffect(() => {
    setSelectedChapter(getChapterForLevel(activeLevel.id));
  }, [activeLevel.id]);

  const chapterLevels = useMemo(
    () => getLevelsByChapter(selectedChapter),
    [selectedChapter]
  );

  const activeChapterMeta = useMemo(
    () =>
      CAMPAIGN_CHAPTERS.find((c) => c.chapter === selectedChapter) ??
      CAMPAIGN_CHAPTERS[0],
    [selectedChapter]
  );

  const armyPoints = useMemo(
    () => 8 + customBackRank.reduce((sum, pt) => sum + PIECE_VALUES[pt], 0),
    [customBackRank]
  );

  return (
    <div className="w-full bg-[#120f1e]/92 border-2 border-[#352d4f] shadow-[0_6px_0_#07050c] p-3.5 space-y-3">
      {/* Top Row: Segmented Navigation Tabs + Mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#29223d]">
        <div role="tablist" aria-label="Match Configuration" className="flex items-center gap-1">
          {(
            [
              { id: 'campaign', label: `Levels (1–${TOTAL_CAMPAIGN_LEVELS})` },
              { id: 'army', label: 'Switch Army' },
              { id: 'boards', label: `Boards (${BOARD_THEMES.length})` },
            ] as { id: SetupTab; label: string }[]
          ).map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.id)}
                className={`px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-[#2a2240] border-[#f5b83d] text-[#faf5e8]'
                    : 'bg-[#171326] border-[#2e2644] text-[#a69474] hover:text-[#faf5e8] hover:border-[#554778]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 text-[11px]">
          <button
            type="button"
            onClick={() => onSelectMode(false)}
            className={`px-2 py-1 border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              !isPassAndPlay
                ? 'bg-[#241d38] border-[#f5b83d] text-[#faf5e8] font-semibold'
                : 'bg-[#171326] border-[#2e2644] text-[#a69474] hover:text-[#faf5e8]'
            }`}
          >
            Campaign AI
          </button>
          <button
            type="button"
            onClick={() => onSelectMode(true)}
            className={`px-2 py-1 border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              isPassAndPlay
                ? 'bg-[#241d38] border-[#f5b83d] text-[#faf5e8] font-semibold'
                : 'bg-[#171326] border-[#2e2644] text-[#a69474] hover:text-[#faf5e8]'
            }`}
          >
            2P Local
          </button>
        </div>
      </div>

      {/* TAB 1: 30 CAMPAIGN LEVELS (6 Chapters x 5 Levels) */}
      {activeTab === 'campaign' && (
        <div role="tabpanel" aria-label="Campaign Levels" className="space-y-2.5">
          {/* Chapter Selector Bar (I–VI) */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#dfd3b8] truncate">
              Ch. {activeChapterMeta.roman} · {activeChapterMeta.title}
            </span>
            <span className="text-[11px] font-mono-tabular text-[#a69474] whitespace-nowrap shrink-0">
              {isPassAndPlay
                ? `All ${TOTAL_CAMPAIGN_LEVELS} Open`
                : `${highestUnlockedLevel}/${TOTAL_CAMPAIGN_LEVELS} Unlocked`}{' '}
              · 2× Click to Start
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="Select Campaign Chapter"
            className="grid grid-cols-6 gap-1"
          >
            {CAMPAIGN_CHAPTERS.map((ch) => {
              const isSelected = selectedChapter === ch.chapter;
              const hasUnlocked = isPassAndPlay || highestUnlockedLevel >= ch.levelRange[0];
              return (
                <button
                  key={ch.chapter}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setSelectedChapter(ch.chapter)}
                  className={`py-1 px-1 text-center border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#2a2240] border-[#f5b83d] text-[#faf5e8]'
                      : hasUnlocked
                      ? 'bg-[#181428] border-[#322a47] text-[#bfb399] hover:border-[#6e5d8f]'
                      : 'bg-[#141021] border-[#251f36] text-[#7a6e59] hover:border-[#493e66]'
                  }`}
                >
                  <div className="font-display font-bold text-[11px] leading-tight">
                    Ch.{ch.roman}
                  </div>
                  <div className="font-mono-tabular text-[9.5px] text-[#a69474] leading-tight">
                    {ch.levelRange[0]}–{ch.levelRange[1]}
                  </div>
                </button>
              );
            })}
          </div>

          {/* 5 Levels Grid for Active Chapter */}
          <div
            role="radiogroup"
            aria-label={`Select Level in Chapter ${activeChapterMeta.roman}`}
            className="grid grid-cols-5 gap-1.5"
          >
            {chapterLevels.map((lvl) => {
              const locked = !isPassAndPlay && lvl.id > highestUnlockedLevel;
              const active = activeLevel.id === lvl.id;
              const lvlTheme = getBoardTheme(lvl.boardTheme);
              return (
                <button
                  key={lvl.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={locked}
                  onClick={() => onSelectLevel(lvl)}
                  onDoubleClick={() => {
                    if (!locked) onStartLevel(lvl);
                  }}
                  title={
                    locked
                      ? `Level ${lvl.id}: Locked`
                      : `Level ${lvl.id}: ${lvl.name} vs ${lvl.bossName} — Double-click to start`
                  }
                  className={`px-2 py-2 text-left border-2 select-none transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    active
                      ? 'bg-[#261f3b] border-[#f5b83d] text-[#faf5e8]'
                      : 'bg-[#171326] border-[#322a47] text-[#bfb399] hover:border-[#6e5d8f]'
                  }`}
                >
                  <div className="font-mono-tabular font-bold text-[11px] flex items-center justify-between gap-1">
                    <span>LVL {lvl.id}</span>
                    {locked ? (
                      <span className="text-[9px] text-[#8c8068]" aria-label="Locked">
                        Locked
                      </span>
                    ) : (
                      <span
                        className="w-2.5 h-2.5 border border-black/60 shrink-0"
                        style={{ backgroundColor: lvlTheme.frameAccent }}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div className="text-[10px] text-[#dfd3b8] truncate mt-0.5 font-medium">
                    {lvl.bossName.split(' ')[1] || lvl.bossName}
                  </div>
                  <div className="text-[9px] text-[#8c8068] truncate capitalize">
                    {lvl.difficulty}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Level Briefing Line */}
          <div className="text-[11px] text-[#dfd3b8] px-2.5 py-1.5 bg-[#171326] border border-[#2d2642] flex items-center justify-between gap-2">
            <span className="truncate">
              <strong className="font-display text-[#f5b83d]">{activeLevel.name}</strong>
              <span className="text-[#7d715c]"> · </span>
              <span>{activeLevel.bossName}</span>
              <span className="text-[#7d715c]"> · </span>
              <span className="text-[#bfb399]">{activeLevel.summary}</span>
            </span>
            <span className="font-mono-tabular text-[10px] text-[#3be8ff] whitespace-nowrap shrink-0">
              {activeLevel.startingMana}M Start
            </span>
          </div>
        </div>
      )}

      {/* TAB 2: INTERACTIVE SWITCHABLE PIECES CUSTOMIZER */}
      {activeTab === 'army' && (
        <div role="tabpanel" aria-label="Switchable Army Pieces">
          <SwitchableArmyBar
            backRank={customBackRank}
            onCycleSlot={onCycleSlot}
            onSelectPreset={onSelectPreset}
          />
        </div>
      )}

      {/* TAB 3: 8 CHESSBOARD REALMS */}
      {activeTab === 'boards' && (
        <div role="tabpanel" aria-label="Chessboard Realms" className="space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#dfd3b8] font-semibold">{activeBoardTheme.name}</span>
            <span className="text-[#a69474]">{activeBoardTheme.subtitle}</span>
          </div>
          <div
            role="radiogroup"
            aria-label="Select Chessboard Theme"
            className="grid grid-cols-2 sm:grid-cols-4 gap-1.5"
          >
            {BOARD_THEMES.map((b) => {
              const active = boardThemeId === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={b.name}
                  title={`${b.name} — ${b.subtitle}`}
                  onClick={() => onSelectBoard(b.id)}
                  className={`px-2 py-2 border-2 flex items-center gap-2 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#261f3b] border-[#f5b83d]'
                      : 'bg-[#171326] border-[#322a47] hover:border-[#6e5d8f]'
                  }`}
                >
                  <div className="grid grid-cols-2 w-5 h-5 border border-black/60 shrink-0">
                    <span style={{ backgroundColor: b.lightTile }} />
                    <span style={{ backgroundColor: b.darkTile }} />
                    <span style={{ backgroundColor: b.darkTile }} />
                    <span style={{ backgroundColor: b.lightTile }} />
                  </div>
                  <div className="min-w-0 text-left">
                    <div className="text-[10.5px] text-[#faf5e8] truncate font-semibold leading-tight">
                      {b.name.split(' ')[0]}
                    </div>
                    <div className="text-[9px] text-[#a69474] truncate leading-tight">
                      {b.name.split(' ')[1] || 'Realm'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Chess Clock Time Control Selector: Bullet · Blitz · Rapid · Daily */}
      <div className="pt-2.5 border-t border-[#29223d] space-y-1.5">
        <div className="flex items-center justify-between text-[10.5px]">
          <span className="font-semibold text-[#dfd3b8]">Time Control</span>
          <span
            className="font-mono-tabular font-bold"
            style={{ color: activeTimeControl.accentColor }}
          >
            {activeTimeControl.categoryLabel} · {activeTimeControl.shortLabel}
          </span>
        </div>
        <TimeControlPicker
          selectedId={timeControlId}
          onChange={onSelectTimeControl}
          allowUntimed
          compact
        />
      </div>

      {/* Quiet Unboxed Loadout Status Strip */}
      <div className="pt-2 border-t border-[#29223d] flex items-center justify-between text-[11px] text-[#a69474] font-mono-tabular">
        <span className="truncate">
          LVL {activeLevel.id}/{TOTAL_CAMPAIGN_LEVELS} · {activeBoardTheme.name} ·{' '}
          <span className="text-[#34d399]">{armyPoints} vs {armyPoints} PT</span>
        </span>
        <span className="whitespace-nowrap shrink-0 text-[#bfb399]">
          {activeTimeControl.categoryLabel} {activeTimeControl.shortLabel} ·{' '}
          {isPassAndPlay ? '2P Local' : activeLevel.difficulty}
        </span>
      </div>
    </div>
  );
};
