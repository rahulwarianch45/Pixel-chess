import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTurnClockTransition,
  computeLiveClockSnapshot,
  createInitialClocks,
  formatChessClock,
  getPresetsByCategory,
  getTimeControlPreset,
  TIME_CONTROL_CATEGORIES,
} from './timeControls';
import { selectRandomMatchCandidates } from './ranking';

test('All 4 chess speed categories (Bullet, Blitz, Rapid, Daily) expose 3 standard presets each', () => {
  assert.deepEqual(
    TIME_CONTROL_CATEGORIES.map((c) => c.id),
    ['bullet', 'blitz', 'rapid', 'daily']
  );

  assert.equal(getPresetsByCategory('bullet').length, 3);
  assert.equal(getPresetsByCategory('blitz').length, 3);
  assert.equal(getPresetsByCategory('rapid').length, 3);
  assert.equal(getPresetsByCategory('daily').length, 3);

  const bullet = getTimeControlPreset('bullet_1_0');
  assert.equal(bullet.initialMs, 60_000);
  assert.equal(bullet.incrementMs, 0);

  const blitz = getTimeControlPreset('blitz_3_2');
  assert.equal(blitz.initialMs, 180_000);
  assert.equal(blitz.incrementMs, 2_000);

  const rapid = getTimeControlPreset('rapid_10_0');
  assert.equal(rapid.initialMs, 600_000);

  const daily = getTimeControlPreset('daily_3d');
  assert.equal(daily.clockMode, 'per_move');
  assert.equal(daily.initialMs, 3 * 24 * 60 * 60 * 1000);
});

test('Bullet/Blitz/Rapid clocks deduct elapsed time, add increment, and trigger flag fall at 0', () => {
  const blitz = getTimeControlPreset('blitz_3_2');
  const start = createInitialClocks('blitz_3_2');
  assert.deepEqual(start, { w: 180_000, b: 180_000 });

  // White spends 10s -> 170s + 2s increment = 172s
  const t1 = applyTurnClockTransition({
    clocks: start,
    mover: 'w',
    elapsedMs: 10_000,
    preset: blitz,
  });
  assert.equal(t1.flagged, false);
  assert.equal(t1.nextClocks.w, 172_000);
  assert.equal(t1.nextClocks.b, 180_000);

  // Black runs out of time -> flagged = true, no increment added
  const t2 = applyTurnClockTransition({
    clocks: t1.nextClocks,
    mover: 'b',
    elapsedMs: 185_000,
    preset: blitz,
  });
  assert.equal(t2.flagged, true);
  assert.equal(t2.nextClocks.b, 0);
});

test('Daily chess resets per-move allowance after a move and formats days/hours/tenths accurately', () => {
  const daily1d = getTimeControlPreset('daily_1d');
  const start = createInitialClocks('daily_1d');

  // White thinks for 8 hours, then moves -> clock resets to full 24h for White's next turn
  const afterMove = applyTurnClockTransition({
    clocks: start,
    mover: 'w',
    elapsedMs: 8 * 60 * 60 * 1000,
    preset: daily1d,
  });
  assert.equal(afterMove.flagged, false);
  assert.equal(afterMove.nextClocks.w, daily1d.initialMs);

  // Clock formatting across Daily, Rapid, and Urgent <20s tenths
  const daily3d = getTimeControlPreset('daily_3d');
  assert.equal(formatChessClock(2 * 24 * 3600_000 + 5 * 3600_000, daily3d), '2d 05h');
  assert.equal(formatChessClock(14 * 3600_000 + 8 * 60_000, daily1d), '14h 08m');
  // Boundary between 1h 00m and 59:59 never displays 60:00
  assert.equal(formatChessClock(3_600_000, daily1d), '1h 00m');
  assert.equal(formatChessClock(3_599_500, daily1d), '1h 00m');
  assert.equal(formatChessClock(3_599_000, daily1d), '59:59');

  const bullet = getTimeControlPreset('bullet_1_0');
  assert.equal(formatChessClock(60_000, bullet), '01:00');
  assert.equal(formatChessClock(14_850, bullet), '0:14.8');
  // 1-99ms remains visibly alive as 0:00.1; 0:00.0 only displays when flagged
  assert.equal(formatChessClock(50, bullet), '0:00.1');
  assert.equal(formatChessClock(0, bullet), '0:00.0');
  assert.equal(formatChessClock(0, getTimeControlPreset('untimed')), '∞');
});

test('computeLiveClockSnapshot only deducts active turn and clamps at 0 without mutating opponent clock', () => {
  const snap = computeLiveClockSnapshot({ w: 60_000, b: 60_000 }, 'w', 12_345);
  assert.equal(snap.remainingMs, 47_655);
  assert.deepEqual(snap.clocks, { w: 47_655, b: 60_000 });

  const flagged = computeLiveClockSnapshot({ w: 500, b: 60_000 }, 'w', 1_200);
  assert.equal(flagged.remainingMs, 0);
  assert.deepEqual(flagged.clocks, { w: 0, b: 60_000 });
});

test('Random online matchmaking pairs players strictly within the same Bullet/Blitz/Rapid/Daily category', () => {
  const pool = [
    { roomCode: 'BUL001', whiteUid: 'u1', blackUid: '', whiteElo: 1210, isRanked: true, status: 'waiting', lobbyState: 'public_waiting', timeCategory: 'bullet', createdAtMs: 100 },
    { roomCode: 'BLZ001', whiteUid: 'u2', blackUid: '', whiteElo: 1200, isRanked: true, status: 'waiting', lobbyState: 'public_waiting', timeCategory: 'blitz', createdAtMs: 100 },
    { roomCode: 'RPD001', whiteUid: 'u3', blackUid: '', whiteElo: 1205, isRanked: true, status: 'waiting', lobbyState: 'public_waiting', timeCategory: 'rapid', createdAtMs: 100 },
    { roomCode: 'DAY001', whiteUid: 'u4', blackUid: '', whiteElo: 1195, isRanked: true, status: 'waiting', lobbyState: 'public_waiting', timeCategory: 'daily', createdAtMs: 100 },
  ];

  assert.deepEqual(selectRandomMatchCandidates(pool, 'me', 1200, true, 'bullet').map((c) => c.roomCode), ['BUL001']);
  assert.deepEqual(selectRandomMatchCandidates(pool, 'me', 1200, true, 'blitz').map((c) => c.roomCode), ['BLZ001']);
  assert.deepEqual(selectRandomMatchCandidates(pool, 'me', 1200, true, 'rapid').map((c) => c.roomCode), ['RPD001']);
  assert.deepEqual(selectRandomMatchCandidates(pool, 'me', 1200, true, 'daily').map((c) => c.roomCode), ['DAY001']);
});
