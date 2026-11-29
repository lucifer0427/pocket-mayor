export const GRID_SIZE = 32;
export const TILE_SIZE = 2;

export type ZoneType =
  | 'none'
  | 'road'
  | 'residential'
  | 'commercial'
  | 'industrial'
  | 'power_plant'
  | 'water_tower'
  | 'park';

export type ToolType = 'inspect' | ZoneType | 'bulldoze';

export type OverlayMode = 'normal' | 'power' | 'water' | 'desirability';

export type SimSpeed = 0 | 1 | 2 | 3;

export interface TileData {
  x: number;
  z: number;
  zone: ZoneType;
  level: number;
  powered: boolean;
  watered: boolean;
  roadAccess: boolean;
  pollution: number;
  desirability: number;
  population: number;
  variant: number;
}

export interface CityStats {
  funds: number;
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
}

export interface ToolMeta {
  id: ToolType;
  label: string;
  hotkey: string;
  cost: number;
  upkeep: number;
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
    description: '點擊地塊查看電力、水源、地價與人口資訊',
    accent: '#64748b',
  },
  {
    id: 'road',
    label: '道路',
    hotkey: '1',
    cost: 15,
    upkeep: 1,
    description: '連接分區並傳導電力與車流',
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
    description: '提供商業就業與高稅收，需鄰近住宅與道路',
    accent: '#3b82f6',
  },
  {
    id: 'industrial',
    label: '工業區',
    hotkey: '4',
    cost: 60,
    upkeep: 0,
    description: '大量就業與初期成長引擎，但會產生周邊污染',
    accent: '#f59e0b',
  },
  {
    id: 'power_plant',
    label: '發電廠',
    hotkey: '5',
    cost: 280,
    upkeep: 18,
    description: '提供 120 單位電力，沿相鄰建築與道路供電',
    accent: '#eab308',
  },
  {
    id: 'water_tower',
    label: '水塔',
    hotkey: '6',
    cost: 180,
    upkeep: 10,
    description: '提供 120 單位水源，沿相鄰建築與道路供水',
    accent: '#06b6d4',
  },
  {
    id: 'park',
    label: '公園',
    hotkey: '7',
    cost: 50,
    upkeep: 3,
    description: '提升周邊地價與宜居度並減緩工業污染',
    accent: '#10b981',
  },
  {
    id: 'bulldoze',
    label: '拆除',
    hotkey: 'B',
    cost: 5,
    upkeep: 0,
    description: '清除現有道路或建築（僅收少許清理費）',
    accent: '#ef4444',
  },
];

export const TOOL_MAP: Record<ToolType, ToolMeta> = Object.fromEntries(
  TOOL_LIST.map((t) => [t.id, t]),
) as Record<ToolType, ToolMeta>;
