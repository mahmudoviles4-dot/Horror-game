import {
  DoorState,
  DualSwitchState,
  GeneratorState,
  MapId,
  MonsterType,
  TerminalState,
  Vec3,
  WorldItemState,
} from './types';

export interface WallBox {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  kind?: 'wall' | 'cabin' | 'car' | 'pillar' | 'crate' | 'tree' | 'rock' | 'tank';
}

export interface MapConfig {
  id: MapId;
  number: string;
  title: string;
  subtitle: string;
  description: string;
  monsterTypes: MonsterType[];
  monsterLabel: string;
  difficulty: string;
  arenaSize: number; // playable half-extent
  skyColor: number;
  fogColor: number;
  fogDensity: number;
  ambientSky: number;
  ambientGround: number;
  ambientIntensity: number;
  waterLevel?: number;
  indoor: boolean;
  spawnPoints: Vec3[];
  monsterSpawns: Vec3[];
  exitZone: { x: number; z: number; radius: number; label: string };
  baseWalls: WallBox[];
  patrolPoints: Vec3[];
  loreQuote: string;
}

function seededRandom(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export const MAP_ORDER: MapId[] = [
  'dark_forest',
  'abandoned_lab',
  'underground_bunker',
  'poolrooms',
  'abandoned_village',
];

export const MAPS: Record<MapId, MapConfig> = {
  dark_forest: {
    id: 'dark_forest',
    number: '01',
    title: 'Qorong‘i O‘rmon',
    subtitle: 'Dark Forest — Tashqi Perimetr',
    description:
      'Qalin tuman, tashlandiq sovet mashinalari, eski yog‘och uylar va yerosti tunnellar. Bu yerda The Watcher sizni daraxtlar orasidan kuzatadi.',
    monsterTypes: ['watcher', 'imitator'],
    monsterLabel: 'The Watcher · The Imitator',
    difficulty: 'O‘rtacha',
    arenaSize: 48,
    skyColor: 0x091119,
    fogColor: 0x0c1620,
    fogDensity: 0.032,
    ambientSky: 0x3a5875,
    ambientGround: 0x161b18,
    ambientIntensity: 0.55,
    indoor: false,
    spawnPoints: [
      { x: 0, y: 0, z: 32 },
      { x: -2.2, y: 0, z: 32 },
      { x: 2.2, y: 0, z: 32 },
      { x: 0, y: 0, z: 34.4 },
    ],
    monsterSpawns: [
      { x: -22, y: 0, z: -18 },
      { x: 24, y: 0, z: -10 },
    ],
    exitZone: { x: 0, z: -38, radius: 4.5, label: 'Evakuatsiya darvozasi' },
    loreQuote:
      '«1998-yil 14-oktabr: Shimoliy post aloqadan uzildi. O‘rmon ichidan uzun bo‘yli soya ko‘rindi.»',
    baseWalls: [
      // Ranger cabin 1 (west)
      { id: 'f_cab1_n', x: -16, y: 2, z: 10, w: 8, h: 4, d: 0.5, kind: 'cabin' },
      { id: 'f_cab1_w', x: -20, y: 2, z: 14, w: 0.5, h: 4, d: 8, kind: 'cabin' },
      { id: 'f_cab1_e', x: -12, y: 2, z: 14, w: 0.5, h: 4, d: 8, kind: 'cabin' },
      // Cabin 2 (east)
      { id: 'f_cab2_n', x: 18, y: 2, z: -8, w: 9, h: 4, d: 0.5, kind: 'cabin' },
      { id: 'f_cab2_w', x: 13.5, y: 2, z: -4, w: 0.5, h: 4, d: 8, kind: 'cabin' },
      { id: 'f_cab2_e', x: 22.5, y: 2, z: -4, w: 0.5, h: 4, d: 8, kind: 'cabin' },
      // Tunnel walls (center north)
      { id: 'f_tun_w', x: -4.2, y: 2.2, z: -20, w: 0.7, h: 4.4, d: 14, kind: 'wall' },
      { id: 'f_tun_e', x: 4.2, y: 2.2, z: -20, w: 0.7, h: 4.4, d: 14, kind: 'wall' },
      // Abandoned cars collision proxies
      { id: 'f_car1', x: -6, y: 0.9, z: 21, w: 2.2, h: 1.8, d: 4.6, kind: 'car' },
      { id: 'f_car2', x: 9, y: 0.9, z: 12, w: 4.6, h: 1.8, d: 2.2, kind: 'car' },
      { id: 'f_car3', x: -10, y: 0.9, z: -12, w: 2.2, h: 1.8, d: 4.6, kind: 'car' },
      // Gate side fences
      { id: 'f_fence_w', x: -12, y: 1.8, z: -36, w: 18, h: 3.6, d: 0.5, kind: 'wall' },
      { id: 'f_fence_e', x: 12, y: 1.8, z: -36, w: 18, h: 3.6, d: 0.5, kind: 'wall' },
    ],
    patrolPoints: [
      { x: 0, y: 0, z: 16 },
      { x: -16, y: 0, z: 6 },
      { x: 18, y: 0, z: 10 },
      { x: 18, y: 0, z: -14 },
      { x: -18, y: 0, z: -18 },
      { x: 0, y: 0, z: -8 },
      { x: 0, y: 0, z: -28 },
    ],
  },

  abandoned_lab: {
    id: 'abandoned_lab',
    number: '02',
    title: 'Tashlandiq Laboratoriya',
    subtitle: 'Sector B-7 — Biologik Majmua',
    description:
      'Tajriba xonalari, singan shisha kameralar, qulflangan eshiklar va elektr tizimi. The Crawler tovushlarga javob berib hujum qiladi.',
    monsterTypes: ['crawler', 'imitator'],
    monsterLabel: 'The Crawler · The Imitator',
    difficulty: 'Qiyin',
    arenaSize: 34,
    skyColor: 0x070a0d,
    fogColor: 0x0a1014,
    fogDensity: 0.042,
    ambientSky: 0x456578,
    ambientGround: 0x16191b,
    ambientIntensity: 0.48,
    indoor: true,
    spawnPoints: [
      { x: 0, y: 0, z: 24 },
      { x: -2, y: 0, z: 24 },
      { x: 2, y: 0, z: 24 },
      { x: 0, y: 0, z: 26 },
    ],
    monsterSpawns: [
      { x: -16, y: 0, z: -10 },
      { x: 16, y: 0, z: -16 },
    ],
    exitZone: { x: 0, z: -28, radius: 4, label: 'Karantin havo shlyuzi' },
    loreQuote:
      '«Namuna-09 ovoz to‘lqinlarini takrorlaydi. Eshiklarni ochishdan oldin kamerani tekshiring.»',
    baseWalls: [
      // Outer perimeter
      { id: 'l_out_n', x: 0, y: 2.5, z: -31, w: 62, h: 5, d: 0.8, kind: 'wall' },
      { id: 'l_out_s', x: 0, y: 2.5, z: 31, w: 62, h: 5, d: 0.8, kind: 'wall' },
      { id: 'l_out_w', x: -31, y: 2.5, z: 0, w: 0.8, h: 5, d: 62, kind: 'wall' },
      { id: 'l_out_e', x: 31, y: 2.5, z: 0, w: 0.8, h: 5, d: 62, kind: 'wall' },
      // Central corridor walls with doorway gaps
      { id: 'l_cor_w1', x: -5, y: 2.5, z: 14, w: 0.6, h: 5, d: 18, kind: 'wall' },
      { id: 'l_cor_e1', x: 5, y: 2.5, z: 14, w: 0.6, h: 5, d: 18, kind: 'wall' },
      { id: 'l_cor_w2', x: -5, y: 2.5, z: -14, w: 0.6, h: 5, d: 18, kind: 'wall' },
      { id: 'l_cor_e2', x: 5, y: 2.5, z: -14, w: 0.6, h: 5, d: 18, kind: 'wall' },
      // West containment divider
      { id: 'l_w_div', x: -18, y: 2.5, z: 0, w: 22, h: 5, d: 0.6, kind: 'wall' },
      // East containment divider
      { id: 'l_e_div', x: 18, y: 2.5, z: 0, w: 22, h: 5, d: 0.6, kind: 'wall' },
      // Specimen tanks
      { id: 'l_tank1', x: -16, y: 1.5, z: 14, w: 2.4, h: 3, d: 2.4, kind: 'tank' },
      { id: 'l_tank2', x: -22, y: 1.5, z: 14, w: 2.4, h: 3, d: 2.4, kind: 'tank' },
      { id: 'l_tank3', x: 16, y: 1.5, z: -14, w: 2.4, h: 3, d: 2.4, kind: 'tank' },
      { id: 'l_tank4', x: 22, y: 1.5, z: -14, w: 2.4, h: 3, d: 2.4, kind: 'tank' },
      // Exit bulkhead wings
      { id: 'l_exit_w', x: -12, y: 2.5, z: -24, w: 12, h: 5, d: 0.6, kind: 'wall' },
      { id: 'l_exit_e', x: 12, y: 2.5, z: -24, w: 12, h: 5, d: 0.6, kind: 'wall' },
    ],
    patrolPoints: [
      { x: 0, y: 0, z: 8 },
      { x: -14, y: 0, z: 10 },
      { x: 14, y: 0, z: 10 },
      { x: -18, y: 0, z: -14 },
      { x: 18, y: 0, z: -14 },
      { x: 0, y: 0, z: -10 },
    ],
  },

  underground_bunker: {
    id: 'underground_bunker',
    number: '03',
    title: 'Yerosti Bunkeri',
    subtitle: 'Bunker K-19 — Generator Qavati',
    description:
      'Chuqur beton bunker, dizel generator xonasi, eski lift, xavfsizlik kamerasi va ikki kishilik sinxron tugmali eshik.',
    monsterTypes: ['crawler', 'watcher'],
    monsterLabel: 'The Crawler · The Watcher',
    difficulty: 'Qiyin',
    arenaSize: 32,
    skyColor: 0x090807,
    fogColor: 0x100d0a,
    fogDensity: 0.04,
    ambientSky: 0x6b5642,
    ambientGround: 0x1c1712,
    ambientIntensity: 0.45,
    indoor: true,
    spawnPoints: [
      { x: 0, y: 0, z: 22 },
      { x: -2, y: 0, z: 22 },
      { x: 2, y: 0, z: 22 },
      { x: 0, y: 0, z: 24 },
    ],
    monsterSpawns: [
      { x: -20, y: 0, z: -12 },
      { x: 18, y: 0, z: 4 },
    ],
    exitZone: { x: 0, z: -26, radius: 4, label: 'Yuk lifti (Chiqish)' },
    loreQuote:
      '«Favqulodda lift faqat ikki operator tugmani bir vaqtda bosganda ishga tushadi.»',
    baseWalls: [
      { id: 'b_out_n', x: 0, y: 2.5, z: -29, w: 58, h: 5, d: 1.0, kind: 'wall' },
      { id: 'b_out_s', x: 0, y: 2.5, z: 29, w: 58, h: 5, d: 1.0, kind: 'wall' },
      { id: 'b_out_w', x: -29, y: 2.5, z: 0, w: 1.0, h: 5, d: 58, kind: 'wall' },
      { id: 'b_out_e', x: 29, y: 2.5, z: 0, w: 1.0, h: 5, d: 58, kind: 'wall' },
      // Blast pillars
      { id: 'b_p1', x: -10, y: 2.5, z: 12, w: 2.8, h: 5, d: 2.8, kind: 'pillar' },
      { id: 'b_p2', x: 10, y: 2.5, z: 12, w: 2.8, h: 5, d: 2.8, kind: 'pillar' },
      { id: 'b_p3', x: -10, y: 2.5, z: -6, w: 2.8, h: 5, d: 2.8, kind: 'pillar' },
      { id: 'b_p4', x: 10, y: 2.5, z: -6, w: 2.8, h: 5, d: 2.8, kind: 'pillar' },
      // Bunker interior baffles
      { id: 'b_w1', x: -19, y: 2.5, z: 2, w: 14, h: 5, d: 0.8, kind: 'wall' },
      { id: 'b_w2', x: 19, y: 2.5, z: -12, w: 14, h: 5, d: 0.8, kind: 'wall' },
      { id: 'b_w3', x: 0, y: 2.5, z: 2, w: 9, h: 5, d: 0.8, kind: 'wall' },
      // Crates
      { id: 'b_c1', x: -20, y: 0.9, z: 18, w: 3, h: 1.8, d: 2, kind: 'crate' },
      { id: 'b_c2', x: 20, y: 0.9, z: 16, w: 2.5, h: 1.8, d: 3, kind: 'crate' },
      // Lift alcove sides
      { id: 'b_ex_w', x: -6, y: 2.5, z: -24, w: 0.8, h: 5, d: 10, kind: 'wall' },
      { id: 'b_ex_e', x: 6, y: 2.5, z: -24, w: 0.8, h: 5, d: 10, kind: 'wall' },
    ],
    patrolPoints: [
      { x: 0, y: 0, z: 14 },
      { x: -18, y: 0, z: 14 },
      { x: 18, y: 0, z: 10 },
      { x: 18, y: 0, z: -4 },
      { x: -18, y: 0, z: -14 },
      { x: 0, y: 0, z: -14 },
    ],
  },

  poolrooms: {
    id: 'poolrooms',
    number: '04',
    title: 'Poolrooms',
    subtitle: 'Suvli Labirint — Cheksiz Arka',
    description:
      'Sariq va oq kafel devorlar, aks-sadoli suv tovushlari, uzun arkasimon koridorlar va qadam tovushingizni takrorlovchi sirli maxluq.',
    monsterTypes: ['imitator', 'watcher'],
    monsterLabel: 'The Imitator · The Watcher',
    difficulty: 'Juda qiyin',
    arenaSize: 36,
    skyColor: 0x162126,
    fogColor: 0x1d2b30,
    fogDensity: 0.028,
    ambientSky: 0x8cb8bf,
    ambientGround: 0x3b4d4f,
    ambientIntensity: 0.65,
    waterLevel: 0.28,
    indoor: true,
    spawnPoints: [
      { x: 0, y: 0, z: 24 },
      { x: -2.2, y: 0, z: 24 },
      { x: 2.2, y: 0, z: 24 },
      { x: 0, y: 0, z: 26 },
    ],
    monsterSpawns: [
      { x: -20, y: 0, z: -16 },
      { x: 22, y: 0, z: -8 },
    ],
    exitZone: { x: 0, z: -28, radius: 4.2, label: 'Yorug‘lik zinasi (Chiqish)' },
    loreQuote:
      '«Suvning har bir to‘lqiniga quloq soling. Do‘stingiz sizni chaqirayotganiga ishonch hosil qiling.»',
    baseWalls: [
      { id: 'p_out_n', x: 0, y: 3, z: -32, w: 64, h: 6, d: 1, kind: 'wall' },
      { id: 'p_out_s', x: 0, y: 3, z: 32, w: 64, h: 6, d: 1, kind: 'wall' },
      { id: 'p_out_w', x: -32, y: 3, z: 0, w: 1, h: 6, d: 64, kind: 'wall' },
      { id: 'p_out_e', x: 32, y: 3, z: 0, w: 1, h: 6, d: 64, kind: 'wall' },
      // Poolroom pillars forming endless arcade grid
      { id: 'p_col1', x: -12, y: 3, z: 16, w: 3, h: 6, d: 3, kind: 'pillar' },
      { id: 'p_col2', x: 12, y: 3, z: 16, w: 3, h: 6, d: 3, kind: 'pillar' },
      { id: 'p_col3', x: -12, y: 3, z: 4, w: 3, h: 6, d: 3, kind: 'pillar' },
      { id: 'p_col4', x: 12, y: 3, z: 4, w: 3, h: 6, d: 3, kind: 'pillar' },
      { id: 'p_col5', x: -12, y: 3, z: -8, w: 3, h: 6, d: 3, kind: 'pillar' },
      { id: 'p_col6', x: 12, y: 3, z: -8, w: 3, h: 6, d: 3, kind: 'pillar' },
      { id: 'p_col7', x: -12, y: 3, z: -20, w: 3, h: 6, d: 3, kind: 'pillar' },
      { id: 'p_col8', x: 12, y: 3, z: -20, w: 3, h: 6, d: 3, kind: 'pillar' },
      // Central tiled islands / walls
      { id: 'p_mid1', x: 0, y: 3, z: 10, w: 6, h: 6, d: 2, kind: 'wall' },
      { id: 'p_mid2', x: -22, y: 3, z: 4, w: 8, h: 6, d: 1.5, kind: 'wall' },
      { id: 'p_mid3', x: 22, y: 3, z: -4, w: 8, h: 6, d: 1.5, kind: 'wall' },
      { id: 'p_mid4', x: 0, y: 3, z: -12, w: 7, h: 6, d: 2, kind: 'wall' },
    ],
    patrolPoints: [
      { x: -6, y: 0, z: 18 },
      { x: 6, y: 0, z: 18 },
      { x: -20, y: 0, z: -4 },
      { x: 20, y: 0, z: 10 },
      { x: 18, y: 0, z: -18 },
      { x: -18, y: 0, z: -18 },
      { x: 0, y: 0, z: -22 },
    ],
  },

  abandoned_village: {
    id: 'abandoned_village',
    number: '05',
    title: 'Tashlandiq Qishloq',
    subtitle: 'Eski Ovuli — Yarim Tun Tumani',
    description:
      'Buzilgan yog‘och uylar, xira ko‘cha chiroqlari, yashirin yerto‘lalar va tasodifiy qo‘rqinchli hodisalar. Uchala maxluq ham shu yerda ov qiladi.',
    monsterTypes: ['watcher', 'crawler', 'imitator'],
    monsterLabel: 'Watcher · Crawler · Imitator',
    difficulty: 'Ekstremal',
    arenaSize: 44,
    skyColor: 0x0b0e13,
    fogColor: 0x12171e,
    fogDensity: 0.03,
    ambientSky: 0x5c6878,
    ambientGround: 0x1e1b18,
    ambientIntensity: 0.52,
    indoor: false,
    spawnPoints: [
      { x: 0, y: 0, z: 30 },
      { x: -2.2, y: 0, z: 30 },
      { x: 2.2, y: 0, z: 30 },
      { x: 0, y: 0, z: 32.5 },
    ],
    monsterSpawns: [
      { x: -24, y: 0, z: -16 },
      { x: 24, y: 0, z: -6 },
      { x: 0, y: 0, z: -24 },
    ],
    exitZone: { x: 0, z: -36, radius: 4.5, label: 'Qishloq chiqish yo‘li' },
    loreQuote:
      '«28 yil oldin bu qishloqdan bitta ham odam qaytib chiqmagan. Chiroqlar hali ham ba’zan yonadi.»',
    baseWalls: [
      // House 1 (SW)
      { id: 'v_h1_n', x: -16, y: 2.2, z: 12, w: 9, h: 4.4, d: 0.6, kind: 'cabin' },
      { id: 'v_h1_w', x: -20.5, y: 2.2, z: 16, w: 0.6, h: 4.4, d: 8, kind: 'cabin' },
      { id: 'v_h1_e', x: -11.5, y: 2.2, z: 16, w: 0.6, h: 4.4, d: 8, kind: 'cabin' },
      // House 2 (SE)
      { id: 'v_h2_n', x: 16, y: 2.2, z: 10, w: 9, h: 4.4, d: 0.6, kind: 'cabin' },
      { id: 'v_h2_w', x: 11.5, y: 2.2, z: 14, w: 0.6, h: 4.4, d: 8, kind: 'cabin' },
      { id: 'v_h2_e', x: 20.5, y: 2.2, z: 14, w: 0.6, h: 4.4, d: 8, kind: 'cabin' },
      // House 3 (NW)
      { id: 'v_h3_s', x: -17, y: 2.2, z: -12, w: 10, h: 4.4, d: 0.6, kind: 'cabin' },
      { id: 'v_h3_w', x: -22, y: 2.2, z: -16.5, w: 0.6, h: 4.4, d: 9, kind: 'cabin' },
      { id: 'v_h3_e', x: -12, y: 2.2, z: -16.5, w: 0.6, h: 4.4, d: 9, kind: 'cabin' },
      // House 4 (NE)
      { id: 'v_h4_s', x: 17, y: 2.2, z: -10, w: 10, h: 4.4, d: 0.6, kind: 'cabin' },
      { id: 'v_h4_w', x: 12, y: 2.2, z: -14.5, w: 0.6, h: 4.4, d: 9, kind: 'cabin' },
      { id: 'v_h4_e', x: 22, y: 2.2, z: -14.5, w: 0.6, h: 4.4, d: 9, kind: 'cabin' },
      // Village well
      { id: 'v_well', x: 0, y: 1, z: 2, w: 2.4, h: 2, d: 2.4, kind: 'pillar' },
      // Abandoned truck
      { id: 'v_truck', x: 8, y: 1.2, z: 22, w: 2.5, h: 2.4, d: 5.2, kind: 'car' },
      // Exit gate walls
      { id: 'v_ex_w', x: -12, y: 1.8, z: -34, w: 16, h: 3.6, d: 0.6, kind: 'wall' },
      { id: 'v_ex_e', x: 12, y: 1.8, z: -34, w: 16, h: 3.6, d: 0.6, kind: 'wall' },
    ],
    patrolPoints: [
      { x: 0, y: 0, z: 16 },
      { x: -16, y: 0, z: 4 },
      { x: 16, y: 0, z: 4 },
      { x: -16, y: 0, z: -8 },
      { x: 16, y: 0, z: -6 },
      { x: 0, y: 0, z: -20 },
    ],
  },
};

export interface GeneratedMapEntities {
  items: WorldItemState[];
  doors: DoorState[];
  generators: GeneratorState[];
  terminals: TerminalState[];
  dualSwitch: DualSwitchState | null;
  keypadCode: string;
}

/**
 * Generates slightly randomized puzzle codes, items, keys, documents,
 * audio tapes, generators, terminals, and doors for every match.
 */
export function generateMapEntities(
  mapId: MapId,
  seed: number,
): GeneratedMapEntities {
  const rand = seededRandom(seed);
  const keypadDigits = [
    Math.floor(rand() * 9) + 1,
    Math.floor(rand() * 9) + 1,
    Math.floor(rand() * 9) + 1,
    Math.floor(rand() * 9) + 1,
  ];
  const keypadCode = keypadDigits.join('');

  const jitter = (amt: number) => (rand() - 0.5) * amt;

  const docsByMap: Record<MapId, { title: string; text: string }[]> = {
    dark_forest: [
      {
        title: 'Arxiv #14-O‘rmon',
        text: `1998-yil 12-oktabr: Shimoliy post kodini almashtirdik. Yangi kod: ${keypadCode}`,
      },
      {
        title: 'Kuzatuv kundaligi',
        text: 'Tuman qalinlashganda The Watcher daraxtlar orasidan qimirlamay kuzatadi. Fonarni uning yuziga uzoq tutmang.',
      },
      {
        title: 'Radio hisoboti',
        text: 'Chiqish darvozasi uchun 2 ta generatorni yoqish va terminalni faollashtirish zarur.',
      },
    ],
    abandoned_lab: [
      {
        title: 'Tajriba B-7 hisobot',
        text: `Biologik namuna karantindan qochdi. Havo shlyuzi kodi: ${keypadCode}`,
      },
      {
        title: 'Olimlar xati',
        text: 'The Crawler yugurish va eshik zarbasini juda uzoqdan eshitadi. Egilib (Crouch) yurish hayotni saqlaydi.',
      },
      {
        title: 'Elektr sxemasi',
        text: 'Zaxira sig‘imlarni (Fuse) generatorga o‘rnatib, simlarni to‘g‘ri ulang.',
      },
    ],
    underground_bunker: [
      {
        title: 'Bunker K-19 buyrug‘i',
        text: `Lift xavfsizlik kodi: ${keypadCode}. Ikkala operator tugmani bir vaqtda bosishi shart.`,
      },
      {
        title: 'Muhandis yozuvi',
        text: 'Generatorlar ishlamasa, lift shaxtasi yopiq qoladi. Sig‘imni ombordan qidiring.',
      },
      {
        title: 'Shoshilinch signal',
        text: 'Bizdan oldin kirgan 3 nafar olimning ovozlari pastdan eshitilyapti... lekin bu ular emas.',
      },
    ],
    poolrooms: [
      {
        title: 'Suv laboratoriyasi #4',
        text: `Chiqish zinasi eshik kodi: ${keypadCode}.`,
      },
      {
        title: 'G‘alati yozuv',
        text: 'The Imitator yordam so‘rab qichqiradi. Chaqiruv kelgan tarafga yolg‘iz bormang.',
      },
      {
        title: 'Arxitektura qaydi',
        text: 'Bu suvli xonalarda devorlar takrorlangandek tuyuladi — generator yorug‘ligi sizga yo‘l ko‘rsatadi.',
      },
    ],
    abandoned_village: [
      {
        title: 'Qishloq arxivi (1998)',
        text: `Markaziy yo‘l to‘siq kodi: ${keypadCode}. Yerto‘lada kalit qoldirildi.`,
      },
      {
        title: 'So‘nggi xabar',
        text: 'Yarim tundan keyin barcha chiroqlar o‘chadi. Birga yuring — yolg‘iz qolganlar tezroq hujumga uchraydi.',
      },
      {
        title: 'Tadqiqot xulosasi',
        text: 'Signal manbasi shu qishloq ostida ekan. Generatorlarni yoqib, oxirgi signalni yuboring.',
      },
    ],
  };

  const docEntries = docsByMap[mapId];

  const items: WorldItemState[] = [
    // Documents (with keypad code clue in doc 1!)
    {
      id: 'doc_1',
      kind: 'document',
      label: docEntries[0].title,
      x: -15 + jitter(2),
      y: 0.4,
      z: mapId === 'poolrooms' ? 12 : 13 + jitter(2),
      picked: false,
      noteText: docEntries[0].text,
    },
    {
      id: 'doc_2',
      kind: 'document',
      label: docEntries[1].title,
      x: 16 + jitter(2),
      y: 0.4,
      z: -6 + jitter(2),
      picked: false,
      noteText: docEntries[1].text,
    },
    {
      id: 'doc_3',
      kind: 'document',
      label: docEntries[2].title,
      x: -16 + jitter(2),
      y: 0.4,
      z: -16 + jitter(2),
      picked: false,
      noteText: docEntries[2].text,
    },
    // Audio tape secret clue
    {
      id: 'audio_1',
      kind: 'audio_tape',
      label: 'Audio yozuv (1998)',
      x: 7 + jitter(2),
      y: 0.4,
      z: 18 + jitter(2),
      picked: false,
      noteText: `«...Shovqin... Aloqa uzilyapti! Agar eshitsangiz, kod: ${keypadCode}! Tezroq chiqing...»`,
    },
    // Key for locked door
    {
      id: 'key_1',
      kind: 'key',
      label: 'Zanglagan sektor kaliti',
      x: -17 + jitter(2),
      y: 0.4,
      z: mapId === 'abandoned_lab' ? 18 : 16 + jitter(2),
      picked: false,
    },
    // Fuse for generator 2
    {
      id: 'fuse_1',
      kind: 'fuse',
      label: 'Yuqori voltli sig‘im (Fuse)',
      x: 17 + jitter(2),
      y: 0.4,
      z: 13 + jitter(2),
      picked: false,
    },
    // Survival items
    {
      id: 'bat_1',
      kind: 'battery',
      label: 'Batareya (100%)',
      x: -6 + jitter(2),
      y: 0.35,
      z: 24 + jitter(2),
      picked: false,
    },
    {
      id: 'bat_2',
      kind: 'battery',
      label: 'Batareya (100%)',
      x: 12 + jitter(2),
      y: 0.35,
      z: -12 + jitter(2),
      picked: false,
    },
    {
      id: 'med_1',
      kind: 'medkit',
      label: 'Tibbiy quti (Medkit)',
      x: 5 + jitter(2),
      y: 0.35,
      z: 16 + jitter(2),
      picked: false,
    },
    {
      id: 'med_2',
      kind: 'medkit',
      label: 'Tibbiy quti (Medkit)',
      x: -8 + jitter(2),
      y: 0.35,
      z: -14 + jitter(2),
      picked: false,
    },
    {
      id: 'wat_1',
      kind: 'water',
      label: 'Ichimlik suvi',
      x: -3 + jitter(1.5),
      y: 0.35,
      z: 19 + jitter(2),
      picked: false,
    },
    {
      id: 'rat_1',
      kind: 'ration',
      label: 'Quruq oziq-ovqat',
      x: 10 + jitter(2),
      y: 0.35,
      z: 2 + jitter(2),
      picked: false,
    },
  ];

  // Ensure items aren't stuck inside central walls on lab/poolrooms
  if (mapId === 'abandoned_lab') {
    items[0].x = -12;
    items[0].z = 16;
    items[1].x = 12;
    items[1].z = -12;
    items[2].x = -12;
    items[2].z = -16;
    items[3].x = 11;
    items[3].z = 16;
    items[4].x = -24;
    items[4].z = 10;
    items[5].x = 24;
    items[5].z = 12;
  } else if (mapId === 'poolrooms') {
    items[0].x = -18;
    items[0].z = 14;
    items[1].x = 18;
    items[1].z = -14;
    items[2].x = -18;
    items[2].z = -14;
    items[3].x = 18;
    items[3].z = 16;
    items[4].x = -22;
    items[4].z = 18;
    items[5].x = 24;
    items[5].z = 10;
  } else if (mapId === 'underground_bunker') {
    items[0].x = -15;
    items[0].z = 16;
    items[1].x = 16;
    items[1].z = -18;
    items[2].x = -16;
    items[2].z = -16;
    items[3].x = 14;
    items[3].z = 16;
    items[4].x = -23;
    items[4].z = 10;
    items[5].x = 22;
    items[5].z = -4;
  }

  const generators: GeneratorState[] = [
    {
      id: 'gen_1',
      label: 'Generator A (G‘arb)',
      x: mapId === 'dark_forest' ? -15 : -20,
      y: 0,
      z: mapId === 'dark_forest' ? 2 : -18,
      progress: 0,
      running: false,
      requiresFuse: false,
      fuseInserted: true,
      wireSolved: false,
    },
    {
      id: 'gen_2',
      label: 'Generator B (Sharq)',
      x: mapId === 'dark_forest' ? 18 : 20,
      y: 0,
      z: mapId === 'dark_forest' ? -14 : 18,
      progress: 0,
      running: false,
      requiresFuse: true,
      fuseInserted: false,
      wireSolved: false,
    },
  ];

  const terminals: TerminalState[] = [
    {
      id: 'term_1',
      label: 'Markaziy Terminal',
      x: mapId === 'dark_forest' ? 0 : 0,
      y: 0,
      z: mapId === 'underground_bunker' ? -10 : mapId === 'poolrooms' ? -4 : -4,
      activated: false,
      codeHint: keypadCode,
    },
  ];

  const doors: DoorState[] = [
    {
      id: 'door_locked_1',
      label: 'Qulflangan xona eshigi',
      x: mapId === 'abandoned_lab' ? -5 : mapId === 'dark_forest' ? -12 : 6,
      y: 0,
      z: mapId === 'abandoned_lab' ? 3 : mapId === 'dark_forest' ? 14 : 2,
      rotationY: mapId === 'abandoned_lab' || mapId === 'dark_forest' ? Math.PI / 2 : 0,
      width: 2.2,
      height: 3.0,
      open: false,
      locked: true,
      requiresKey: true,
    },
    {
      id: 'door_exit',
      label: MAPS[mapId].exitZone.label,
      x: MAPS[mapId].exitZone.x,
      y: 0,
      z:
        mapId === 'dark_forest'
          ? -36
          : mapId === 'abandoned_village'
            ? -34
            : mapId === 'abandoned_lab'
              ? -24
              : mapId === 'underground_bunker'
                ? -22
                : -26,
      rotationY: 0,
      width: 3.8,
      height: 3.4,
      open: false,
      locked: true,
      keypadCode,
      isExit: true,
    },
  ];

  const dualSwitch: DualSwitchState | null =
    mapId === 'underground_bunker' || mapId === 'abandoned_lab'
      ? {
          id: 'dual_1',
          label: 'Sinxron Xavfsizlik Tugmalari',
          x1: -6,
          z1: -18,
          x2: 6,
          z2: -18,
          active1: false,
          active2: false,
          completed: false,
          timer: 0,
        }
      : null;

  return {
    items,
    doors,
    generators,
    terminals,
    dualSwitch,
    keypadCode,
  };
}
