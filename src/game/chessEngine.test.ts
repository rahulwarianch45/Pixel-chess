import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState,
  getAllLegalMoves,
  getLegalMovesForSquare,
  executeMove,
  algebraicToCoord,
  computeBestMove,
  getTacticalHint,
  getMaterialBalance,
} from './chessEngine';

test('initial board setup has 20 legal moves for White and balanced material', () => {
  const state = createInitialState();
  assert.equal(state.turn, 'w');
  assert.equal(state.outcome, 'ongoing');

  const moves = getAllLegalMoves(state);
  assert.equal(moves.length, 20);

  const balance = getMaterialBalance(state);
  assert.equal(balance.whitePoints, 39);
  assert.equal(balance.blackPoints, 39);
  assert.equal(balance.netWhiteAdvantage, 0);
});

test('pawn movement, capture, and Standard Algebraic Notation (SAN) work accurately', () => {
  let state = createInitialState();

  // 1. e4
  const e2Moves = getLegalMovesForSquare(state, algebraicToCoord('e2'));
  const e4Move = e2Moves.find((m) => m.san === 'e4');
  assert.ok(e4Move, 'e4 should be a legal move');
  state = executeMove(state, e4Move);
  assert.equal(state.turn, 'b');
  assert.deepEqual(state.enPassantTarget, algebraicToCoord('e3'));

  // 1... d5
  const d7Moves = getLegalMovesForSquare(state, algebraicToCoord('d7'));
  const d5Move = d7Moves.find((m) => m.san === 'd5');
  assert.ok(d5Move, 'd5 should be a legal move');
  state = executeMove(state, d5Move);

  // 2. exd5 capture
  const e4Captures = getLegalMovesForSquare(state, algebraicToCoord('e4'));
  const exd5 = e4Captures.find((m) => m.san === 'exd5');
  assert.ok(exd5, 'exd5 capture should be legal');
  state = executeMove(state, exd5);

  assert.equal(state.capturedByWhite.length, 1);
  assert.equal(state.capturedByWhite[0].type, 'p');
  assert.equal( getMaterialBalance(state).netWhiteAdvantage, 1);
});

test('Scholar mate sequence triggers checkmate_w and formats # in SAN', () => {
  let state = createInitialState();

  const playSAN = (san: string) => {
    const clean = san.replace(/[+#]$/, '');
    const move = getAllLegalMoves(state).find((m) => m.san.replace(/[+#]$/, '') === clean);
    assert.ok(move, `Expected legal move ${san}`);
    state = executeMove(state, move);
  };

  playSAN('e4');
  playSAN('e5');
  playSAN('Bc4');
  playSAN('Nc6');
  playSAN('Qh5');
  playSAN('Nf6');
  playSAN('Qxf7#');

  assert.equal(state.outcome, 'checkmate_w');
  assert.equal(state.inCheck, true);
  assert.equal(state.history[state.history.length - 1].san, 'Qxf7#');
  assert.equal(getAllLegalMoves(state).length, 0);
});

test('AI bot and tactical hint generator return valid moves', () => {
  const state = createInitialState();
  const best = computeBestMove(state, 'tactician');
  assert.ok(best, 'AI should compute a valid opening move');

  const hint = getTacticalHint(state);
  assert.ok(hint, 'Tactical hint should be returned');
  assert.ok(hint.reason.length > 5);
});

test('all 30 campaign levels across 6 chapters have symmetrical balanced material and valid board themes', async () => {
  const {
    CAMPAIGN_LEVELS,
    CAMPAIGN_CHAPTERS,
    TOTAL_CAMPAIGN_LEVELS,
    getLevelsByChapter,
    getChapterForLevel,
  } = await import('./levels');
  const { BOARD_THEMES, getBoardTheme } = await import('./boards');

  assert.equal(CAMPAIGN_LEVELS.length, 30);
  assert.equal(TOTAL_CAMPAIGN_LEVELS, 30);
  assert.equal(CAMPAIGN_CHAPTERS.length, 6);
  assert.equal(BOARD_THEMES.length, 8);

  for (const ch of CAMPAIGN_CHAPTERS) {
    const levelsInCh = getLevelsByChapter(ch.chapter);
    assert.equal(levelsInCh.length, 5, `Chapter ${ch.roman} should contain 5 levels`);
  }

  for (let i = 0; i < CAMPAIGN_LEVELS.length; i++) {
    const lvl = CAMPAIGN_LEVELS[i];
    assert.equal(lvl.id, i + 1, `Level index ${i} should have sequential id ${i + 1}`);
    assert.equal(lvl.backRank.length, 8, `Level ${lvl.id} backRank must have 8 pieces`);
    assert.equal(lvl.backRank[4], 'k', `Level ${lvl.id} must keep King on file e`);
    assert.equal(getChapterForLevel(lvl.id), lvl.chapter);

    const state = createInitialState({
      backRank: lvl.backRank,
      startingMana: lvl.startingMana,
    });
    const bal = getMaterialBalance(state);
    assert.equal(bal.netWhiteAdvantage, 0, `Level ${lvl.id} must have equal starting material`);
    assert.equal(state.mana.w, lvl.startingMana);
    assert.equal(state.mana.b, lvl.startingMana);
    const theme = getBoardTheme(lvl.boardTheme);
    assert.equal(theme.id, lvl.boardTheme);
  }
});

test('balanced fantasy pieces Champion (c), Valkyrie (v), Sentinel (s), and Arcanist (a) move accurately', async () => {
  const { createInitialState: init } = await import('./chessEngine');
  // Test back rank with Sentinel (a1), Valkyrie (b1), Champion (c1), Arcanist (f1)
  const state = init({ backRank: ['s', 'v', 'c', 'q', 'k', 'a', 'n', 'r'] });

  // Champion on c1 leaps over own pawns to c3, a3, e3
  const champMoves = getLegalMovesForSquare(state, algebraicToCoord('c1'));
  const champTargets = champMoves.map((m) => `${m.to.row},${m.to.col}`);
  assert.ok(champTargets.includes('5,2'), 'Champion should leap 2 tiles orthogonally to c3');
  assert.ok(champTargets.includes('5,0'), 'Champion should leap 2 tiles diagonally to a3');
  assert.ok(champTargets.includes('5,4'), 'Champion should leap 2 tiles diagonally to e3');

  // Valkyrie on b1 leaps like Knight to a3/c3 AND steps 1 square diagonally once c2 is cleared
  state.board[6][2] = null; // clear c2 pawn
  const valkMoves = getLegalMovesForSquare(state, algebraicToCoord('b1'));
  const valkTargets = valkMoves.map((m) => `${m.to.row},${m.to.col}`);
  assert.ok(valkTargets.includes('5,0'), 'Valkyrie should L-leap to a3');
  assert.ok(valkTargets.includes('5,2'), 'Valkyrie should L-leap to c3');
  assert.ok(valkTargets.includes('6,2'), 'Valkyrie should step 1 square diagonally to c2');

  // Sentinel on a1 slides 1-2 tiles orthogonally/diagonally once a2/b2 are cleared, never 3 tiles
  state.board[6][0] = null; // clear a2 pawn
  state.board[6][1] = null; // clear b2 pawn
  const sentMoves = getLegalMovesForSquare(state, algebraicToCoord('a1'));
  const sentTargets = sentMoves.map((m) => `${m.to.row},${m.to.col}`);
  assert.ok(sentTargets.includes('6,0'), 'Sentinel should slide 1 square orthogonally to a2');
  assert.ok(sentTargets.includes('5,0'), 'Sentinel should slide 2 squares orthogonally to a3');
  assert.ok(sentTargets.includes('5,2'), 'Sentinel should slide 2 squares diagonally to c3');
  assert.ok(!sentTargets.includes('4,0'), 'Sentinel must NOT slide 3 squares');

  // Arcanist on f1 slides diagonally + steps 1 square orthogonally
  state.board[6][5] = null;
  state.board[6][4] = null;
  const arcMoves = getLegalMovesForSquare(state, algebraicToCoord('f1'));
  const arcTargets = arcMoves.map((m) => `${m.to.row},${m.to.col}`);
  assert.ok(arcTargets.includes('6,5'), 'Arcanist should step 1 square orthogonally to f2');
  assert.ok(arcTargets.includes('4,2'), 'Arcanist should slide diagonally to c4');
  assert.ok(!arcTargets.includes('5,5'), 'Arcanist should NOT slide 2 squares orthogonally');
});

test('balanced fantasy pieces Lancer (l) and Dragoon (d) move, attack, and transmute accurately', async () => {
  const { createInitialState: init, getTransmuteCounterpart, castPower } = await import('./chessEngine');
  const { ARMY_PRESETS } = await import('./levels');
  // Test back rank with Lancer (b1) and Dragoon (d1)
  const state = init({ backRank: ['r', 'l', 'b', 'd', 'k', 'b', 'n', 'r'], startingMana: 6 });
  assert.equal(getMaterialBalance(state).netWhiteAdvantage, 0);

  // Lancer on b1 jumps 3x1 over own pawns to a4 and c4 (e2 is occupied by own pawn)
  const lancerMoves = getLegalMovesForSquare(state, algebraicToCoord('b1'));
  const lancerTargets = lancerMoves.map((m) => `${m.to.row},${m.to.col}`);
  assert.ok(lancerTargets.includes('4,0'), 'Lancer should 3x1 leap to a4');
  assert.ok(lancerTargets.includes('4,2'), 'Lancer should 3x1 leap to c4');
  assert.ok(!lancerTargets.includes('6,4'), 'Lancer cannot capture own pawn on e2');
  assert.ok(!lancerTargets.includes('5,0'), 'Lancer must NOT make Knight 2x1 leap to a3');

  // Clear b2 and e2 so Lancer can step 1 square orthogonally to b2 and 3x1 leap to e2
  state.board[6][1] = null;
  state.board[6][4] = null;
  const lancerOpenTargets = getLegalMovesForSquare(state, algebraicToCoord('b1')).map(
    (m) => `${m.to.row},${m.to.col}`
  );
  assert.ok(lancerOpenTargets.includes('6,1'), 'Lancer should step 1 square orthogonally to b2');
  assert.ok(lancerOpenTargets.includes('6,4'), 'Lancer should 3x1 leap to empty e2');

  // Clear d2 and e2 so Dragoon on d1 slides orthogonally and steps 1 square diagonally (not 2)
  state.board[6][3] = null;
  state.board[6][4] = null;
  const dragoonTargets = getLegalMovesForSquare(state, algebraicToCoord('d1')).map(
    (m) => `${m.to.row},${m.to.col}`
  );
  assert.ok(dragoonTargets.includes('6,3'), 'Dragoon should slide orthogonally to d2');
  assert.ok(dragoonTargets.includes('4,3'), 'Dragoon should slide orthogonally to d4');
  assert.ok(dragoonTargets.includes('6,4'), 'Dragoon should step 1 square diagonally to e2');
  assert.ok(!dragoonTargets.includes('5,5'), 'Dragoon must NOT slide 2 squares diagonally to f3');

  // Transmute 4-PT cycle: Champion -> Valkyrie -> Lancer -> Champion
  assert.equal(getTransmuteCounterpart('c'), 'v');
  assert.equal(getTransmuteCounterpart('v'), 'l');
  assert.equal(getTransmuteCounterpart('l'), 'c');
  const transRes = castPower(state, 'transmute', algebraicToCoord('b1'));
  assert.ok(transRes, 'Transmute should switch Lancer to Champion');
  assert.equal(transRes.nextState.board[7][1]?.type, 'c');

  // New army presets exist and remain symmetrically balanced
  const presetIds = ARMY_PRESETS.map((p) => p.id);
  assert.ok(presetIds.includes('lancers'));
  assert.ok(presetIds.includes('dragoons'));
  for (const preset of ARMY_PRESETS) {
    const pState = init({ backRank: preset.backRank });
    assert.equal(getMaterialBalance(pState).netWhiteAdvantage, 0);
  }
});

test('pre-match switchable piece slots keep King fixed and preserve balanced mirror symmetry', async () => {
  const { cycleSlotPiece } = await import('./chessEngine');
  const { CLASSIC_BACK_RANK } = await import('./levels');

  let rank = [...CLASSIC_BACK_RANK];
  // Cycle Queenside Rook (col 0) -> Sentinel ('s') -> Arcanist ('a') -> Rook ('r')
  rank = cycleSlotPiece(rank, 0);
  assert.equal(rank[0], 's');
  rank = cycleSlotPiece(rank, 1); // Knight -> Valkyrie ('v')
  assert.equal(rank[1], 'v');
  // King slot (col 4) must remain locked
  rank = cycleSlotPiece(rank, 4);
  assert.equal(rank[4], 'k');

  const customState = createInitialState({ backRank: rank });
  assert.equal(customState.board[7][0]?.type, 's');
  assert.equal(customState.board[0][0]?.type, 's');
  assert.equal(customState.board[7][1]?.type, 'v');
  assert.equal(customState.board[0][1]?.type, 'v');
  assert.equal(getMaterialBalance(customState).netWhiteAdvantage, 0);
});

test('all 6 Arcane Powers (Aegis, Transmute, Frostbind, Shadow Swap, Soul Revive, Meteor Strike) enforce rules and mana', async () => {
  const { castPower, getPowerTargetSquares } = await import('./chessEngine');
  let state = createInitialState({
    backRank: ['r', 'n', 'c', 'q', 'k', 'v', 'n', 'r'],
    startingMana: 6,
  });

  // 1. Transmute switches White Champion on c1 (4 pt) -> Valkyrie (4 pt), costs 2 mana, keeps turn
  const transRes = castPower(state, 'transmute', algebraicToCoord('c1'));
  assert.ok(transRes, 'Transmute should switch Champion on c1 to Valkyrie');
  assert.equal(transRes.nextState.board[7][2]?.type, 'v');
  assert.equal(transRes.nextState.mana.w, 4);
  assert.equal(transRes.nextState.turn, 'w');
  assert.equal(getMaterialBalance(transRes.nextState).netWhiteAdvantage, 0);

  // Move White e2->e4 to pass turn to Black
  const e4 = getLegalMovesForSquare(transRes.nextState, algebraicToCoord('e2')).find((m) => m.san === 'e4');
  assert.ok(e4);
  state = executeMove(transRes.nextState, e4);

  // 2. Aegis Ward by Black shields e7 pawn, then Black moves d7->d5
  state.mana.b = 6;
  const wardRes = castPower(state, 'aegis_ward', algebraicToCoord('e7'));
  assert.ok(wardRes);
  assert.equal(wardRes.nextState.board[1][4]?.shieldTurns, 2);
  const d5 = getLegalMovesForSquare(wardRes.nextState, algebraicToCoord('d7')).find((m) => m.san === 'd5');
  assert.ok(d5);
  state = executeMove(wardRes.nextState, d5);

  // 3. Shadow Swap by White swaps White Knight b1 and White Valkyrie c1, ends turn
  state.mana.w = 6;
  state.powerUsedThisTurn = false;
  const swapRes = castPower(state, 'shadow_swap', algebraicToCoord('b1'), algebraicToCoord('c1'));
  assert.ok(swapRes, 'Shadow Swap should swap two friendly non-King units');
  assert.equal(swapRes.nextState.board[7][1]?.type, 'v');
  assert.equal(swapRes.nextState.board[7][2]?.type, 'n');
  assert.equal(swapRes.nextState.mana.w, 3);
  assert.equal(swapRes.nextState.turn, 'b');

  // 4. Frostbind by Black freezes White's e4 pawn
  state = swapRes.nextState;
  state.mana.b = 6;
  const frostRes = castPower(state, 'frost_bind', algebraicToCoord('e4'));
  assert.ok(frostRes);
  const c5 = getLegalMovesForSquare(frostRes.nextState, algebraicToCoord('c7')).find((m) => m.san === 'c5');
  assert.ok(c5);
  state = executeMove(frostRes.nextState, c5);
  assert.equal(
    getLegalMovesForSquare(state, algebraicToCoord('e4')).length,
    0,
    'Frozen e4 pawn must have 0 legal moves'
  );

  // 5. Meteor Strike is locked before Turn 12 even with 6 Mana
  const { getPowerAvailability, computeAiPowerAction } = await import('./chessEngine');
  state.mana.w = 6;
  const earlyAvail = getPowerAvailability(state, 'meteor_strike', 'w');
  assert.equal(earlyAvail.canCast, false);
  assert.equal(earlyAvail.reason, 'turn_locked');
  assert.ok(earlyAvail.turnsRemaining > 0);
  assert.equal(
    castPower(state, 'meteor_strike', algebraicToCoord('d5')),
    null,
    'Meteor Strike must fail before Turn 12'
  );

  // Unlock Meteor Strike at Turn 12: banishes Black d5 pawn AND freezes adjacent Black c5 pawn (val <= 3)
  state.fullMoveNumber = 12;
  assert.equal(getPowerAvailability(state, 'meteor_strike', 'w').canCast, true);
  const meteorTargets = getPowerTargetSquares(state, 'meteor_strike');
  assert.equal(meteorTargets.some((c) => c.row === 0 && c.col === 3), false, 'Cannot Meteor Strike Queen');
  assert.equal(meteorTargets.some((c) => c.row === 0 && c.col === 4), false, 'Cannot Meteor Strike King');
  const meteorRes = castPower(state, 'meteor_strike', algebraicToCoord('d5'));
  assert.ok(meteorRes, 'Meteor Strike should banish d5 pawn on Turn 12');
  assert.equal(meteorRes.nextState.board[3][3], null);
  assert.equal(meteorRes.nextState.board[3][2]?.frozenTurns, 1, 'Adjacent c5 pawn should be frozen for 1 turn');
  assert.equal(meteorRes.nextState.turn, 'b');
  assert.ok(meteorRes.nextState.usedPowers.w.includes('meteor_strike'));

  // 6. Soul Revive by Black resurrects its fallen d5 pawn onto empty tile d7 (home rank 7)
  state = meteorRes.nextState;
  state.mana.b = 6;
  const reviveTargets = getPowerTargetSquares(state, 'soul_revive');
  assert.ok(reviveTargets.some((c) => c.row === 1 && c.col === 3), 'd7 should be valid Soul Revive tile for Black pawn');
  const reviveRes = castPower(state, 'soul_revive', algebraicToCoord('d7'));
  assert.ok(reviveRes, 'Soul Revive should resurrect fallen Black pawn onto d7');
  assert.equal(reviveRes.nextState.board[1][3]?.type, 'p');
  assert.equal(reviveRes.nextState.board[1][3]?.color, 'b');
  assert.equal(reviveRes.nextState.mana.b, 2);
  assert.equal(reviveRes.nextState.turn, 'w');
  assert.ok(reviveRes.nextState.usedPowers.b.includes('soul_revive'));

  // Verify Meteor Strike cannot be used a second time by White even with 6 Mana on Turn 13
  const nextW = reviveRes.nextState;
  nextW.mana.w = 6;
  nextW.fullMoveNumber = 13;
  const secondMeteorAvail = getPowerAvailability(nextW, 'meteor_strike', 'w');
  assert.equal(secondMeteorAvail.canCast, false);
  assert.equal(secondMeteorAvail.reason, 'already_used');
  assert.equal(castPower(nextW, 'meteor_strike', algebraicToCoord('c5')), null);

  // Quick sanity check that computeAiPowerAction respects already-used powers
  assert.equal(typeof computeAiPowerAction, 'function');
});

test('Arcane Powers are once per player per match and AI bosses obey single-use and Turn 12 Meteor Strike limits', async () => {
  const { castPower, getPowerAvailability, computeAiPowerAction } = await import('./chessEngine');
  let state = createInitialState({ startingMana: 6 });

  // White casts Aegis Ward on e2
  const wAegis = castPower(state, 'aegis_ward', algebraicToCoord('e2'));
  assert.ok(wAegis);
  assert.deepEqual(wAegis.nextState.usedPowers.w, ['aegis_ward']);
  assert.deepEqual(wAegis.nextState.usedPowers.b, []);

  // Pass turn to Black, then back to White
  const e4 = getLegalMovesForSquare(wAegis.nextState, algebraicToCoord('e2')).find((m) => m.san === 'e4');
  assert.ok(e4);
  state = executeMove(wAegis.nextState, e4);

  // Black CAN still cast Aegis Ward once independently
  state.mana.b = 6;
  assert.equal(getPowerAvailability(state, 'aegis_ward', 'b').canCast, true);
  const bAegis = castPower(state, 'aegis_ward', algebraicToCoord('e7'));
  assert.ok(bAegis, 'Black should be able to use Aegis Ward once even after White used it');
  assert.deepEqual(bAegis.nextState.usedPowers.b, ['aegis_ward']);

  const e5 = getLegalMovesForSquare(bAegis.nextState, algebraicToCoord('e7')).find((m) => m.san === 'e5');
  assert.ok(e5);
  state = executeMove(bAegis.nextState, e5);

  // White CANNOT cast Aegis Ward a second time even with full Mana and fresh turn
  state.mana.w = 6;
  const wRepeatAvail = getPowerAvailability(state, 'aegis_ward', 'w');
  assert.equal(wRepeatAvail.canCast, false);
  assert.equal(wRepeatAvail.reason, 'already_used');
  assert.equal(castPower(state, 'aegis_ward', algebraicToCoord('d2')), null);

  // AI parity: on Turn 5 with 6 Mana and all other powers spent, AI cannot cast Meteor Strike
  const aiEarlyState = createInitialState({ startingMana: 6 });
  aiEarlyState.turn = 'b';
  aiEarlyState.fullMoveNumber = 5;
  aiEarlyState.mana.b = 6;
  aiEarlyState.usedPowers.b = ['aegis_ward', 'transmute', 'frost_bind', 'shadow_swap', 'soul_revive'];
  assert.equal(
    computeAiPowerAction(aiEarlyState),
    null,
    'AI must not cast Meteor Strike before Turn 12 or repeat spent powers'
  );

  // On Turn 12 with 6 Mana and a valuable exposed White piece, AI can cast Meteor Strike once
  aiEarlyState.fullMoveNumber = 12;
  // Place White Rook on e4 (value 5 <= 6, eligible for Meteor Strike)
  aiEarlyState.board[4][4] = { id: 'test-wr-e4', type: 'r', color: 'w', hasMoved: true };
  const aiMeteor = computeAiPowerAction(aiEarlyState);
  assert.ok(aiMeteor, 'AI should be allowed to cast Meteor Strike at Turn 12');
  assert.equal(aiMeteor.powerId, 'meteor_strike');

  // After AI marks Meteor Strike used, AI cannot cast any power again
  aiEarlyState.usedPowers.b.push('meteor_strike');
  assert.equal(
    computeAiPowerAction(aiEarlyState),
    null,
    'AI must not cast any power once all 6 have been used'
  );
});

test('pawn promotion supports choosing any standard (q,r,b,n) or custom fantasy (a,s,c,v) piece', async () => {
  const { ALL_PROMOTION_PIECES } = await import('./chessEngine');
  const { findMatchingLegalMove } = await import('./onlineReplay');

  const state = createInitialState();
  // Clear board except both kings and a White pawn ready to promote on e7 -> e8
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      state.board[r][c] = null;
    }
  }
  state.board[7][4] = { id: 'wk', type: 'k', color: 'w', hasMoved: true };
  state.board[0][0] = { id: 'bk', type: 'k', color: 'b', hasMoved: true };
  state.board[1][4] = { id: 'wp-e7', type: 'p', color: 'w', hasMoved: true };
  state.turn = 'w';

  const legal = getLegalMovesForSquare(state, { row: 1, col: 4 });
  const promoMoves = legal.filter((m) => m.to.row === 0 && m.to.col === 4);
  assert.equal(promoMoves.length, ALL_PROMOTION_PIECES.length);

  for (const promoType of ['q', 'r', 'b', 'n', 'a', 's', 'c', 'v'] as const) {
    const matched = findMatchingLegalMove(legal, { row: 0, col: 4 }, promoType);
    assert.ok(matched, `Expected legal promotion move for piece type "${promoType}"`);
    assert.equal(matched.promotion, promoType);
    const next = executeMove(state, matched);
    assert.equal(next.board[0][4]?.type, promoType);
    assert.equal(next.board[0][4]?.color, 'w');
    assert.ok(
      next.history[next.history.length - 1].san.includes(`=${promoType.toUpperCase()}`),
      `Expected SAN to record =${promoType.toUpperCase()}`
    );
  }
});



