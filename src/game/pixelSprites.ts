import { PieceColor, PieceType } from './chessEngine';

/**
 * Legend for 16x16 Pixel Art Matrices:
 * '.' = transparent
 * 'O' = dark outer outline (#14101f for White, #08060d for Black)
 * 'B' = primary body highlight (#faf5e8 for White, #4b4269 for Black)
 * 'M' = midtone armor/stone (#dfd3b8 for White, #2f2944 for Black)
 * 'S' = deep shadow armor (#a8997c for White, #1d182b for Black)
 * 'G' = trim / gold / crown (#f5b938 for White, #b66dff for Black)
 * 'D' = dark trim shadow (#9e6614 for White, #6b30b0 for Black)
 * 'R' = glowing arcane rune / eye / gem (#38ecff for White, #ff3d7f for Black)
 * 'W' = pure specular glint (#ffffff)
 */

const SPRITE_PAWN_F0: string[] = [
  '................',
  '......OOOO......',
  '.....OBWWBO.....',
  '....OBBBBBBO....',
  '....OMBRRBMO....',
  '.....OMMMMO.....',
  '....OOOGGOOO....',
  '...OGGBBBBGG0...',
  '...OMBBBBBBMO...',
  '...OMMBGGBMMO...',
  '....OMBBBBMO....',
  '....OMMMMMMO....',
  '...OOGGGGGGOO...',
  '..OGBBBBBBBBGO..',
  '..OSSSSSSSSSSO..',
  '..OOOOOOOOOOOO..',
];

const SPRITE_PAWN_F1: string[] = [
  '................',
  '................',
  '......OOOO......',
  '.....OBWWBO.....',
  '....OBBBBBBO....',
  '....OMBRRBMO....',
  '....OOOGGOOO....',
  '...OGGBBBBGG0...',
  '...OMBBBBBBMO...',
  '...OMMBGGBMMO...',
  '....OMBBBBMO....',
  '....OMMMMMMO....',
  '...OOGGGGGGOO...',
  '..OGBBBBBBBBGO..',
  '..OSSSSSSSSSSO..',
  '..OOOOOOOOOOOO..',
];

const SPRITE_KNIGHT_F0: string[] = [
  '.....OOOO.......',
  '....OGWWGOOO....',
  '...OGBBBBBBGO...',
  '..OOBBWRBBBBMO..',
  '.OOBBBBBBBBBBMO.',
  '.OBBBMMOOBBBBBMO',
  '.OOBBMO..OBBBBMO',
  '...OOO...OBBBBMO',
  '........OOBBBGMO',
  '.......OBBBBBGMO',
  '......OOBBBBBGMO',
  '.....OBBBBBBBMO.',
  '....OOGGGGGGGMO.',
  '...OGBBBBBBBBGO.',
  '..OSSSSSSSSSSSO.',
  '..OOOOOOOOOOOOO.',
];

const SPRITE_KNIGHT_F1: string[] = [
  '......OOOO......',
  '....OOGWWGOO....',
  '...OGBBBBBBGO...',
  '..OOBBWRBBBBMO..',
  '.OOBBBBBBBBBBMO.',
  '.OBBBMMOOBBBBBMO',
  '..OOBMO..OBBBBMO',
  '....OO...OBBBBMO',
  '........OOBBBGMO',
  '.......OBBBBBGMO',
  '......OOBBBBBGMO',
  '.....OBBBBBBBMO.',
  '....OOGGGGGGGMO.',
  '...OGBBBBBBBBGO.',
  '..OSSSSSSSSSSSO.',
  '..OOOOOOOOOOOOO.',
];

const SPRITE_BISHOP_F0: string[] = [
  '......OOOO......',
  '.....OGRRGO.....',
  '.....OGRWRO.....',
  '......OOOO......',
  '.....OOGGOO.....',
  '....OGBWWBGO....',
  '...OGBBGGbbGO...',
  '...OMBBGGBBMO...',
  '....OMBBBBMO....',
  '...OOGGGGGGOO...',
  '...OMBBBBBBMO...',
  '...OMMBGGBMMO...',
  '....OMMMMMMO....',
  '...OOGGGGGGOO...',
  '..OGBBBBBBBBGO..',
  '..OOOOOOOOOOOO..',
];

const SPRITE_BISHOP_F1: string[] = [
  '.....OOOOOO.....',
  '....OGRWWRGO....',
  '.....OGRRGO.....',
  '......OOOO......',
  '.....OOGGOO.....',
  '....OGBWWBGO....',
  '...OGBBGGbbGO...',
  '...OMBBGGBBMO...',
  '....OMBBBBMO....',
  '...OOGGGGGGOO...',
  '...OMBBBBBBMO...',
  '...OMMBGGBMMO...',
  '....OMMMMMMO....',
  '...OOGGGGGGOO...',
  '..OGBBBBBBBBGO..',
  '..OOOOOOOOOOOO..',
];

const SPRITE_ROOK_F0: string[] = [
  '..OOO.OOOO.OOO..',
  '..OGB.OGGO.BGO..',
  '..OGBBOOGOBBGO..',
  '..OSSSSSSSSSSO..',
  '...OOGGGGGGOO...',
  '...OMBBBBBBMO...',
  '...OMBRRRRBMO...',
  '...OMBBBBBBMO...',
  '...OMMBGGBMMO...',
  '...OMMBGGBMMO...',
  '...OMBBBBBBMO...',
  '...OMMMMMMMMO...',
  '..OOOGGGGGGOOO..',
  '.OGBBBBBBBBBBGO.',
  '.OSSSSSSSSSSSSO.',
  '.OOOOOOOOOOOOOO.',
];

const SPRITE_ROOK_F1: string[] = [
  '..OOO.OOOO.OOO..',
  '..OGB.OGGO.BGO..',
  '..OGBBOOGOBBGO..',
  '..OSSSSSSSSSSO..',
  '...OOGGGGGGOO...',
  '...OMBBBBBBMO...',
  '...OMBRWWRBMO...',
  '...OMBBBBBBMO...',
  '...OMMBGGBMMO...',
  '...OMMBGGBMMO...',
  '...OMBBBBBBMO...',
  '...OMMMMMMMMO...',
  '..OOOGGGGGGOOO..',
  '.OGBBBBBBBBBBGO.',
  '.OSSSSSSSSSSSSO.',
  '.OOOOOOOOOOOOOO.',
];

const SPRITE_QUEEN_F0: string[] = [
  '.OO...OOOO...OO.',
  '.OGO.OGRRGO.OGO.',
  '.OGGOOGWWGOOGGO.',
  '..OGGGGGGGGGGO..',
  '..OSSSSSSSSSSO..',
  '...OGBWWWWBGO...',
  '...OMBBBBBBMO...',
  '...OMBRGGRBMO...',
  '....OMBBBBMO....',
  '...OOGGGGGGOO...',
  '..OGBBBBBBBBGO..',
  '..OMBBBBBBBBMO..',
  '...OMMMMMMMMO...',
  '..OOOGGGGGGOOO..',
  '.OGBBBBBBBBBBGO.',
  '.OOOOOOOOOOOOOO.',
];

const SPRITE_QUEEN_F1: string[] = [
  '.OO...OOOO...OO.',
  '.ORO.OGWWGO.ORO.',
  '.OGGOOGRRGOOGGO.',
  '..OGGGGGGGGGGO..',
  '..OSSSSSSSSSSO..',
  '...OGBWWWWBGO...',
  '...OMBBBBBBMO...',
  '...OMBRWWRBMO...',
  '....OMBBBBMO....',
  '...OOGGGGGGOO...',
  '..OGBBBBBBBBGO..',
  '..OMBBBBBBBBMO..',
  '...OMMMMMMMMO...',
  '..OOOGGGGGGOOO..',
  '.OGBBBBBBBBBBGO.',
  '.OOOOOOOOOOOOOO.',
];

const SPRITE_KING_F0: string[] = [
  '......OOOO......',
  '....OOGRRGOO....',
  '....OGRWWRGO....',
  '......OGGO......',
  '..OOOOOOOOOOOO..',
  '.OGGGBWWWWBGGGO.',
  '.OGGRBBBBGGRGGO.',
  '..OSSSSSSSSSSO..',
  '...OMBBBBBBMO...',
  '..OOGGGGGGGGOO..',
  '..OGBBBBBBBBGO..',
  '..OMBBGrrGBBMO..',
  '...OMBBBBBBMO...',
  '..OOOGGGGGGOOO..',
  '.OGBBBBBBBBBBGO.',
  '.OOOOOOOOOOOOOO.',
];

const SPRITE_KING_F1: string[] = [
  '......OOOO......',
  '....OOGWWGOO....',
  '....OGRRRRGO....',
  '......OGGO......',
  '..OOOOOOOOOOOO..',
  '.OGGGBWWWWBGGGO.',
  '.OGGRBBBBGGRGGO.',
  '..OSSSSSSSSSSO..',
  '...OMBBBBBBMO...',
  '..OOGGGGGGGGOO..',
  '..OGBBBBBBBBGO..',
  '..OMBBGWWGBBMO..',
  '...OMBBBBBBMO...',
  '..OOOGGGGGGOOO..',
  '.OGBBBBBBBBBBGO.',
  '.OOOOOOOOOOOOOO.',
];

const SPRITE_CHAMPION_F0: string[] = [
  '..OO........OO..',
  '.OGGO.OOOO.OGGO.',
  '..OOGOBWWBOGOO..',
  '....OOBBBBOO....',
  '...OOMBRRBMOO...',
  '..OGGBBBBBBGGO..',
  '.OGRGBBWWBBGRGO.',
  '.OGRGBBBBBBGRGO.',
  '..OGGMBGGBMGGO..',
  '...OOMBBBBMOO...',
  '..OOGGBBBBGGOO..',
  '..OMBBBBBBBBMO..',
  '...OOGGGGGGOO...',
  '..OGBBBBBBBBGO..',
  '..OSSSSSSSSSSO..',
  '..OOOOOOOOOOOO..',
];

const SPRITE_CHAMPION_F1: string[] = [
  '...OO......OO...',
  '..OGGOOOOOOGGO..',
  '...OGOBWWBOGO...',
  '....OOBBBBOO....',
  '...OOMBWWRMOO...',
  '..OGGBBBBBBGGO..',
  '.OGWGBBWWBBGWGO.',
  '.OGRGBBBBBBGRGO.',
  '..OGGMBGGBMGGO..',
  '...OOMBBBBMOO...',
  '..OOGGBBBBGGOO..',
  '..OMBBBBBBBBMO..',
  '...OOGGGGGGOO...',
  '..OGBBBBBBBBGO..',
  '..OSSSSSSSSSSO..',
  '..OOOOOOOOOOOO..',
];

const SPRITE_ARCANIST_F0: string[] = [
  '.....OOOOOO.....',
  '....OGRWWRGO....',
  '...OGRRRRRRGO...',
  '....OOGGGGOO....',
  '..OO..OOOO..OO..',
  '.OGGOOBWWBOOGGO.',
  '..OO.OBRRBO.OO..',
  '....OOBBBBOO....',
  '...OGBBRRBBGO...',
  '..OGMBBBBBBMGO..',
  '...OOMBGGBMOO...',
  '....OMBBBBMO....',
  '...OOGGGGGGOO...',
  '..OGBBRRRRBBGO..',
  '...OSSSSSSSSO...',
  '...OOOOOOOOOO...',
];

const SPRITE_ARCANIST_F1: string[] = [
  '....OOOOOOOO....',
  '...OGRWWWWRGO...',
  '....OGRRRRGO....',
  '....OOGGGGOO....',
  '.OO...OOOO...OO.',
  '.OGROOBWWBOORGO.',
  '..OO.OBWWBO.OO..',
  '....OOBBBBOO....',
  '...OGBBRRBBGO...',
  '..OGMBBBBBBMGO..',
  '...OOMBGGBMOO...',
  '....OMBBBBMO....',
  '...OOGGGGGGOO...',
  '..OGBBWWWWBBGO..',
  '...OSSSSSSSSO...',
  '...OOOOOOOOOO...',
];

const SPRITE_VALKYRIE_F0: string[] = [
  '.OO..........OO.',
  '.OGGO..OO..OGGO.',
  '..OGGOGWWGOGGO..',
  '...OOGBBBBGOO...',
  '....OBBRRBBO....',
  '...OOGBBBBGOO...',
  '..OGRGBWWBGRGO..',
  '..OMMBBBBBBMO...',
  '...OOMBGGBMOO...',
  '..OOGGBBBBGGOO..',
  '..OMBBBBBBBBMO..',
  '...OMMBGGBMMO...',
  '...OOGGGGGGOO...',
  '..OGBBBBBBBBGO..',
  '..OSSSSSSSSSSO..',
  '..OOOOOOOOOOOO..',
];

const SPRITE_VALKYRIE_F1: string[] = [
  '..OO........OO..',
  '.OGGGO.OO.OGGGO.',
  '..OGGOGWWGOGGO..',
  '...OOGBBBBGOO...',
  '....OBBWWBBO....',
  '...OOGBBBBGOO...',
  '..OGWGBWWBGWGO..',
  '..OMMBBBBBBMO...',
  '...OOMBGGBMOO...',
  '..OOGGBBBBGGOO..',
  '..OMBBBBBBBBMO..',
  '...OMMBGGBMMO...',
  '...OOGGGGGGOO...',
  '..OGBBBBBBBBGO..',
  '..OSSSSSSSSSSO..',
  '..OOOOOOOOOOOO..',
];

const SPRITE_SENTINEL_F0: string[] = [
  '....OOOOOOOO....',
  '...OGGWWWWGGO...',
  '..OGBBBBBBBBGO..',
  '..OMBRRRRRRBMO..',
  '..OSSSSSSSSSSO..',
  '.OOOGGGGGGGGOOO.',
  '.OGBBRBBBBBRBGO.',
  '.OMBBBRWWRBBBMO.',
  '.OMBBBRRRRBBBMO.',
  '.OMBBBBBBBBBBMO.',
  '..OMMBGGGGGBMO..',
  '..OMBBBBBBBBMO..',
  '..OOOGGGGGGOOO..',
  '.OGBBBBBBBBBBGO.',
  '.OSSSSSSSSSSSSO.',
  '.OOOOOOOOOOOOOO.',
];

const SPRITE_SENTINEL_F1: string[] = [
  '....OOOOOOOO....',
  '...OGGWWWWGGO...',
  '..OGBBBBBBBBGO..',
  '..OMBRWWWWRBMO..',
  '..OSSSSSSSSSSO..',
  '.OOOGGGGGGGGOOO.',
  '.OGBBWBBBBWBGO..',
  '.OMBBBRWWRBBBMO.',
  '.OMBBBRWWWRBBMO.',
  '.OMBBBBBBBBBBMO.',
  '..OMMBGGGGGBMO..',
  '..OMBBBBBBBBMO..',
  '..OOOGGGGGGOOO..',
  '.OGBBBBBBBBBBGO.',
  '.OSSSSSSSSSSSSO.',
  '.OOOOOOOOOOOOOO.',
];

const SPRITE_LANCER_F0: string[] = [
  '.......OO.......',
  '......OWWO......',
  '.....OGRRGO.....',
  '.....OGBBGO.....',
  '....OOGGGGOO....',
  '...OOBBWWBBOO...',
  '...OMBRRBBMOO...',
  '..OOGBBBBBGGOO..',
  '..OGMBBGGBBMGO..',
  '...OOMBBBBMOO...',
  '...OGBBBBBBGO...',
  '...OMMBGGBMMO...',
  '...OOGGGGGGOO...',
  '..OGBBBBBBBBGO..',
  '..OSSSSSSSSSSO..',
  '..OOOOOOOOOOOO..',
];

const SPRITE_LANCER_F1: string[] = [
  '......OOOO......',
  '.....OGRWGO.....',
  '.....OGRRGO.....',
  '.....OGBBGO.....',
  '....OOGGGGOO....',
  '...OOBBWWBBOO...',
  '...OMBWWBBMOO...',
  '..OOGBBBBBGGOO..',
  '..OGMBBGGBBMGO..',
  '...OOMBBBBMOO...',
  '...OGBBBBBBGO...',
  '...OMMBGGBMMO...',
  '...OOGGGGGGOO...',
  '..OGBBBBBBBBGO..',
  '..OSSSSSSSSSSO..',
  '..OOOOOOOOOOOO..',
];

const SPRITE_DRAGOON_F0: string[] = [
  '.OO...OOOO...OO.',
  'OGGO.OGRWGO.OGGO',
  '.OGGOOBBBBBOOGG.',
  '..OGGMBWWBMGGO..',
  '...OMBRRRRBMO...',
  '..OOGGGGGGGGOO..',
  '.OGGBBWWWWBBGGO.',
  '.OGMBBRGGRBBMGO.',
  '.OOMBBBBBBBBMOO.',
  '..OGMBBGGGBBMGO.',
  '..OMBBBBBBBBBMO.',
  '...OMMMGGMMMO...',
  '..OOOGGGGGGOOO..',
  '.OGBBBBBBBBBBGO.',
  '.OSSSSSSSSSSSSO.',
  '.OOOOOOOOOOOOOO.',
];

const SPRITE_DRAGOON_F1: string[] = [
  'OO...OOOOOO...OO',
  'OGGOOGRWWWGOOGGO',
  '.OGGOOBBBBBOOGG.',
  '..OGGMBWWBMGGO..',
  '...OMBRWWWRMO...',
  '..OOGGGGGGGGOO..',
  '.OGGBBWWWWBBGGO.',
  '.OGMBBRWWRBBMGO.',
  '.OOMBBBBBBBBMOO.',
  '..OGMBBGGGBBMGO.',
  '..OMBBBBBBBBBMO.',
  '...OMMMGGMMMO...',
  '..OOOGGGGGGOOO..',
  '.OGBBBBBBBBBBGO.',
  '.OSSSSSSSSSSSSO.',
  '.OOOOOOOOOOOOOO.',
];

const PIECE_MATRICES: Record<PieceType, [string[], string[]]> = {
  p: [SPRITE_PAWN_F0, SPRITE_PAWN_F1],
  n: [SPRITE_KNIGHT_F0, SPRITE_KNIGHT_F1],
  b: [SPRITE_BISHOP_F0, SPRITE_BISHOP_F1],
  c: [SPRITE_CHAMPION_F0, SPRITE_CHAMPION_F1],
  v: [SPRITE_VALKYRIE_F0, SPRITE_VALKYRIE_F1],
  l: [SPRITE_LANCER_F0, SPRITE_LANCER_F1],
  r: [SPRITE_ROOK_F0, SPRITE_ROOK_F1],
  s: [SPRITE_SENTINEL_F0, SPRITE_SENTINEL_F1],
  a: [SPRITE_ARCANIST_F0, SPRITE_ARCANIST_F1],
  d: [SPRITE_DRAGOON_F0, SPRITE_DRAGOON_F1],
  q: [SPRITE_QUEEN_F0, SPRITE_QUEEN_F1],
  k: [SPRITE_KING_F0, SPRITE_KING_F1],
};

const PALETTES: Record<PieceColor, Record<string, string>> = {
  w: {
    O: '#161224',
    B: '#fbf6ea',
    b: '#fbf6ea',
    M: '#ded0b6',
    S: '#a69474',
    G: '#f5b83d',
    D: '#9c6514',
    R: '#3be8ff',
    r: '#3be8ff',
    W: '#ffffff',
    '0': '#161224',
  },
  b: {
    O: '#09070f',
    B: '#4a4168',
    b: '#4a4168',
    M: '#302947',
    S: '#1c172b',
    G: '#b469ff',
    D: '#682cb0',
    R: '#ff3b7d',
    r: '#ff3b7d',
    W: '#ffd6e7',
    '0': '#09070f',
  },
};

const spriteCache = new Map<string, HTMLCanvasElement>();

export function getPieceSpriteCanvas(
  color: PieceColor,
  type: PieceType,
  frame: 0 | 1,
  whiteFlash = false
): HTMLCanvasElement {
  const key = `${color}_${type}_${frame}_${whiteFlash ? 'flash' : 'norm'}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const matrix = PIECE_MATRICES[type][frame];
  const palette = PALETTES[color];

  for (let y = 0; y < 16; y++) {
    const row = matrix[y];
    for (let x = 0; x < 16; x++) {
      const ch = row[x];
      if (!ch || ch === '.') continue;
      if (whiteFlash) {
        ctx.fillStyle = ch === 'O' ? '#f5b83d' : '#ffffff';
      } else {
        ctx.fillStyle = palette[ch] || '#ffffff';
      }
      ctx.fillRect(x, y, 1, 1);
    }
  }

  spriteCache.set(key, canvas);
  return canvas;
}

/**
 * Zero-GC Pooled Particle Ring Buffer for 60fps Canvas Effects
 */
export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  age: number;
  life: number;
  gravity: number;
}

const MAX_PARTICLES = 256;

export class ParticlePool {
  readonly pool: Particle[];
  private cursor = 0;

  constructor() {
    this.pool = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 3,
      color: '#f5b83d',
      alpha: 1,
      age: 0,
      life: 1,
      gravity: 0,
    }));
  }

  spawn(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    life: number,
    gravity = 0
  ): void {
    const p = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.color = color;
    p.alpha = 1;
    p.age = 0;
    p.life = life;
    p.gravity = gravity;
  }

  spawnBurst(
    x: number,
    y: number,
    count: number,
    colors: string[],
    speedMin: number,
    speedMax: number,
    sizeMin: number,
    sizeMax: number,
    lifeMin: number,
    lifeMax: number,
    gravity = 140
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      const size = Math.round(sizeMin + Math.random() * (sizeMax - sizeMin));
      const life = lifeMin + Math.random() * (lifeMax - lifeMin);
      const color = colors[i % colors.length];
      this.spawn(
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 35,
        size,
        color,
        life,
        gravity
      );
    }
  }

  update(dt: number): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha = Math.max(0, 1 - p.age / p.life);
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      // Snap to integer pixel coordinates for authentic pixel-art feel
      ctx.fillRect(Math.round(p.x - p.size * 0.5), Math.round(p.y - p.size * 0.5), p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }
}
