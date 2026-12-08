import {
  BoardCoord,
  castPower,
  ChessMove,
  ChessState,
  coordsEqual,
  createInitialState,
  executeMove,
  getLegalMovesForSquare,
  PieceColor,
  PieceType,
  PowerId,
} from './chessEngine';

export interface OnlineMatchActionRecord {
  seq: number;
  actorUid: string;
  whiteUid: string;
  blackUid: string;
  color: PieceColor;
  kind: 'move' | 'power';
  fromRow: number;
  fromCol: number;
  toRow: number;
  toCol: number;
  promotion: string;
  powerId: string;
  san: string;
}

export interface OnlineMatchReplayConfig {
  backRank: PieceType[];
  startingMana: number;
}

/**
 * Deterministically reconstructs a full ChessState from match setup + ordered online actions.
 * Pure & side-effect-free for reconnect synchronization and unit testing.
 */
export function replayOnlineMatchState(
  config: OnlineMatchReplayConfig,
  actions: OnlineMatchActionRecord[]
): ChessState {
  let state = createInitialState({
    backRank: config.backRank,
    startingMana: config.startingMana,
  });

  const sorted = [...actions].sort((a, b) => a.seq - b.seq);
  for (const act of sorted) {
    if (act.kind === 'move') {
      const from: BoardCoord = { row: act.fromRow, col: act.fromCol };
      const to: BoardCoord = { row: act.toRow, col: act.toCol };
      const legal = getLegalMovesForSquare(state, from);
      const matched = findMatchingLegalMove(legal, to, act.promotion);
      if (matched) {
        state = executeMove(state, matched);
      }
    } else if (act.kind === 'power' && act.powerId) {
      const target: BoardCoord = { row: act.fromRow, col: act.fromCol };
      const dest: BoardCoord | undefined =
        act.toRow >= 0 && act.toCol >= 0
          ? { row: act.toRow, col: act.toCol }
          : undefined;
      const res = castPower(state, act.powerId as PowerId, target, dest);
      if (res) {
        state = res.nextState;
      }
    }
  }

  return state;
}

export function findMatchingLegalMove(
  legalMoves: ChessMove[],
  to: BoardCoord,
  promotion?: string
): ChessMove | null {
  const candidates = legalMoves.filter((m) => coordsEqual(m.to, to));
  if (candidates.length === 0) return null;
  if (promotion) {
    const promoMatch = candidates.find((m) => m.promotion === promotion);
    if (promoMatch) return promoMatch;
  }
  return candidates[0];
}
