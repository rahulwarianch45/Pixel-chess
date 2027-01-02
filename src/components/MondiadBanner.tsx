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
const SPA_TRIGGER_DELAY_MS = 450;
const SCRIPT_WAIT_FALLBACK_MS = 3500;

export interface MondiadBannerProps {
  desktopZoneId: string;
  mobileZoneId: string;
  /** Optional raw Element HTML snippet for the desktop (>= 768px) slot. */
  desktopElementCode?: string;
  /** Optional raw Element HTML snippet for the mobile (< 768px) slot. */
  mobileElementCode?: string;
  /** Lock this slot to the 300x100 mobile zone even on desktop viewports. */
  forceMobileSize?: boolean;
  slotName?: string;
  mobileNumericZoneId?: string;
  desktopNumericZoneId?: string;
  className?: string;
}

/**
 * Reusable Mondiad banner slot.
 * - Uses matchMedia('(min-width: 768px)') so mobile (<768px) mounts ONLY the 300x100
 *   mobile Element and desktop (>=768px) mounts ONLY the 728x90 desktop Element.
 * - Never hides inactive zones with CSS display:none.
 * - Gives desktop and mobile slots separate unique DOM ids & React keys.
 * - Clears innerHTML before mounting and on cleanup for StrictMode & SPA safety.
 * - Creates real DOM <script> elements via document.createElement('script') when
 *   mounting Element code containing <script> tags or re-triggering banner.js on SPA navigation.
 */
export const MondiadBanner: React.FC<MondiadBannerProps> = ({
  desktopZoneId,
  mobileZoneId,
  desktopElementCode,
  mobileElementCode,
  forceMobileSize = false,
  slotName = 'banner',
  mobileNumericZoneId,
  desktopNumericZoneId,
  className = '',
}) => {
  const isDesktopViewport = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const useDesktopZone = !forceMobileSize && isDesktopViewport;

  const activeZoneId = useDesktopZone ? desktopZoneId : mobileZoneId;
  const activeElementCode = useDesktopZone ? desktopElementCode : mobileElementCode;
  const activeHeightPx = useDesktopZone ? 90 : 100;
  const activeNumericZoneId = useDesktopZone ? desktopNumericZoneId : mobileNumericZoneId;
  const activeMode = useDesktopZone ? 'desktop-728x90' : 'mobile-300x100';
  const activeFormatLabel = useDesktopZone ? 'mondiad-banner-728x90' : 'mondiad-banner-300x100';
  const activeDomId = `${slotName}-${activeMode}-${activeZoneId}`;
  const activeKey = activeDomId;

  const slotContainerRef = useRef<HTMLDivElement | null>(null);
  const triggeredForMountRef = useRef<{ key: string | null; attempted: boolean }>({
    key: null,
    attempted: false,
  });

  useEffect(() => {
    const container = slotContainerRef.current;
    if (!container) return;

    triggeredForMountRef.current = { key: activeKey, attempted: false };
    let cancelled = false;
    let triggerTimer: number | null = null;
    let scriptFallbackTimer: number | null = null;
    let injectedScripts: HTMLScriptElement[] = [];
    let headScriptRef: HTMLScriptElement | null = null;
    const baselineRequestCount = countZoneNetworkRequests(activeZoneId);

    const parsed = mountMondiadMarkup(container, activeZoneId, activeElementCode);

    const isZoneFilledOrConsumed = (): boolean => {
      const pendingZone = container.querySelector(`div[data-mndbanid="${activeZoneId}"]`);
      if (!pendingZone) return true;
      if (pendingZone.childNodes.length > 0) return true;
      return container.querySelector('iframe, img, ins') !== null;
    };

    const clearTriggerTimer = () => {
      if (triggerTimer !== null) {
        window.clearTimeout(triggerTimer);
        triggerTimer = null;
      }
    };

    const contentObserver = new MutationObserver(() => {
      if (isZoneFilledOrConsumed()) {
        clearTriggerTimer();
      }
    });
    contentObserver.observe(container, { childList: true, subtree: true });

    const runSingleTrigger = () => {
      if (cancelled || !container.isConnected) return;
      if (
        triggeredForMountRef.current.key === activeKey &&
        triggeredForMountRef.current.attempted
      ) {
        return;
      }

      if (isZoneFilledOrConsumed()) {
        console.info(
          `[MondiadBanner] Zone "${activeZoneId}" (${slotName}, ${activeMode}) already processed by banner.js.`
        );
        return;
      }

      if (countZoneNetworkRequests(activeZoneId) > baselineRequestCount) {
        triggeredForMountRef.current = { key: activeKey, attempted: true };
        console.info(
          `[MondiadBanner] Zone "${activeZoneId}" (${slotName}, ${activeMode}) already requested (no duplicate load).`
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
        const script = createExecutableScript(spec, 'data-mnd-slot-loader', activeDomId);
        script.onload = () => {
          if (cancelled) return;
          console.info(
            `[MondiadBanner] banner.js executed for slot="${slotName}" mode="${activeMode}" zoneId="${activeZoneId}".`
          );
        };
        script.onerror = () => {
          if (cancelled) return;
          console.info(
            `[MondiadBanner] banner.js failed or was blocked for slot="${slotName}" mode="${activeMode}" zoneId="${activeZoneId}".`
          );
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

    headScriptRef = getMondiadHeadScript();
    const onHeadLoad = () => {
      if (headScriptRef) headScriptRef.dataset.mndState = 'loaded';
      if (scriptFallbackTimer !== null) {
        window.clearTimeout(scriptFallbackTimer);
        scriptFallbackTimer = null;
      }
      scheduleTrigger();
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
      `[MondiadBanner] Mounted slot="${slotName}" domId="${activeDomId}" mode=${activeMode} zoneId="${activeZoneId}" (head script: ${
        headScriptRef ? 'present' : 'missing'
      })`
    );

    if (!headScriptRef || hasScriptFinishedResourceLoad(headScriptRef)) {
      scheduleTrigger();
    } else {
      headScriptRef.addEventListener('load', onHeadLoad, { once: true });
      headScriptRef.addEventListener('error', onHeadError, { once: true });
      scriptFallbackTimer = window.setTimeout(() => {
        scriptFallbackTimer = null;
        scheduleTrigger();
      }, SCRIPT_WAIT_FALLBACK_MS);
    }

    return () => {
      cancelled = true;
      contentObserver.disconnect();
      clearTriggerTimer();
      if (scriptFallbackTimer !== null) window.clearTimeout(scriptFallbackTimer);
      if (headScriptRef) {
        headScriptRef.removeEventListener('load', onHeadLoad);
        headScriptRef.removeEventListener('error', onHeadError);
      }
      for (const s of injectedScripts) {
        s.onload = null;
        s.onerror = null;
      }
      injectedScripts = [];
      container.innerHTML = '';
    };
  }, [activeDomId, activeElementCode, activeKey, activeMode, activeZoneId, slotName]);

  const sizeClasses =
    activeHeightPx === 90
      ? 'w-[728px] max-w-full min-h-[90px] mx-auto'
      : 'w-full max-w-[300px] min-h-[100px] mx-auto';

  return (
    <aside
      aria-label="Advertisement"
      data-ad-slot={slotName}
      data-ad-format={activeFormatLabel}
      data-ad-zone-id={activeNumericZoneId}
      data-ad-zone-uuid={activeZoneId}
      data-ad-mode={activeMode}
      className={`relative shrink-0 ${sizeClasses} flex items-center justify-center bg-[#110e1c]/75 border-2 border-dashed border-[#342c4d]/80 pointer-events-auto overflow-x-hidden overflow-y-visible ${className}`}
    >
      <div
        id={activeDomId}
        key={activeKey}
        ref={slotContainerRef}
        className={`w-full ${
          useDesktopZone ? 'max-w-[728px] min-h-[90px]' : 'max-w-[300px] min-h-[100px]'
        } flex items-center justify-center`}
      />
    </aside>
  );
};
