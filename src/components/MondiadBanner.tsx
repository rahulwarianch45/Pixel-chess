import React, { useEffect, useRef, useState } from 'react';

const MONDIAD_BANNER_SCRIPT_ID = 'mondiad-banner-script';
const MONDIAD_BANNER_SCRIPT_SRC = 'https://ss.hokmnd.com/banner.js';
const DESKTOP_MIN_CONTAINER_WIDTH_PX = 728;
const RETRY_DELAY_MS = 1500;
const SCRIPT_WAIT_FALLBACK_MS = 4000;

export interface MondiadBannerProps {
  desktopZoneId: string;
  mobileZoneId: string;
  slotName?: string;
  mobileNumericZoneId?: string;
  desktopNumericZoneId?: string;
  className?: string;
}

function getHeadScript(): HTMLScriptElement | null {
  return (
    document.getElementById(MONDIAD_BANNER_SCRIPT_ID) as HTMLScriptElement | null
  ) ?? document.head.querySelector<HTMLScriptElement>(`script[src="${MONDIAD_BANNER_SCRIPT_SRC}"]`);
}

function hasScriptFinishedResourceLoad(script: HTMLScriptElement): boolean {
  if (script.dataset.mndState === 'loaded' || script.dataset.mndState === 'error') {
    return true;
  }
  if (typeof performance !== 'undefined' && typeof performance.getEntriesByName === 'function') {
    const entries = performance.getEntriesByName(script.src, 'resource');
    if (entries.length > 0) {
      const latest = entries[entries.length - 1] as PerformanceResourceTiming;
      if (latest.responseEnd > 0) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Reusable Mondiad banner slot.
 * - Measures actual container content width via ResizeObserver before mounting any zone div.
 * - Mounts the 728x90 desktop zone only when containerWidth >= 728px, else the 300x100 mobile zone.
 * - Waits for #mondiad-banner-script before starting a single guarded ~1500ms retry check.
 * - Safe under React StrictMode double-mount and SPA navigation.
 */
export const MondiadBanner: React.FC<MondiadBannerProps> = ({
  desktopZoneId,
  mobileZoneId,
  slotName = 'banner',
  mobileNumericZoneId,
  desktopNumericZoneId,
  className = '',
}) => {
  const outerRef = useRef<HTMLElement | null>(null);
  const slotContainerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number | null>(null);

  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;

    let rafId: number | null = null;
    const applyWidth = (rawWidth: number) => {
      const rounded = Math.floor(rawWidth);
      setContainerWidth((prev) => (prev === rounded ? prev : rounded));
    };

    const measureNow = () => {
      const style = window.getComputedStyle(el);
      const padX =
        (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const borderX =
        (parseFloat(style.borderLeftWidth) || 0) + (parseFloat(style.borderRightWidth) || 0);
      const contentWidth = Math.max(0, el.getBoundingClientRect().width - padX - borderX);
      applyWidth(contentWidth);
    };

    measureNow();

    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const measured = entry.contentRect.width;
        if (rafId !== null) window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(() => {
          rafId = null;
          applyWidth(measured);
        });
      });
      observer.observe(el);
      return () => {
        if (rafId !== null) window.cancelAnimationFrame(rafId);
        observer.disconnect();
      };
    }

    window.addEventListener('resize', measureNow);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', measureNow);
    };
  }, []);

  const isMeasured = containerWidth !== null;
  const useDesktopZone = isMeasured && containerWidth >= DESKTOP_MIN_CONTAINER_WIDTH_PX;
  const activeZoneId = isMeasured ? (useDesktopZone ? desktopZoneId : mobileZoneId) : null;
  const activeMinHeight = isMeasured ? (useDesktopZone ? 90 : 100) : 100;
  const activeNumericZoneId = useDesktopZone ? desktopNumericZoneId : mobileNumericZoneId;
  const activeFormatLabel = useDesktopZone ? 'mondiad-banner-728x90' : 'mondiad-banner-300x100';

  const latestWidthRef = useRef<number | null>(containerWidth);
  const latestIsDesktopRef = useRef<boolean>(useDesktopZone);
  latestWidthRef.current = containerWidth;
  latestIsDesktopRef.current = useDesktopZone;

  useEffect(() => {
    if (!activeZoneId) return;
    const container = slotContainerRef.current;
    if (!container) return;

    let cancelled = false;
    let retryTimer: number | null = null;
    let scriptFallbackTimer: number | null = null;
    let injectedScript: HTMLScriptElement | null = null;
    let didRetry = false;
    let headScriptRef: HTMLScriptElement | null = null;

    container.innerHTML = '';

    const zoneEl = document.createElement('div');
    zoneEl.setAttribute('data-mndbanid', activeZoneId);
    container.appendChild(zoneEl);

    const isZoneFilledOrConsumed = (): boolean => {
      const pendingZone = container.querySelector(`div[data-mndbanid="${activeZoneId}"]`);
      if (!pendingZone) return true;
      if (pendingZone.childNodes.length > 0) return true;
      return container.querySelector('iframe, img, ins') !== null;
    };

    const runRetryCheck = () => {
      if (cancelled || !container.isConnected || didRetry) return;
      if (isZoneFilledOrConsumed()) {
        console.info(
          `[MondiadBanner] Zone "${activeZoneId}" (${slotName}) already processed by banner.js.`
        );
        return;
      }

      didRetry = true;
      const script = document.createElement('script');
      script.async = true;
      script.src = MONDIAD_BANNER_SCRIPT_SRC;
      script.setAttribute('data-mnd-slot-loader', activeZoneId);
      script.onload = () => {
        if (cancelled) return;
        console.info(
          `[MondiadBanner] Reload check completed for slot="${slotName}" zoneId="${activeZoneId}".`
        );
      };
      script.onerror = () => {
        if (cancelled) return;
        console.info(
          `[MondiadBanner] banner.js failed or was blocked for slot="${slotName}" zoneId="${activeZoneId}".`
        );
      };
      injectedScript = script;
      container.appendChild(script);
    };

    const scheduleRetryCheck = () => {
      if (cancelled || retryTimer !== null) return;
      retryTimer = window.setTimeout(() => {
        retryTimer = null;
        runRetryCheck();
      }, RETRY_DELAY_MS);
    };

    headScriptRef = getHeadScript();
    const onHeadLoad = () => {
      if (headScriptRef) headScriptRef.dataset.mndState = 'loaded';
      if (scriptFallbackTimer !== null) {
        window.clearTimeout(scriptFallbackTimer);
        scriptFallbackTimer = null;
      }
      scheduleRetryCheck();
    };
    const onHeadError = () => {
      if (headScriptRef) headScriptRef.dataset.mndState = 'error';
      if (scriptFallbackTimer !== null) {
        window.clearTimeout(scriptFallbackTimer);
        scriptFallbackTimer = null;
      }
      console.info(
        `[MondiadBanner] #${MONDIAD_BANNER_SCRIPT_ID} failed or was blocked for slot="${slotName}" zoneId="${activeZoneId}".`
      );
    };

    console.info(
      `[MondiadBanner] Mounted slot="${slotName}" zoneId="${activeZoneId}" width=${latestWidthRef.current}px mode=${
        latestIsDesktopRef.current ? 'desktop-728x90' : 'mobile-300x100'
      } (head script: ${headScriptRef ? 'present' : 'missing'})`
    );

    if (!headScriptRef) {
      scheduleRetryCheck();
    } else if (hasScriptFinishedResourceLoad(headScriptRef)) {
      scheduleRetryCheck();
    } else {
      headScriptRef.addEventListener('load', onHeadLoad, { once: true });
      headScriptRef.addEventListener('error', onHeadError, { once: true });
      scriptFallbackTimer = window.setTimeout(() => {
        scriptFallbackTimer = null;
        scheduleRetryCheck();
      }, SCRIPT_WAIT_FALLBACK_MS);
    }

    return () => {
      cancelled = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (scriptFallbackTimer !== null) window.clearTimeout(scriptFallbackTimer);
      if (headScriptRef) {
        headScriptRef.removeEventListener('load', onHeadLoad);
        headScriptRef.removeEventListener('error', onHeadError);
      }
      if (injectedScript && injectedScript.parentNode === container) {
        injectedScript.onload = null;
        injectedScript.onerror = null;
      }
      container.innerHTML = '';
    };
  }, [activeZoneId, slotName]);

  const minHeightClass = activeMinHeight === 90 ? 'min-h-[90px]' : 'min-h-[100px]';
  const maxWidthClass = useDesktopZone ? 'max-w-[728px]' : 'max-w-[300px]';

  return (
    <aside
      ref={outerRef}
      aria-label="Advertisement"
      data-ad-slot={slotName}
      data-ad-format={activeFormatLabel}
      data-ad-zone-id={activeNumericZoneId}
      data-ad-zone-uuid={activeZoneId ?? undefined}
      data-ad-container-width={containerWidth ?? undefined}
      className={`relative shrink-0 w-full ${minHeightClass} h-auto flex items-center justify-center px-2 py-1 bg-[#110e1c]/75 border-2 border-dashed border-[#342c4d]/80 pointer-events-auto overflow-hidden ${className}`}
    >
      {activeZoneId !== null && (
        <div
          key={activeZoneId}
          ref={slotContainerRef}
          className={`w-full ${maxWidthClass} ${minHeightClass} h-auto flex items-center justify-center overflow-hidden`}
        />
      )}
    </aside>
  );
};
