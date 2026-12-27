/**
 * Native Mobile & PWA App Capabilities for Aetheria Gambit:
 * - Screen Wake Lock API (keeps device screen awake during live chess matches)
 * - Haptic Vibration feedback (moves, captures, checks, Arcane Powers, victories)
 * - Web Share API (native Android/iOS Share Sheet with clean clipboard fallback)
 * - App Badging API (notifies backgrounded players when it's their turn online)
 * - Deep-Link & Home Screen App Shortcut URL parsing (?room=, ?action=, web+aetheria://)
 * - Fullscreen toggle helper
 */

import { normalizeRoomCode } from './ranking';

export type HapticPattern =
  | 'select'
  | 'move'
  | 'capture'
  | 'check'
  | 'power'
  | 'promotion'
  | 'victory'
  | 'defeat';

const HAPTIC_PATTERNS: Record<HapticPattern, number | number[]> = {
  select: 8,
  move: 12,
  capture: [18, 22, 34],
  check: [30, 35, 30],
  power: [16, 20, 42],
  promotion: [14, 18, 28],
  victory: [24, 32, 24, 32, 65],
  defeat: [45, 40, 65],
};

export function triggerHaptic(pattern: HapticPattern, muted = false): void {
  if (muted || typeof navigator === 'undefined') return;
  if (typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(HAPTIC_PATTERNS[pattern]);
  } catch {
    // Ignore restricted/unsupported vibration contexts
  }
}

interface WakeLockSentinelLike {
  readonly released: boolean;
  release: () => Promise<void>;
}

let activeWakeLock: WakeLockSentinelLike | null = null;
let wakeLockDesired = false;
let wakeLockListenerBound = false;

async function acquireWakeLock(): Promise<void> {
  if (!wakeLockDesired || typeof navigator === 'undefined' || typeof document === 'undefined') {
    return;
  }
  if (document.visibilityState !== 'visible') return;
  const wakeLockApi = navigator.wakeLock;
  if (!wakeLockApi || typeof wakeLockApi.request !== 'function') return;
  if (activeWakeLock && !activeWakeLock.released) return;
  try {
    activeWakeLock = await wakeLockApi.request('screen');
  } catch {
    // Non-fatal: permission or battery-saver may decline wake lock
  }
}

export function setMatchScreenWakeLock(active: boolean): void {
  wakeLockDesired = active;
  if (typeof document !== 'undefined' && !wakeLockListenerBound) {
    wakeLockListenerBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && wakeLockDesired) {
        void acquireWakeLock();
      }
    });
  }
  if (active) {
    void acquireWakeLock();
  } else if (activeWakeLock && !activeWakeLock.released) {
    const sentinel = activeWakeLock;
    activeWakeLock = null;
    void sentinel.release().catch(() => {});
  }
}

export function setTurnAppBadge(count: number): void {
  if (typeof navigator === 'undefined') return;
  try {
    if (count > 0 && typeof navigator.setAppBadge === 'function') {
      void navigator.setAppBadge(count).catch(() => {});
    } else if (count <= 0 && typeof navigator.clearAppBadge === 'function') {
      void navigator.clearAppBadge().catch(() => {});
    }
  } catch {
    // Unsupported browser
  }
}

export interface SharePayload {
  title: string;
  text: string;
  url?: string;
}

export async function shareNativeContent(
  payload: SharePayload
): Promise<'shared' | 'copied' | 'cancelled'> {
  if (typeof navigator === 'undefined') return 'cancelled';

  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(payload);
      return 'shared';
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'AbortError') return 'cancelled';
    }
  }

  const fallbackText = payload.url ? `${payload.text} ${payload.url}` : payload.text;
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(fallbackText);
      return 'copied';
    } catch {
      // Clipboard blocked
    }
  }
  return 'cancelled';
}

export function buildRoomInviteUrl(roomCode: string): string {
  if (typeof window === 'undefined') return '';
  const clean = normalizeRoomCode(roomCode);
  return `${window.location.origin}/?room=${encodeURIComponent(clean)}`;
}

export interface AppLaunchParams {
  action: 'online' | 'leaderboard' | 'share' | 'open-file' | null;
  roomCode: string | null;
  sharedText: string | null;
}

function extractRoomCodeFromText(input: string): string | null {
  const fromProtocol = input.match(/web\+aetheria:\/\/([A-Za-z0-9]{6})/i);
  if (fromProtocol) {
    const code = normalizeRoomCode(fromProtocol[1]);
    if (code.length === 6) return code;
  }
  const fromQuery = input.match(/[?&]room=([A-Za-z0-9]{6})/i);
  if (fromQuery) {
    const code = normalizeRoomCode(fromQuery[1]);
    if (code.length === 6) return code;
  }
  const fromLabeled = input.match(/room(?:\s+code)?[:#\s]+([A-Za-z0-9]{6})\b/i);
  if (fromLabeled) {
    const code = normalizeRoomCode(fromLabeled[1]);
    if (code.length === 6) return code;
  }
  const trimmed = normalizeRoomCode(input.trim());
  if (trimmed.length === 6) return trimmed;
  return null;
}

export function parseAndClearAppLaunchParams(): AppLaunchParams {
  if (typeof window === 'undefined') {
    return { action: null, roomCode: null, sharedText: null };
  }
  const params = new URLSearchParams(window.location.search);
  const rawAction = params.get('action');
  const rawRoom = params.get('room');
  const rawTitle = params.get('title');
  const rawText = params.get('text');
  const rawUrl = params.get('url');

  let action: AppLaunchParams['action'] = null;
  if (
    rawAction === 'online' ||
    rawAction === 'leaderboard' ||
    rawAction === 'share' ||
    rawAction === 'open-file'
  ) {
    action = rawAction;
  }

  let roomCode: string | null = null;
  if (rawRoom) {
    const stripped = rawRoom.replace(/^web\+aetheria:\/\//i, '').replace(/\/+$/g, '');
    const normalized = normalizeRoomCode(stripped);
    if (normalized.length === 6) {
      roomCode = normalized;
      action = 'online';
    }
  }

  const combinedShare = [rawUrl, rawText, rawTitle].filter(Boolean).join(' ').trim();
  if (!roomCode && combinedShare) {
    const extracted = extractRoomCodeFromText(combinedShare);
    if (extracted) {
      roomCode = extracted;
      action = 'online';
    }
  }

  if (rawAction || rawRoom || rawTitle || rawText || rawUrl) {
    params.delete('action');
    params.delete('room');
    params.delete('title');
    params.delete('text');
    params.delete('url');
    const remaining = params.toString();
    const cleanUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`;
    try {
      window.history.replaceState({}, '', cleanUrl);
    } catch {
      // Ignore restricted history
    }
  }

  return {
    action,
    roomCode,
    sharedText: combinedShare || null,
  };
}

interface LaunchParamsLike {
  files?: Array<{
    name?: string;
    getFile?: () => Promise<File>;
  }>;
}

interface LaunchQueueLike {
  setConsumer: (consumer: (launchParams: LaunchParamsLike) => void) => void;
}

export function registerPgnFileLaunchConsumer(
  onFileLoaded: (fileName: string, content: string) => void
): void {
  if (typeof window === 'undefined') return;
  const win = window as Window & { launchQueue?: LaunchQueueLike };
  if (!win.launchQueue || typeof win.launchQueue.setConsumer !== 'function') return;

  win.launchQueue.setConsumer((launchParams) => {
    const firstHandle = launchParams.files?.[0];
    if (!firstHandle || typeof firstHandle.getFile !== 'function') return;
    void firstHandle
      .getFile()
      .then(async (file) => {
        const text = await file.text();
        onFileLoaded(file.name || 'match.pgn', text);
      })
      .catch(() => {});
  });
}

interface SyncCapableRegistration extends ServiceWorkerRegistration {
  sync?: {
    register: (tag: string) => Promise<void>;
  };
  periodicSync?: {
    register: (tag: string, options: { minInterval: number }) => Promise<void>;
  };
}

export function registerAppServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  // In dev mode, clear any previously registered service worker and cache so new features show immediately
  if (import.meta.env.DEV) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
    if ('caches' in window) {
      void caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => k.startsWith('aetheria-gambit-'))
              .map((k) => caches.delete(k))
          )
        )
        .catch(() => {});
    }
    return;
  }

  const hadController = Boolean(navigator.serviceWorker.controller);
  let hasReloadedForUpdate = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || hasReloadedForUpdate) return;
    hasReloadedForUpdate = true;
    window.location.reload();
  });

  const register = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((reg) => {
        void reg.update().catch(() => {});
        return navigator.serviceWorker.ready;
      })
      .then(async (readyReg) => {
        const capableReg = readyReg as SyncCapableRegistration;
        if (capableReg.sync && typeof capableReg.sync.register === 'function') {
          void capableReg.sync.register('aetheria-sync-profile').catch(() => {});
        }
        if (
          capableReg.periodicSync &&
          typeof capableReg.periodicSync.register === 'function' &&
          navigator.permissions?.query
        ) {
          try {
            const status = await navigator.permissions.query({
              name: 'periodic-background-sync' as PermissionName,
            });
            if (status.state === 'granted') {
              await capableReg.periodicSync.register('aetheria-refresh-app', {
                minInterval: 24 * 60 * 60 * 1000,
              });
            }
          } catch {
            // Periodic background sync permission not supported or not granted
          }
        }
      })
      .catch(() => {
        // Ignore registration errors in restricted preview contexts
      });
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}

export function canToggleFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(document.fullscreenEnabled);
}

export async function toggleAppFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return false;
    }
    if (document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
      return true;
    }
  } catch {
    // Ignore if rejected by browser gesture policy
  }
  return Boolean(document.fullscreenElement);
}
