import React, { useEffect, useRef } from 'react';
import { useMediaQuery } from '../hooks/useMediaQuery';
import {
  countZoneNetworkRequests,
  createExecutableScript,
  getMondiadHeadScript,
  hasScriptFinishedResourceLoad,
  MONDIAD_BANNER_SCRIPT_ID,
  MONDIAD_BANNER_SCRIPT_SRC,
  mountMondiadMarkup,
} from '../utils/mondiadDom';

const DESKTOP_MEDIA_QUERY = '(min-width: 768px)';
const SPA_TRIGGER_DELAY_MS = 350;
const HEAD_WAIT_FALLBACK_MS = 3500;

export interface InMatchMondiadSlotProps {
  /** Mobile (< 768px) 300x100 zone UUID. */
  mobileZoneId: string;
  /** Desktop (>= 768px) 728x90 zone UUID. */
  desktopZoneId: string;
  mobileNumericZoneId?: string;
  desktopNumericZoneId?: string;
  mobileElementCode?: string;
  desktopElementCode?: string;
  mobileMinHeight?: number;
  desktopMinHeight?: number;
}

/**
 * Dedicated in-match Mondiad banner slot.
 * - Uses matchMedia('(min-width: 768px)') so viewports < 768px mount ONLY the 300x100
 *   mobile Element and viewports >= 768px mount ONLY the 728x90 desktop Element.
 * - Never hides inactive zones with CSS display:none.
 * - Separate unique DOM id/key for desktop vs mobile, both separate from menu and arena slots.
 * - Never gated by the Online Arena "Automatically locked during active matches" guard.
 * - Clears innerHTML before mounting and on cleanup; creates real DOM <script> elements
 *   for reliable SPA execution without duplicate loads.
 */
export const InMatchMondiadSlot: React.FC<InMatchMondiadSlotProps> = ({
  mobileZoneId,
  desktopZoneId,
  mobileNumericZoneId = '88694',
  desktopNumericZoneId,
  mobileElementCode,
  desktopElementCode,
  mobileMinHeight = 100,
  desktopMinHeight = 90,
}) => {
  const isDesktopViewport = useMediaQuery(DESKTOP_MEDIA_QUERY);

  const activeZoneId = isDesktopViewport ? desktopZoneId : mobileZoneId;
  const activeNumericZoneId = isDesktopViewport ? desktopNumericZoneId : mobileNumericZoneId;
  const activeElementCode = isDesktopViewport ? desktopElementCode : mobileElementCode;
  const activeMinHeight = isDesktopViewport ? desktopMinHeight : mobileMinHeight;
  const activeMode = isDesktopViewport ? 'desktop-728x90' : 'mobile-300x100';
  const activeFormat = isDesktopViewport
    ? 'mondiad-banner-728x90'
    : activeMinHeight >= 250
    ? 'mondiad-banner-300x250'
    : 'mondiad-banner-300x100';
  const activeDomId = isDesktopViewport
    ? `inmatch-mondiad-desktop-728x90-${desktopZoneId}`
    : `inmatch-mondiad-mobile-300x100-${mobileZoneId}`;
  const activeKey = activeDomId;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggeredForMountRef = useRef<{ key: string | null; attempted: boolean }>({
    key: null,
    attempted: false,
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    triggeredForMountRef.current = { key: activeKey, attempted: false };
    let cancelled = false;
    let triggerTimer: number | null = null;
    let waitFallbackTimer: number | null = null;
    let injectedScripts: HTMLScriptElement[] = [];
    const baselineRequests = countZoneNetworkRequests(activeZoneId);

    const parsed = mountMondiadMarkup(container, activeZoneId, activeElementCode);

    const isFilledOrConsumed = (): boolean => {
      const pending = container.querySelector(`div[data-mndbanid="${activeZoneId}"]`);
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
      if (cancelled || !container.isConnected) return;
      if (
        triggeredForMountRef.current.key === activeKey &&
        triggeredForMountRef.current.attempted
      ) {
        return;
      }

      if (isFilledOrConsumed()) {
        console.info(
          `[InMatchMondiad] Zone "${activeZoneId}" (${activeMode}) already processed by head banner.js.`
        );
        return;
      }
      if (countZoneNetworkRequests(activeZoneId) > baselineRequests) {
        triggeredForMountRef.current = { key: activeKey, attempted: true };
        console.info(
          `[InMatchMondiad] Zone "${activeZoneId}" (${activeMode}) already requested (no duplicate load).`
        );
        return;
      }

      triggeredForMountRef.current = { key: activeKey, attempted: true };

      const scriptSpecs =
        parsed.hasScript && parsed.scripts.length > 0
          ? parsed.scripts
          : [
              {
                attrs: [
                  { name: 'async', value: '' },
                  { name: 'src', value: MONDIAD_BANNER_SCRIPT_SRC },
                ],
                inlineCode: '',
              },
            ];

      for (const spec of scriptSpecs) {
        const script = createExecutableScript(spec, 'data-mnd-inmatch-loader', activeDomId);
        script.onload = () => {
          if (!cancelled) {
            console.info(
              `[InMatchMondiad] banner.js executed for in-match mode="${activeMode}" zone="${activeZoneId}".`
            );
          }
        };
        script.onerror = () => {
          if (!cancelled) {
            console.info(
              `[InMatchMondiad] banner.js failed or was blocked for in-match mode="${activeMode}" zone="${activeZoneId}".`
            );
          }
        };
        injectedScripts.push(script);
        container.appendChild(script);
      }
    };

    const scheduleTrigger = () => {
      if (
        cancelled ||
        triggerTimer !== null ||
        (triggeredForMountRef.current.key === activeKey && triggeredForMountRef.current.attempted)
      ) {
        return;
      }
      triggerTimer = window.setTimeout(() => {
        triggerTimer = null;
        runSingleTrigger();
      }, SPA_TRIGGER_DELAY_MS);
    };

    const headScript = getMondiadHeadScript();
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
        `[InMatchMondiad] Head #${MONDIAD_BANNER_SCRIPT_ID} failed or was blocked for zone "${activeZoneId}".`
      );
    };

    console.info(
      `[InMatchMondiad] Mounted domId="${activeDomId}" mode=${activeMode} zone="${activeZoneId}" (head script: ${
        headScript ? 'present' : 'missing'
      })`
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
      for (const s of injectedScripts) {
        s.onload = null;
        s.onerror = null;
      }
      injectedScripts = [];
      container.innerHTML = '';
    };
  }, [activeDomId, activeElementCode, activeKey, activeMode, activeZoneId]);

  const heightClass = isDesktopViewport
    ? 'min-h-[90px]'
    : activeMinHeight >= 250
    ? 'min-h-[250px]'
    : 'min-h-[100px]';
  const maxWidthClass = isDesktopViewport ? 'max-w-[728px]' : 'max-w-[300px]';

  return (
    <aside
      aria-label="In-match Advertisement"
      data-ad-slot="active_board_single"
      data-ad-format={activeFormat}
      data-ad-zone-id={activeNumericZoneId}
      data-ad-zone-uuid={activeZoneId}
      data-ad-mode={activeMode}
      data-ad-locked="false"
      className={`active-board-ad ${heightClass} bg-[#110e1c]/75 border-2 border-dashed border-[#342c4d]/80 pointer-events-auto`}
    >
      <div
        id={activeDomId}
        key={activeKey}
        ref={containerRef}
        className={`w-full ${maxWidthClass} ${heightClass} flex items-center justify-center overflow-hidden`}
      />
    </aside>
  );
};
