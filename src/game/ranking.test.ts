import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEloUpdate,
  generateRoomCode,
  getNextRankTier,
  getRankTier,
  INITIAL_ELO,
  isValidRoomCodeFormat,
  LIVE_MATCHMAKING_FRESHNESS_MS,
  normalizeRoomCode,
  sanitizeDisplayName,
  selectRandomMatchCandidates,
  shouldClaimCandidateInQueue,
  spreadContentionCandidates,
} from './ranking';
import { replayOnlineMatchState, type OnlineMatchActionRecord } from './onlineReplay';
import { PieceType } from './chessEngine';

test('Rank tier mapping covers all 8 fantasy tiers and progression math', () => {
  assert.equal(getRankTier(INITIAL_ELO).name, 'Bronze Squire');
  assert.equal(getRankTier(850).name, 'Bronze Squire');
  assert.equal(getRankTier(1050).name, 'Iron Vanguard');
  assert.equal(getRankTier(1200).name, 'Silver Tactician');
  assert.equal(getRankTier(1350).name, 'Gold Knight');
  assert.equal(getRankTier(1550).name, 'Platinum Arcanist');
  assert.equal(getRankTier(1750).name, 'Diamond Warlord');
  assert.equal(getRankTier(1950).name, 'Obsidian Master');
  assert.equal(getRankTier(2250).name, 'Aether Grandmaster');

  const next = getNextRankTier(1225);
  assert.equal(next.nextTier?.name, 'Gold Knight');
  assert.equal(next.pointsNeeded, 75);
  assert.equal(next.progressPct, 50);

  const gmNext = getNextRankTier(2300);
  assert.equal(gmNext.nextTier, null);
  assert.equal(gmNext.progressPct, 100);
});

test('FIDE-style ELO update awards larger gains for upsets and stays within rule safety bounds', () => {
  const equalWin = calculateEloUpdate({
    playerElo: 1200,
    opponentElo: 1200,
    result: 'win',
    gamesPlayed: 5,
  });
  assert.equal(equalWin.delta, 16);
  assert.equal(equalWin.newElo, 1216);

  const upsetWin = calculateEloUpdate({
    playerElo: 1200,
    opponentElo: 1600,
    result: 'win',
    gamesPlayed: 5,
  });
  assert.ok(upsetWin.delta > equalWin.delta, 'Beating a stronger opponent should grant more ELO');
  assert.ok(upsetWin.delta <= 64, 'ELO gain stays within Firestore security rule bound');

  const upsetLoss = calculateEloUpdate({
    playerElo: 1600,
    opponentElo: 1200,
    result: 'loss',
    gamesPlayed: 5,
  });
  assert.ok(upsetLoss.delta < -20);
  assert.ok(upsetLoss.delta >= -64);

  const drawEqual = calculateEloUpdate({
    playerElo: 1400,
    opponentElo: 1400,
    result: 'draw',
    gamesPlayed: 40,
  });
  assert.equal(drawEqual.delta, 0);
  assert.equal(drawEqual.kFactor, 24);
});

test('Room code generation, normalization, and display name sanitizer adhere to blueprint constraints', () => {
  for (let i = 0; i < 20; i++) {
    const code = generateRoomCode();
    assert.equal(code.length, 6);
    assert.ok(isValidRoomCodeFormat(code));
  }
  assert.equal(normalizeRoomCode('ab-9k 2z!!extra'), 'AB9K2Z');
  assert.equal(sanitizeDisplayName('   '), 'Arcane Tactician');
  assert.equal(sanitizeDisplayName('A'.repeat(80)).length, 48);
});

test('Online action replay deterministically reconstructs board moves and Arcane Power casts', () => {
  const backRank: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  const actions: OnlineMatchActionRecord[] = [
    {
      seq: 1,
      actorUid: 'uWhite',
      whiteUid: 'uWhite',
      blackUid: 'uBlack',
      color: 'w',
      kind: 'power',
      fromRow: 6,
      fromCol: 4,
      toRow: -1,
      toCol: -1,
      promotion: '',
      powerId: 'aegis_ward',
      san: '✦Aegis e2',
    },
    {
      seq: 2,
      actorUid: 'uWhite',
      whiteUid: 'uWhite',
      blackUid: 'uBlack',
      color: 'w',
      kind: 'move',
      fromRow: 6,
      fromCol: 4,
      toRow: 4,
      toCol: 4,
      promotion: '',
      powerId: '',
      san: 'e4',
    },
    {
      seq: 3,
      actorUid: 'uBlack',
      whiteUid: 'uWhite',
      blackUid: 'uBlack',
      color: 'b',
      kind: 'move',
      fromRow: 1,
      fromCol: 4,
      toRow: 3,
      toCol: 4,
      promotion: '',
      powerId: '',
      san: 'e5',
    },
  ];

  const afterWhiteMove = replayOnlineMatchState(
    { backRank, startingMana: 3 },
    actions.slice(0, 2)
  );
  assert.equal(afterWhiteMove.turn, 'b');
  assert.ok(
    (afterWhiteMove.board[4][4]?.shieldTurns ?? 0) >= 1,
    'Aegis shield persists through White move into Black turn'
  );

  const replayed = replayOnlineMatchState({ backRank, startingMana: 3 }, actions);
  assert.equal(replayed.turn, 'w');
  assert.equal(replayed.board[4][4]?.type, 'p');
  assert.equal(replayed.board[4][4]?.color, 'w');
  assert.equal(
    replayed.board[4][4]?.shieldTurns ?? 0,
    0,
    'Aegis shield expires cleanly after 1 enemy turn'
  );
  assert.equal(replayed.board[3][4]?.type, 'p');
  assert.equal(replayed.board[3][4]?.color, 'b');
  assert.equal(replayed.history.length, 2);
  assert.equal(replayed.mana.w, 2);
  assert.deepEqual(replayed.usedPowers.w, ['aegis_ward']);
  assert.deepEqual(replayed.usedPowers.b, []);

  // Replaying a duplicate second Aegis Ward by White must be ignored (no mana spent, no shield applied)
  const withDuplicate = replayOnlineMatchState({ backRank, startingMana: 3 }, [
    ...actions,
    {
      seq: 4,
      actorUid: 'uWhite',
      whiteUid: 'uWhite',
      blackUid: 'uBlack',
      color: 'w',
      kind: 'power',
      fromRow: 6,
      fromCol: 3,
      toRow: -1,
      toCol: -1,
      promotion: '',
      powerId: 'aegis_ward',
      san: '✦Aegis d2',
    },
  ]);
  assert.equal(withDuplicate.board[6][3]?.shieldTurns ?? 0, 0, 'Duplicate Aegis Ward should not apply shield');
  assert.equal(withDuplicate.mana.w, 2, 'Duplicate Aegis Ward should not consume mana');
  assert.deepEqual(withDuplicate.usedPowers.w, ['aegis_ward']);
});

test('selectRandomMatchCandidates filters incompatible rooms and sorts by closest ELO then FIFO', () => {
  const candidates = [
    // Self-hosted room (must be excluded)
    { roomCode: 'SELF01', whiteUid: 'me', blackUid: '', whiteElo: 1300, isRanked: true, status: 'waiting', lobbyState: 'public_waiting', createdAtMs: 100 },
    // Non-waiting room (must be excluded)
    { roomCode: 'ACTV01', whiteUid: 'p1', blackUid: 'p9', whiteElo: 1300, isRanked: true, status: 'active', lobbyState: 'active', createdAtMs: 110 },
    // Mismatched mode (must be excluded from ranked, included in casual)
    { roomCode: 'CASL01', whiteUid: 'p2', blackUid: '', whiteElo: 1300, isRanked: false, status: 'waiting', lobbyState: 'public_waiting', createdAtMs: 120 },
    // Far ELO
    { roomCode: 'FAR001', whiteUid: 'p3', blackUid: '', whiteElo: 1650, isRanked: true, status: 'waiting', lobbyState: 'public_waiting', createdAtMs: 50 },
    // Closest ELO tie (+50 newer vs -50 older)
    { roomCode: 'TIENEW', whiteUid: 'p4', blackUid: '', whiteElo: 1350, isRanked: true, status: 'waiting', lobbyState: 'public_waiting', createdAtMs: 300 },
    { roomCode: 'TIEOLD', whiteUid: 'p5', blackUid: '', whiteElo: 1250, isRanked: true, status: 'waiting', lobbyState: 'public_waiting', createdAtMs: 200 },
    // Exact ELO match
    { roomCode: 'EXACT1', whiteUid: 'p6', blackUid: '', whiteElo: 1300, isRanked: true, status: 'waiting', lobbyState: 'public_waiting', createdAtMs: 400 },
  ];

  const rankedSorted = selectRandomMatchCandidates(candidates, 'me', 1300, true);
  assert.deepEqual(
    rankedSorted.map((c) => c.roomCode),
    ['EXACT1', 'TIEOLD', 'TIENEW', 'FAR001']
  );

  const casualSorted = selectRandomMatchCandidates(candidates, 'me', 1300, false);
  assert.deepEqual(
    casualSorted.map((c) => c.roomCode),
    ['CASL01']
  );
});

test('Random matchmaking excludes stale ghost rooms and breaks simultaneous-queue ties deterministically', () => {
  const now = 1_000_000;
  const pool = [
    // Abandoned 5-minute-old ghost room (must be excluded when freshness filter is active)
    {
      roomCode: 'GHOST1',
      whiteUid: 'uGhost',
      blackUid: '',
      whiteElo: 1200,
      isRanked: true,
      status: 'waiting',
      lobbyState: 'public_waiting',
      timeCategory: 'rapid',
      createdAtMs: now - 300_000,
      updatedAtMs: now - 300_000,
    },
    // Old room with a fresh 10s heartbeat (must be INCLUDED — host is actively waiting)
    {
      roomCode: 'ALIVE1',
      whiteUid: 'uLive',
      blackUid: '',
      whiteElo: 1240,
      isRanked: true,
      status: 'waiting',
      lobbyState: 'public_waiting',
      timeCategory: 'rapid',
      createdAtMs: now - 200_000,
      updatedAtMs: now - 10_000,
    },
    // Live opponent in Casual mode
    {
      roomCode: 'CASUL1',
      whiteUid: 'uCasual',
      blackUid: '',
      whiteElo: 1200,
      isRanked: false,
      status: 'waiting',
      lobbyState: 'public_waiting',
      timeCategory: 'blitz',
      createdAtMs: now - 5_000,
      updatedAtMs: now - 5_000,
    },
  ];

  const liveRanked = selectRandomMatchCandidates(pool, 'me', 1200, true, 'rapid', {
    nowMs: now,
    maxAgeMs: LIVE_MATCHMAKING_FRESHNESS_MS,
  });
  assert.deepEqual(
    liveRanked.map((c) => c.roomCode),
    ['ALIVE1']
  );

  // Cross-mode live discovery prefers matching ranked mode first, then alternate mode, still excluding ghost rooms
  const allLive = selectRandomMatchCandidates(pool, 'me', 1200, true, undefined, {
    nowMs: now,
    maxAgeMs: LIVE_MATCHMAKING_FRESHNESS_MS,
    anyRankedMode: true,
  });
  assert.deepEqual(
    allLive.map((c) => c.roomCode),
    ['ALIVE1', 'CASUL1']
  );

  // Deterministic tie-breaker: higher UID claims immediately, lower UID waits 1s
  assert.equal(shouldClaimCandidateInQueue('uid_Z', 'uid_A', 0), true);
  assert.equal(shouldClaimCandidateInQueue('uid_A', 'uid_Z', 0), false);
  assert.equal(shouldClaimCandidateInQueue('uid_A', 'uid_Z', 1), true);
  assert.equal(shouldClaimCandidateInQueue('uid_A', 'uid_Z', 3), true);
  assert.equal(shouldClaimCandidateInQueue('uid_A', 'uid_A', 10), false);

  // Room older than LIVE_MATCHMAKING_FRESHNESS_MS (120s) is rejected even under calibrated server time,
  // while a room within 120s is preserved once local clock skew (+180s fast) is removed
  const skewedLocalNow = now + 180_000;
  const calibratedServerNow = skewedLocalNow - 180_000;
  const skewedRejected = selectRandomMatchCandidates(pool, 'me', 1200, true, 'rapid', {
    nowMs: skewedLocalNow,
    maxAgeMs: LIVE_MATCHMAKING_FRESHNESS_MS,
  });
  assert.equal(skewedRejected.length, 0);
  const calibratedFound = selectRandomMatchCandidates(pool, 'me', 1200, true, 'rapid', {
    nowMs: calibratedServerNow,
    maxAgeMs: LIVE_MATCHMAKING_FRESHNESS_MS,
  });
  assert.deepEqual(
    calibratedFound.map((c) => c.roomCode),
    ['ALIVE1']
  );
});

test('Online replay handles unsorted action arrival, same-turn Frostbind + Move, and checkmate outcome', () => {
  const backRank: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  // Deliberately unsorted seq order: Fool's Mate with a White Frostbind cast before f3
  const unsortedActions: OnlineMatchActionRecord[] = [
    {
      seq: 5,
      actorUid: 'uBlack',
      whiteUid: 'uWhite',
      blackUid: 'uBlack',
      color: 'b',
      kind: 'move',
      fromRow: 0,
      fromCol: 3,
      toRow: 4,
      toCol: 7,
      promotion: '',
      powerId: '',
      san: 'Qh4#',
    },
    {
      seq: 2,
      actorUid: 'uWhite',
      whiteUid: 'uWhite',
      blackUid: 'uBlack',
      color: 'w',
      kind: 'move',
      fromRow: 6,
      fromCol: 5,
      toRow: 5,
      toCol: 5,
      promotion: '',
      powerId: '',
      san: 'f3',
    },
    {
      seq: 4,
      actorUid: 'uWhite',
      whiteUid: 'uWhite',
      blackUid: 'uBlack',
      color: 'w',
      kind: 'move',
      fromRow: 6,
      fromCol: 6,
      toRow: 4,
      toCol: 6,
      promotion: '',
      powerId: '',
      san: 'g4',
    },
    {
      seq: 1,
      actorUid: 'uWhite',
      whiteUid: 'uWhite',
      blackUid: 'uBlack',
      color: 'w',
      kind: 'power',
      fromRow: 1,
      fromCol: 0,
      toRow: -1,
      toCol: -1,
      promotion: '',
      powerId: 'frost_bind',
      san: '❄a7',
    },
    {
      seq: 3,
      actorUid: 'uBlack',
      whiteUid: 'uWhite',
      blackUid: 'uBlack',
      color: 'b',
      kind: 'move',
      fromRow: 1,
      fromCol: 4,
      toRow: 3,
      toCol: 4,
      promotion: '',
      powerId: '',
      san: 'e5',
    },
  ];

  const replayed = replayOnlineMatchState({ backRank, startingMana: 3 }, unsortedActions);
  assert.equal(replayed.outcome, 'checkmate_b');
  assert.equal(replayed.inCheck, true);
  assert.deepEqual(replayed.usedPowers.w, ['frost_bind']);
  assert.equal(replayed.history.length, 4);
});

test('spreadContentionCandidates distributes concurrent seekers within top ELO band without promoting far-ELO rooms', () => {
  const sorted = [
    { roomCode: 'TOP001', whiteUid: 'u1', blackUid: '', whiteElo: 1400, isRanked: true, status: 'waiting', lobbyState: 'public_waiting' },
    { roomCode: 'TOP002', whiteUid: 'u2', blackUid: '', whiteElo: 1430, isRanked: true, status: 'waiting', lobbyState: 'public_waiting' },
    { roomCode: 'TOP003', whiteUid: 'u3', blackUid: '', whiteElo: 1350, isRanked: true, status: 'waiting', lobbyState: 'public_waiting' },
    { roomCode: 'FAR001', whiteUid: 'u4', blackUid: '', whiteElo: 1750, isRanked: true, status: 'waiting', lobbyState: 'public_waiting' },
    { roomCode: 'FAR002', whiteUid: 'u5', blackUid: '', whiteElo: 1900, isRanked: true, status: 'waiting', lobbyState: 'public_waiting' },
  ];

  // Deterministic RNG rotating top band
  const spread = spreadContentionCandidates(sorted, 1400, 75, () => 0);
  assert.equal(spread.length, 5);
  // Top 3 remain in the top 3 slots (reordered to spread contention)
  assert.deepEqual(new Set(spread.slice(0, 3).map((c) => c.roomCode)), new Set(['TOP001', 'TOP002', 'TOP003']));
  assert.notEqual(spread[0].roomCode, 'TOP001');
  // Far ELO rooms strictly remain at the tail in original order
  assert.deepEqual(
    spread.slice(3).map((c) => c.roomCode),
    ['FAR001', 'FAR002']
  );
});

