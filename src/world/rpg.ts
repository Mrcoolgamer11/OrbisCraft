import type { BiomeId } from './biomes';
import { BLOCK, type BlockId } from './blocks';

export interface CraftingRecipe {
  id: string;
  name: string;
  description: string;
  minLevel: number;
  ingredients: { blockId: BlockId; count: number }[];
  outputBlockId?: BlockId;
  outputCount: number;
  toolUpgradeTier?: number; // 1 = Stein, 2 = Gold, 3 = Tiefenschiefer
  xpReward: number;
}

export interface QuestReward {
  xp: number;
  items: { blockId: BlockId; count: number }[];
}

export type QuestKind =
  | 'mine_block'
  | 'mine_any_underground'
  | 'place_any'
  | 'craft_count'
  | 'visit_biome_and_mine';

export interface QuestDefinition {
  id: string;
  npcId: string;
  title: string;
  description: string;
  dialogOffer: string;
  dialogComplete: string;
  kind: QuestKind;
  targetBlocks?: BlockId[];
  targetBiome?: BiomeId;
  targetCount: number;
  reward: QuestReward;
}

export interface NpcDefinition {
  id: string;
  name: string;
  role: string;
  faction: string;
  biome: BiomeId;
  greeting: string;
  offsetX: number;
  offsetZ: number;
  palette: {
    skin: string;
    tunic: string;
    accent: string;
    hairOrHat: string;
  };
  style: 'kweebec' | 'feran' | 'outlander' | 'artisan';
}

export type QuestStatus = 'available' | 'active' | 'ready' | 'completed';

export interface RpgState {
  level: number;
  xp: number;
  toolTier: number; // 0 = Holz, 1 = Stein, 2 = Gold, 3 = Tiefenschiefer
  inventory: Record<number, number>;
  questStatus: Record<string, QuestStatus>;
  questProgress: Record<string, number>;
  trackedQuestId: string | null;
  totalMined: number;
  totalPlaced: number;
  totalCrafted: number;
}

export const TOOL_NAMES = ['Holz-Spitzhacke', 'Stein-Spitzhacke', 'Gold-Spitzhacke', 'Tiefenschiefer-Spitzhacke'];

export const NPCS: NpcDefinition[] = [
  {
    id: 'bramble',
    name: 'Ältester Bramble',
    role: 'Hüter des Hains',
    faction: 'Kweebecs',
    biome: 'emerald_grove',
    greeting:
      'Willkommen im Smaragdhain, Wanderer! Unsere Baumhäuser brauchen frisches Weichholz und Licht aus den Höhlen.',
    offsetX: -5,
    offsetZ: 6,
    palette: {
      skin: '#7c5838',
      tunic: '#4c8f43',
      accent: '#d6b663',
      hairOrHat: '#348ea3',
    },
    style: 'kweebec',
  },
  {
    id: 'kora',
    name: 'Baumeisterin Kora',
    role: 'Handwerkerin',
    faction: 'Orbis-Gilde',
    biome: 'emerald_grove',
    greeting:
      'Mit den richtigen Rezepten formst du aus einfachem Holz und Stein prächtige Siedlungen. Probier deine Werkbank aus!',
    offsetX: 5,
    offsetZ: 6,
    palette: {
      skin: '#e0b898',
      tunic: '#355c7d',
      accent: '#e8a848',
      hairOrHat: '#5c3424',
    },
    style: 'artisan',
  },
  {
    id: 'zaria',
    name: 'Nomadin Zaria',
    role: 'Dünen-Kundschafterin',
    faction: 'Ferans',
    biome: 'howling_sands',
    greeting:
      'Die Winde der Heulenden Sande tragen Geschichten von alten Terrakotta-Canyons. Hast du Sand für unsere Oase dabei?',
    offsetX: 0,
    offsetZ: 6,
    palette: {
      skin: '#d9a46c',
      tunic: '#b85c38',
      accent: '#f0cf7b',
      hairOrHat: '#e8c488',
    },
    style: 'feran',
  },
  {
    id: 'torin',
    name: 'Späher Torin',
    role: 'Nordwacht',
    faction: 'Outlander',
    biome: 'whisperfrost',
    greeting:
      'Im Whisperfrost schneit es tief – und unter den Gipfeln winden sich alte Höhlengänge voller Golderz.',
    offsetX: -4,
    offsetZ: 6,
    palette: {
      skin: '#d9b59c',
      tunic: '#3d5166',
      accent: '#dce8f2',
      hairOrHat: '#4a3322',
    },
    style: 'outlander',
  },
];

export const QUESTS: QuestDefinition[] = [
  {
    id: 'q_wood_kweebec',
    npcId: 'bramble',
    title: 'Holz für den Smaragdhain',
    description: 'Baue 6 Weichholz-Stämme ab und bringe sie Ältestem Bramble.',
    dialogOffer:
      'Ein Sturm hat einige Äste geknickt. Kannst du 6 Weichholz-Stämme schlagen, damit wir die Kweebec-Hütte ausbessern können?',
    dialogComplete:
      'Herzlichen Dank! Diese Laternen und Reetdach-Bündel sollen dir auf deiner Reise leuchten.',
    kind: 'mine_block',
    targetBlocks: [BLOCK.SOFTWOOD_LOG],
    targetCount: 6,
    reward: {
      xp: 80,
      items: [
        { blockId: BLOCK.LANTERN, count: 6 },
        { blockId: BLOCK.THATCH_ROOF, count: 10 },
      ],
    },
  },
  {
    id: 'q_builder_home',
    npcId: 'kora',
    title: 'Erste Baukunst',
    description: 'Platziere 10 beliebige Blöcke in der Welt.',
    dialogOffer:
      'Jeder große Baumeister fängt mit dem ersten Fundament an. Platziere 10 Blöcke irgendwo in der Welt – egal ob Brücke, Mauer oder Turm!',
    dialogComplete:
      'Saubere Arbeit! Hier hast du frische Weichholz-Bretter und Erfahrung für deine nächste Stufe.',
    kind: 'place_any',
    targetCount: 10,
    reward: {
      xp: 75,
      items: [
        { blockId: BLOCK.SOFTWOOD_PLANKS, count: 14 },
        { blockId: BLOCK.GLASS, count: 6 },
      ],
    },
  },
  {
    id: 'q_craft_artisan',
    npcId: 'kora',
    title: 'Handwerk an der Werkbank',
    description: 'Stelle 2 Rezepte im Herstellungs-Menü her.',
    dialogOffer:
      'Nutze deine Rohstoffe weise! Öffne die Werkbank (I / Tab Handwerk) und stelle 2 beliebige Rezepte her.',
    dialogComplete:
      'Ausgezeichnet! Mit diesem Wissen kannst du sogar bessere Spitzhacken schmieden.',
    kind: 'craft_count',
    targetCount: 2,
    reward: {
      xp: 110,
      items: [
        { blockId: BLOCK.QUARTZITE, count: 8 },
        { blockId: BLOCK.LANTERN, count: 4 },
      ],
    },
  },
  {
    id: 'q_deep_caves',
    npcId: 'bramble',
    title: 'Schätze der Höhlentiefe',
    description: 'Steige unter Y = 11 hinab und baue 4 Tiefenschiefer, Stein oder Golderz ab.',
    dialogOffer:
      'Unter unseren Füßen erstrecken sich riesige Höhlensysteme! Wage dich hinunter unter Höhe 11 und bringe 4 Stein-, Tiefenschiefer- oder Golderzblöcke mit.',
    dialogComplete:
      'Mutig! Die Tiefen bergen gewaltige Schätze – nutze das Golderz für dein nächstes Werkzeug.',
    kind: 'mine_any_underground',
    targetBlocks: [BLOCK.STONE, BLOCK.DEEPSLATE, BLOCK.GOLD_ORE, BLOCK.SCULK, BLOCK.COBBLESTONE],
    targetCount: 4,
    reward: {
      xp: 130,
      items: [
        { blockId: BLOCK.GOLD_ORE, count: 4 },
        { blockId: BLOCK.SHINGLE_ROOF, count: 8 },
      ],
    },
  },
  {
    id: 'q_desert_feran',
    npcId: 'zaria',
    title: 'Gold der Heulenden Sande',
    description: 'Erkunde die Wüste und sammle 6 Wüstensand oder Roten Sand.',
    dialogOffer:
      'Unsere Oasen-Terrassen brauchen neuen Sandstein. Sammle 6 Sandblöcke in den Heulenden Sanden!',
    dialogComplete:
      'Die Winde sind dir gewogen! Nimm diesen Feran-Sandstein und gebrannte Terrakotta mit.',
    kind: 'visit_biome_and_mine',
    targetBiome: 'howling_sands',
    targetBlocks: [BLOCK.SAND, BLOCK.RED_SAND],
    targetCount: 6,
    reward: {
      xp: 120,
      items: [
        { blockId: BLOCK.SANDSTONE_BRICK, count: 10 },
        { blockId: BLOCK.TERRACOTTA_ORANGE, count: 6 },
      ],
    },
  },
  {
    id: 'q_frost_outlander',
    npcId: 'torin',
    title: 'Wärme im Whisperfrost',
    description: 'Sammle 6 Schneeblöcke oder Packeis in der Schneeregion.',
    dialogOffer:
      'Die Outlander schützen ihre Hütten gegen den Blizzard. Sammle 6 Schneeblöcke oder Packeis hier im Whisperfrost!',
    dialogComplete:
      'Stark gemacht! Hier sind Packeis und robuste Outlander-Planken für deinen eigenen Außenposten.',
    kind: 'visit_biome_and_mine',
    targetBiome: 'whisperfrost',
    targetBlocks: [BLOCK.SNOW, BLOCK.PACKED_ICE],
    targetCount: 6,
    reward: {
      xp: 140,
      items: [
        { blockId: BLOCK.PACKED_ICE, count: 8 },
        { blockId: BLOCK.SPRUCE_PLANKS, count: 12 },
      ],
    },
  },
];

export const CRAFTING_RECIPES: CraftingRecipe[] = [
  {
    id: 'r_softwood_planks',
    name: 'Weichholz-Bretter',
    description: 'Klassische Kweebec-Bauplanken aus Weichholz.',
    minLevel: 1,
    ingredients: [{ blockId: BLOCK.SOFTWOOD_LOG, count: 1 }],
    outputBlockId: BLOCK.SOFTWOOD_PLANKS,
    outputCount: 4,
    xpReward: 12,
  },
  {
    id: 'r_spruce_planks',
    name: 'Outlander-Planken',
    description: 'Widerstandsfähige Fichtenbretter für Schneehütten.',
    minLevel: 1,
    ingredients: [{ blockId: BLOCK.SPRUCE_LOG, count: 1 }],
    outputBlockId: BLOCK.SPRUCE_PLANKS,
    outputCount: 4,
    xpReward: 12,
  },
  {
    id: 'r_cherry_planks',
    name: 'Kirschholz-Bretter',
    description: 'Helle, rosastichige Holzbretter im Minecraft-Stil.',
    minLevel: 1,
    ingredients: [{ blockId: BLOCK.CHERRY_LOG, count: 1 }],
    outputBlockId: BLOCK.CHERRY_PLANKS,
    outputCount: 4,
    xpReward: 12,
  },
  {
    id: 'r_thatch_roof',
    name: 'Kweebec-Reetdach',
    description: 'Organisches Dachmaterial für Waldhütten.',
    minLevel: 1,
    ingredients: [
      { blockId: BLOCK.GRASS, count: 2 },
      { blockId: BLOCK.SOFTWOOD_PLANKS, count: 1 },
    ],
    outputBlockId: BLOCK.THATCH_ROOF,
    outputCount: 4,
    xpReward: 18,
  },
  {
    id: 'r_dark_timber',
    name: 'Trork-Fachwerk',
    description: 'Schweres Balkenholz für Türme und Brücken.',
    minLevel: 1,
    ingredients: [
      { blockId: BLOCK.SOFTWOOD_PLANKS, count: 2 },
      { blockId: BLOCK.STONE, count: 1 },
    ],
    outputBlockId: BLOCK.DARK_TIMBER,
    outputCount: 3,
    xpReward: 20,
  },
  {
    id: 'r_sandstone_brick',
    name: 'Feran-Sandstein',
    description: 'Verzierter Wüstenstein mit Terrakotta-Band.',
    minLevel: 1,
    ingredients: [{ blockId: BLOCK.SAND, count: 3 }],
    outputBlockId: BLOCK.SANDSTONE_BRICK,
    outputCount: 4,
    xpReward: 16,
  },
  {
    id: 'r_glass',
    name: 'Fensterglas',
    description: 'Klares Glas aus geschmolzenem Sand.',
    minLevel: 1,
    ingredients: [{ blockId: BLOCK.SAND, count: 2 }],
    outputBlockId: BLOCK.GLASS,
    outputCount: 4,
    xpReward: 15,
  },
  {
    id: 'r_shingle_roof',
    name: 'Schiefer-Schindeln',
    description: 'Steile Dachschindeln für Outlander-Häuser.',
    minLevel: 2,
    ingredients: [
      { blockId: BLOCK.STONE, count: 2 },
      { blockId: BLOCK.DEEPSLATE, count: 1 },
    ],
    outputBlockId: BLOCK.SHINGLE_ROOF,
    outputCount: 4,
    xpReward: 24,
  },
  {
    id: 'r_lantern',
    name: 'Feuerlaterne',
    description: 'Warmes Licht für Höhlen und Siedlungen.',
    minLevel: 1,
    ingredients: [
      { blockId: BLOCK.STONE, count: 2 },
      { blockId: BLOCK.DIRT, count: 1 },
    ],
    outputBlockId: BLOCK.LANTERN,
    outputCount: 3,
    xpReward: 22,
  },
  {
    id: 'r_pick_stone',
    name: 'Stein-Spitzhacke',
    description: 'Erhöht Reichweite und XP beim Abbauen (+1).',
    minLevel: 1,
    ingredients: [
      { blockId: BLOCK.STONE, count: 4 },
      { blockId: BLOCK.SOFTWOOD_PLANKS, count: 2 },
    ],
    outputCount: 1,
    toolUpgradeTier: 1,
    xpReward: 40,
  },
  {
    id: 'r_pick_gold',
    name: 'Gold-Spitzhacke',
    description: 'Meisterwerkzeug mit weiter Reichweite (+2 XP).',
    minLevel: 2,
    ingredients: [
      { blockId: BLOCK.GOLD_ORE, count: 3 },
      { blockId: BLOCK.SOFTWOOD_PLANKS, count: 2 },
    ],
    outputCount: 1,
    toolUpgradeTier: 2,
    xpReward: 65,
  },
  {
    id: 'r_pick_deepslate',
    name: 'Tiefenschiefer-Spitzhacke',
    description: 'Legendäres Werkzeug aus der Tiefe (+4 XP).',
    minLevel: 3,
    ingredients: [
      { blockId: BLOCK.DEEPSLATE, count: 6 },
      { blockId: BLOCK.GOLD_ORE, count: 2 },
    ],
    outputCount: 1,
    toolUpgradeTier: 3,
    xpReward: 95,
  },
];

export function xpForNextLevel(level: number): number {
  return 100 + (level - 1) * 70;
}

const RPG_STORAGE_KEY = 'orbiscraft_rpg_v2';

export function createDefaultRpgState(): RpgState {
  const questStatus: Record<string, QuestStatus> = {};
  const questProgress: Record<string, number> = {};
  for (const q of QUESTS) {
    questStatus[q.id] = q.id === 'q_wood_kweebec' ? 'active' : 'available';
    questProgress[q.id] = 0;
  }
  return {
    level: 1,
    xp: 0,
    toolTier: 0,
    inventory: {
      [BLOCK.GRASS]: 16,
      [BLOCK.DIRT]: 12,
      [BLOCK.STONE]: 12,
      [BLOCK.COBBLESTONE]: 12,
      [BLOCK.SOFTWOOD_LOG]: 4,
      [BLOCK.SOFTWOOD_PLANKS]: 16,
      [BLOCK.THATCH_ROOF]: 8,
      [BLOCK.SAND]: 10,
      [BLOCK.SANDSTONE_BRICK]: 8,
      [BLOCK.DARK_TIMBER]: 6,
      [BLOCK.CHERRY_PLANKS]: 8,
      [BLOCK.LANTERN]: 6,
      [BLOCK.GLASS]: 8,
    },
    questStatus,
    questProgress,
    trackedQuestId: 'q_wood_kweebec',
    totalMined: 0,
    totalPlaced: 0,
    totalCrafted: 0,
  };
}

export function loadRpgState(): RpgState {
  try {
    const raw = localStorage.getItem(RPG_STORAGE_KEY);
    if (!raw) return createDefaultRpgState();
    const parsed = JSON.parse(raw) as Partial<RpgState>;
    const def = createDefaultRpgState();
    return {
      ...def,
      ...parsed,
      inventory: { ...def.inventory, ...(parsed.inventory ?? {}) },
      questStatus: { ...def.questStatus, ...(parsed.questStatus ?? {}) },
      questProgress: { ...def.questProgress, ...(parsed.questProgress ?? {}) },
    };
  } catch {
    return createDefaultRpgState();
  }
}

export function saveRpgState(state: RpgState) {
  try {
    localStorage.setItem(RPG_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

export function grantXp(
  state: RpgState,
  amount: number,
): { next: RpgState; leveledUp: boolean } {
  let level = state.level;
  let xp = state.xp + amount;
  let leveledUp = false;
  while (xp >= xpForNextLevel(level)) {
    xp -= xpForNextLevel(level);
    level += 1;
    leveledUp = true;
  }
  return {
    next: { ...state, level, xp },
    leveledUp,
  };
}
