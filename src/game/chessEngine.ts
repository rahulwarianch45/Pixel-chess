export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k' | 'c' | 'a' | 'v' | 's' | 'l' | 'd';
export type DifficultyMode = 'apprentice' | 'tactician' | 'grandmaster' | 'pass_and_play';
export type PowerId =
  | 'aegis_ward'
  | 'transmute'
  | 'frost_bind'
  | 'shadow_swap'
  | 'soul_revive'
  | 'meteor_strike';

export interface ArcanePowerMeta {
  id: PowerId;
  name: string;
  hotkey: string;
  manaCost: number;
  endsTurn: boolean;
  needsDest: boolean;
  minTurn?: number;
  accentColor: string;
  shortDesc: string;
  targetingHint: string;
}

export const MAX_MANA = 6;

export const ARCANE_POWERS: ArcanePowerMeta[] = [
  {
    id: 'aegis_ward',
    name: 'Aegis Ward',
    hotkey: '1',
    manaCost: 2,
    endsTurn: false,
    needsDest: false,
    accentColor: '#f5b83d',
    shortDesc: 'Shield ally',
    targetingHint: 'Select a friendly non-King unit to grant an Aegis Shield.',
  },
  {
    id: 'transmute',
    name: 'Transmute',
    hotkey: '2',
    manaCost: 2,
    endsTurn: false,
    needsDest: false,
    accentColor: '#34d399',
    shortDesc: 'Switch class',
    targetingHint: 'Select a friendly Knight, Bishop, Champion, Valkyrie, Lancer, Rook, or Sentinel to switch class.',
  },
  {
    id: 'frost_bind',
    name: 'Frostbind',
    hotkey: '3',
    manaCost: 3,
    endsTurn: false,
    needsDest: false,
    accentColor: '#67d4ff',
    shortDesc: 'Freeze foe',
    targetingHint: 'Select an enemy non-King unit to freeze for 1 turn.',
  },
  {
    id: 'shadow_swap',
    name: 'Shadow Swap',
    hotkey: '4',
    manaCost: 3,
    endsTurn: true,
    needsDest: true,
    accentColor: '#c084fc',
    shortDesc: 'Swap 2 allies',
    targetingHint: 'Select a friendly non-King unit, then a second ally to swap positions.',
  },
  {
    id: 'soul_revive',
    name: 'Soul Revive',
    hotkey: '5',
    manaCost: 4,
    endsTurn: true,
    needsDest: false,
    accentColor: '#34d399',
    shortDesc: 'Revive fallen',
    targetingHint: 'Select an empty square in your home 2 ranks to summon your last fallen unit (val ≤5).',
  },
  {
    id: 'meteor_strike',
    name: 'Meteor Strike',
    hotkey: '6',
    manaCost: 5,
    endsTurn: true,
    needsDest: false,
    minTurn: 12,
    accentColor: '#ff5c39',
    shortDesc: 'T12 · Banish',
    targetingHint: 'Unlocks Turn 12 (1×/match). Obliterate an unshielded foe (val ≤4) & chill adjacent foes (val ≤3).',
  },
];

export function getPowerMeta(id: PowerId): ArcanePowerMeta {
  return ARCANE_POWERS.find((p) => p.id === id) ?? ARCANE_POWERS[0];
}

/**
 * Balanced Pre-Match Switchable Back-Rank Slot Options & Mid-Match Transmute Pairs
 */
export const SWITCHABLE_SLOT_OPTIONS: Record<number, PieceType[]> = {
  0: ['r', 's', 'a'], // Queenside flank bastion
  1: ['n', 'v', 'c', 'l'], // Queenside skirmisher
  2: ['b', 'c', 'v', 'l', 'a'], // Queenside tactician
  3: ['q', 'd', 'a', 's'], // Crown consort
  4: ['k'], // Sovereign (locked)
  5: ['b', 'a', 'l', 'v', 'c'], // Kingside tactician
  6: ['n', 'v', 'c', 'l'], // Kingside skirmisher
  7: ['r', 's', 'a'], // Kingside flank bastion
};

export const STANDARD_PROMOTION_PIECES: PieceType[] = ['q', 'r', 'b', 'n'];
export const CUSTOM_PROMOTION_PIECES: PieceType[] = ['d', 'a', 's', 'c', 'v', 'l'];
export const ALL_PROMOTION_PIECES: PieceType[] = [
  ...STANDARD_PROMOTION_PIECES,
  ...CUSTOM_PROMOTION_PIECES,
];

export function cycleSlotPiece(backRank: PieceType[], col: number): PieceType[] {
  const options = SWITCHABLE_SLOT_OPTIONS[col];
  if (!options || options.length <= 1) return [...backRank];
  const next = [...backRank];
  const curIdx = options.indexOf(backRank[col]);
  next[col] = options[(curIdx + 1) % options.length];
  return next;
}

export function getTransmuteCounterpart(type: PieceType): PieceType | null {
  switch (type) {
    case 'n': return 'b';
    case 'b': return 'n';
    case 'c': return 'v';
    case 'v': return 'l';
    case 'l': return 'c';
    case 'r': return 's';
    case 's': return 'r';
    default: return null;
  }
}

export interface ChessPiece {
  id: string;
  type: PieceType;
  color: PieceColor;
  hasMoved: boolean;
  shieldTurns?: number;
  frozenTurns?: number;
}

export interface BoardCoord {
  row: number; // 0 = rank 8 (top, Black home), 7 = rank 1 (bottom, White home)
  col: number; // 0 = file a, 7 = file h
}

export interface ChessMove {
  from: BoardCoord;
  to: BoardCoord;
  piece: ChessPiece;
  captured?: ChessPiece;
  isEnPassant?: boolean;
  enPassantCapturedCoord?: BoardCoord;
  isCastleKingside?: boolean;
  isCastleQueenside?: boolean;
  promotion?: PieceType;
  powerId?: PowerId;
  san: string;
  resultsInCheck?: boolean;
  resultsInCheckmate?: boolean;
}

export type MatchOutcome =
  | 'ongoing'
  | 'checkmate_w' // White wins by checkmate
  | 'checkmate_b' // Black wins by checkmate
  | 'stalemate'
  | 'draw_insufficient'
  | 'draw_fifty_move';

export interface ChessState {
  board: (ChessPiece | null)[][];
  turn: PieceColor;
  enPassantTarget: BoardCoord | null; // square where an en-passant capture can land
  halfMoveClock: number;
  fullMoveNumber: number;
  history: ChessMove[];
  capturedByWhite: ChessPiece[]; // Black pieces captured by White
  capturedByBlack: ChessPiece[]; // White pieces captured by Black
  inCheck: boolean;
  outcome: MatchOutcome;
  mana: { w: number; b: number };
  maxMana: number;
  powerUsedThisTurn: boolean;
  usedPowers: { w: PowerId[]; b: PowerId[] };
}

export interface FantasyUnitMeta {
  title: string;
  role: string;
  attackName: string;
  moveClue: string;
  value: number;
}

export const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  c: 4,
  v: 4,
  l: 4,
  r: 5,
  s: 5,
  a: 6,
  d: 7,
  q: 9,
  k: 0,
};

export const FANTASY_UNIT_LORE: Record<PieceColor, Record<PieceType, FantasyUnitMeta>> = {
  w: {
    p: { title: 'Solaris Vanguard', role: 'Shield Infantry', attackName: 'Sunblade Thrust', moveClue: '1 forward · diag strike', value: 1 },
    n: { title: 'Sunforged Cavalier', role: 'Gryphon Lancer', attackName: 'Skyward Charge', moveClue: 'L-shape leap', value: 3 },
    b: { title: 'Astral Hierophant', role: 'Light Cleric', attackName: 'Solar Ray', moveClue: 'Diagonal rays', value: 3 },
    c: { title: 'Paladin Champion', role: 'Bastion Leaper', attackName: 'Greatsword Vault', moveClue: '1 ortho or 2-tile leap', value: 4 },
    v: { title: 'Solaris Valkyrie', role: 'Winged Skirmisher', attackName: 'Skyfall Lance', moveClue: 'L-leap + 1 diag step', value: 4 },
    l: { title: 'Solaris Lancer', role: 'Skylance Charger', attackName: 'Comet Thrust', moveClue: '3×1 leap + 1 ortho', value: 4 },
    r: { title: 'Aegis Colossus', role: 'Sanctum Golem', attackName: 'Earthshaker Slam', moveClue: 'Orthogonal rays', value: 5 },
    s: { title: 'Bastion Sentinel', role: 'Omni-Guard', attackName: 'Halberd Sweep', moveClue: '1–2 tiles any dir', value: 5 },
    a: { title: 'Radiant Arcanist', role: 'Spellblade', attackName: 'Prism Lance', moveClue: 'Diagonals + 1 ortho step', value: 6 },
    d: { title: 'Sunblade Dragoon', role: 'Dragon Guard', attackName: 'Solar Rampart', moveClue: 'Orthos + 1 diag step', value: 7 },
    q: { title: 'Seraphim Archmage', role: 'High Luminary', attackName: 'Starfire Nova', moveClue: 'All 8 rays', value: 9 },
    k: { title: 'King Aurelius IV', role: 'Solaris Sovereign', attackName: 'Royal Decree', moveClue: '1 tile any dir · castle', value: 0 },
  },
  b: {
    p: { title: 'Umbralis Thrall', role: 'Onyx Footman', attackName: 'Shadow Cleave', moveClue: '1 forward · diag strike', value: 1 },
    n: { title: 'Dreadmare Stalker', role: 'Phantom Rider', attackName: 'Abyssal Leap', moveClue: 'L-shape leap', value: 3 },
    b: { title: 'Void Oracle', role: 'Rift Warlock', attackName: 'Hex Bolt', moveClue: 'Diagonal rays', value: 3 },
    c: { title: 'Dread Champion', role: 'Onyx Templar', attackName: 'Ruin Vault', moveClue: '1 ortho or 2-tile leap', value: 4 },
    v: { title: 'Nightwing Valkyrie', role: 'Dread Lancer', attackName: 'Eclipse Dive', moveClue: 'L-leap + 1 diag step', value: 4 },
    l: { title: 'Dread Lancer', role: 'Eclipse Rider', attackName: 'Rift Skewer', moveClue: '3×1 leap + 1 ortho', value: 4 },
    r: { title: 'Obsidian Monolith', role: 'Runic Gargoyle', attackName: 'Meteor Crush', moveClue: 'Orthogonal rays', value: 5 },
    s: { title: 'Iron Sentinel', role: 'Obsidian Warden', attackName: 'Rift Cleave', moveClue: '1–2 tiles any dir', value: 5 },
    a: { title: 'Eclipse Arcanist', role: 'Rift Weaver', attackName: 'Abyssal Beam', moveClue: 'Diagonals + 1 ortho step', value: 6 },
    d: { title: 'Abyssal Dragoon', role: 'Wyrm Warden', attackName: 'Void Rampart', moveClue: 'Orthos + 1 diag step', value: 7 },
    q: { title: 'Nocturna Witch-Queen', role: 'Eclipse Matriarch', attackName: 'Void Cataclysm', moveClue: 'All 8 rays', value: 9 },
    k: { title: 'Arch-Lich Malakor', role: 'Umbralis Sovereign', attackName: 'Soul Reap', moveClue: '1 tile any dir · castle', value: 0 },
  },
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export function coordToAlgebraic(coord: BoardCoord): string {
  return `${FILES[coord.col]}${8 - coord.row}`;
}

export function algebraicToCoord(sq: string): BoardCoord {
  const col = FILES.indexOf(sq[0].toLowerCase());
  const row = 8 - parseInt(sq[1], 10);
  return { row, col };
}

export function isValidCoord(row: number, col: number): boolean {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

export function coordsEqual(a: BoardCoord | null | undefined, b: BoardCoord | null | undefined): boolean {
  if (!a || !b) return false;
  return a.row === b.row && a.col === b.col;
}

export function cloneBoard(board: (ChessPiece | null)[][]): (ChessPiece | null)[][] {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function cloneState(state: ChessState): ChessState {
  return {
    board: cloneBoard(state.board),
    turn: state.turn,
    enPassantTarget: state.enPassantTarget ? { ...state.enPassantTarget } : null,
    halfMoveClock: state.halfMoveClock,
    fullMoveNumber: state.fullMoveNumber,
    history: state.history.map((m) => ({ ...m })),
    capturedByWhite: state.capturedByWhite.map((p) => ({ ...p })),
    capturedByBlack: state.capturedByBlack.map((p) => ({ ...p })),
    inCheck: state.inCheck,
    outcome: state.outcome,
    mana: { ...state.mana },
    maxMana: state.maxMana,
    powerUsedThisTurn: state.powerUsedThisTurn,
    usedPowers: {
      w: [...state.usedPowers.w],
      b: [...state.usedPowers.b],
    },
  };
}

export interface InitialStateOptions {
  backRank?: PieceType[];
  startingMana?: number;
}

export function createInitialState(options?: InitialStateOptions): ChessState {
  const board: (ChessPiece | null)[][] = Array.from({ length: 8 }, () => Array(8).fill(null));
  const backRank: PieceType[] =
    options?.backRank && options.backRank.length === 8
      ? options.backRank
      : ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  const startMana = Math.max(0, Math.min(MAX_MANA, options?.startingMana ?? 3));

  for (let col = 0; col < 8; col++) {
    board[0][col] = {
      id: `b_${backRank[col]}_${col}`,
      type: backRank[col],
      color: 'b',
      hasMoved: false,
      shieldTurns: 0,
      frozenTurns: 0,
    };
    board[1][col] = {
      id: `b_p_${col}`,
      type: 'p',
      color: 'b',
      hasMoved: false,
      shieldTurns: 0,
      frozenTurns: 0,
    };
    board[6][col] = {
      id: `w_p_${col}`,
      type: 'p',
      color: 'w',
      hasMoved: false,
      shieldTurns: 0,
      frozenTurns: 0,
    };
    board[7][col] = {
      id: `w_${backRank[col]}_${col}`,
      type: backRank[col],
      color: 'w',
      hasMoved: false,
      shieldTurns: 0,
      frozenTurns: 0,
    };
  }

  return {
    board,
    turn: 'w',
    enPassantTarget: null,
    halfMoveClock: 0,
    fullMoveNumber: 1,
    history: [],
    capturedByWhite: [],
    capturedByBlack: [],
    inCheck: false,
    outcome: 'ongoing',
    mana: { w: startMana, b: startMana },
    maxMana: MAX_MANA,
    powerUsedThisTurn: false,
    usedPowers: { w: [], b: [] },
  };
}

export function findKingCoord(board: (ChessPiece | null)[][], color: PieceColor): BoardCoord | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (piece && piece.color === color && piece.type === 'k') {
        return { row: r, col: c };
      }
    }
  }
  return null;
}

export function isSquareAttacked(
  board: (ChessPiece | null)[][],
  target: BoardCoord,
  byColor: PieceColor
): boolean {
  const { row, col } = target;

  // 1. Pawn attacks
  const pawnSourceRow = byColor === 'w' ? row + 1 : row - 1;
  for (const dc of [-1, 1]) {
    const pc = col + dc;
    if (isValidCoord(pawnSourceRow, pc)) {
      const p = board[pawnSourceRow][pc];
      if (p && p.color === byColor && p.type === 'p' && !(p.frozenTurns && p.frozenTurns > 0)) return true;
    }
  }

  // 2. Knight & Valkyrie L-leap attacks
  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, dc] of knightOffsets) {
    const nr = row + dr;
    const nc = col + dc;
    if (isValidCoord(nr, nc)) {
      const p = board[nr][nc];
      if (p && p.color === byColor && (p.type === 'n' || p.type === 'v') && !(p.frozenTurns && p.frozenTurns > 0)) return true;
    }
  }

  // 3. King attacks (adjacent 8 squares)
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const kr = row + dr;
      const kc = col + dc;
      if (isValidCoord(kr, kc)) {
        const p = board[kr][kc];
        if (p && p.color === byColor && p.type === 'k' && !(p.frozenTurns && p.frozenTurns > 0)) return true;
      }
    }
  }

  // 3b. Champion attacks (1-step orthogonal, 2-step orthogonal leap, 2-step diagonal leap)
  const championOffsets = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-2, 0], [2, 0], [0, -2], [0, 2],
    [-2, -2], [-2, 2], [2, -2], [2, 2],
  ];
  for (const [dr, dc] of championOffsets) {
    const cr = row + dr;
    const cc = col + dc;
    if (isValidCoord(cr, cc)) {
      const p = board[cr][cc];
      if (p && p.color === byColor && p.type === 'c' && !(p.frozenTurns && p.frozenTurns > 0)) return true;
    }
  }

  // 3c. Valkyrie & Dragoon 1-step diagonal attack (Ferz component)
  const diagStepOffsets = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diagStepOffsets) {
    const vr = row + dr;
    const vc = col + dc;
    if (isValidCoord(vr, vc)) {
      const p = board[vr][vc];
      if (p && p.color === byColor && (p.type === 'v' || p.type === 'd') && !(p.frozenTurns && p.frozenTurns > 0)) return true;
    }
  }

  // 3d. Arcanist & Lancer 1-step orthogonal attack (Wazir component)
  const orthoStepOffsets = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of orthoStepOffsets) {
    const ar = row + dr;
    const ac = col + dc;
    if (isValidCoord(ar, ac)) {
      const p = board[ar][ac];
      if (p && p.color === byColor && (p.type === 'a' || p.type === 'l') && !(p.frozenTurns && p.frozenTurns > 0)) return true;
    }
  }

  // 3e. Lancer 3x1 elongated leap attack (Camel component)
  const camelOffsets = [
    [-3, -1], [-3, 1], [-1, -3], [-1, 3],
    [1, -3], [1, 3], [3, -1], [3, 1],
  ];
  for (const [dr, dc] of camelOffsets) {
    const lr = row + dr;
    const lc = col + dc;
    if (isValidCoord(lr, lc)) {
      const p = board[lr][lc];
      if (p && p.color === byColor && p.type === 'l' && !(p.frozenTurns && p.frozenTurns > 0)) return true;
    }
  }

  // 4. Orthogonal rays (Rook / Queen / Dragoon) + Sentinel (1-2 tiles)
  const orthoDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of orthoDirs) {
    let r = row + dr;
    let c = col + dc;
    let dist = 1;
    while (isValidCoord(r, c)) {
      const p = board[r][c];
      if (p) {
        if (
          p.color === byColor &&
          !(p.frozenTurns && p.frozenTurns > 0) &&
          (p.type === 'r' || p.type === 'q' || p.type === 'd' || (p.type === 's' && dist <= 2))
        ) {
          return true;
        }
        break;
      }
      r += dr;
      c += dc;
      dist += 1;
    }
  }

  // 5. Diagonal rays (Bishop / Queen / Arcanist) + Sentinel (1-2 tiles)
  const diagDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diagDirs) {
    let r = row + dr;
    let c = col + dc;
    let dist = 1;
    while (isValidCoord(r, c)) {
      const p = board[r][c];
      if (p) {
        if (
          p.color === byColor &&
          !(p.frozenTurns && p.frozenTurns > 0) &&
          (p.type === 'b' || p.type === 'q' || p.type === 'a' || (p.type === 's' && dist <= 2))
        ) {
          return true;
        }
        break;
      }
      r += dr;
      c += dc;
      dist += 1;
    }
  }

  return false;
}

export function isKingInCheck(board: (ChessPiece | null)[][], color: PieceColor): boolean {
  const kingCoord = findKingCoord(board, color);
  if (!kingCoord) return false;
  const enemyColor: PieceColor = color === 'w' ? 'b' : 'w';
  return isSquareAttacked(board, kingCoord, enemyColor);
}

function generatePseudoMovesForPiece(
  state: ChessState,
  from: BoardCoord
): Omit<ChessMove, 'san'>[] {
  const piece = state.board[from.row][from.col];
  if (!piece || piece.color !== state.turn) return [];
  // Frozen pieces cannot move until thawed
  if (piece.frozenTurns && piece.frozenTurns > 0) return [];

  const moves: Omit<ChessMove, 'san'>[] = [];
  const { row, col } = from;
  const color = piece.color;
  const enemy: PieceColor = color === 'w' ? 'b' : 'w';
  const canCapture = (target: ChessPiece) =>
    target.color === enemy && !(target.shieldTurns && target.shieldTurns > 0);

  if (piece.type === 'p') {
    const dir = color === 'w' ? -1 : 1;
    const startRow = color === 'w' ? 6 : 1;
    const promoRow = color === 'w' ? 0 : 7;

    // 1-step forward
    const r1 = row + dir;
    if (isValidCoord(r1, col) && !state.board[r1][col]) {
      if (r1 === promoRow) {
        for (const promoType of ALL_PROMOTION_PIECES) {
          moves.push({ from, to: { row: r1, col }, piece, promotion: promoType });
        }
      } else {
        moves.push({ from, to: { row: r1, col }, piece });
      }

      // 2-step forward
      const r2 = row + dir * 2;
      if (row === startRow && isValidCoord(r2, col) && !state.board[r2][col]) {
        moves.push({ from, to: { row: r2, col }, piece });
      }
    }

    // Diagonal captures & en passant
    for (const dc of [-1, 1]) {
      const nc = col + dc;
      if (!isValidCoord(r1, nc)) continue;
      const targetPiece = state.board[r1][nc];
      if (targetPiece && canCapture(targetPiece)) {
        if (r1 === promoRow) {
          for (const promoType of ALL_PROMOTION_PIECES) {
            moves.push({
              from,
              to: { row: r1, col: nc },
              piece,
              captured: targetPiece,
              promotion: promoType,
            });
          }
        } else {
          moves.push({ from, to: { row: r1, col: nc }, piece, captured: targetPiece });
        }
      } else if (
        state.enPassantTarget &&
        state.enPassantTarget.row === r1 &&
        state.enPassantTarget.col === nc
      ) {
        const epCaptured = state.board[row][nc];
        if (epCaptured && canCapture(epCaptured) && epCaptured.type === 'p') {
          moves.push({
            from,
            to: { row: r1, col: nc },
            piece,
            captured: epCaptured,
            isEnPassant: true,
            enPassantCapturedCoord: { row, col: nc },
          });
        }
      }
    }
  } else if (piece.type === 'n') {
    const offsets = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1],
    ];
    for (const [dr, dc] of offsets) {
      const nr = row + dr;
      const nc = col + dc;
      if (!isValidCoord(nr, nc)) continue;
      const target = state.board[nr][nc];
      if (!target) {
        moves.push({ from, to: { row: nr, col: nc }, piece });
      } else if (canCapture(target)) {
        moves.push({ from, to: { row: nr, col: nc }, piece, captured: target });
      }
    }
  } else if (piece.type === 'c') {
    // Champion (Bastion Leaper): 1-step orthogonal, 2-step orthogonal jump, or 2-step diagonal jump
    const championOffsets = [
      [-1, 0], [1, 0], [0, -1], [0, 1],
      [-2, 0], [2, 0], [0, -2], [0, 2],
      [-2, -2], [-2, 2], [2, -2], [2, 2],
    ];
    for (const [dr, dc] of championOffsets) {
      const nr = row + dr;
      const nc = col + dc;
      if (!isValidCoord(nr, nc)) continue;
      const target = state.board[nr][nc];
      if (!target) {
        moves.push({ from, to: { row: nr, col: nc }, piece });
      } else if (canCapture(target)) {
        moves.push({ from, to: { row: nr, col: nc }, piece, captured: target });
      }
    }
  } else if (piece.type === 'v') {
    // Valkyrie (Winged Skirmisher): Knight L-leaps + 1-square diagonal steps
    const valkyrieOffsets = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1],
      [-1, -1], [-1, 1], [1, -1], [1, 1],
    ];
    for (const [dr, dc] of valkyrieOffsets) {
      const nr = row + dr;
      const nc = col + dc;
      if (!isValidCoord(nr, nc)) continue;
      const target = state.board[nr][nc];
      if (!target) {
        moves.push({ from, to: { row: nr, col: nc }, piece });
      } else if (canCapture(target)) {
        moves.push({ from, to: { row: nr, col: nc }, piece, captured: target });
      }
    }
  } else if (piece.type === 's') {
    // Sentinel (Omni-Guard): Slides 1 or 2 squares in any of the 8 directions
    const allDirs: [number, number][] = [
      [-1, 0], [1, 0], [0, -1], [0, 1],
      [-1, -1], [-1, 1], [1, -1], [1, 1],
    ];
    for (const [dr, dc] of allDirs) {
      for (let step = 1; step <= 2; step++) {
        const nr = row + dr * step;
        const nc = col + dc * step;
        if (!isValidCoord(nr, nc)) break;
        const target = state.board[nr][nc];
        if (!target) {
          moves.push({ from, to: { row: nr, col: nc }, piece });
        } else {
          if (canCapture(target)) {
            moves.push({ from, to: { row: nr, col: nc }, piece, captured: target });
          }
          break;
        }
      }
    }
  } else if (piece.type === 'a') {
    // Arcanist (Spellblade): Full diagonal rays + 1-step orthogonal step
    const diagDirs: [number, number][] = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    for (const [dr, dc] of diagDirs) {
      let nr = row + dr;
      let nc = col + dc;
      while (isValidCoord(nr, nc)) {
        const target = state.board[nr][nc];
        if (!target) {
          moves.push({ from, to: { row: nr, col: nc }, piece });
        } else {
          if (canCapture(target)) {
            moves.push({ from, to: { row: nr, col: nc }, piece, captured: target });
          }
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
    const orthoSteps: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (const [dr, dc] of orthoSteps) {
      const nr = row + dr;
      const nc = col + dc;
      if (!isValidCoord(nr, nc)) continue;
      const target = state.board[nr][nc];
      if (!target) {
        moves.push({ from, to: { row: nr, col: nc }, piece });
      } else if (canCapture(target)) {
        moves.push({ from, to: { row: nr, col: nc }, piece, captured: target });
      }
    }
  } else if (piece.type === 'l') {
    // Lancer (Skylance Charger): 3x1 Camel leaps + 1-step orthogonal step
    const lancerOffsets: [number, number][] = [
      [-3, -1], [-3, 1], [-1, -3], [-1, 3],
      [1, -3], [1, 3], [3, -1], [3, 1],
      [-1, 0], [1, 0], [0, -1], [0, 1],
    ];
    for (const [dr, dc] of lancerOffsets) {
      const nr = row + dr;
      const nc = col + dc;
      if (!isValidCoord(nr, nc)) continue;
      const target = state.board[nr][nc];
      if (!target) {
        moves.push({ from, to: { row: nr, col: nc }, piece });
      } else if (canCapture(target)) {
        moves.push({ from, to: { row: nr, col: nc }, piece, captured: target });
      }
    }
  } else if (piece.type === 'd') {
    // Dragoon (Dragon Guard): Full orthogonal rays + 1-step diagonal step
    const orthoDirs: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (const [dr, dc] of orthoDirs) {
      let nr = row + dr;
      let nc = col + dc;
      while (isValidCoord(nr, nc)) {
        const target = state.board[nr][nc];
        if (!target) {
          moves.push({ from, to: { row: nr, col: nc }, piece });
        } else {
          if (canCapture(target)) {
            moves.push({ from, to: { row: nr, col: nc }, piece, captured: target });
          }
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
    const diagSteps: [number, number][] = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    for (const [dr, dc] of diagSteps) {
      const nr = row + dr;
      const nc = col + dc;
      if (!isValidCoord(nr, nc)) continue;
      const target = state.board[nr][nc];
      if (!target) {
        moves.push({ from, to: { row: nr, col: nc }, piece });
      } else if (canCapture(target)) {
        moves.push({ from, to: { row: nr, col: nc }, piece, captured: target });
      }
    }
  } else if (piece.type === 'b' || piece.type === 'r' || piece.type === 'q') {
    const dirs: [number, number][] = [];
    if (piece.type === 'b' || piece.type === 'q') {
      dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    }
    if (piece.type === 'r' || piece.type === 'q') {
      dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    }
    for (const [dr, dc] of dirs) {
      let nr = row + dr;
      let nc = col + dc;
      while (isValidCoord(nr, nc)) {
        const target = state.board[nr][nc];
        if (!target) {
          moves.push({ from, to: { row: nr, col: nc }, piece });
        } else {
          if (canCapture(target)) {
            moves.push({ from, to: { row: nr, col: nc }, piece, captured: target });
          }
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  } else if (piece.type === 'k') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = row + dr;
        const nc = col + dc;
        if (!isValidCoord(nr, nc)) continue;
        const target = state.board[nr][nc];
        if (!target) {
          moves.push({ from, to: { row: nr, col: nc }, piece });
        } else if (canCapture(target)) {
          moves.push({ from, to: { row: nr, col: nc }, piece, captured: target });
        }
      }
    }

    // Castling (supported with unmoved Rook OR Sentinel corner bastion)
    const homeRow = color === 'w' ? 7 : 0;
    if (!piece.hasMoved && row === homeRow && col === 4 && !isKingInCheck(state.board, color)) {
      // Kingside castle (col 7 rook/sentinel)
      const ksRook = state.board[homeRow][7];
      if (
        ksRook &&
        ksRook.color === color &&
        (ksRook.type === 'r' || ksRook.type === 's') &&
        !ksRook.hasMoved &&
        !state.board[homeRow][5] &&
        !state.board[homeRow][6] &&
        !isSquareAttacked(state.board, { row: homeRow, col: 5 }, enemy) &&
        !isSquareAttacked(state.board, { row: homeRow, col: 6 }, enemy)
      ) {
        moves.push({
          from,
          to: { row: homeRow, col: 6 },
          piece,
          isCastleKingside: true,
        });
      }

      // Queenside castle (col 0 rook/sentinel)
      const qsRook = state.board[homeRow][0];
      if (
        qsRook &&
        qsRook.color === color &&
        (qsRook.type === 'r' || qsRook.type === 's') &&
        !qsRook.hasMoved &&
        !state.board[homeRow][1] &&
        !state.board[homeRow][2] &&
        !state.board[homeRow][3] &&
        !isSquareAttacked(state.board, { row: homeRow, col: 3 }, enemy) &&
        !isSquareAttacked(state.board, { row: homeRow, col: 2 }, enemy)
      ) {
        moves.push({
          from,
          to: { row: homeRow, col: 2 },
          piece,
          isCastleQueenside: true,
        });
      }
    }
  }

  return moves;
}

function applyMoveToBoardOnly(
  board: (ChessPiece | null)[][],
  move: Omit<ChessMove, 'san'>
): (ChessPiece | null)[][] {
  const next = cloneBoard(board);
  const movingPiece: ChessPiece = {
    ...move.piece,
    type: move.promotion ?? move.piece.type,
    hasMoved: true,
  };

  next[move.from.row][move.from.col] = null;

  if (move.isEnPassant && move.enPassantCapturedCoord) {
    next[move.enPassantCapturedCoord.row][move.enPassantCapturedCoord.col] = null;
  }

  if (move.isCastleKingside) {
    const r = move.from.row;
    const rook = next[r][7];
    if (rook) {
      next[r][5] = { ...rook, hasMoved: true };
      next[r][7] = null;
    }
  } else if (move.isCastleQueenside) {
    const r = move.from.row;
    const rook = next[r][0];
    if (rook) {
      next[r][3] = { ...rook, hasMoved: true };
      next[r][0] = null;
    }
  }

  next[move.to.row][move.to.col] = movingPiece;
  return next;
}

function formatMoveSAN(
  stateBefore: ChessState,
  move: Omit<ChessMove, 'san'>,
  resultsInCheck: boolean,
  resultsInCheckmate: boolean
): string {
  const suffix = resultsInCheckmate ? '#' : resultsInCheck ? '+' : '';
  if (move.isCastleKingside) return `O-O${suffix}`;
  if (move.isCastleQueenside) return `O-O-O${suffix}`;

  const dest = coordToAlgebraic(move.to);
  if (move.piece.type === 'p') {
    const prefix = move.captured ? `${FILES[move.from.col]}x` : '';
    const promo = move.promotion ? `=${move.promotion.toUpperCase()}` : '';
    return `${prefix}${dest}${promo}${suffix}`;
  }

  const pieceLetter = move.piece.type.toUpperCase();
  const captureMarker = move.captured ? 'x' : '';
  // Disambiguate only if another same-type piece of same color can also reach move.to
  let disambig = '';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (r === move.from.row && c === move.from.col) continue;
      const other = stateBefore.board[r][c];
      if (other && other.color === move.piece.color && other.type === move.piece.type) {
        const otherMoves = generatePseudoMovesForPiece(stateBefore, { row: r, col: c });
        const canReachSameSquare = otherMoves.some((om) => coordsEqual(om.to, move.to));
        if (canReachSameSquare) {
          if (c !== move.from.col) {
            disambig = FILES[move.from.col];
          } else {
            disambig = `${8 - move.from.row}`;
          }
        }
      }
    }
  }

  return `${pieceLetter}${disambig}${captureMarker}${dest}${suffix}`;
}

export function getLegalMovesForSquare(state: ChessState, from: BoardCoord): ChessMove[] {
  const piece = state.board[from.row][from.col];
  if (!piece || piece.color !== state.turn || state.outcome !== 'ongoing') return [];

  const pseudo = generatePseudoMovesForPiece(state, from);
  const legal: ChessMove[] = [];
  const enemy: PieceColor = piece.color === 'w' ? 'b' : 'w';

  for (const m of pseudo) {
    const nextBoard = applyMoveToBoardOnly(state.board, m);
    if (!isKingInCheck(nextBoard, piece.color)) {
      const givesCheck = isKingInCheck(nextBoard, enemy);
      legal.push({
        ...m,
        resultsInCheck: givesCheck,
        san: formatMoveSAN(state, m, givesCheck, false),
      });
    }
  }

  return legal;
}

export function getAllLegalMoves(state: ChessState): ChessMove[] {
  if (state.outcome !== 'ongoing') return [];
  const all: ChessMove[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (p && p.color === state.turn) {
        const moves = getLegalMovesForSquare(state, { row: r, col: c });
        all.push(...moves);
      }
    }
  }
  return all;
}

function hasInsufficientMaterial(board: (ChessPiece | null)[][]): boolean {
  const pieces: ChessPiece[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c]) pieces.push(board[r][c]!);
    }
  }
  if (pieces.length === 2) return true; // K vs K
  if (pieces.length === 3) {
    const minor = pieces.find((p) => p.type === 'n' || p.type === 'b');
    if (minor) return true; // K+B vs K or K+N vs K
  }
  return false;
}

function tickBoardStatusTimers(board: (ChessPiece | null)[][]): void {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (p.shieldTurns && p.shieldTurns > 0) p.shieldTurns -= 1;
      if (p.frozenTurns && p.frozenTurns > 0) p.frozenTurns -= 1;
    }
  }
}

export function executeMove(state: ChessState, move: ChessMove): ChessState {
  const nextBoard = applyMoveToBoardOnly(state.board, move);
  tickBoardStatusTimers(nextBoard);
  const nextTurn: PieceColor = state.turn === 'w' ? 'b' : 'w';

  // Determine en-passant target if pawn moved 2 squares
  let enPassantTarget: BoardCoord | null = null;
  if (move.piece.type === 'p' && Math.abs(move.to.row - move.from.row) === 2) {
    enPassantTarget = {
      row: (move.from.row + move.to.row) / 2,
      col: move.from.col,
    };
  }

  const capturedByWhite = [...state.capturedByWhite];
  const capturedByBlack = [...state.capturedByBlack];
  if (move.captured) {
    if (state.turn === 'w') {
      capturedByWhite.push(move.captured);
    } else {
      capturedByBlack.push(move.captured);
    }
  }

  // Mana regeneration: +1 on regular move, +2 on capture (capped at maxMana)
  const nextMana = { ...state.mana };
  const manaGain = move.captured ? 2 : 1;
  nextMana[state.turn] = Math.min(state.maxMana, nextMana[state.turn] + manaGain);

  const halfMoveClock =
    move.piece.type === 'p' || move.captured ? 0 : state.halfMoveClock + 1;
  const fullMoveNumber = state.turn === 'b' ? state.fullMoveNumber + 1 : state.fullMoveNumber;
  const inCheck = isKingInCheck(nextBoard, nextTurn);

  const nextState: ChessState = {
    board: nextBoard,
    turn: nextTurn,
    enPassantTarget,
    halfMoveClock,
    fullMoveNumber,
    history: [],
    capturedByWhite,
    capturedByBlack,
    inCheck,
    outcome: 'ongoing',
    mana: nextMana,
    maxMana: state.maxMana,
    powerUsedThisTurn: false,
    usedPowers: {
      w: [...state.usedPowers.w],
      b: [...state.usedPowers.b],
    },
  };

  const opponentLegalMoves = getAllLegalMoves(nextState);
  let resultsInCheckmate = false;

  if (opponentLegalMoves.length === 0) {
    if (inCheck) {
      nextState.outcome = state.turn === 'w' ? 'checkmate_w' : 'checkmate_b';
      resultsInCheckmate = true;
    } else {
      nextState.outcome = 'stalemate';
    }
  } else if (hasInsufficientMaterial(nextBoard)) {
    nextState.outcome = 'draw_insufficient';
  } else if (halfMoveClock >= 100) {
    nextState.outcome = 'draw_fifty_move';
  }

  const finalizedMove: ChessMove = {
    ...move,
    resultsInCheck: inCheck,
    resultsInCheckmate,
    san: formatMoveSAN(state, move, inCheck, resultsInCheckmate),
  };

  nextState.history = [...state.history, finalizedMove];
  return nextState;
}

export type PowerBlockReason =
  | 'ready'
  | 'game_over'
  | 'already_used'
  | 'turn_locked'
  | 'turn_limit'
  | 'low_mana';

export interface PowerAvailability {
  canCast: boolean;
  reason: PowerBlockReason;
  isUsed: boolean;
  isTurnLocked: boolean;
  minTurn: number;
  turnsRemaining: number;
}

/**
 * Pure Arcane Power Availability, Targeting & Casting Engine.
 * Enforces: each of the 6 powers can be used once per player per match,
 * Meteor Strike unlocks on Turn 12+, 1 power per turn, and Mana cost.
 */
export function getPowerAvailability(
  state: ChessState,
  powerId: PowerId,
  color: PieceColor = state.turn
): PowerAvailability {
  const meta = getPowerMeta(powerId);
  const minTurn = meta.minTurn ?? 1;
  const isUsed = state.usedPowers[color].includes(powerId);
  const turnsRemaining = Math.max(0, minTurn - state.fullMoveNumber);
  const isTurnLocked = turnsRemaining > 0;

  if (state.outcome !== 'ongoing') {
    return { canCast: false, reason: 'game_over', isUsed, isTurnLocked, minTurn, turnsRemaining };
  }
  if (isUsed) {
    return { canCast: false, reason: 'already_used', isUsed, isTurnLocked, minTurn, turnsRemaining };
  }
  if (isTurnLocked) {
    return { canCast: false, reason: 'turn_locked', isUsed, isTurnLocked, minTurn, turnsRemaining };
  }
  if (color === state.turn && state.powerUsedThisTurn) {
    return { canCast: false, reason: 'turn_limit', isUsed, isTurnLocked, minTurn, turnsRemaining };
  }
  if (state.mana[color] < meta.manaCost) {
    return { canCast: false, reason: 'low_mana', isUsed, isTurnLocked, minTurn, turnsRemaining };
  }
  return { canCast: true, reason: 'ready', isUsed, isTurnLocked, minTurn, turnsRemaining };
}

export function canAffordPower(state: ChessState, powerId: PowerId): boolean {
  return getPowerAvailability(state, powerId, state.turn).canCast;
}

export function getSwapPartnerSquares(
  state: ChessState,
  source: BoardCoord
): BoardCoord[] {
  const srcPiece = state.board[source.row]?.[source.col];
  if (!srcPiece || srcPiece.color !== state.turn || srcPiece.type === 'k') return [];
  if (srcPiece.frozenTurns && srcPiece.frozenTurns > 0) return [];

  const partners: BoardCoord[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (r === source.row && c === source.col) continue;
      const other = state.board[r][c];
      if (!other || other.color !== state.turn || other.type === 'k') continue;
      if (other.frozenTurns && other.frozenTurns > 0) continue;
      // Pawns cannot end up on rank 1 or rank 8
      if (srcPiece.type === 'p' && (r === 0 || r === 7)) continue;
      if (other.type === 'p' && (source.row === 0 || source.row === 7)) continue;

      const testBoard = cloneBoard(state.board);
      testBoard[source.row][source.col] = { ...other, hasMoved: true };
      testBoard[r][c] = { ...srcPiece, hasMoved: true };
      if (!isKingInCheck(testBoard, state.turn)) {
        partners.push({ row: r, col: c });
      }
    }
  }
  return partners;
}

export function getRevivablePiece(
  state: ChessState,
  color: PieceColor
): { piece: ChessPiece; graveyardIndex: number } | null {
  const graveyard = color === 'w' ? state.capturedByBlack : state.capturedByWhite;
  for (let i = graveyard.length - 1; i >= 0; i--) {
    const p = graveyard[i];
    if (p.type !== 'k' && PIECE_VALUES[p.type] <= 5) {
      return { piece: p, graveyardIndex: i };
    }
  }
  return null;
}

export function getPowerTargetSquares(
  state: ChessState,
  powerId: PowerId
): BoardCoord[] {
  if (!canAffordPower(state, powerId)) return [];
  const targets: BoardCoord[] = [];
  const turn = state.turn;
  const enemy: PieceColor = turn === 'w' ? 'b' : 'w';

  if (powerId === 'soul_revive') {
    const revivable = getRevivablePiece(state, turn);
    if (!revivable) return [];
    const homeRows = turn === 'w' ? [6, 7] : [0, 1];
    for (const r of homeRows) {
      if (revivable.piece.type === 'p' && (r === 0 || r === 7)) continue;
      for (let c = 0; c < 8; c++) {
        if (state.board[r][c] !== null) continue;
        const testBoard = cloneBoard(state.board);
        testBoard[r][c] = {
          ...revivable.piece,
          color: turn,
          hasMoved: true,
          shieldTurns: 0,
          frozenTurns: 0,
        };
        if (!isKingInCheck(testBoard, turn)) {
          targets.push({ row: r, col: c });
        }
      }
    }
    return targets;
  }

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p) continue;

      if (powerId === 'aegis_ward') {
        if (p.color === turn && p.type !== 'k' && !(p.shieldTurns && p.shieldTurns > 0)) {
          targets.push({ row: r, col: c });
        }
      } else if (powerId === 'transmute') {
        if (
          p.color === turn &&
          !(p.frozenTurns && p.frozenTurns > 0) &&
          getTransmuteCounterpart(p.type) !== null
        ) {
          targets.push({ row: r, col: c });
        }
      } else if (powerId === 'frost_bind') {
        if (p.color === enemy && p.type !== 'k' && !(p.frozenTurns && p.frozenTurns > 0)) {
          targets.push({ row: r, col: c });
        }
      } else if (powerId === 'shadow_swap') {
        if (
          p.color === turn &&
          p.type !== 'k' &&
          !(p.frozenTurns && p.frozenTurns > 0) &&
          getSwapPartnerSquares(state, { row: r, col: c }).length > 0
        ) {
          targets.push({ row: r, col: c });
        }
      } else if (powerId === 'meteor_strike') {
        if (
          p.color === enemy &&
          p.type !== 'k' &&
          PIECE_VALUES[p.type] <= 4 &&
          !(p.shieldTurns && p.shieldTurns > 0)
        ) {
          const testBoard = cloneBoard(state.board);
          testBoard[r][c] = null;
          if (!isKingInCheck(testBoard, turn)) {
            targets.push({ row: r, col: c });
          }
        }
      }
    }
  }
  return targets;
}

export interface PowerCastResult {
  nextState: ChessState;
  san: string;
  affectedPiece: ChessPiece;
}

export function castPower(
  state: ChessState,
  powerId: PowerId,
  targetCoord: BoardCoord,
  destCoord?: BoardCoord
): PowerCastResult | null {
  if (!canAffordPower(state, powerId)) return null;
  const meta = getPowerMeta(powerId);
  const validTargets = getPowerTargetSquares(state, powerId);
  if (!validTargets.some((t) => coordsEqual(t, targetCoord))) return null;

  const nextBoard = cloneBoard(state.board);
  const nextMana = { ...state.mana };
  nextMana[state.turn] = Math.max(0, nextMana[state.turn] - meta.manaCost);

  const turn = state.turn;
  const enemy: PieceColor = turn === 'w' ? 'b' : 'w';
  const nextUsedPowers = {
    w: [...state.usedPowers.w],
    b: [...state.usedPowers.b],
  };
  nextUsedPowers[turn].push(powerId);

  if (powerId === 'soul_revive') {
    const revivable = getRevivablePiece(state, turn);
    if (!revivable || nextBoard[targetCoord.row][targetCoord.col] !== null) return null;

    const revivedPiece: ChessPiece = {
      ...revivable.piece,
      id: `${revivable.piece.id}_rev_${state.history.length + 1}`,
      color: turn,
      hasMoved: true,
      shieldTurns: 0,
      frozenTurns: 0,
    };
    nextBoard[targetCoord.row][targetCoord.col] = revivedPiece;
    tickBoardStatusTimers(nextBoard);

    const capturedByWhite = state.capturedByWhite.map((p) => ({ ...p }));
    const capturedByBlack = state.capturedByBlack.map((p) => ({ ...p }));
    if (turn === 'w') capturedByBlack.splice(revivable.graveyardIndex, 1);
    else capturedByWhite.splice(revivable.graveyardIndex, 1);

    const enemyInCheck = isKingInCheck(nextBoard, enemy);
    const fullMoveNumber = turn === 'b' ? state.fullMoveNumber + 1 : state.fullMoveNumber;
    const nextState: ChessState = {
      board: nextBoard,
      turn: enemy,
      enPassantTarget: null,
      halfMoveClock: 0,
      fullMoveNumber,
      history: [],
      capturedByWhite,
      capturedByBlack,
      inCheck: enemyInCheck,
      outcome: 'ongoing',
      mana: nextMana,
      maxMana: state.maxMana,
      powerUsedThisTurn: false,
      usedPowers: nextUsedPowers,
    };

    const oppMoves = getAllLegalMoves(nextState);
    let checkmate = false;
    if (oppMoves.length === 0) {
      if (enemyInCheck) {
        nextState.outcome = turn === 'w' ? 'checkmate_w' : 'checkmate_b';
        checkmate = true;
      } else {
        nextState.outcome = 'stalemate';
      }
    }

    const san = `✦${revivedPiece.type.toUpperCase()}@${coordToAlgebraic(targetCoord)}${
      checkmate ? '#' : enemyInCheck ? '+' : ''
    }`;
    const spellMove: ChessMove = {
      from: targetCoord,
      to: targetCoord,
      piece: { ...revivedPiece },
      powerId: 'soul_revive',
      san,
      resultsInCheck: enemyInCheck,
      resultsInCheckmate: checkmate,
    };
    nextState.history = [...state.history, spellMove];
    return { nextState, san, affectedPiece: { ...revivedPiece } };
  }

  const targetPiece = nextBoard[targetCoord.row][targetCoord.col];
  if (!targetPiece) return null;

  if (powerId === 'aegis_ward') {
    targetPiece.shieldTurns = 2;
    const nextState: ChessState = {
      ...cloneState(state),
      board: nextBoard,
      mana: nextMana,
      powerUsedThisTurn: true,
      usedPowers: nextUsedPowers,
    };
    return {
      nextState,
      san: `⛨${coordToAlgebraic(targetCoord)}`,
      affectedPiece: { ...targetPiece },
    };
  }

  if (powerId === 'transmute') {
    const newType = getTransmuteCounterpart(targetPiece.type);
    if (!newType) return null;
    targetPiece.type = newType;
    const nextState: ChessState = {
      ...cloneState(state),
      board: nextBoard,
      mana: nextMana,
      powerUsedThisTurn: true,
      usedPowers: nextUsedPowers,
    };
    return {
      nextState,
      san: `⇄${newType.toUpperCase()}${coordToAlgebraic(targetCoord)}`,
      affectedPiece: { ...targetPiece },
    };
  }

  if (powerId === 'frost_bind') {
    targetPiece.frozenTurns = 2;
    const inCheckNow = isKingInCheck(nextBoard, turn);
    const nextState: ChessState = {
      ...cloneState(state),
      board: nextBoard,
      mana: nextMana,
      powerUsedThisTurn: true,
      usedPowers: nextUsedPowers,
      inCheck: inCheckNow,
    };
    return {
      nextState,
      san: `❄${coordToAlgebraic(targetCoord)}`,
      affectedPiece: { ...targetPiece },
    };
  }

  if (powerId === 'shadow_swap') {
    if (!destCoord) return null;
    const validPartners = getSwapPartnerSquares(state, targetCoord);
    if (!validPartners.some((d) => coordsEqual(d, destCoord))) return null;
    const partnerPiece = nextBoard[destCoord.row][destCoord.col];
    if (!partnerPiece) return null;

    nextBoard[targetCoord.row][targetCoord.col] = { ...partnerPiece, hasMoved: true };
    nextBoard[destCoord.row][destCoord.col] = { ...targetPiece, hasMoved: true };
    tickBoardStatusTimers(nextBoard);

    const enemyInCheck = isKingInCheck(nextBoard, enemy);
    const fullMoveNumber = turn === 'b' ? state.fullMoveNumber + 1 : state.fullMoveNumber;
    const nextState: ChessState = {
      board: nextBoard,
      turn: enemy,
      enPassantTarget: null,
      halfMoveClock: state.halfMoveClock + 1,
      fullMoveNumber,
      history: [],
      capturedByWhite: state.capturedByWhite.map((p) => ({ ...p })),
      capturedByBlack: state.capturedByBlack.map((p) => ({ ...p })),
      inCheck: enemyInCheck,
      outcome: 'ongoing',
      mana: nextMana,
      maxMana: state.maxMana,
      powerUsedThisTurn: false,
      usedPowers: nextUsedPowers,
    };

    const oppMoves = getAllLegalMoves(nextState);
    let checkmate = false;
    if (oppMoves.length === 0) {
      if (enemyInCheck) {
        nextState.outcome = turn === 'w' ? 'checkmate_w' : 'checkmate_b';
        checkmate = true;
      } else {
        nextState.outcome = 'stalemate';
      }
    }

    const san = `⇄${coordToAlgebraic(targetCoord)}↔${coordToAlgebraic(destCoord)}${
      checkmate ? '#' : enemyInCheck ? '+' : ''
    }`;
    const spellMove: ChessMove = {
      from: targetCoord,
      to: destCoord,
      piece: { ...targetPiece },
      powerId: 'shadow_swap',
      san,
      resultsInCheck: enemyInCheck,
      resultsInCheckmate: checkmate,
    };
    nextState.history = [...state.history, spellMove];
    return { nextState, san, affectedPiece: { ...targetPiece } };
  }

  if (powerId === 'meteor_strike') {
    nextBoard[targetCoord.row][targetCoord.col] = null;

    // Shockwave: freeze adjacent unshielded enemy units (val <= 3, non-King) for 1 enemy turn
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = targetCoord.row + dr;
        const nc = targetCoord.col + dc;
        if (!isValidCoord(nr, nc)) continue;
        const adj = nextBoard[nr][nc];
        if (
          adj &&
          adj.color === enemy &&
          adj.type !== 'k' &&
          PIECE_VALUES[adj.type] <= 3 &&
          !(adj.shieldTurns && adj.shieldTurns > 0)
        ) {
          adj.frozenTurns = Math.max(adj.frozenTurns ?? 0, 2);
        }
      }
    }

    tickBoardStatusTimers(nextBoard);

    const capturedByWhite = state.capturedByWhite.map((p) => ({ ...p }));
    const capturedByBlack = state.capturedByBlack.map((p) => ({ ...p }));
    if (turn === 'w') capturedByWhite.push({ ...targetPiece });
    else capturedByBlack.push({ ...targetPiece });

    const enemyInCheck = isKingInCheck(nextBoard, enemy);
    const fullMoveNumber = turn === 'b' ? state.fullMoveNumber + 1 : state.fullMoveNumber;
    const nextState: ChessState = {
      board: nextBoard,
      turn: enemy,
      enPassantTarget: null,
      halfMoveClock: 0,
      fullMoveNumber,
      history: [],
      capturedByWhite,
      capturedByBlack,
      inCheck: enemyInCheck,
      outcome: 'ongoing',
      mana: nextMana,
      maxMana: state.maxMana,
      powerUsedThisTurn: false,
      usedPowers: nextUsedPowers,
    };

    const oppMoves = getAllLegalMoves(nextState);
    let checkmate = false;
    if (oppMoves.length === 0) {
      if (enemyInCheck) {
        nextState.outcome = turn === 'w' ? 'checkmate_w' : 'checkmate_b';
        checkmate = true;
      } else {
        nextState.outcome = 'stalemate';
      }
    } else if (hasInsufficientMaterial(nextBoard)) {
      nextState.outcome = 'draw_insufficient';
    }

    const san = `☄x${coordToAlgebraic(targetCoord)}${
      checkmate ? '#' : enemyInCheck ? '+' : ''
    }`;
    const spellMove: ChessMove = {
      from: targetCoord,
      to: targetCoord,
      piece: { ...targetPiece },
      captured: { ...targetPiece },
      powerId: 'meteor_strike',
      san,
      resultsInCheck: enemyInCheck,
      resultsInCheckmate: checkmate,
    };
    nextState.history = [...state.history, spellMove];
    return { nextState, san, affectedPiece: { ...targetPiece } };
  }

  return null;
}

export interface AiPowerDecision {
  powerId: PowerId;
  targetCoord: BoardCoord;
  destCoord?: BoardCoord;
}

export function computeAiPowerAction(state: ChessState): AiPowerDecision | null {
  if (state.outcome !== 'ongoing' || state.powerUsedThisTurn) return null;
  const color = state.turn;
  const enemy: PieceColor = color === 'w' ? 'b' : 'w';

  // 1. Meteor Strike on valuable unshielded enemy unit (val >= 3)
  if (canAffordPower(state, 'meteor_strike') && !state.inCheck) {
    const targets = getPowerTargetSquares(state, 'meteor_strike');
    const highValueTarget = targets
      .map((coord) => ({ coord, p: state.board[coord.row][coord.col]! }))
      .filter((t) => PIECE_VALUES[t.p.type] >= 3)
      .sort((a, b) => PIECE_VALUES[b.p.type] - PIECE_VALUES[a.p.type])[0];
    if (highValueTarget) {
      return { powerId: 'meteor_strike', targetCoord: highValueTarget.coord };
    }
  }

  // 2. Soul Revive if AI lost a strong unit (val >= 3) and has 4+ mana
  if (canAffordPower(state, 'soul_revive') && !state.inCheck) {
    const revivable = getRevivablePiece(state, color);
    if (revivable && PIECE_VALUES[revivable.piece.type] >= 3) {
      const tiles = getPowerTargetSquares(state, 'soul_revive');
      if (tiles.length > 0) {
        const central = [...tiles].sort(
          (a, b) => Math.abs(a.col - 3.5) - Math.abs(b.col - 3.5)
        )[0];
        return { powerId: 'soul_revive', targetCoord: central };
      }
    }
  }

  // 3. Shield an endangered high-value friendly piece with Aegis Ward
  if (canAffordPower(state, 'aegis_ward')) {
    const targets = getPowerTargetSquares(state, 'aegis_ward');
    const endangered = targets
      .map((coord) => ({ coord, p: state.board[coord.row][coord.col]! }))
      .filter(
        (t) =>
          PIECE_VALUES[t.p.type] >= 4 && isSquareAttacked(state.board, t.coord, enemy)
      )
      .sort((a, b) => PIECE_VALUES[b.p.type] - PIECE_VALUES[a.p.type])[0];
    if (endangered) {
      return { powerId: 'aegis_ward', targetCoord: endangered.coord };
    }
  }

  // 4. Frostbind an advanced enemy threat
  if (canAffordPower(state, 'frost_bind') && state.mana[color] >= 4) {
    const targets = getPowerTargetSquares(state, 'frost_bind');
    const threat = targets
      .map((coord) => ({ coord, p: state.board[coord.row][coord.col]! }))
      .filter((t) => PIECE_VALUES[t.p.type] >= 4 && (color === 'b' ? t.coord.row <= 4 : t.coord.row >= 3))
      .sort((a, b) => PIECE_VALUES[b.p.type] - PIECE_VALUES[a.p.type])[0];
    if (threat) {
      return { powerId: 'frost_bind', targetCoord: threat.coord };
    }
  }

  return null;
}

// Positional Piece-Square Tables (from White's perspective, row 0 = top rank 8, row 7 = bottom rank 1)
const PAWN_PST = [
  [0,  0,  0,  0,  0,  0,  0,  0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5,  5, 10, 25, 25, 10,  5,  5],
  [0,  0,  0, 22, 22,  0,  0,  0],
  [5, -5,-10,  0,  0,-10, -5,  5],
  [5, 10, 10,-20,-20, 10, 10,  5],
  [0,  0,  0,  0,  0,  0,  0,  0],
];

const KNIGHT_PST = [
  [-50,-40,-30,-30,-30,-30,-40,-50],
  [-40,-20,  0,  0,  0,  0,-20,-40],
  [-30,  0, 10, 15, 15, 10,  0,-30],
  [-30,  5, 15, 20, 20, 15,  5,-30],
  [-30,  0, 15, 20, 20, 15,  0,-30],
  [-30,  5, 10, 15, 15, 10,  5,-30],
  [-40,-20,  0,  5,  5,  0,-20,-40],
  [-50,-40,-30,-30,-30,-30,-40,-50],
];

const BISHOP_PST = [
  [-20,-10,-10,-10,-10,-10,-10,-20],
  [-10,  0,  0,  0,  0,  0,  0,-10],
  [-10,  0,  5, 10, 10,  5,  0,-10],
  [-10,  5,  5, 10, 10,  5,  5,-10],
  [-10,  0, 10, 10, 10, 10,  0,-10],
  [-10, 10, 10, 10, 10, 10, 10,-10],
  [-10,  5,  0,  0,  0,  0,  5,-10],
  [-20,-10,-10,-10,-10,-10,-10,-20],
];

const ROOK_PST = [
  [0,  0,  0,  0,  0,  0,  0,  0],
  [5, 10, 10, 10, 10, 10, 10,  5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [0,  0,  0,  5,  5,  0,  0,  0],
];

const QUEEN_PST = [
  [-20,-10,-10, -5, -5,-10,-10,-20],
  [-10,  0,  0,  0,  0,  0,  0,-10],
  [-10,  0,  5,  5,  5,  5,  0,-10],
  [ -5,  0,  5,  5,  5,  5,  0, -5],
  [  0,  0,  5,  5,  5,  5,  0, -5],
  [-10,  5,  5,  5,  5,  5,  0,-10],
  [-10,  0,  5,  0,  0,  0,  0,-10],
  [-20,-10,-10, -5, -5,-10,-10,-20],
];

const KING_PST = [
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-20,-30,-30,-40,-40,-30,-30,-20],
  [-10,-20,-20,-20,-20,-20,-20,-10],
  [ 20, 20,  0,  0,  0,  0, 20, 20],
  [ 20, 30, 10,  0,  0, 10, 30, 20],
];

const CHAMPION_PST = [
  [-20,-10,-10, -5, -5,-10,-10,-20],
  [-10,  5, 10, 10, 10, 10,  5,-10],
  [-10, 10, 18, 22, 22, 18, 10,-10],
  [ -5, 10, 22, 26, 26, 22, 10, -5],
  [ -5, 10, 22, 26, 26, 22, 10, -5],
  [-10, 10, 15, 20, 20, 15, 10,-10],
  [-10,  5,  5, 10, 10,  5,  5,-10],
  [-20,-10,-10, -5, -5,-10,-10,-20],
];

const ARCANIST_PST = [
  [-20,-10,-10,-10,-10,-10,-10,-20],
  [-10,  5,  5,  5,  5,  5,  5,-10],
  [-10,  5, 12, 16, 16, 12,  5,-10],
  [-10,  8, 16, 20, 20, 16,  8,-10],
  [-10,  5, 16, 20, 20, 16,  5,-10],
  [-10, 10, 14, 16, 16, 14, 10,-10],
  [-10,  5,  5,  5,  5,  5,  5,-10],
  [-20,-10,-10,-10,-10,-10,-10,-20],
];

const VALKYRIE_PST = [
  [-30,-20,-15,-10,-10,-15,-20,-30],
  [-20,  0,  8, 12, 12,  8,  0,-20],
  [-15,  8, 18, 22, 22, 18,  8,-15],
  [-10, 12, 22, 28, 28, 22, 12,-10],
  [-10, 10, 22, 28, 28, 22, 10,-10],
  [-15,  8, 16, 20, 20, 16,  8,-15],
  [-20,  0,  6, 10, 10,  6,  0,-20],
  [-30,-20,-15,-10,-10,-15,-20,-30],
];

const SENTINEL_PST = [
  [-15,-10, -5,  0,  0, -5,-10,-15],
  [-10,  5, 10, 12, 12, 10,  5,-10],
  [ -5, 10, 16, 20, 20, 16, 10, -5],
  [  0, 12, 20, 24, 24, 20, 12,  0],
  [  0, 12, 20, 24, 24, 20, 12,  0],
  [ -5, 10, 16, 20, 20, 16, 10, -5],
  [-10,  5,  8, 10, 10,  8,  5,-10],
  [-15,-10, -5,  0,  0, -5,-10,-15],
];

const LANCER_PST = [
  [-25,-15,-10, -5, -5,-10,-15,-25],
  [-15,  0,  6, 10, 10,  6,  0,-15],
  [-10,  6, 16, 20, 20, 16,  6,-10],
  [ -5, 12, 22, 26, 26, 22, 12, -5],
  [ -5, 12, 22, 26, 26, 22, 12, -5],
  [-10,  8, 14, 18, 18, 14,  8,-10],
  [-15,  0,  4,  8,  8,  4,  0,-15],
  [-25,-15,-10, -5, -5,-10,-15,-25],
];

const DRAGOON_PST = [
  [-10, -5,  0,  5,  5,  0, -5,-10],
  [  5, 10, 12, 14, 14, 12, 10,  5],
  [ -5,  6, 12, 16, 16, 12,  6, -5],
  [ -5,  6, 14, 18, 18, 14,  6, -5],
  [ -5,  6, 14, 18, 18, 14,  6, -5],
  [ -5,  6, 10, 14, 14, 10,  6, -5],
  [ -5,  0,  4,  6,  6,  4,  0, -5],
  [-10, -5,  0,  5,  5,  0, -5,-10],
];

const BASE_CENTIPAWNS: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  c: 420,
  v: 440,
  l: 390,
  r: 500,
  s: 510,
  a: 620,
  d: 680,
  q: 900,
  k: 20000,
};

export function evaluateBoard(state: ChessState): number {
  if (state.outcome === 'checkmate_w') return 99999;
  if (state.outcome === 'checkmate_b') return -99999;
  if (state.outcome !== 'ongoing') return 0;

  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      const pstRow = p.color === 'w' ? r : 7 - r;
      let pstBonus = 0;
      switch (p.type) {
        case 'p': pstBonus = PAWN_PST[pstRow][c]; break;
        case 'n': pstBonus = KNIGHT_PST[pstRow][c]; break;
        case 'b': pstBonus = BISHOP_PST[pstRow][c]; break;
        case 'c': pstBonus = CHAMPION_PST[pstRow][c]; break;
        case 'v': pstBonus = VALKYRIE_PST[pstRow][c]; break;
        case 'l': pstBonus = LANCER_PST[pstRow][c]; break;
        case 'r': pstBonus = ROOK_PST[pstRow][c]; break;
        case 's': pstBonus = SENTINEL_PST[pstRow][c]; break;
        case 'a': pstBonus = ARCANIST_PST[pstRow][c]; break;
        case 'd': pstBonus = DRAGOON_PST[pstRow][c]; break;
        case 'q': pstBonus = QUEEN_PST[pstRow][c]; break;
        case 'k': pstBonus = KING_PST[pstRow][c]; break;
      }
      let statusBonus = 0;
      if (p.shieldTurns && p.shieldTurns > 0) statusBonus += 45;
      if (p.frozenTurns && p.frozenTurns > 0) statusBonus -= 65;
      const val = BASE_CENTIPAWNS[p.type] + pstBonus + statusBonus;
      score += p.color === 'w' ? val : -val;
    }
  }
  return score;
}

export function getMaterialBalance(state: ChessState): {
  whitePoints: number;
  blackPoints: number;
  netWhiteAdvantage: number;
} {
  let whitePoints = 0;
  let blackPoints = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      if (p.color === 'w') whitePoints += PIECE_VALUES[p.type];
      else blackPoints += PIECE_VALUES[p.type];
    }
  }
  return {
    whitePoints,
    blackPoints,
    netWhiteAdvantage: whitePoints - blackPoints,
  };
}

function orderMoves(moves: ChessMove[]): ChessMove[] {
  return [...moves].sort((a, b) => {
    const scoreA =
      (a.captured ? BASE_CENTIPAWNS[a.captured.type] * 10 - BASE_CENTIPAWNS[a.piece.type] : 0) +
      (a.promotion ? BASE_CENTIPAWNS[a.promotion] : 0) +
      (a.resultsInCheck ? 150 : 0);
    const scoreB =
      (b.captured ? BASE_CENTIPAWNS[b.captured.type] * 10 - BASE_CENTIPAWNS[b.piece.type] : 0) +
      (b.promotion ? BASE_CENTIPAWNS[b.promotion] : 0) +
      (b.resultsInCheck ? 150 : 0);
    return scoreB - scoreA;
  });
}

function minimax(
  state: ChessState,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean
): number {
  if (depth === 0 || state.outcome !== 'ongoing') {
    return evaluateBoard(state);
  }

  const legalMoves = orderMoves(getAllLegalMoves(state));
  if (legalMoves.length === 0) {
    return evaluateBoard(state);
  }

  if (maximizingWhite) {
    let maxEval = -Infinity;
    for (const move of legalMoves) {
      const child = executeMove(state, move);
      const ev = minimax(child, depth - 1, alpha, beta, false);
      if (ev > maxEval) maxEval = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of legalMoves) {
      const child = executeMove(state, move);
      const ev = minimax(child, depth - 1, alpha, beta, true);
      if (ev < minEval) minEval = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

export function computeBestMove(
  state: ChessState,
  difficulty: DifficultyMode = 'tactician'
): ChessMove | null {
  const legalMoves = orderMoves(getAllLegalMoves(state));
  if (legalMoves.length === 0) return null;
  if (legalMoves.length === 1) return legalMoves[0];

  const depth =
    difficulty === 'apprentice' ? 1 : difficulty === 'tactician' ? 2 : 3;
  const isWhite = state.turn === 'w';

  let bestMove = legalMoves[0];
  let bestScore = isWhite ? -Infinity : Infinity;

  for (const move of legalMoves) {
    const nextState = executeMove(state, move);
    let score = minimax(nextState, depth - 1, -Infinity, Infinity, !isWhite);

    // Add slight tactical variance on apprentice mode so beginners can triumph
    if (difficulty === 'apprentice') {
      score += (Math.sin(move.from.row * 7 + move.to.col * 13 + state.fullMoveNumber) * 45);
    }

    if (isWhite ? score > bestScore : score < bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }

  return bestMove;
}

export interface TacticalHint {
  move: ChessMove;
  reason: string;
}

export function getTacticalHint(state: ChessState): TacticalHint | null {
  const best = computeBestMove(state, 'grandmaster');
  if (!best) return null;

  const unitMeta = FANTASY_UNIT_LORE[best.piece.color][best.piece.type];
  let reason = `Advance ${unitMeta.title} to ${coordToAlgebraic(best.to)} (${best.san})`;

  if (best.resultsInCheckmate) {
    reason = `Deliver Checkmate with ${unitMeta.title} (${best.san})!`;
  } else if (best.captured) {
    const capMeta = FANTASY_UNIT_LORE[best.captured.color][best.captured.type];
    reason = `Strike ${capMeta.title} on ${coordToAlgebraic(best.to)} (${best.san})`;
  } else if (best.resultsInCheck) {
    reason = `Place Enemy Sovereign in Check (${best.san})`;
  } else if (best.isCastleKingside || best.isCastleQueenside) {
    reason = `Fortify Sovereign via Sanctum Castling (${best.san})`;
  }

  return { move: best, reason };
}
