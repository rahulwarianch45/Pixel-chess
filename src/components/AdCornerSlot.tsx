import React, { useEffect, useState } from 'react';

export type AdPlacement =
  | 'lobby_corner'
  | 'lobby_bottom_left'
  | 'lobby_mobile_banner'
  | 'online_lobby_corner'
  | 'ingame_board_left'
  | 'ingame_board_right'
  | 'ingame_pc_top_left'
  | 'ingame_pc_bottom_left'
  | 'ingame_mobile_top_right'
  | 'ingame_mobile_bottom'
  | 'ingame_bottom_left'
  | 'ingame_bottom_right';

export interface AdSlotCreative {
  id: string;
  brand: string;
  headline: string;
  summary: string;
  ctaLabel: string;
  accentHex: string;
  emblem: 'crown' | 'shield' | 'hourglass' | 'crystal';
  slotSpec: string;
}

export const AD_CREATIVES: AdSlotCreative[] = [
  {
    id: 'sanctum-championship',
    brand: 'Aetheria Circuit',
    headline: 'Weekend Rapid Open',
    summary:
      'Enter community Rapid 10+0 brackets every Saturday. Zero entry fee, live bracket standings, and seasonal Sanctum titles.',
    ctaLabel: 'Tournament Info',
    accentHex: '#d99b26',
    emblem: 'crown',
    slotSpec: 'Corner Sponsor · Non-Intrusive',
  },
  {
    id: 'obsidian-tabletop',
    brand: 'Obsidian Tabletop Co.',
    headline: 'Weighted Resin Chess Sets',
    summary:
      'Hand-finished obsidian and brass tournament pieces built for study desks and club tables, with felt-lined storage trays.',
    ctaLabel: 'View Details',
    accentHex: '#3be8ff',
    emblem: 'shield',
    slotSpec: 'Corner Sponsor · Non-Intrusive',
  },
  {
    id: 'tempo-clock-lab',
    brand: 'Tempo Clock Lab',
    headline: 'Precision Digital Clocks',
    summary:
      'Tournament-grade FIDE increment timers with matte anti-glare displays and tactile silent rockers for Blitz and Classical play.',
    ctaLabel: 'View Details',
    accentHex: '#b469ff',
    emblem: 'hourglass',
    slotSpec: 'Corner Sponsor · Non-Intrusive',
  },
  {
    id: 'pixel-forge-audio',
    brand: 'Pixel Forge Sound',
    headline: 'Chiptune Focus Packs',
    summary:
      'Royalty-free lo-fi tavern ambience and retro synth soundscapes curated for deep calculation and long study sessions.',
    ctaLabel: 'View Details',
    accentHex: '#34d399',
    emblem: 'crystal',
    slotSpec: 'Corner Sponsor · Non-Intrusive',
  },
];

const PLACEMENT_START_INDEX: Record<AdPlacement, number> = {
  lobby_corner: 1,
  lobby_bottom_left: 0,
  lobby_mobile_banner: 0,
  online_lobby_corner: 1,
  ingame_board_left: 2,
  ingame_board_right: 3,
  ingame_pc_top_left: 2,
  ingame_pc_bottom_left: 3,
  ingame_mobile_top_right: 2,
  ingame_mobile_bottom: 3,
  ingame_bottom_left: 2,
  ingame_bottom_right: 3,
};

const AdEmblemSvg: React.FC<{
  kind: AdSlotCreative['emblem'];
  accentHex: string;
  size?: 'sm' | 'md';
}> = ({ kind, accentHex, size = 'sm' }) => {
  const dim = size === 'md' ? 'w-9 h-9' : 'w-7 h-7';
  return (
    <div
      aria-hidden="true"
      className={`${dim} shrink-0 flex items-center justify-center bg-[#0e0b18] border border-[#342c4d]`}
    >
      <svg
        viewBox="0 0 16 16"
        className={size === 'md' ? 'w-5 h-5 pixelated' : 'w-4 h-4 pixelated'}
        shapeRendering="crispEdges"
      >
        {kind === 'crown' && (
          <>
            <rect x="2" y="11" width="12" height="2" fill={accentHex} />
            <rect x="2" y="5" width="2" height="6" fill={accentHex} />
            <rect x="7" y="4" width="2" height="7" fill="#faf5e8" />
            <rect x="12" y="5" width="2" height="6" fill={accentHex} />
            <rect x="4" y="8" width="8" height="3" fill={accentHex} />
          </>
        )}
        {kind === 'shield' && (
          <>
            <rect x="3" y="2" width="10" height="2" fill={accentHex} />
            <rect x="3" y="4" width="10" height="5" fill="#1e293b" />
            <rect x="4" y="9" width="8" height="2" fill="#1e293b" />
            <rect x="6" y="11" width="4" height="2" fill={accentHex} />
            <rect x="7" y="4" width="2" height="6" fill={accentHex} />
            <rect x="5" y="6" width="6" height="2" fill={accentHex} />
          </>
        )}
        {kind === 'hourglass' && (
          <>
            <rect x="3" y="2" width="10" height="2" fill={accentHex} />
            <rect x="4" y="4" width="8" height="2" fill="#e2d9f3" />
            <rect x="6" y="6" width="4" height="2" fill={accentHex} />
            <rect x="6" y="8" width="4" height="2" fill={accentHex} />
            <rect x="4" y="10" width="8" height="2" fill="#e2d9f3" />
            <rect x="3" y="12" width="10" height="2" fill={accentHex} />
          </>
        )}
        {kind === 'crystal' && (
          <>
            <rect x="7" y="2" width="2" height="2" fill="#faf5e8" />
            <rect x="5" y="4" width="6" height="3" fill={accentHex} />
            <rect x="4" y="7" width="8" height="3" fill={accentHex} />
            <rect x="6" y="10" width="4" height="2" fill="#faf5e8" />
            <rect x="7" y="12" width="2" height="2" fill={accentHex} />
          </>
        )}
      </svg>
    </div>
  );
};

const LockGlyphSvg: React.FC = () => (
  <svg
    viewBox="0 0 12 12"
    aria-hidden="true"
    className="w-2.5 h-2.5 shrink-0 pixelated"
    shapeRendering="crispEdges"
  >
    <rect x="4" y="1" width="4" height="1" fill="#8c8068" />
    <rect x="3" y="2" width="1" height="3" fill="#8c8068" />
    <rect x="8" y="2" width="1" height="3" fill="#8c8068" />
    <rect x="2" y="5" width="8" height="6" fill="#8c8068" />
    <rect x="5" y="7" width="2" height="2" fill="#110e1c" />
  </svg>
);

interface AdCornerSlotProps {
  placement: AdPlacement;
  /** True while a match is actively underway: freezes creative and disables pointer/focus interaction so players cannot be disturbed. */
  lockedForMatch: boolean;
  variant?: 'lobby' | 'lobby_bar' | 'ingame' | 'pc_box' | 'side' | 'banner' | 'modal';
  onInspectSlot?: (creative: AdSlotCreative) => void;
  className?: string;
}

export const AdCornerSlot: React.FC<AdCornerSlotProps> = ({
  placement,
  lockedForMatch,
  variant = 'ingame',
  onInspectSlot,
  className = '',
}) => {
  const [slotIndex, setSlotIndex] = useState<number>(() => PLACEMENT_START_INDEX[placement]);

  // Gently rotate lobby creatives only when not locked in an active match and motion is allowed
  useEffect(() => {
    if (lockedForMatch) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const intervalId = window.setInterval(() => {
      setSlotIndex((prev) => (prev + 1) % AD_CREATIVES.length);
    }, 24000);
    return () => window.clearInterval(intervalId);
  }, [lockedForMatch]);

  const creative = AD_CREATIVES[slotIndex];

  const handleNextCreative = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (lockedForMatch) return;
    setSlotIndex((prev) => (prev + 1) % AD_CREATIVES.length);
  };

  const handleOpenInfo = () => {
    if (lockedForMatch || !onInspectSlot) return;
    onInspectSlot(creative);
  };

  if (variant === 'lobby_bar') {
    return (
      <aside
        role="complementary"
        aria-label="Lobby sponsor rectangle"
        data-ad-slot={placement}
        data-ad-format="lobby-horizontal-rectangle"
        data-ad-locked="false"
        className={`bg-[#141121]/95 border-2 border-[#342c4d] hover:border-[#4e4175] px-3 py-2.5 shadow-[0_6px_0_#07050c] transition-colors flex items-center justify-between gap-3 min-w-0 ${className}`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <AdEmblemSvg kind={creative.emblem} accentHex={creative.accentHex} size="md" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[10px] font-mono-tabular text-[#8c8068] leading-tight">
              <span className="shrink-0">Ad</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{creative.brand}</span>
            </div>
            <div className="font-display font-bold text-xs sm:text-sm text-[#faf5e8] truncate leading-snug mt-0.5">
              {creative.headline}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleNextCreative}
            aria-label="Next lobby sponsor"
            className="px-2 py-1 text-[11px] text-[#a69474] hover:text-[#faf5e8] bg-[#1c1630] border border-[#342c4d] cursor-pointer whitespace-nowrap shrink-0"
          >
            Next
          </button>
          {onInspectSlot && (
            <button
              type="button"
              onClick={handleOpenInfo}
              className="px-2.5 py-1 text-[11px] font-semibold text-[#faf5e8] hover:text-[#f5b83d] bg-[#211a38] border border-[#4a3f6b] cursor-pointer whitespace-nowrap shrink-0"
            >
              Details
            </button>
          )}
        </div>
      </aside>
    );
  }

  if (variant === 'pc_box') {
    return (
      <aside
        role="complementary"
        aria-label={`Sponsored PC placement (${
          lockedForMatch ? 'locked during match' : 'interactive'
        })`}
        aria-disabled={lockedForMatch}
        data-ad-slot={placement}
        data-ad-format="pc-rectangle"
        data-ad-locked={lockedForMatch ? 'true' : 'false'}
        className={`select-none bg-[#141121]/92 border-2 border-[#342c4d] px-3 py-2.5 shadow-[0_4px_0_#07050c] ${
          lockedForMatch
            ? 'pointer-events-none opacity-85'
            : 'pointer-events-auto opacity-95 hover:border-[#4e4175] transition-colors'
        } ${className}`}
      >
        <div className="flex items-center justify-between gap-2 text-[10px] font-mono-tabular text-[#8c8068] pb-1.5 mb-2 border-b border-[#251f38]">
          <span className="inline-flex items-center gap-1 min-w-0 truncate">
            {lockedForMatch && <LockGlyphSvg />}
            <span>Ad</span>
            <span aria-hidden="true">·</span>
            <span>{lockedForMatch ? 'Match-safe' : 'Sponsor'}</span>
          </span>
          {!lockedForMatch && onInspectSlot && (
            <button
              type="button"
              tabIndex={-1}
              onClick={handleOpenInfo}
              className="text-[10px] text-[#a69474] hover:text-[#f5b83d] underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              Info
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5 min-w-0">
          <AdEmblemSvg kind={creative.emblem} accentHex={creative.accentHex} size="md" />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-display font-bold text-[#ece2cc] truncate leading-tight">
              {creative.headline}
            </div>
            <div className="text-[10.5px] text-[#9e9278] truncate leading-tight mt-0.5">
              {creative.brand}
            </div>
          </div>
        </div>
      </aside>
    );
  }

  if (variant === 'banner') {
    return (
      <aside
        role="complementary"
        aria-label={`Sponsored ad rectangle (${
          lockedForMatch ? 'locked during match' : 'interactive'
        })`}
        aria-disabled={lockedForMatch}
        data-ad-slot={placement}
        data-ad-format="horizontal-rectangle"
        data-ad-locked={lockedForMatch ? 'true' : 'false'}
        className={`select-none bg-[#110e1c]/92 border-2 border-[#342c4d] px-2.5 py-2 shadow-[0_4px_0_#07050c] flex items-center justify-between gap-2.5 min-w-0 ${
          lockedForMatch
            ? 'pointer-events-none opacity-85'
            : 'pointer-events-auto opacity-95 hover:border-[#4e4175] transition-colors'
        } ${className}`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <AdEmblemSvg kind={creative.emblem} accentHex={creative.accentHex} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 text-[10px] font-mono-tabular text-[#8c8068] leading-tight">
              {lockedForMatch && <LockGlyphSvg />}
              <span className="shrink-0">Ad</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">
                {lockedForMatch ? `Safe · ${creative.brand}` : creative.brand}
              </span>
            </div>
            <div className="text-xs font-display font-bold text-[#ece2cc] truncate leading-tight mt-0.5">
              {creative.headline}
            </div>
          </div>
        </div>
        {!lockedForMatch && onInspectSlot && (
          <button
            type="button"
            tabIndex={-1}
            onClick={handleOpenInfo}
            className="px-2 py-1 bg-[#1c1630] hover:bg-[#2a2247] border border-[#4a3f6b] text-[10px] font-semibold text-[#faf5e8] cursor-pointer whitespace-nowrap shrink-0"
          >
            Info
          </button>
        )}
      </aside>
    );
  }

  if (variant === 'side') {
    return (
      <aside
        role="complementary"
        aria-label={`Sponsored board-side placement (${
          lockedForMatch ? 'locked during match' : 'paused'
        })`}
        aria-disabled={lockedForMatch}
        data-ad-slot={placement}
        data-ad-format="horizontal-board-side"
        data-ad-locked={lockedForMatch ? 'true' : 'false'}
        className={`select-none bg-[#110e1c]/90 border border-[#32294a] px-2.5 py-2 shadow-[0_4px_0_#07050c] ${
          lockedForMatch
            ? 'pointer-events-none opacity-85'
            : 'pointer-events-auto opacity-95 hover:border-[#4b3f70] transition-colors'
        } ${className}`}
      >
        <div className="flex items-center justify-between gap-1.5 text-[10px] font-mono-tabular text-[#8c8068] pb-1 mb-1.5 border-b border-[#241d38]">
          <span className="inline-flex items-center gap-1 min-w-0 truncate">
            {lockedForMatch && <LockGlyphSvg />}
            <span>Ad</span>
            <span aria-hidden="true">·</span>
            <span>{lockedForMatch ? 'Safe' : 'Sponsor'}</span>
          </span>
          {!lockedForMatch && onInspectSlot && (
            <button
              type="button"
              tabIndex={-1}
              onClick={handleOpenInfo}
              className="text-[10px] text-[#a69474] hover:text-[#f5b83d] underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              Info
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 min-w-0">
          <AdEmblemSvg kind={creative.emblem} accentHex={creative.accentHex} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-display font-bold text-[#ece2cc] truncate leading-tight">
              {creative.headline}
            </div>
            <div className="text-[10px] text-[#9e9278] truncate leading-tight mt-0.5">
              {creative.brand}
            </div>
          </div>
        </div>
      </aside>
    );
  }

  if (variant === 'ingame') {
    return (
      <aside
        role="complementary"
        aria-label={`Sponsored corner (${lockedForMatch ? 'locked during match' : 'paused'})`}
        aria-disabled={lockedForMatch}
        data-ad-slot={placement}
        data-ad-format="corner-banner"
        data-ad-locked={lockedForMatch ? 'true' : 'false'}
        className={`select-none bg-[#110e1c]/90 border border-[#2b2440] px-2.5 py-2 shadow-[0_3px_0_#07050c] ${
          lockedForMatch
            ? 'pointer-events-none opacity-80'
            : 'pointer-events-auto opacity-95 hover:border-[#4b3f70] transition-colors'
        } ${className}`}
      >
        <div className="flex items-center justify-between gap-2 text-[10px] font-mono-tabular text-[#8c8068] mb-1">
          <span className="inline-flex items-center gap-1 min-w-0 truncate">
            {lockedForMatch && <LockGlyphSvg />}
            <span>Ad</span>
            <span aria-hidden="true">·</span>
            <span>{lockedForMatch ? 'Match-safe' : 'Sponsor corner'}</span>
          </span>
          {!lockedForMatch && onInspectSlot && (
            <button
              type="button"
              tabIndex={-1}
              onClick={handleOpenInfo}
              className="text-[10px] text-[#a69474] hover:text-[#f5b83d] underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              Info
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 min-w-0">
          <AdEmblemSvg kind={creative.emblem} accentHex={creative.accentHex} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-display font-bold text-[#dfd3b8] truncate leading-tight">
              {creative.headline}
            </div>
            <div className="text-[10px] text-[#8c8068] truncate leading-tight mt-0.5">
              {creative.brand}
            </div>
          </div>
        </div>
      </aside>
    );
  }

  if (variant === 'modal') {
    return (
      <div
        role="complementary"
        aria-label="Online lobby sponsor corner"
        data-ad-slot={placement}
        data-ad-format="lobby-footer-corner"
        data-ad-locked="false"
        className={`bg-[#141022] border border-[#342c4d] px-3 py-2 flex items-center justify-between gap-2.5 ${className}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <AdEmblemSvg kind={creative.emblem} accentHex={creative.accentHex} size="sm" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-mono-tabular text-[#8c8068]">
              <span>Ad</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{creative.brand}</span>
            </div>
            <div className="text-xs font-display font-bold text-[#faf5e8] truncate">
              {creative.headline}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleNextCreative}
            aria-label="Next lobby sponsor"
            className="px-2 py-1 text-[11px] text-[#a69474] hover:text-[#faf5e8] bg-[#1c1630] border border-[#342c4d] cursor-pointer whitespace-nowrap shrink-0"
          >
            Next
          </button>
          {onInspectSlot && (
            <button
              type="button"
              onClick={handleOpenInfo}
              className="px-2.5 py-1 text-[11px] font-semibold text-[#faf5e8] hover:text-[#f5b83d] bg-[#211a38] border border-[#4a3f6b] cursor-pointer whitespace-nowrap shrink-0"
            >
              Details
            </button>
          )}
        </div>
      </div>
    );
  }

  // Main Lobby (Title Screen) Corner Card
  return (
    <aside
      role="complementary"
      aria-label="Lobby sponsor corner"
      data-ad-slot={placement}
      data-ad-format="corner-card"
      data-ad-locked="false"
      className={`bg-[#141121]/95 border-2 border-[#342c4d] hover:border-[#4e4175] p-3 shadow-[0_6px_0_#07050c] transition-colors ${className}`}
    >
      <div className="flex items-center justify-between gap-2 text-[10px] font-mono-tabular text-[#9e9278] pb-1.5 mb-2 border-b border-[#27203a]">
        <span>Ad · Lobby corner</span>
        <button
          type="button"
          onClick={handleNextCreative}
          className="text-[#a69474] hover:text-[#faf5e8] cursor-pointer whitespace-nowrap shrink-0"
        >
          Next
        </button>
      </div>

      <div className="flex items-start gap-2.5">
        <AdEmblemSvg kind={creative.emblem} accentHex={creative.accentHex} size="md" />
        <div className="min-w-0 flex-1">
          <div className="text-[11px] text-[#a69474] truncate">{creative.brand}</div>
          <div className="font-display font-bold text-sm text-[#faf5e8] leading-snug truncate">
            {creative.headline}
          </div>
          <p className="text-[11px] text-[#bfb399] leading-snug mt-1 line-clamp-2">
            {creative.summary}
          </p>
        </div>
      </div>

      <div className="mt-2.5 pt-2 border-t border-[#27203a] flex items-center justify-between gap-2">
        <span className="text-[10px] font-mono-tabular text-[#8c8068] truncate">
          Locked during live matches
        </span>
        {onInspectSlot && (
          <button
            type="button"
            onClick={handleOpenInfo}
            className="px-2.5 py-1 bg-[#1e1833] hover:bg-[#2a2247] border border-[#4a3f6b] text-[11px] font-semibold text-[#faf5e8] cursor-pointer whitespace-nowrap shrink-0"
          >
            {creative.ctaLabel}
          </button>
        )}
      </div>
    </aside>
  );
};

interface SponsorInfoModalProps {
  creative: AdSlotCreative;
  onClose: () => void;
}

export const SponsorInfoModal: React.FC<SponsorInfoModalProps> = ({ creative, onClose }) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sponsor-info-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[420px] bg-[#151124] border-2 border-[#4a3f6b] p-5 shadow-[0_12px_0_#07050c] space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <AdEmblemSvg kind={creative.emblem} accentHex={creative.accentHex} size="md" />
            <div className="min-w-0">
              <div className="text-[11px] font-mono-tabular text-[#a69474] truncate">
                Sponsored · {creative.brand}
              </div>
              <h2
                id="sponsor-info-title"
                className="font-display font-extrabold text-lg text-[#faf5e8] truncate"
              >
                {creative.headline}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sponsor details"
            className="px-2.5 py-1 bg-[#231d38] hover:bg-[#322952] border border-[#5a4c82] text-xs font-semibold text-[#faf5e8] cursor-pointer whitespace-nowrap shrink-0"
          >
            Close
          </button>
        </div>

        <p className="text-xs text-[#dfd3b8] leading-relaxed">{creative.summary}</p>

        <div className="p-3 bg-[#100d1b] border border-[#2d2544] space-y-1">
          <div className="text-[11px] font-semibold text-[#f5b83d]">
            Match-Safe Corner Placement
          </div>
          <p className="text-[11px] text-[#a69474] leading-relaxed">
            Corner ad slots stay strictly outside the chessboard and automatically freeze and
            lock interaction while a match is underway, preventing accidental clicks, focus loss,
            or visual distraction during play.
          </p>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-[#d99b26] hover:bg-[#f5b83d] text-[#09070f] font-display font-extrabold text-xs uppercase tracking-wider border-2 border-[#fff3c4] cursor-pointer whitespace-nowrap shrink-0"
          >
            Back to Sanctum
          </button>
        </div>
      </div>
    </div>
  );
};
