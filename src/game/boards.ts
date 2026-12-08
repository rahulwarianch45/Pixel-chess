export type BoardThemeId =
  | 'obsidian_sanctum'
  | 'emerald_citadel'
  | 'sunspire_oasis'
  | 'frostspire_glacier'
  | 'abyssal_trench'
  | 'cinderforge_caldera'
  | 'crimson_bastion'
  | 'astral_nexus';

export interface BoardTheme {
  id: BoardThemeId;
  name: string;
  subtitle: string;
  backdropBg: string;
  brickBg: string;
  frameOuter: string;
  frameInner: string;
  frameAccent: string;
  studColor: string;
  coordColor: string;
  lightTile: string;
  lightBevelTop: string;
  lightBevelBottom: string;
  darkTile: string;
  darkBevelTop: string;
  darkBevelBottom: string;
  ambientParticleColors: string[];
  ambientDriftVy: [number, number]; // [minVy, maxVy]
  ambientGravity: number;
  runeAccent: string;
}

export const BOARD_THEMES: BoardTheme[] = [
  {
    id: 'obsidian_sanctum',
    name: 'Obsidian Sanctum',
    subtitle: 'Gilded Stone & Torchlight',
    backdropBg: '#0b0a10',
    brickBg: '#110f1a',
    frameOuter: '#07050c',
    frameInner: '#1b162a',
    frameAccent: '#d99b26',
    studColor: '#f5b83d',
    coordColor: '#bfa882',
    lightTile: '#d8c7a6',
    lightBevelTop: '#e8dac0',
    lightBevelBottom: '#baa582',
    darkTile: '#352d4d',
    darkBevelTop: '#433961',
    darkBevelBottom: '#241e36',
    ambientParticleColors: ['#f5b83d', '#ff6b35', '#ffd97d'],
    ambientDriftVy: [-68, -28],
    ambientGravity: -8,
    runeAccent: '#3be8ff',
  },
  {
    id: 'emerald_citadel',
    name: 'Emerald Citadel',
    subtitle: 'Elven Marble & Forest Jade',
    backdropBg: '#07110d',
    brickBg: '#0c1c15',
    frameOuter: '#040a07',
    frameInner: '#13281e',
    frameAccent: '#52b788',
    studColor: '#95d5b2',
    coordColor: '#a3c9b3',
    lightTile: '#d3dec9',
    lightBevelTop: '#e6eee0',
    lightBevelBottom: '#aebda2',
    darkTile: '#234a39',
    darkBevelTop: '#2e604b',
    darkBevelBottom: '#163326',
    ambientParticleColors: ['#74c69d', '#d8f3dc', '#f5b83d'],
    ambientDriftVy: [-34, -12],
    ambientGravity: -3,
    runeAccent: '#74c69d',
  },
  {
    id: 'sunspire_oasis',
    name: 'Sunspire Oasis',
    subtitle: 'Desert Sandstone & Lapis',
    backdropBg: '#140f08',
    brickBg: '#1f170d',
    frameOuter: '#0a0704',
    frameInner: '#302212',
    frameAccent: '#eab308',
    studColor: '#fde047',
    coordColor: '#e5cca1',
    lightTile: '#ebd8b0',
    lightBevelTop: '#f7e9ca',
    lightBevelBottom: '#ccb383',
    darkTile: '#264b73',
    darkBevelTop: '#336396',
    darkBevelBottom: '#193352',
    ambientParticleColors: ['#fde047', '#f59e0b', '#fef08a'],
    ambientDriftVy: [-22, -6],
    ambientGravity: -2,
    runeAccent: '#fbbf24',
  },
  {
    id: 'frostspire_glacier',
    name: 'Frostspire Glacier',
    subtitle: 'Glacial Ice & Fjord Sapphire',
    backdropBg: '#080e17',
    brickBg: '#0d1726',
    frameOuter: '#04080f',
    frameInner: '#132238',
    frameAccent: '#67d4ff',
    studColor: '#bae8ff',
    coordColor: '#9ec4db',
    lightTile: '#d4e6f1',
    lightBevelTop: '#ebf5fb',
    lightBevelBottom: '#aecbe0',
    darkTile: '#284666',
    darkBevelTop: '#355c85',
    darkBevelBottom: '#1b314a',
    ambientParticleColors: ['#bae8ff', '#ffffff', '#67d4ff'],
    ambientDriftVy: [18, 46],
    ambientGravity: 4,
    runeAccent: '#67d4ff',
  },
  {
    id: 'abyssal_trench',
    name: 'Abyssal Trench',
    subtitle: 'Coral Pearl & Sunken Teal',
    backdropBg: '#051014',
    brickBg: '#081b21',
    frameOuter: '#02080a',
    frameInner: '#0e2c36',
    frameAccent: '#2dd4bf',
    studColor: '#99f6e4',
    coordColor: '#99d5cf',
    lightTile: '#cce3de',
    lightBevelTop: '#e3f2ef',
    lightBevelBottom: '#a2c4bd',
    darkTile: '#134e5e',
    darkBevelTop: '#1b667a',
    darkBevelBottom: '#0b3440',
    ambientParticleColors: ['#2dd4bf', '#99f6e4', '#38bdf8'],
    ambientDriftVy: [-48, -18],
    ambientGravity: -6,
    runeAccent: '#2dd4bf',
  },
  {
    id: 'cinderforge_caldera',
    name: 'Cinderforge Caldera',
    subtitle: 'Volcanic Basalt & Molten Bronze',
    backdropBg: '#120908',
    brickBg: '#1c0f0d',
    frameOuter: '#090404',
    frameInner: '#2b1612',
    frameAccent: '#ea6a2f',
    studColor: '#ff9b54',
    coordColor: '#cfa48e',
    lightTile: '#d4b59e',
    lightBevelTop: '#e6cab5',
    lightBevelBottom: '#b08f78',
    darkTile: '#4a2520',
    darkBevelTop: '#61322b',
    darkBevelBottom: '#331713',
    ambientParticleColors: ['#ff5400', '#ff9e00', '#ffbd00'],
    ambientDriftVy: [-84, -36],
    ambientGravity: -12,
    runeAccent: '#ff9b54',
  },
  {
    id: 'crimson_bastion',
    name: 'Crimson Bastion',
    subtitle: 'Ivory Bone & Bloodmoon Velvet',
    backdropBg: '#13070b',
    brickBg: '#1f0c12',
    frameOuter: '#0a0305',
    frameInner: '#2e121b',
    frameAccent: '#f43f5e',
    studColor: '#fda4af',
    coordColor: '#d9a7b0',
    lightTile: '#e3d5d8',
    lightBevelTop: '#f2e8ea',
    lightBevelBottom: '#c2aeb3',
    darkTile: '#591c2b',
    darkBevelTop: '#732639',
    darkBevelBottom: '#3d111c',
    ambientParticleColors: ['#fb7185', '#f43f5e', '#fde047'],
    ambientDriftVy: [-52, -20],
    ambientGravity: -5,
    runeAccent: '#fb7185',
  },
  {
    id: 'astral_nexus',
    name: 'Astral Nexus',
    subtitle: 'Starlit Ivory & Cosmic Void',
    backdropBg: '#080614',
    brickBg: '#100c24',
    frameOuter: '#04030a',
    frameInner: '#1b1438',
    frameAccent: '#c084fc',
    studColor: '#f0abfc',
    coordColor: '#c4b5fd',
    lightTile: '#dcd6ed',
    lightBevelTop: '#eeebfa',
    lightBevelBottom: '#b7aed4',
    darkTile: '#2d2159',
    darkBevelTop: '#3d2e75',
    darkBevelBottom: '#1e153d',
    ambientParticleColors: ['#c084fc', '#3be8ff', '#fde047'],
    ambientDriftVy: [-24, 16],
    ambientGravity: 0,
    runeAccent: '#e879f9',
  },
];

export function getBoardTheme(id: BoardThemeId): BoardTheme {
  return BOARD_THEMES.find((b) => b.id === id) ?? BOARD_THEMES[0];
}
