import { PieceColor } from './chessEngine';

export type TimeControlCategory = 'bullet' | 'blitz' | 'rapid' | 'daily' | 'untimed';

export type TimeControlId =
  | 'bullet_1_0'
  | 'bullet_1_1'
  | 'bullet_2_1'
  | 'blitz_3_0'
  | 'blitz_3_2'
  | 'blitz_5_0'
  | 'rapid_10_0'
  | 'rapid_10_5'
  | 'rapid_15_10'
  | 'daily_1d'
  | 'daily_3d'
  | 'daily_7d'
  | 'untimed';

export interface TimeControlPreset {
  id: TimeControlId;
  category: TimeControlCategory;
  categoryLabel: string;
  label: string;
  shortLabel: string;
  description: string;
  /** Total clock per player (ms), or per-move allowance (ms) for Daily */
  initialMs: number;
  /** Increment added when a player finishes their turn (ms) */
  incrementMs: number;
  /** 'total' for Bullet/Blitz/Rapid, 'per_move' for Daily, 'none' for Untimed */
  clockMode: 'total' | 'per_move' | 'none';
  /** Threshold (ms) below which low-time warning state activates */
  lowTimeThresholdMs: number;
  accentColor: string;
}

export interface TimeControlCategoryMeta {
  id: TimeControlCategory;
  label: string;
  tagline: string;
  defaultPresetId: TimeControlId;
  accentColor: string;
}

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export const MAX_CLOCK_MS = 7 * DAY; // 604_800_000 ms (7 Days)

export const TIME_CONTROL_CATEGORIES: TimeControlCategoryMeta[] = [
  {
    id: 'bullet',
    label: 'Bullet',
    tagline: '1–2 min lightning',
    defaultPresetId: 'bullet_1_0',
    accentColor: '#ff6b4a',
  },
  {
    id: 'blitz',
    label: 'Blitz',
    tagline: '3–5 min fast tactics',
    defaultPresetId: 'blitz_3_2',
    accentColor: '#f5b83d',
  },
  {
    id: 'rapid',
    label: 'Rapid',
    tagline: '10–15 min balanced',
    defaultPresetId: 'rapid_10_0',
    accentColor: '#3be8ff',
  },
  {
    id: 'daily',
    label: 'Daily',
    tagline: '1–7 days per move',
    defaultPresetId: 'daily_1d',
    accentColor: '#34d399',
  },
];

export const TIME_CONTROL_PRESETS: TimeControlPreset[] = [
  // BULLET
  {
    id: 'bullet_1_0',
    category: 'bullet',
    categoryLabel: 'Bullet',
    label: '1 min',
    shortLabel: '1+0',
    description: '1 minute sudden death per player',
    initialMs: 1 * MIN,
    incrementMs: 0,
    clockMode: 'total',
    lowTimeThresholdMs: 15_000,
    accentColor: '#ff6b4a',
  },
  {
    id: 'bullet_1_1',
    category: 'bullet',
    categoryLabel: 'Bullet',
    label: '1 | 1',
    shortLabel: '1+1',
    description: '1 minute + 1 second increment per move',
    initialMs: 1 * MIN,
    incrementMs: 1_000,
    clockMode: 'total',
    lowTimeThresholdMs: 15_000,
    accentColor: '#ff6b4a',
  },
  {
    id: 'bullet_2_1',
    category: 'bullet',
    categoryLabel: 'Bullet',
    label: '2 | 1',
    shortLabel: '2+1',
    description: '2 minutes + 1 second increment per move',
    initialMs: 2 * MIN,
    incrementMs: 1_000,
    clockMode: 'total',
    lowTimeThresholdMs: 20_000,
    accentColor: '#ff6b4a',
  },
  // BLITZ
  {
    id: 'blitz_3_0',
    category: 'blitz',
    categoryLabel: 'Blitz',
    label: '3 min',
    shortLabel: '3+0',
    description: '3 minutes sudden death per player',
    initialMs: 3 * MIN,
    incrementMs: 0,
    clockMode: 'total',
    lowTimeThresholdMs: 20_000,
    accentColor: '#f5b83d',
  },
  {
    id: 'blitz_3_2',
    category: 'blitz',
    categoryLabel: 'Blitz',
    label: '3 | 2',
    shortLabel: '3+2',
    description: '3 minutes + 2 second increment per move',
    initialMs: 3 * MIN,
    incrementMs: 2_000,
    clockMode: 'total',
    lowTimeThresholdMs: 20_000,
    accentColor: '#f5b83d',
  },
  {
    id: 'blitz_5_0',
    category: 'blitz',
    categoryLabel: 'Blitz',
    label: '5 min',
    shortLabel: '5+0',
    description: '5 minutes sudden death per player',
    initialMs: 5 * MIN,
    incrementMs: 0,
    clockMode: 'total',
    lowTimeThresholdMs: 25_000,
    accentColor: '#f5b83d',
  },
  // RAPID
  {
    id: 'rapid_10_0',
    category: 'rapid',
    categoryLabel: 'Rapid',
    label: '10 min',
    shortLabel: '10+0',
    description: '10 minutes per player',
    initialMs: 10 * MIN,
    incrementMs: 0,
    clockMode: 'total',
    lowTimeThresholdMs: 30_000,
    accentColor: '#3be8ff',
  },
  {
    id: 'rapid_10_5',
    category: 'rapid',
    categoryLabel: 'Rapid',
    label: '10 | 5',
    shortLabel: '10+5',
    description: '10 minutes + 5 second increment per move',
    initialMs: 10 * MIN,
    incrementMs: 5_000,
    clockMode: 'total',
    lowTimeThresholdMs: 30_000,
    accentColor: '#3be8ff',
  },
  {
    id: 'rapid_15_10',
    category: 'rapid',
    categoryLabel: 'Rapid',
    label: '15 | 10',
    shortLabel: '15+10',
    description: '15 minutes + 10 second increment per move',
    initialMs: 15 * MIN,
    incrementMs: 10_000,
    clockMode: 'total',
    lowTimeThresholdMs: 30_000,
    accentColor: '#3be8ff',
  },
  // DAILY (per-move correspondence timer)
  {
    id: 'daily_1d',
    category: 'daily',
    categoryLabel: 'Daily',
    label: '1 Day',
    shortLabel: '1d/mv',
    description: '24 hours per move — resets after every turn',
    initialMs: 1 * DAY,
    incrementMs: 0,
    clockMode: 'per_move',
    lowTimeThresholdMs: 2 * HOUR,
    accentColor: '#34d399',
  },
  {
    id: 'daily_3d',
    category: 'daily',
    categoryLabel: 'Daily',
    label: '3 Days',
    shortLabel: '3d/mv',
    description: '72 hours per move — resets after every turn',
    initialMs: 3 * DAY,
    incrementMs: 0,
    clockMode: 'per_move',
    lowTimeThresholdMs: 6 * HOUR,
    accentColor: '#34d399',
  },
  {
    id: 'daily_7d',
    category: 'daily',
    categoryLabel: 'Daily',
    label: '7 Days',
    shortLabel: '7d/mv',
    description: '7 days per move — resets after every turn',
    initialMs: 7 * DAY,
    incrementMs: 0,
    clockMode: 'per_move',
    lowTimeThresholdMs: 12 * HOUR,
    accentColor: '#34d399',
  },
  // UNTIMED (Optional relaxed play)
  {
    id: 'untimed',
    category: 'untimed',
    categoryLabel: 'Untimed',
    label: 'No Clock',
    shortLabel: '∞',
    description: 'Unlimited thinking time',
    initialMs: 0,
    incrementMs: 0,
    clockMode: 'none',
    lowTimeThresholdMs: 0,
    accentColor: '#a69474',
  },
];

export const DEFAULT_TIME_CONTROL_ID: TimeControlId = 'rapid_10_0';

export const VALID_TIME_CONTROL_IDS: TimeControlId[] = TIME_CONTROL_PRESETS.map((p) => p.id);

export function getTimeControlPreset(id: string | undefined | null): TimeControlPreset {
  if (!id) {
    return TIME_CONTROL_PRESETS.find((p) => p.id === DEFAULT_TIME_CONTROL_ID)!;
  }
  return (
    TIME_CONTROL_PRESETS.find((p) => p.id === id) ??
    TIME_CONTROL_PRESETS.find((p) => p.id === DEFAULT_TIME_CONTROL_ID)!
  );
}

export function getPresetsByCategory(category: TimeControlCategory): TimeControlPreset[] {
  return TIME_CONTROL_PRESETS.filter((p) => p.category === category);
}

export interface ClockState {
  w: number;
  b: number;
}

export function createInitialClocks(presetId: TimeControlId): ClockState {
  const preset = getTimeControlPreset(presetId);
  return {
    w: preset.initialMs,
    b: preset.initialMs,
  };
}

/**
 * Computes updated clocks after `mover` completes a turn-ending move/power after `elapsedMs`.
 * - Total mode (Bullet/Blitz/Rapid): subtracts elapsedMs from mover, adds incrementMs (if > 0 remaining).
 * - Per-move mode (Daily): verifies mover did not flag, then resets mover's clock to full `initialMs` for their next turn.
 * - None mode (Untimed): leaves clocks at 0.
 */
export function applyTurnClockTransition(params: {
  clocks: ClockState;
  mover: PieceColor;
  elapsedMs: number;
  preset: TimeControlPreset;
}): { nextClocks: ClockState; flagged: boolean } {
  const { clocks, mover, elapsedMs, preset } = params;
  if (preset.clockMode === 'none') {
    return { nextClocks: { w: 0, b: 0 }, flagged: false };
  }

  const clampedElapsed = Math.max(0, Math.round(elapsedMs));
  const remainingBeforeInc = Math.max(0, clocks[mover] - clampedElapsed);

  if (remainingBeforeInc <= 0) {
    return {
      nextClocks: {
        ...clocks,
        [mover]: 0,
      },
      flagged: true,
    };
  }

  if (preset.clockMode === 'per_move') {
    // Daily chess: completing your move resets your move allowance for the next turn
    return {
      nextClocks: {
        ...clocks,
        [mover]: preset.initialMs,
      },
      flagged: false,
    };
  }

  const nextRemaining = Math.min(MAX_CLOCK_MS, remainingBeforeInc + preset.incrementMs);
  return {
    nextClocks: {
      ...clocks,
      [mover]: nextRemaining,
    },
    flagged: false,
  };
}

/**
 * Computes the live displayed clocks and active player's remaining ms given a turn anchor.
 */
export function computeLiveClockSnapshot(
  baseClocks: ClockState,
  activeTurn: PieceColor,
  elapsedMs: number
): { clocks: ClockState; remainingMs: number } {
  const clampedElapsed = Math.max(0, Math.round(elapsedMs));
  const remainingMs = Math.max(0, baseClocks[activeTurn] - clampedElapsed);
  return {
    clocks: {
      w: activeTurn === 'w' ? remainingMs : baseClocks.w,
      b: activeTurn === 'b' ? remainingMs : baseClocks.b,
    },
    remainingMs,
  };
}

/**
 * Formats remaining milliseconds cleanly for Bullet, Blitz, Rapid, and Daily chess clocks.
 * - Untimed: '∞'
 * - >= 24h (Daily): '2d 14h'
 * - >= 1h (Daily): '18h 42m'
 * - < 20s (Urgent): '0:14.8' (tenths of a second; 1–99ms shows '0:00.1' so '0:00.0' is strictly flagged)
 * - Standard: '09:42'
 */
export function formatChessClock(ms: number, preset: TimeControlPreset): string {
  if (preset.clockMode === 'none') return '∞';
  const clamped = Math.max(0, ms);

  if (clamped >= DAY) {
    const days = Math.floor(clamped / DAY);
    const hours = Math.floor((clamped % DAY) / HOUR);
    return `${days}d ${String(hours).padStart(2, '0')}h`;
  }

  if (clamped >= HOUR) {
    const hours = Math.floor(clamped / HOUR);
    const mins = Math.floor((clamped % HOUR) / MIN);
    return `${hours}h ${String(mins).padStart(2, '0')}m`;
  }

  if (clamped < 20_000) {
    if (clamped > 0 && clamped < 100) {
      return '0:00.1';
    }
    const secs = Math.floor(clamped / 1000);
    const tenths = Math.floor((clamped % 1000) / 100);
    return `0:${String(secs).padStart(2, '0')}.${tenths}`;
  }

  const totalSec = Math.ceil(clamped / 1000);
  if (totalSec >= 3600) {
    return '1h 00m';
  }
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
