import React, { useEffect, useRef } from 'react';

const MONDIAD_BANNER_SCRIPT_ID = 'mondiad-banner-script';
const MONDIAD_BANNER_SCRIPT_SRC = 'https://ss.hokmnd.com/banner.js';
const INMATCH_CONTAINER_DOM_ID = 'inmatch-mondiad-banner-container';
const SPA_TRIGGER_DELAY_MS = 350;
const HEAD_WAIT_FALLBACK_MS = 3500;

export interface InMatchMondiadSlotProps {
  zoneId: string;
  numericZoneId?: string;
  minHeight?: number;
}

function getHeadScript(): HTMLScriptElement | null {
  return (
    (document.getElementById(MONDIAD_BANNER_SCRIPT_ID) as HTMLScriptElement | null) ??
    document.head.querySelector<HTMLScriptElement>(`script[src="${MONDIAD_BANNER_SCRIPT_SRC}"]`)
  );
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

function countZoneNetworkRequests(zoneId: string): number {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') {
    return 0;
  }
  const needle = `klmmnd.com/v1/${zoneId}`;
  const entries = performance.getEntriesByType('resource');
  let count = 0;
  for (let i = 0; i < entries.length; i += 1) {
    if (entries[i].name.includes(needle)) count += 1;
  }
  return count;
}

/**
 * Dedicated in-match Mondiad banner slot.
 * - Mounted once inside the permanent CSS Grid cell (.active-board-ad) so resizing
 *   between mobile and desktop never unmounts or loses the live creative.
 * - Uses its own unique DOM id separate from main menu and Online Arena slots.
 * - Never gated by the Online Arena "locked during active matches" guard.
 * - Safely triggers banner.js once on SPA match entry if the head script has already
 *   finished its initial scan and no request for this zone has fired yet.
 */
export const InMatchMondiadSlot: React.FC<InMatchMondiadSlotProps> = ({
  zoneId,
  numericZoneId = '88694',
  minHeight = 100,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggeredForMountRef = useRef<boolean>(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    triggeredForMountRef.current = false;
    let cancelled = false;
    let triggerTimer: number | null = null;
    let waitFallbackTimer: number | null = null;
    let injectedScript: HTMLScriptElement | null = null;
    const baselineRequests = countZoneNetworkRequests(zoneId);

    // Always clear previous innerHTML before injecting so React StrictMode never duplicates
    container.innerHTML = '';

    const zoneEl = document.createElement('div');
    zoneEl.setAttribute('data-mndbanid', zoneId);
    container.appendChild(zoneEl);

    const isFilledOrConsumed = (): boolean => {
      const pending = container.querySelector(`div[data-mndbanid="${zoneId}"]`);
      if (!pending) return true;
      if (pending.childNodes.length > 0) return true;
      return container.querySelector('iframe, img, ins') !== null;
    };

    const clearTriggerTimer = () => {
      if (triggerTimer !== null) {
        window.clearTimeout(triggerTimer);
        triggerTimer = null;
      }
    };

    const observer = new MutationObserver(() => {
      if (isFilledOrConsumed()) {
        clearTriggerTimer();
      }
    });
    observer.observe(container, { childList: true, subtree: true });

    const runSingleTrigger = () => {
      if (cancelled || !container.isConnected || triggeredForMountRef.current) return;
      if (isFilledOrConsumed()) {
        console.info(
          `[InMatchMondiad] Zone "${zoneId}" already processed by head banner.js.`
        );
        return;
      }
      if (countZoneNetworkRequests(zoneId) > baselineRequests) {
        triggeredForMountRef.current = true;
        console.info(
          `[InMatchMondiad] Zone "${zoneId}" already requested from Mondiad (no duplicate load).`
        );
        return;
      }

      triggeredForMountRef.current = true;
      const script = document.createElement('script');
      script.async = true;
      script.src = MONDIAD_BANNER_SCRIPT_SRC;
      script.setAttribute('data-mnd-inmatch-loader', zoneId);
      script.onload = () => {
        if (!cancelled) {
          console.info(`[InMatchMondiad] banner.js executed for in-match zone "${zoneId}".`);
        }
      };
      script.onerror = () => {
        if (!cancelled) {
          console.info(
            `[InMatchMondiad] banner.js failed or was blocked for in-match zone "${zoneId}".`
          );
        }
      };
      injectedScript = script;
      container.appendChild(script);
    };

    const scheduleTrigger = () => {
      if (cancelled || triggerTimer !== null || triggeredForMountRef.current) return;
      triggerTimer = window.setTimeout(() => {
        triggerTimer = null;
        runSingleTrigger();
      }, SPA_TRIGGER_DELAY_MS);
    };

    const headScript = getHeadScript();
    const onHeadLoad = () => {
      if (headScript) headScript.dataset.mndState = 'loaded';
      if (waitFallbackTimer !== null) {
        window.clearTimeout(waitFallbackTimer);
        waitFallbackTimer = null;
      }
      scheduleTrigger();
    };
    const onHeadError = () => {
      if (headScript) headScript.dataset.mndState = 'error';
      if (waitFallbackTimer !== null) {
        window.clearTimeout(waitFallbackTimer);
        waitFallbackTimer = null;
      }
      console.info(
        `[InMatchMondiad] Head #${MONDIAD_BANNER_SCRIPT_ID} failed or was blocked for zone "${zoneId}".`
      );
    };

    console.info(
      `[InMatchMondiad] Mounted zone "${zoneId}" (head script: ${headScript ? 'present' : 'missing'})`
    );

    if (!headScript || hasScriptFinishedResourceLoad(headScript)) {
      scheduleTrigger();
    } else {
      headScript.addEventListener('load', onHeadLoad, { once: true });
      headScript.addEventListener('error', onHeadError, { once: true });
      waitFallbackTimer = window.setTimeout(() => {
        waitFallbackTimer = null;
        scheduleTrigger();
      }, HEAD_WAIT_FALLBACK_MS);
    }

    return () => {
      cancelled = true;
      observer.disconnect();
      clearTriggerTimer();
      if (waitFallbackTimer !== null) window.clearTimeout(waitFallbackTimer);
      if (headScript) {
        headScript.removeEventListener('load', onHeadLoad);
        headScript.removeEventListener('error', onHeadError);
      }
      if (injectedScript && injectedScript.parentNode === container) {
        injectedScript.onload = null;
        injectedScript.onerror = null;
      }
      container.innerHTML = '';
    };
  }, [zoneId]);

  const heightClass = minHeight >= 250 ? 'min-h-[250px]' : 'min-h-[100px]';

  return (
    <aside
      aria-label="In-match Advertisement"
      data-ad-slot="active_board_single"
      data-ad-format={minHeight >= 250 ? 'mondiad-banner-300x250' : 'mondiad-banner-300x100'}
      data-ad-zone-id={numericZoneId}
      data-ad-zone-uuid={zoneId}
      data-ad-locked="false"
      className={`active-board-ad ${heightClass} bg-[#110e1c]/75 border-2 border-dashed border-[#342c4d]/80 pointer-events-auto`}
    >
      <div
        id={INMATCH_CONTAINER_DOM_ID}
        ref={containerRef}
        className={`w-full max-w-[300px] ${heightClass} flex items-center justify-center overflow-hidden`}
      />
    </aside>
  );
};
