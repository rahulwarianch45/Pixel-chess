import React from 'react';
import { MondiadBanner } from './MondiadBanner';

export type AdPlacement =
  | 'lobby_corner'
  | 'lobby_bottom_left'
  | 'lobby_mobile_banner'
  | 'online_lobby_corner'
  | 'ingame_board_left'
  | 'ingame_board_right'
  | 'ingame_pc_sidebar_left'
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

const MONDIAD_BOARD_MOBILE_ZONE_ID = 'ea78dd1f-489f-4532-9d78-85f549ec62ac';
const MONDIAD_LOBBY_MOBILE_ZONE_ID = '98a14a19-8a7a-4f8a-98ca-54e520476aec';
const MONDIAD_LOBBY_DESKTOP_728X90_ZONE_ID = '9ec24231-c72b-4dd3-ae45-3869fadc3bb9';
const MONDIAD_LOBBY_DESKTOP_728X90_ELEMENT_CODE = `<script async src="https://ss.hokmnd.com/banner.js"></script><div data-mndbanid="9ec24231-c72b-4dd3-ae45-3869fadc3bb9"></div>`;
export const MONDIAD_DESKTOP_728X90_ZONE_ID = '3251ba12-f57f-4d03-a91d-9a32032c9c08';
export const MONDIAD_DESKTOP_728X90_ELEMENT_CODE = `<script async src="https://ss.hokmnd.com/banner.js"></script><div data-mndbanid="3251ba12-f57f-4d03-a91d-9a32032c9c08"></div>`;
const MONDIAD_ONLINE_ARENA_MOBILE_ZONE_ID = '232f6eb0-4a9b-4c7e-addc-cb69e0a5e1bf';
const MONDIAD_ONLINE_ARENA_DESKTOP_ZONE_ID = 'dfcd7957-4a2e-48b1-9582-f2f4efd98d69';
const MONDIAD_ONLINE_ARENA_DESKTOP_ELEMENT_CODE = `<script async src="https://ss.hokmnd.com/banner.js"></script><div data-mndbanid="dfcd7957-4a2e-48b1-9582-f2f4efd98d69"></div>`;

export const AdCornerSlot: React.FC<AdCornerSlotProps> = ({
  placement,
  lockedForMatch,
  variant = 'ingame',
  className = '',
}) => {
  if (
    placement === 'ingame_pc_sidebar_left' ||
    placement === 'ingame_mobile_top' ||
    placement === 'ingame_mobile_bottom' ||
    placement === 'ingame_pc_top_left'
  ) {
    const isSidebar = placement === 'ingame_pc_sidebar_left';
    return (
      <aside
        aria-label="Advertisement"
        data-ad-slot={placement}
        data-ad-format="mondiad-banner-300x100-iframe"
        data-ad-zone-id="88694"
        data-ad-zone-uuid={MONDIAD_BOARD_MOBILE_ZONE_ID}
        className={`relative shrink-0 w-full min-h-[100px] max-h-[100px] flex items-center justify-center bg-[#110e1c]/75 border-2 border-dashed border-[#342c4d]/80 pointer-events-auto overflow-hidden ${
          isSidebar ? 'max-w-[300px] mx-auto mb-4' : ''
        } ${className}`}
      >
        <iframe
          src="/ads/board-300x100.html"
          title="Sponsored"
          loading="eager"
          width={300}
          height={100}
          scrolling="no"
          className="border-0 overflow-hidden block mx-auto w-[300px] h-[100px] shrink-0"
        />
      </aside>
    );
  }

  if (placement === 'lobby_bottom_left') {
    if (lockedForMatch) return null;
    return (
      <MondiadBanner
        desktopZoneId={MONDIAD_LOBBY_DESKTOP_728X90_ZONE_ID}
        mobileZoneId={MONDIAD_LOBBY_MOBILE_ZONE_ID}
        desktopElementCode={MONDIAD_LOBBY_DESKTOP_728X90_ELEMENT_CODE}
        slotName="lobby_bottom_left"
        className={`my-2 ${className}`}
      />
    );
  }

  if (placement === 'online_lobby_corner') {
    if (lockedForMatch) return null;
    return (
      <MondiadBanner
        desktopZoneId={MONDIAD_ONLINE_ARENA_DESKTOP_ZONE_ID}
        mobileZoneId={MONDIAD_ONLINE_ARENA_MOBILE_ZONE_ID}
        desktopElementCode={MONDIAD_ONLINE_ARENA_DESKTOP_ELEMENT_CODE}
        slotName="online_lobby_corner"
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
