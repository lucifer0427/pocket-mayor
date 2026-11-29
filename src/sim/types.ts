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
  | 'safety_station';

export type ToolType = 'inspect' | ZoneType | 'bulldoze';

export type OverlayMode = 'normal' | 'power' | 'water' | 'desirability' | 'services' | 'pollution';

export type TimeOfDayMode = 'auto' | 'day' | 'sunset' | 'night';

export type SimSpeed = 0 | 1 | 2 | 3;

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
  waterfront: boolean;
  population: number;
  variant: number;
}

export interface CityStats {
  funds: number;
  debt: number;
  taxRate: number;
  approval: number;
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
  loanInterestPerMonth: number;
  powerSupply: number;
  powerDemand: number;
  waterSupply: number;
  waterDemand: number;
  crisisMonths: number;
}

export interface AdvisorTip {
  level: 'info' | 'warn' | 'danger';
  message: string;
}

export interface ToolMeta {
  id: ToolType;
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
    label: '檢視',
    hotkey: 'Q',
    cost: 0,
    upkeep: 0,
    description: '點擊地塊查看電力、水源、服務覆蓋與地價',
    accent: '#64748b',
  },
  {
    id: 'road',
    label: '道路/橋',
    hotkey: '1',
    cost: 15,
    upkeep: 1,
    description: '連接分區並傳導水電；跨越水域自動建橋 ($45)',
    accent: '#475569',
  },
  {
    id: 'residential',
    label: '住宅區',
    hotkey: '2',
    cost: 40,
    upkeep: 0,
    description: '吸引市民入住並提供稅收與勞動力',
    accent: '#22c55e',
  },
  {
    id: 'commercial',
    label: '商業區',
    hotkey: '3',
    cost: 55,
    upkeep: 0,
    description: '提供商業就業與高稅收，需鄰近住宅與教育',
    accent: '#3b82f6',
  },
  {
    id: 'industrial',
    label: '工業區',
    hotkey: '4',
    cost: 60,
    upkeep: 0,
    description: '初期經濟引擎，但會產生污染影響周邊住宅',
    accent: '#f59e0b',
  },
  {
    id: 'power_plant',
    label: '燃煤電廠',
    hotkey: '5',
    cost: 260,
    upkeep: 18,
    radius: 3,
    description: '提供 120 電力，造價低但會產生局部空氣污染',
    accent: '#eab308',
  },
  {
    id: 'solar_plant',
    label: '太陽能廠',
    hotkey: '6',
    cost: 480,
    upkeep: 8,
    description: '提供 100 潔淨電力，零污染且維護費低',
    accent: '#38bdf8',
  },
  {
    id: 'water_tower',
    label: '水塔',
    hotkey: '7',
    cost: 180,
    upkeep: 10,
    description: '提供 120 水源（鄰近河流可提升至 160）',
    accent: '#06b6d4',
  },
  {
    id: 'park',
    label: '公園',
    hotkey: '8',
    cost: 50,
    upkeep: 3,
    radius: 4,
    description: '提升周邊地價與宜居度並減緩工業污染',
    accent: '#10b981',
  },
  {
    id: 'clinic',
    label: '診所',
    hotkey: '9',
    cost: 220,
    upkeep: 14,
    radius: 6,
    description: '提升半徑 6 格居民健康、支持率與住宅等級上限',
    accent: '#f43f5e',
  },
  {
    id: 'school',
    label: '學校',
    hotkey: '0',
    cost: 250,
    upkeep: 16,
    radius: 6,
    description: '提升半徑 6 格教育水準，加速住宅與商業升級',
    accent: '#8b5cf6',
  },
  {
    id: 'safety_station',
    label: '警消局',
    hotkey: 'F',
    cost: 230,
    upkeep: 15,
    radius: 7,
    description: '保護半徑 7 格治安與消防安全，大幅提升地價',
    accent: '#ef4444',
  },
  {
    id: 'bulldoze',
    label: '拆除',
    hotkey: 'B',
    cost: 5,
    upkeep: 0,
    description: '清除道路、建築或整平樹林',
    accent: '#dc2626',
  },
];

export const TOOL_MAP: Record<ToolType, ToolMeta> = Object.fromEntries(
  TOOL_LIST.map((t) => [t.id, t]),
) as Record<ToolType, ToolMeta>;
