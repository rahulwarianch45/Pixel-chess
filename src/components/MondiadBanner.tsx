import React, { useEffect, useRef } from 'react';

const MONDIAD_BANNER_SCRIPT_SRC = 'https://ss.hokmnd.com/banner.js';

export interface MondiadBannerProps {
  zoneId: string;
  minHeight: number;
  maxWidth?: number;
  slotName?: string;
  numericZoneId?: string;
  formatLabel?: string;
  className?: string;
}

/**
 * Reusable Mondiad banner slot.
 * Renders <div data-mndbanid={zoneId}></div> centered in normal flex flow and
 * safely re-triggers banner.js once if still empty after ~800ms on SPA mounts.
 */
export const MondiadBanner: React.FC<MondiadBannerProps> = ({
  zoneId,
  minHeight,
  maxWidth = minHeight === 90 ? 728 : 300,
  slotName,
  numericZoneId,
  formatLabel = minHeight === 90 ? 'mondiad-banner-728x90' : 'mondiad-banner-300x100',
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = '';

    const zoneEl = document.createElement('div');
    zoneEl.setAttribute('data-mndbanid', zoneId);
    container.appendChild(zoneEl);

    const headScript = document.head.querySelector<HTMLScriptElement>(
      `script[src="${MONDIAD_BANNER_SCRIPT_SRC}"]`
    );
    console.info(
      `[MondiadBanner] Mounted slot="${slotName ?? 'banner'}" zoneId="${zoneId}" (head script: ${
        headScript ? 'present' : 'missing'
      })`
    );

    const checkTimer = window.setTimeout(() => {
      if (!container.isConnected) return;
      const pendingZone = container.querySelector(`div[data-mndbanid="${zoneId}"]`);
      const hasExistingContent =
        container.querySelector('iframe, img, ins') !== null ||
        (pendingZone !== null && pendingZone.childNodes.length > 0);
      const alreadyInjected =
        container.querySelector('script[data-mnd-slot-loader="true"]') !== null;

      if (!pendingZone || hasExistingContent || alreadyInjected) {
        console.info(
          `[MondiadBanner] Zone "${zoneId}" already processed by banner.js (no fallback reload needed).`
        );
        return;
      }

      const script = document.createElement('script');
      script.async = true;
      script.src = MONDIAD_BANNER_SCRIPT_SRC;
      script.setAttribute('data-mnd-slot-loader', 'true');
      script.onload = () => {
        console.info(
          `[MondiadBanner] banner.js loaded cleanly for zoneId="${zoneId}".`
        );
      };
      script.onerror = () => {
        console.info(
          `[MondiadBanner] banner.js failed or was blocked for zoneId="${zoneId}".`
        );
      };
      container.appendChild(script);
    }, 800);

    return () => {
      window.clearTimeout(checkTimer);
      container.innerHTML = '';
    };
  }, [zoneId, slotName]);

  const minHeightClass = minHeight === 90 ? 'min-h-[90px]' : 'min-h-[100px]';
  const maxWidthClass = maxWidth >= 728 ? 'max-w-[728px]' : 'max-w-[300px]';

  return (
    <aside
      key={zoneId}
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
