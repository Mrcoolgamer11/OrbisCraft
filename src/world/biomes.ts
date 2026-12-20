import { BLOCK, type BlockId } from './blocks';

export type BiomeId =
  | 'emerald_grove'
  | 'howling_sands'
  | 'whisperfrost'
  | 'devastated_lands'
  | 'cherry_grove'
  | 'lush_deep_dark';

export type TimeOfDay = 'morning' | 'day' | 'sunset' | 'night';

export interface BiomeDefinition {
  id: BiomeId;
  name: string;
  origin: 'Hytale · Zone 1' | 'Hytale · Zone 2' | 'Hytale · Zone 3' | 'Hytale · Zone 4' | 'Minecraft' | 'Minecraft · Höhle';
  element: string;
  faction: string;
  structureName: string;
  summary: string;
  palette: BlockId[];
  hotbar: BlockId[];
  skyColor: string;
  horizonColor: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  waterColor: string;
  particleColor: string;
  particleStyle: 'leaves' | 'dust' | 'snow' | 'embers' | 'petals' | 'spores';
  accentHex: string;
  waterLevel: number;
  baseHeight: number;
  heightAmp: number;
  defaultTime: TimeOfDay;
}

export const BIOMES: BiomeDefinition[] = [
  {
    id: 'emerald_grove',
    name: 'Smaragdhain',
    origin: 'Hytale · Zone 1',
    element: 'Erde (Gaia)',
    faction: 'Kweebecs & Trorks',
    structureName: 'Kweebec-Baumhausdorf',
    summary:
      'Saftige grüne Hügel, Azur- und Eichenwälder, sanfter Morgennebel und organische Kweebec-Hütten aus lebendigem Holz mit Reetdächern.',
    palette: [
      BLOCK.GRASS,
      BLOCK.SOFTWOOD_LOG,
      BLOCK.SOFTWOOD_PLANKS,
      BLOCK.THATCH_ROOF,
      BLOCK.LIMESTONE,
      BLOCK.AZURE_LEAVES,
      BLOCK.LANTERN,
    ],
    hotbar: [
      BLOCK.GRASS,
      BLOCK.LIMESTONE,
      BLOCK.SOFTWOOD_LOG,
      BLOCK.SOFTWOOD_PLANKS,
      BLOCK.THATCH_ROOF,
      BLOCK.OAK_LEAVES,
      BLOCK.AZURE_LEAVES,
      BLOCK.LANTERN,
      BLOCK.GLASS,
    ],
    skyColor: '#76b9e8',
    horizonColor: '#c9e4ef',
    fogColor: '#bfdced',
    fogDensity: 0.011,
    sunColor: '#fff0cc',
    sunIntensity: 2.3,
    hemiSky: '#a8d5ff',
    hemiGround: '#4a6139',
    hemiIntensity: 1.0,
    waterColor: '#2d8ac4',
    particleColor: '#c5f0a4',
    particleStyle: 'leaves',
    accentHex: '#4ea854',
    waterLevel: 12,
    baseHeight: 14,
    heightAmp: 10,
    defaultTime: 'day',
  },
  {
    id: 'howling_sands',
    name: 'Heulende Sande',
    origin: 'Hytale · Zone 2',
    element: 'Wind (Luft)',
    faction: 'Ferans',
    structureName: 'Feran-Oasenpavillon',
    summary:
      'Goldene Dünen, gebänderte Terrakotta-Canyons im Stil der Badlands, schattige Oasen und leichte Sandstein-Architektur der Fennek-artigen Ferans.',
    palette: [
      BLOCK.SAND,
      BLOCK.RED_SAND,
      BLOCK.TERRACOTTA_ORANGE,
      BLOCK.TERRACOTTA_RED,
      BLOCK.TERRACOTTA_YELLOW,
      BLOCK.SANDSTONE_BRICK,
      BLOCK.LANTERN,
    ],
    hotbar: [
      BLOCK.SAND,
      BLOCK.SANDSTONE_BRICK,
      BLOCK.TERRACOTTA_ORANGE,
      BLOCK.TERRACOTTA_RED,
      BLOCK.TERRACOTTA_YELLOW,
      BLOCK.RED_SAND,
      BLOCK.SOFTWOOD_PLANKS,
      BLOCK.LANTERN,
      BLOCK.GLASS,
    ],
    skyColor: '#d99e66',
    horizonColor: '#f2cfa0',
    fogColor: '#e7c191',
    fogDensity: 0.012,
    sunColor: '#ffe0a3',
    sunIntensity: 2.6,
    hemiSky: '#ffd9aa',
    hemiGround: '#8b5732',
    hemiIntensity: 0.9,
    waterColor: '#2f98ad',
    particleColor: '#f0cf91',
    particleStyle: 'dust',
    accentHex: '#d98236',
    waterLevel: 11,
    baseHeight: 14,
    heightAmp: 12,
    defaultTime: 'sunset',
  },
  {
    id: 'whisperfrost',
    name: 'Whisperfrost',
    origin: 'Hytale · Zone 3',
    element: 'Wasser & Eis',
    faction: 'Outlander',
    structureName: 'Outlander-Berghütte',
    summary:
      'Verschneite Taiga-Wälder, Packeis-Seen, steile Alpengipfel und robuste Blockhütten der Outlander mit Steinfundament und warmen Laternen.',
    palette: [
      BLOCK.SNOW,
      BLOCK.PACKED_ICE,
      BLOCK.SPRUCE_LOG,
      BLOCK.SPRUCE_PLANKS,
      BLOCK.SHINGLE_ROOF,
      BLOCK.COBBLESTONE,
      BLOCK.PINE_LEAVES,
    ],
    hotbar: [
      BLOCK.SNOW,
      BLOCK.PACKED_ICE,
      BLOCK.COBBLESTONE,
      BLOCK.SPRUCE_LOG,
      BLOCK.SPRUCE_PLANKS,
      BLOCK.SHINGLE_ROOF,
      BLOCK.PINE_LEAVES,
      BLOCK.LANTERN,
      BLOCK.GLASS,
    ],
    skyColor: '#7ea4c7',
    horizonColor: '#d4e5f2',
    fogColor: '#c9dceb',
    fogDensity: 0.013,
    sunColor: '#f0f7ff',
    sunIntensity: 2.0,
    hemiSky: '#cce4ff',
    hemiGround: '#4a5a6b',
    hemiIntensity: 1.1,
    waterColor: '#508eb8',
    particleColor: '#f3f8ff',
    particleStyle: 'snow',
    accentHex: '#5ca3d9',
    waterLevel: 12,
    baseHeight: 14,
    heightAmp: 13,
    defaultTime: 'day',
  },
  {
    id: 'devastated_lands',
    name: 'Verwüstete Lande',
    origin: 'Hytale · Zone 4',
    element: 'Feuer & Magma',
    faction: 'Trork-Plünderer',
    structureName: 'Trork-Wachturm',
    summary:
      'Vulkanische Basaltfelsen, glühende Magmaflüsse, Asche-Ebenen und raue Trork-Wachtürme aus dunklem Fachwerk, Bruchstein und Leuchtfeuern.',
    palette: [
      BLOCK.BASALT,
      BLOCK.ASH,
      BLOCK.MAGMA,
      BLOCK.DARK_TIMBER,
      BLOCK.COBBLESTONE,
      BLOCK.DEEPSLATE,
      BLOCK.LANTERN,
    ],
    hotbar: [
      BLOCK.BASALT,
      BLOCK.ASH,
      BLOCK.MAGMA,
      BLOCK.DEEPSLATE,
      BLOCK.DARK_TIMBER,
      BLOCK.COBBLESTONE,
      BLOCK.LANTERN,
      BLOCK.GOLD_ORE,
      BLOCK.GLASS,
    ],
    skyColor: '#3a2422',
    horizonColor: '#7d3a28',
    fogColor: '#592b21',
    fogDensity: 0.018,
    sunColor: '#ff965a',
    sunIntensity: 2.1,
    hemiSky: '#8c4f41',
    hemiGround: '#241818',
    hemiIntensity: 0.75,
    waterColor: '#c94a16',
    particleColor: '#ff8a3d',
    particleStyle: 'embers',
    accentHex: '#e0582a',
    waterLevel: 11,
    baseHeight: 13,
    heightAmp: 13,
    defaultTime: 'sunset',
  },
  {
    id: 'cherry_grove',
    name: 'Kirschblütenhain',
    origin: 'Minecraft',
    element: 'Frühling',
    faction: 'Friedliches Tal',
    structureName: 'Kirschholz-Brücke & Tor',
    summary:
      'Sanfte grüne Hügel voller rosafarbener Kirschbäume, schwebender Blütenblätter, hellem Quarzit und einer geschwungenen Brücke über dem Talbach.',
    palette: [
      BLOCK.GRASS,
      BLOCK.CHERRY_LOG,
      BLOCK.CHERRY_PLANKS,
      BLOCK.CHERRY_LEAVES,
      BLOCK.QUARTZITE,
      BLOCK.DARK_TIMBER,
      BLOCK.LANTERN,
    ],
    hotbar: [
      BLOCK.GRASS,
      BLOCK.CHERRY_LOG,
      BLOCK.CHERRY_PLANKS,
      BLOCK.CHERRY_LEAVES,
      BLOCK.QUARTZITE,
      BLOCK.SOFTWOOD_PLANKS,
      BLOCK.LANTERN,
      BLOCK.CLAY,
      BLOCK.GLASS,
    ],
    skyColor: '#87c5f0',
    horizonColor: '#f2dae4',
    fogColor: '#e6d3dd',
    fogDensity: 0.01,
    sunColor: '#fff3df',
    sunIntensity: 2.35,
    hemiSky: '#ffd9eb',
    hemiGround: '#547346',
    hemiIntensity: 1.05,
    waterColor: '#3f99cf',
    particleColor: '#ffb8d1',
    particleStyle: 'petals',
    accentHex: '#e07b9f',
    waterLevel: 12,
    baseHeight: 14,
    heightAmp: 9,
    defaultTime: 'morning',
  },
  {
    id: 'lush_deep_dark',
    name: 'Üppige & Sculk-Tiefe',
    origin: 'Minecraft · Höhle',
    element: 'Biolumineszenz',
    faction: 'Uralte Stadt',
    structureName: 'Deep-Dark-Torbogen',
    summary:
      'Ein offener Krater mit üppigem Moos, warmen Leuchtbeeren und Tonbecken, der in ein geheimnisvolles Tiefenschiefer-Heiligtum mit türkisen Sculk-Adern führt.',
    palette: [
      BLOCK.MOSS,
      BLOCK.CLAY,
      BLOCK.DEEPSLATE,
      BLOCK.SCULK,
      BLOCK.GLOW_BERRY,
      BLOCK.OAK_LEAVES,
      BLOCK.LANTERN,
    ],
    hotbar: [
      BLOCK.MOSS,
      BLOCK.DEEPSLATE,
      BLOCK.SCULK,
      BLOCK.GLOW_BERRY,
      BLOCK.CLAY,
      BLOCK.OAK_LEAVES,
      BLOCK.LANTERN,
      BLOCK.GOLD_ORE,
      BLOCK.GLASS,
    ],
    skyColor: '#13212c',
    horizonColor: '#213f4c',
    fogColor: '#18303b',
    fogDensity: 0.017,
    sunColor: '#98d8e8',
    sunIntensity: 1.45,
    hemiSky: '#448c8a',
    hemiGround: '#1b2b27',
    hemiIntensity: 0.9,
    waterColor: '#1f7f8f',
    particleColor: '#76f2db',
    particleStyle: 'spores',
    accentHex: '#25b5bd',
    waterLevel: 11,
    baseHeight: 13,
    heightAmp: 12,
    defaultTime: 'night',
  },
];

export const BIOME_MAP: Record<BiomeId, BiomeDefinition> = BIOMES.reduce(
  (acc, b) => {
    acc[b.id] = b;
    return acc;
  },
  {} as Record<BiomeId, BiomeDefinition>,
);

export const TIME_LABELS: Record<TimeOfDay, string> = {
  morning: 'Morgen',
  day: 'Tag',
  sunset: 'Abendrot',
  night: 'Nacht',
};
