import React from 'react';
import { useMediaQuery } from '../hooks/useMediaQuery';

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
  | 'ingame_mobile_top'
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

interface AdCornerSlotProps {
  placement: AdPlacement;
  /** True while a match is actively underway: freezes slot and disables pointer/focus interaction. */
  lockedForMatch: boolean;
  variant?: 'lobby' | 'lobby_bar' | 'ingame' | 'pc_box' | 'side' | 'banner' | 'modal';
  onInspectSlot?: (creative: AdSlotCreative) => void;
  className?: string;
}

const MONDIAD_BANNER_SCRIPT_SRC = 'https://ss.hokmnd.com/banner.js';
const MONDIAD_BANNER_ZONE_ID = 'ea78dd1f-489f-4532-9d78-85f549ec62ac';
const MONDIAD_LOBBY_MOBILE_ZONE_ID = '98a14a19-8a7a-4f8a-98ca-54e520476aec';
const MONDIAD_LOBBY_DESKTOP_ZONE_ID = 'e1e96f3a-c462-45df-82f7-3aeef72aaaf9';
const MONDIAD_ONLINE_ARENA_MOBILE_ZONE_ID = '232f6eb0-4a9b-4c7e-addc-cb69e0a5e1bf';
const MONDIAD_ONLINE_ARENA_DESKTOP_ZONE_ID = '0d65ab68-fd75-4346-b3fb-af68720caa60';

interface MondiadBannerSlotProps {
  zoneId: string;
  slotName: AdPlacement;
  formatLabel: string;
  numericZoneId?: string;
  minHeightClass?: string;
  maxWidthClass?: string;
  className?: string;
}

const MondiadBannerSlot: React.FC<MondiadBannerSlotProps> = ({
  zoneId,
  slotName,
  formatLabel,
  numericZoneId,
  minHeightClass = 'min-h-[100px]',
  maxWidthClass = 'max-w-[300px]',
  className = '',
}) => {
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = '';

    const zoneEl = document.createElement('div');
    zoneEl.setAttribute('data-mndbanid', zoneId);
    container.appendChild(zoneEl);

    // Wait briefly so the single <head> banner.js can claim the div on initial page load;
    // on SPA screen transitions, trigger one clean loader pass only if still untouched/empty.
    const checkTimer = window.setTimeout(() => {
      if (!container.isConnected) return;
      const pendingZone = container.querySelector(`div[data-mndbanid="${zoneId}"]`);
      const hasExistingContent =
        container.querySelector('iframe, img, ins') !== null ||
        (pendingZone !== null && pendingZone.childNodes.length > 0);
      const alreadyInjected = container.querySelector('script[data-mnd-slot-loader="true"]') !== null;

      if (pendingZone && !hasExistingContent && !alreadyInjected) {
        const script = document.createElement('script');
        script.async = true;
        script.src = MONDIAD_BANNER_SCRIPT_SRC;
        script.setAttribute('data-mnd-slot-loader', 'true');
        container.appendChild(script);
      }
    }, 250);

    return () => {
      window.clearTimeout(checkTimer);
      container.innerHTML = '';
    };
  }, [zoneId]);

  return (
    <aside
      aria-label="Advertisement"
      data-ad-slot={slotName}
      data-ad-format={formatLabel}
      data-ad-zone-id={numericZoneId}
      data-ad-zone-uuid={zoneId}
      className={`relative shrink-0 w-full ${minHeightClass} h-auto flex items-center justify-center bg-[#110e1c]/75 border-2 border-dashed border-[#342c4d]/80 pointer-events-auto overflow-visible ${className}`}
    >
      <div
        ref={containerRef}
        className={`w-full ${maxWidthClass} ${minHeightClass} h-auto flex items-center justify-center`}
      />
    </aside>
  );
};

export const AdCornerSlot: React.FC<AdCornerSlotProps> = ({
  placement,
  lockedForMatch,
  variant = 'ingame',
  className = '',
}) => {
  const isDesktopBanner = useMediaQuery('(min-width: 800px)');

  if (
    placement === 'ingame_mobile_top' ||
    placement === 'ingame_mobile_bottom' ||
    placement === 'ingame_pc_top_left'
  ) {
    return (
      <MondiadBannerSlot
        key={`${placement}-${MONDIAD_BANNER_ZONE_ID}`}
        zoneId={MONDIAD_BANNER_ZONE_ID}
        slotName={placement}
        formatLabel="mondiad-banner-300x100"
        numericZoneId="88694"
        minHeightClass="min-h-[100px]"
        maxWidthClass="max-w-[300px]"
        className={className}
      />
    );
  }

  if (placement === 'lobby_bottom_left') {
    if (lockedForMatch) return null;
    const zoneId = isDesktopBanner ? MONDIAD_LOBBY_DESKTOP_ZONE_ID : MONDIAD_LOBBY_MOBILE_ZONE_ID;
    return (
      <MondiadBannerSlot
        key={zoneId}
        zoneId={zoneId}
        slotName="lobby_bottom_left"
        formatLabel={isDesktopBanner ? 'mondiad-banner-728x90' : 'mondiad-banner-300x100'}
        minHeightClass={isDesktopBanner ? 'min-h-[90px]' : 'min-h-[100px]'}
        maxWidthClass={isDesktopBanner ? 'max-w-[728px]' : 'max-w-[300px]'}
        className={`my-3 ${className}`}
      />
    );
  }

  if (placement === 'online_lobby_corner') {
    if (lockedForMatch) return null;
    const zoneId = isDesktopBanner
      ? MONDIAD_ONLINE_ARENA_DESKTOP_ZONE_ID
      : MONDIAD_ONLINE_ARENA_MOBILE_ZONE_ID;
    return (
      <MondiadBannerSlot
        key={zoneId}
        zoneId={zoneId}
        slotName="online_lobby_corner"
        formatLabel={isDesktopBanner ? 'mondiad-banner-728x90' : 'mondiad-banner-300x100'}
        minHeightClass={isDesktopBanner ? 'min-h-[90px]' : 'min-h-[100px]'}
        maxWidthClass={isDesktopBanner ? 'max-w-[728px]' : 'max-w-[300px]'}
        className={`mt-2 ${className}`}
      />
    );
  }

  if (variant === 'lobby_bar') {
    return (
      <aside
        aria-label="Empty lobby ad slot"
        data-ad-slot={placement}
        data-ad-format="lobby-horizontal-rectangle"
        data-ad-empty="true"
        data-ad-locked="false"
        className={`h-[58px] bg-[#141121]/75 border-2 border-dashed border-[#342c4d]/80 pointer-events-none select-none ${className}`}
      />
    );
  }

  if (variant === 'pc_box') {
    return (
      <aside
        aria-label="Empty PC ad slot"
        aria-disabled={lockedForMatch}
        data-ad-slot={placement}
        data-ad-format="pc-rectangle"
        data-ad-empty="true"
        data-ad-locked={lockedForMatch ? 'true' : 'false'}
        className={`h-[76px] bg-[#141121]/75 border-2 border-dashed border-[#342c4d]/80 pointer-events-none select-none ${className}`}
      />
    );
  }

  if (variant === 'banner') {
    return (
      <aside
        aria-label="Empty banner ad slot"
        aria-disabled={lockedForMatch}
        data-ad-slot={placement}
        data-ad-format="horizontal-rectangle"
        data-ad-empty="true"
        data-ad-locked={lockedForMatch ? 'true' : 'false'}
        className={`h-[50px] bg-[#110e1c]/75 border-2 border-dashed border-[#342c4d]/80 pointer-events-none select-none ${className}`}
      />
    );
  }

  if (variant === 'side') {
    return (
      <aside
        aria-label="Empty board-side ad slot"
        aria-disabled={lockedForMatch}
        data-ad-slot={placement}
        data-ad-format="vertical-board-side"
        data-ad-empty="true"
        data-ad-locked={lockedForMatch ? 'true' : 'false'}
        className={`bg-[#110e1c]/75 border-2 border-dashed border-[#342c4d]/80 pointer-events-none select-none ${className}`}
      />
    );
  }

  if (variant === 'ingame') {
    return (
      <aside
        aria-label="Empty corner ad slot"
        aria-disabled={lockedForMatch}
        data-ad-slot={placement}
        data-ad-format="corner-banner"
        data-ad-empty="true"
        data-ad-locked={lockedForMatch ? 'true' : 'false'}
        className={`h-[64px] bg-[#110e1c]/75 border border-dashed border-[#2b2440]/80 pointer-events-none select-none ${className}`}
      />
    );
  }

  if (variant === 'modal') {
    return (
      <div
        aria-label="Empty online lobby ad slot"
        data-ad-slot={placement}
        data-ad-format="lobby-footer-corner"
        data-ad-empty="true"
        data-ad-locked="false"
        className={`h-[50px] bg-[#141022]/80 border border-dashed border-[#342c4d]/80 pointer-events-none select-none ${className}`}
      />
    );
  }

  return (
    <aside
      aria-label="Empty lobby corner ad slot"
      data-ad-slot={placement}
      data-ad-format="corner-card"
      data-ad-empty="true"
      data-ad-locked="false"
      className={`h-[120px] bg-[#141121]/75 border-2 border-dashed border-[#342c4d]/80 pointer-events-none select-none ${className}`}
    />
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
          <div className="min-w-0">
            <div className="text-[11px] font-mono-tabular text-[#a69474] truncate">
              {creative.brand}
            </div>
            <h2
              id="sponsor-info-title"
              className="font-display font-extrabold text-lg text-[#faf5e8] truncate"
            >
              {creative.headline}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="px-2.5 py-1 bg-[#231d38] hover:bg-[#322952] border border-[#5a4c82] text-xs font-semibold text-[#faf5e8] cursor-pointer whitespace-nowrap shrink-0"
          >
            Close
          </button>
        </div>
        <p className="text-xs text-[#dfd3b8] leading-relaxed">{creative.summary}</p>
      </div>
    </div>
  );
};
