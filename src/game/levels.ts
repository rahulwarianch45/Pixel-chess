import { BoardThemeId } from './boards';
import { DifficultyMode, PieceType } from './chessEngine';

export interface ArmyPreset {
  id: string;
  label: string;
  backRank: PieceType[];
}

export const CLASSIC_BACK_RANK: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];

export const ARMY_PRESETS: ArmyPreset[] = [
  {
    id: 'classic',
    label: 'Classic',
    backRank: ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'],
  },
  {
    id: 'vanguard',
    label: 'Valkyrie',
    backRank: ['r', 'v', 'c', 'q', 'k', 'b', 'v', 'r'],
  },
  {
    id: 'phalanx',
    label: 'Sentinel',
    backRank: ['s', 'n', 'c', 'q', 'k', 'c', 'n', 's'],
  },
  {
    id: 'conclave',
    label: 'Arcane',
    backRank: ['s', 'v', 'a', 'q', 'k', 'a', 'v', 's'],
  },
  {
    id: 'lancers',
    label: 'Lancer',
    backRank: ['r', 'l', 'c', 'q', 'k', 'b', 'l', 'r'],
  },
  {
    id: 'dragoons',
    label: 'Dragoon',
    backRank: ['s', 'l', 'b', 'd', 'k', 'b', 'l', 's'],
  },
];

export interface CampaignChapter {
  chapter: number;
  roman: string;
  title: string;
  levelRange: [number, number];
}

export const CAMPAIGN_CHAPTERS: CampaignChapter[] = [
  { chapter: 1, roman: 'I', title: 'Sanctum Outskirts', levelRange: [1, 5] },
  { chapter: 2, roman: 'II', title: 'Frontier Citadels', levelRange: [6, 10] },
  { chapter: 3, roman: 'III', title: 'Elemental Crucible', levelRange: [11, 15] },
  { chapter: 4, roman: 'IV', title: 'Obsidian Vanguard', levelRange: [16, 20] },
  { chapter: 5, roman: 'V', title: 'Crimson Ascendancy', levelRange: [21, 25] },
  { chapter: 6, roman: 'VI', title: 'Astral Dominion', levelRange: [26, 30] },
];

export interface CampaignLevel {
  id: number;
  chapter: number;
  chapterName: string;
  name: string;
  realmTitle: string;
  bossName: string;
  bossTitle: string;
  difficulty: DifficultyMode;
  boardTheme: BoardThemeId;
  backRank: PieceType[]; // 8 pieces symmetrically mirrored for White & Black
  startingMana: number;
  aiCanCastPowers: boolean;
  summary: string;
}

export const CAMPAIGN_LEVELS: CampaignLevel[] = [
  // =========================================================================
  // CHAPTER I: SANCTUM OUTSKIRTS (Levels 1–5) — Apprentice Foundations
  // =========================================================================
  {
    id: 1,
    chapter: 1,
    chapterName: 'Sanctum Outskirts',
    name: 'Sanctum Courtyard',
    realmTitle: 'Level 1 · Obsidian Sanctum',
    bossName: 'Captain Vael',
    bossTitle: 'Onyx Vanguard',
    difficulty: 'apprentice',
    boardTheme: 'obsidian_sanctum',
    backRank: ['r', 'n', 'c', 'q', 'k', 'v', 'n', 'r'],
    startingMana: 3,
    aiCanCastPowers: false,
    summary: 'Champion & Valkyrie vanguard · Apprentice AI',
  },
  {
    id: 2,
    chapter: 1,
    chapterName: 'Sanctum Outskirts',
    name: 'Emerald Ramparts',
    realmTitle: 'Level 2 · Emerald Citadel',
    bossName: 'Warden Sylva',
    bossTitle: 'Briar Sentinel',
    difficulty: 'apprentice',
    boardTheme: 'emerald_citadel',
    backRank: ['s', 'n', 'b', 'q', 'k', 'b', 'n', 's'],
    startingMana: 3,
    aiCanCastPowers: false,
    summary: 'Twin Sentinels anchor the flanks · Apprentice AI',
  },
  {
    id: 3,
    chapter: 1,
    chapterName: 'Sanctum Outskirts',
    name: 'Sunspire Dunes',
    realmTitle: 'Level 3 · Sunspire Oasis',
    bossName: 'Vizier Solarius',
    bossTitle: 'Mirage Tactician',
    difficulty: 'apprentice',
    boardTheme: 'sunspire_oasis',
    backRank: ['r', 'v', 'b', 'q', 'k', 'b', 'v', 'r'],
    startingMana: 3,
    aiCanCastPowers: false,
    summary: 'Valkyrie wing skirmishers · Apprentice AI',
  },
  {
    id: 4,
    chapter: 1,
    chapterName: 'Sanctum Outskirts',
    name: 'Glacial Watchtower',
    realmTitle: 'Level 4 · Frostspire Glacier',
    bossName: 'Scout Rime',
    bossTitle: 'Frostbound Ranger',
    difficulty: 'apprentice',
    boardTheme: 'frostspire_glacier',
    backRank: ['r', 'n', 'c', 'q', 'k', 'c', 'n', 'r'],
    startingMana: 3,
    aiCanCastPowers: true,
    summary: 'Twin Champions & enemy spells · Apprentice AI',
  },
  {
    id: 5,
    chapter: 1,
    chapterName: 'Sanctum Outskirts',
    name: 'Coral Shallows',
    realmTitle: 'Level 5 · Abyssal Trench',
    bossName: 'Corsair Maelis',
    bossTitle: 'Tideblade Captain',
    difficulty: 'apprentice',
    boardTheme: 'abyssal_trench',
    backRank: ['s', 'v', 'b', 'q', 'k', 'a', 'n', 's'],
    startingMana: 3,
    aiCanCastPowers: true,
    summary: 'Arcanist rays & Sentinel guard · Apprentice AI',
  },

  // =========================================================================
  // CHAPTER II: FRONTIER CITADELS (Levels 6–10) — Apprentice -> Tactician
  // =========================================================================
  {
    id: 6,
    chapter: 2,
    chapterName: 'Frontier Citadels',
    name: 'Cinder Gatehouse',
    realmTitle: 'Level 6 · Cinderforge Caldera',
    bossName: 'Smith Kaelen',
    bossTitle: 'Anvil Warden',
    difficulty: 'apprentice',
    boardTheme: 'cinderforge_caldera',
    backRank: ['r', 'c', 'b', 'q', 'k', 'b', 'c', 'r'],
    startingMana: 3,
    aiCanCastPowers: true,
    summary: 'Armored Champion vanguard · Apprentice AI',
  },
  {
    id: 7,
    chapter: 2,
    chapterName: 'Frontier Citadels',
    name: 'Scarlet Cloister',
    realmTitle: 'Level 7 · Crimson Bastion',
    bossName: 'Prelate Valen',
    bossTitle: 'Bloodmoon Cleric',
    difficulty: 'apprentice',
    boardTheme: 'crimson_bastion',
    backRank: ['r', 'n', 'a', 'q', 'k', 'b', 'v', 'r'],
    startingMana: 3,
    aiCanCastPowers: true,
    summary: 'Arcanist & Valkyrie court · Apprentice AI',
  },
  {
    id: 8,
    chapter: 2,
    chapterName: 'Frontier Citadels',
    name: 'Starfall Terrace',
    realmTitle: 'Level 8 · Astral Nexus',
    bossName: 'Seer Lyra',
    bossTitle: 'Celestial Novice',
    difficulty: 'tactician',
    boardTheme: 'astral_nexus',
    backRank: ['s', 'n', 'a', 'q', 'k', 'a', 'n', 's'],
    startingMana: 4,
    aiCanCastPowers: true,
    summary: 'Twin Arcanist crossfire · Tactician AI',
  },
  {
    id: 9,
    chapter: 2,
    chapterName: 'Frontier Citadels',
    name: 'Gilded Keep',
    realmTitle: 'Level 9 · Obsidian Sanctum',
    bossName: 'Marshal Thorne',
    bossTitle: 'Sanctum Shield',
    difficulty: 'tactician',
    boardTheme: 'obsidian_sanctum',
    backRank: ['s', 'v', 'c', 'q', 'k', 'b', 'v', 's'],
    startingMana: 4,
    aiCanCastPowers: true,
    summary: 'Sentinel & Valkyrie phalanx · Tactician AI',
  },
  {
    id: 10,
    chapter: 2,
    chapterName: 'Frontier Citadels',
    name: 'Verdant Spire',
    realmTitle: 'Level 10 · Emerald Citadel',
    bossName: 'Archdruid Rowan',
    bossTitle: 'Canopy Sovereign',
    difficulty: 'tactician',
    boardTheme: 'emerald_citadel',
    backRank: ['r', 'v', 'c', 'q', 'k', 'c', 'v', 'r'],
    startingMana: 4,
    aiCanCastPowers: true,
    summary: 'Chapter II Boss · Dual leaper court · Tactician AI',
  },

  // =========================================================================
  // CHAPTER III: ELEMENTAL CRUCIBLE (Levels 11–15) — Tactician Trials
  // =========================================================================
  {
    id: 11,
    chapter: 3,
    chapterName: 'Elemental Crucible',
    name: 'Mirage Pavilion',
    realmTitle: 'Level 11 · Sunspire Oasis',
    bossName: 'Nomad Tariq',
    bossTitle: 'Dune Lancer',
    difficulty: 'tactician',
    boardTheme: 'sunspire_oasis',
    backRank: ['r', 'v', 'a', 'q', 'k', 'b', 'v', 'r'],
    startingMana: 4,
    aiCanCastPowers: true,
    summary: 'Swift desert cavalry & rays · Tactician AI',
  },
  {
    id: 12,
    chapter: 3,
    chapterName: 'Elemental Crucible',
    name: 'Frostspire Summit',
    realmTitle: 'Level 12 · Frostspire Glacier',
    bossName: 'Archmage Borealis',
    bossTitle: 'Glacial Oracle',
    difficulty: 'tactician',
    boardTheme: 'frostspire_glacier',
    backRank: ['r', 'c', 'a', 'q', 'k', 'a', 'c', 'r'],
    startingMana: 4,
    aiCanCastPowers: true,
    summary: 'Twin Arcanists & Frostbind · Tactician AI',
  },
  {
    id: 13,
    chapter: 3,
    chapterName: 'Elemental Crucible',
    name: 'Sunken Leviathan Reef',
    realmTitle: 'Level 13 · Abyssal Trench',
    bossName: 'Tidecaller Nerissa',
    bossTitle: 'Abyssal Siren',
    difficulty: 'tactician',
    boardTheme: 'abyssal_trench',
    backRank: ['s', 'v', 'c', 'q', 'k', 'c', 'v', 's'],
    startingMana: 4,
    aiCanCastPowers: true,
    summary: 'Sentinel wall & Tempest Gales · Tactician AI',
  },
  {
    id: 14,
    chapter: 3,
    chapterName: 'Elemental Crucible',
    name: 'Magma Conduit',
    realmTitle: 'Level 14 · Cinderforge Caldera',
    bossName: 'Pyromancer Ash',
    bossTitle: 'Ember Weaver',
    difficulty: 'tactician',
    boardTheme: 'cinderforge_caldera',
    backRank: ['a', 'n', 'c', 'q', 'k', 'c', 'n', 'a'],
    startingMana: 4,
    aiCanCastPowers: true,
    summary: 'Corner Arcanist batteries · Tactician AI',
  },
  {
    id: 15,
    chapter: 3,
    chapterName: 'Elemental Crucible',
    name: 'Basalt Foundry',
    realmTitle: 'Level 15 · Cinderforge Caldera',
    bossName: 'Forgelord Ignis',
    bossTitle: 'Molten Juggernaut',
    difficulty: 'tactician',
    boardTheme: 'cinderforge_caldera',
    backRank: ['s', 'c', 'a', 'q', 'k', 'a', 'c', 's'],
    startingMana: 4,
    aiCanCastPowers: true,
    summary: 'Chapter III Boss · Heavy forge line · Tactician AI',
  },

  // =========================================================================
  // CHAPTER IV: OBSIDIAN VANGUARD (Levels 16–20) — Tactician -> Grandmaster
  // =========================================================================
  {
    id: 16,
    chapter: 4,
    chapterName: 'Obsidian Vanguard',
    name: 'Twilight Catacombs',
    realmTitle: 'Level 16 · Obsidian Sanctum',
    bossName: 'Warden Moros',
    bossTitle: 'Crypt Sentinel',
    difficulty: 'tactician',
    boardTheme: 'obsidian_sanctum',
    backRank: ['s', 'v', 'a', 'q', 'k', 'c', 'v', 's'],
    startingMana: 4,
    aiCanCastPowers: true,
    summary: 'Balanced shadow bastion · Tactician AI',
  },
  {
    id: 17,
    chapter: 4,
    chapterName: 'Obsidian Vanguard',
    name: 'Sylvan Shadowglen',
    realmTitle: 'Level 17 · Emerald Citadel',
    bossName: 'Huntress Veyra',
    bossTitle: 'Thorn Valkyrie',
    difficulty: 'tactician',
    boardTheme: 'emerald_citadel',
    backRank: ['r', 'v', 'v', 'q', 'k', 'a', 'c', 'r'],
    startingMana: 4,
    aiCanCastPowers: true,
    summary: 'Twin Valkyrie ambush wing · Tactician AI',
  },
  {
    id: 18,
    chapter: 4,
    chapterName: 'Obsidian Vanguard',
    name: 'Solar Obelisk',
    realmTitle: 'Level 18 · Sunspire Oasis',
    bossName: 'Pharaoh Khepri',
    bossTitle: 'Gilded Sovereign',
    difficulty: 'grandmaster',
    boardTheme: 'sunspire_oasis',
    backRank: ['s', 'c', 'a', 'q', 'k', 'a', 'v', 's'],
    startingMana: 4,
    aiCanCastPowers: true,
    summary: 'First Grandmaster duel · High mana · Grandmaster AI',
  },
  {
    id: 19,
    chapter: 4,
    chapterName: 'Obsidian Vanguard',
    name: 'Rimeheart Citadel',
    realmTitle: 'Level 19 · Frostspire Glacier',
    bossName: 'Jarl Skadi',
    bossTitle: 'Winter Warlord',
    difficulty: 'grandmaster',
    boardTheme: 'frostspire_glacier',
    backRank: ['s', 'v', 'c', 'q', 'k', 'a', 'v', 's'],
    startingMana: 5,
    aiCanCastPowers: true,
    summary: 'Glacial warband & Frostbind · Grandmaster AI',
  },
  {
    id: 20,
    chapter: 4,
    chapterName: 'Obsidian Vanguard',
    name: 'Kraken Abyss',
    realmTitle: 'Level 20 · Abyssal Trench',
    bossName: 'Admiral Thalassa',
    bossTitle: 'Deepsea Archon',
    difficulty: 'grandmaster',
    boardTheme: 'abyssal_trench',
    backRank: ['a', 'v', 'c', 'q', 'k', 'c', 'v', 'a'],
    startingMana: 5,
    aiCanCastPowers: true,
    summary: 'Chapter IV Boss · Twin flank Arcanists · Grandmaster AI',
  },

  // =========================================================================
  // CHAPTER V: CRIMSON ASCENDANCY (Levels 21–25) — Grandmaster Gauntlet
  // =========================================================================
  {
    id: 21,
    chapter: 5,
    chapterName: 'Crimson Ascendancy',
    name: 'Bloodmoon Cathedral',
    realmTitle: 'Level 21 · Crimson Bastion',
    bossName: 'Inquisitor Carmilla',
    bossTitle: 'Scarlet Archon',
    difficulty: 'grandmaster',
    boardTheme: 'crimson_bastion',
    backRank: ['r', 'v', 'a', 'q', 'k', 'a', 'v', 'r'],
    startingMana: 5,
    aiCanCastPowers: true,
    summary: 'Crimson Court & Arcane Strikes · Grandmaster AI',
  },
  {
    id: 22,
    chapter: 5,
    chapterName: 'Crimson Ascendancy',
    name: 'Velvet Cloister',
    realmTitle: 'Level 22 · Crimson Bastion',
    bossName: 'Countess Sanguina',
    bossTitle: 'Nightblade Matron',
    difficulty: 'grandmaster',
    boardTheme: 'crimson_bastion',
    backRank: ['s', 'v', 'a', 'q', 'k', 'a', 'v', 's'],
    startingMana: 5,
    aiCanCastPowers: true,
    summary: 'Elite Sentinel-Valkyrie guard · Grandmaster AI',
  },
  {
    id: 23,
    chapter: 5,
    chapterName: 'Crimson Ascendancy',
    name: 'Obsidian Crucible',
    realmTitle: 'Level 23 · Cinderforge Caldera',
    bossName: 'Centurion Vulcan',
    bossTitle: 'Ashbringer',
    difficulty: 'grandmaster',
    boardTheme: 'cinderforge_caldera',
    backRank: ['a', 'c', 'a', 'q', 'k', 'c', 'v', 's'],
    startingMana: 5,
    aiCanCastPowers: true,
    summary: 'Volcanic siege & Solar Smite · Grandmaster AI',
  },
  {
    id: 24,
    chapter: 5,
    chapterName: 'Crimson Ascendancy',
    name: 'Sanctum Vault',
    realmTitle: 'Level 24 · Obsidian Sanctum',
    bossName: 'Templar Draven',
    bossTitle: 'Onyx Grandknight',
    difficulty: 'grandmaster',
    boardTheme: 'obsidian_sanctum',
    backRank: ['s', 'c', 'v', 'q', 'k', 'v', 'c', 's'],
    startingMana: 5,
    aiCanCastPowers: true,
    summary: 'Unbreakable bastion knights · Grandmaster AI',
  },
  {
    id: 25,
    chapter: 5,
    chapterName: 'Crimson Ascendancy',
    name: 'Scarlet Throne',
    realmTitle: 'Level 25 · Crimson Bastion',
    bossName: 'Lord Alucard',
    bossTitle: 'Crimson Sovereign',
    difficulty: 'grandmaster',
    boardTheme: 'crimson_bastion',
    backRank: ['a', 'v', 'a', 'q', 'k', 'a', 'v', 'a'],
    startingMana: 5,
    aiCanCastPowers: true,
    summary: 'Chapter V Boss · Quad-Arcanist court · Grandmaster AI',
  },

  // =========================================================================
  // CHAPTER VI: ASTRAL DOMINION (Levels 26–30) — Sovereign Endgame
  // =========================================================================
  {
    id: 26,
    chapter: 6,
    chapterName: 'Astral Dominion',
    name: 'Emerald Leyline',
    realmTitle: 'Level 26 · Emerald Citadel',
    bossName: 'Oracle Eldrin',
    bossTitle: 'Starweaver',
    difficulty: 'grandmaster',
    boardTheme: 'emerald_citadel',
    backRank: ['s', 'v', 'a', 'q', 'k', 'a', 'c', 's'],
    startingMana: 5,
    aiCanCastPowers: true,
    summary: 'Leyline convergence duel · Grandmaster AI',
  },
  {
    id: 27,
    chapter: 6,
    chapterName: 'Astral Dominion',
    name: 'Celestial Observatory',
    realmTitle: 'Level 27 · Frostspire Glacier',
    bossName: 'Magister Vesper',
    bossTitle: 'Starfrost Archon',
    difficulty: 'grandmaster',
    boardTheme: 'frostspire_glacier',
    backRank: ['a', 'c', 'v', 'q', 'k', 'a', 'v', 's'],
    startingMana: 5,
    aiCanCastPowers: true,
    summary: 'High-mana astral tactics · Grandmaster AI',
  },
  {
    id: 28,
    chapter: 6,
    chapterName: 'Astral Dominion',
    name: 'Void Horizon',
    realmTitle: 'Level 28 · Abyssal Trench',
    bossName: 'Harbinger Nyx',
    bossTitle: 'Rift Leviathan',
    difficulty: 'grandmaster',
    boardTheme: 'abyssal_trench',
    backRank: ['a', 'v', 'a', 'q', 'k', 'c', 'v', 'a'],
    startingMana: 6,
    aiCanCastPowers: true,
    summary: 'Full 6-Mana opening clash · Grandmaster AI',
  },
  {
    id: 29,
    chapter: 6,
    chapterName: 'Astral Dominion',
    name: 'Eclipse Spire',
    realmTitle: 'Level 29 · Astral Nexus',
    bossName: 'Matriarch Nocturna',
    bossTitle: 'Eclipse Witch-Queen',
    difficulty: 'grandmaster',
    boardTheme: 'astral_nexus',
    backRank: ['s', 'a', 'v', 'q', 'k', 'v', 'a', 's'],
    startingMana: 6,
    aiCanCastPowers: true,
    summary: 'Penultimate royal court · Grandmaster AI',
  },
  {
    id: 30,
    chapter: 6,
    chapterName: 'Astral Dominion',
    name: 'Throne of the Astral Nexus',
    realmTitle: 'Level 30 · Astral Nexus',
    bossName: 'Arch-Lich Malakor',
    bossTitle: 'Umbralis Sovereign',
    difficulty: 'grandmaster',
    boardTheme: 'astral_nexus',
    backRank: ['a', 'v', 's', 'q', 'k', 's', 'v', 'a'],
    startingMana: 6,
    aiCanCastPowers: true,
    summary: 'Final Level 30 Sovereign Duel · Grandmaster AI',
  },
];

export const TOTAL_CAMPAIGN_LEVELS = CAMPAIGN_LEVELS.length;

const STORAGE_KEY = 'aetheria_gambit_highest_level_v2';

export function loadHighestUnlockedLevel(): number {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? parseInt(raw, 10) : 1;
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= CAMPAIGN_LEVELS.length) {
      return parsed;
    }
  } catch {
    // Ignore storage errors in sandboxed iframes
  }
  return 1;
}

export function saveHighestUnlockedLevel(levelId: number): number {
  const clamped = Math.max(1, Math.min(CAMPAIGN_LEVELS.length, Math.floor(levelId)));
  if (typeof window !== 'undefined') {
    try {
      const current = loadHighestUnlockedLevel();
      const next = Math.max(current, clamped);
      window.localStorage.setItem(STORAGE_KEY, String(next));
      return next;
    } catch {
      return clamped;
    }
  }
  return clamped;
}

export function getCampaignLevel(id: number): CampaignLevel {
  return CAMPAIGN_LEVELS.find((lvl) => lvl.id === id) ?? CAMPAIGN_LEVELS[0];
}

export function getLevelsByChapter(chapter: number): CampaignLevel[] {
  return CAMPAIGN_LEVELS.filter((lvl) => lvl.chapter === chapter);
}

export function getChapterForLevel(levelId: number): number {
  const lvl = getCampaignLevel(levelId);
  return lvl.chapter;
}
