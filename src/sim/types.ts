export const GRID_SIZE = 32;
export const TILE_SIZE = 2;

export type TerrainType = 'grass' | 'water' | 'forest' | 'hill';

export type ZoneType =
  | 'none'
  | 'road'
  | 'residential'
  | 'commercial'
  | 'industrial'
  | 'power_plant'
  | 'solar_plant'
  | 'water_tower'
  | 'park'
  | 'clinic'
  | 'school'
  | 'safety_station'
  | 'ferris_wheel';

export type ToolType = 'inspect' | ZoneType | 'bulldoze';

export type OverlayMode = 'normal' | 'power' | 'water' | 'desirability' | 'services' | 'pollution';

export type TimeOfDayMode = 'auto' | 'day' | 'sunset' | 'night';

export type SimSpeed = 0 | 1 | 2 | 3;

export type StickerId =
  | 'first_builder'
  | 'bridge_master'
  | 'green_hero'
  | 'park_lover'
  | 'care_mayor'
  | 'skyscraper'
  | 'ferris_night'
  | 'happy_town';

export interface StickerMeta {
  id: StickerId;
  emoji: string;
  title: string;
  description: string;
}

export interface QuestProgress {
  id: string;
  emoji: string;
  title: string;
  description: string;
  reward: number;
  current: number;
  target: number;
  completed: boolean;
}

export interface EventChoice {
  label: string;
  cost: number;
  fundsDelta: number;
  approvalBonus: number;
  resultToast: string;
}

export interface CityEvent {
  id: string;
  emoji: string;
  title: string;
  description: string;
  choices: [EventChoice, EventChoice];
}

export interface TileData {
  x: number;
  z: number;
  terrain: TerrainType;
  zone: ZoneType;
  level: number;
  powered: boolean;
  watered: boolean;
  roadAccess: boolean;
  pollution: number;
  desirability: number;
  serviceScore: number;
  hasClinic: boolean;
  hasSchool: boolean;
  hasSafety: boolean;
  hasFerris: boolean;
  waterfront: boolean;
  population: number;
  variant: number;
}

export interface CityStats {
  funds: number;
  taxRate: number;
  approval: number;
  eventApprovalBoost: number;
  cityTier: string;
  nextMilestonePop: number;
  population: number;
  jobs: number;
  day: number;
  month: number;
  year: number;
  demandR: number;
  demandC: number;
  demandI: number;
  incomePerMonth: number;
  upkeepPerMonth: number;
  powerSupply: number;
  powerDemand: number;
  waterSupply: number;
  waterDemand: number;
  piggyBankCooldown: number;
}

export interface AdvisorTip {
  level: 'info' | 'warn' | 'danger';
  message: string;
}

export interface ToolMeta {
  id: ToolType;
  emoji: string;
  label: string;
  hotkey: string;
  cost: number;
  upkeep: number;
  radius?: number;
  description: string;
  accent: string;
}

export const TOOL_LIST: ToolMeta[] = [
  {
    id: 'inspect',
    emoji: '🔍',
    label: '看看',
    hotkey: 'Q',
    cost: 0,
    upkeep: 0,
    description: '點房子看看裡面住幾個人，還會 Q 彈一下喔！',
    accent: '#64748b',
  },
  {
    id: 'road',
    emoji: '🛣️',
    label: '道路/橋',
    hotkey: '1',
    cost: 15,
    upkeep: 1,
    description: '把房子連起來並傳送水電，蓋在河上會變成橋 ($45)',
    accent: '#64748b',
  },
  {
    id: 'residential',
    emoji: '🏠',
    label: '住宅區',
    hotkey: '2',
    cost: 40,
    upkeep: 0,
    description: '可愛小房子！讓新市民搬進來住並繳零用錢',
    accent: '#34d399',
  },
  {
    id: 'commercial',
    emoji: '🏪',
    label: '商店區',
    hotkey: '3',
    cost: 55,
    upkeep: 0,
    description: '熱鬧商店街！讓大家逛街上班、賺更多金幣',
    accent: '#60a5fa',
  },
  {
    id: 'industrial',
    emoji: '🏭',
    label: '工廠區',
    hotkey: '4',
    cost: 60,
    upkeep: 0,
    description: '提供很多工作，但會有煙霧，記得離住宅遠一點',
    accent: '#fbbf24',
  },
  {
    id: 'power_plant',
    emoji: '⚡',
    label: '發電廠',
    hotkey: '5',
    cost: 240,
    upkeep: 16,
    radius: 3,
    description: '便宜又發電多 (120)，但附近會有點灰塵',
    accent: '#facc15',
  },
  {
    id: 'solar_plant',
    emoji: '☀️',
    label: '太陽能',
    hotkey: '6',
    cost: 420,
    upkeep: 6,
    description: '超環保的乾淨電力 (100)，完全沒有煙霧！',
    accent: '#38bdf8',
  },
  {
    id: 'water_tower',
    emoji: '💧',
    label: '水塔',
    hotkey: '7',
    cost: 160,
    upkeep: 8,
    description: '提供乾淨自來水 (120)，蓋在河邊會變 160！',
    accent: '#22d3ee',
  },
  {
    id: 'park',
    emoji: '🌳',
    label: '小公園',
    hotkey: '8',
    cost: 50,
    upkeep: 2,
    radius: 4,
    description: '種樹做噴泉，趕走煙霧讓鄰居變超開心！',
    accent: '#4ade80',
  },
  {
    id: 'clinic',
    emoji: '🏥',
    label: '小診所',
    hotkey: '9',
    cost: 200,
    upkeep: 12,
    radius: 6,
    description: '照顧 6 格內的市民健康，幫助房子升級大樓',
    accent: '#fb7185',
  },
  {
    id: 'school',
    emoji: '🏫',
    label: '快樂學校',
    hotkey: '0',
    cost: 220,
    upkeep: 14,
    radius: 6,
    description: '讓 6 格內的小朋友上學，商店和房子升級更快',
    accent: '#a78bfa',
  },
  {
    id: 'safety_station',
    emoji: '🚒',
    label: '消防警局',
    hotkey: 'F',
    cost: 210,
    upkeep: 12,
    radius: 7,
    description: '守護 7 格內的安全，大家住起來更安心！',
    accent: '#f87171',
  },
  {
    id: 'ferris_wheel',
    emoji: '🎡',
    label: '摩天輪',
    hotkey: 'M',
    cost: 450,
    upkeep: 15,
    radius: 8,
    description: '夢幻地標！會旋轉發光，讓 8 格內開心度大爆發',
    accent: '#f472b6',
  },
  {
    id: 'bulldoze',
    emoji: '🧹',
    label: '清理',
    hotkey: 'B',
    cost: 5,
    upkeep: 0,
    description: '把不需要的道路、房子或樹林整理乾淨',
    accent: '#ef4444',
  },
];

export const TOOL_MAP: Record<ToolType, ToolMeta> = Object.fromEntries(
  TOOL_LIST.map((t) => [t.id, t]),
) as Record<ToolType, ToolMeta>;
