import { CityGrid } from './CityGrid';
import { recomputeNetworks } from './PowerWaterGraph';
import {
  type AdvisorTip,
  type CityStats,
  GRID_SIZE,
  type SimSpeed,
  TOOL_MAP,
  type TileData,
  type ToolType,
  type ZoneType,
} from './types';

export interface PlaceResult {
  changed: boolean;
  reason?: 'insufficient_funds' | 'occupied' | 'invalid' | 'empty' | 'terrain_blocked';
  cost: number;
}

const MILESTONES = [
  { pop: 60, tier: '繁榮小鎮', bonus: 400 },
  { pop: 200, tier: '區域都市', bonus: 800 },
  { pop: 500, tier: '現代都會', bonus: 1500 },
];

export class Simulation {
  readonly grid: CityGrid;
  stats: CityStats;
  speed: SimSpeed = 1;
  private rngState: number;
  private dayAccumulator = 0;
  private unlockedMilestones = new Set<number>();

  onChange?: () => void;
  onLevelUp?: (tile: TileData) => void;
  onMilestone?: (tier: string, bonus: number) => void;
  onCrisis?: () => void;

  constructor(seed = 42, size = GRID_SIZE) {
    this.grid = new CityGrid(size, seed);
    this.rngState = seed >>> 0 || 1;
    this.stats = Simulation.createInitialStats();
    this.recalculate();
  }

  static createInitialStats(): CityStats {
    return {
      funds: 2500,
      debt: 0,
      taxRate: 9,
      approval: 75,
      cityTier: '新興村落',
      nextMilestonePop: 60,
      population: 0,
      jobs: 0,
      day: 1,
      month: 1,
      year: 2026,
      demandR: 60,
      demandC: 35,
      demandI: 45,
      incomePerMonth: 0,
      upkeepPerMonth: 0,
      loanInterestPerMonth: 0,
      powerSupply: 0,
      powerDemand: 0,
      waterSupply: 0,
      waterDemand: 0,
      crisisMonths: 0,
    };
  }

  private nextRandom(): number {
    this.rngState |= 0;
    this.rngState = (this.rngState + 0x6d2b79f5) | 0;
    let t = Math.imul(this.rngState ^ (this.rngState >>> 15), 1 | this.rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  canPlaceTool(x: number, z: number, tool: ToolType): PlaceResult {
    if (tool === 'inspect') return { changed: false, reason: 'invalid', cost: 0 };
    const tile = this.grid.getTile(x, z);
    if (!tile) return { changed: false, reason: 'invalid', cost: 0 };

    const meta = TOOL_MAP[tool];
    if (tool === 'bulldoze') {
      if (tile.zone === 'none' && tile.terrain !== 'forest') {
        return { changed: false, reason: 'empty', cost: 0 };
      }
      if (this.stats.funds < meta.cost) {
        return { changed: false, reason: 'insufficient_funds', cost: meta.cost };
      }
      return { changed: true, cost: meta.cost };
    }

    if (tile.zone !== 'none') {
      return { changed: false, reason: 'occupied', cost: 0 };
    }

    if (tile.terrain === 'hill') {
      return { changed: false, reason: 'terrain_blocked', cost: 0 };
    }

    if (tile.terrain === 'water' && tool !== 'road') {
      return { changed: false, reason: 'terrain_blocked', cost: 0 };
    }

    let cost = meta.cost;
    if (tool === 'road' && tile.terrain === 'water') {
      cost = 45; // Bridge cost
    } else if (tile.terrain === 'forest') {
      cost += 5; // Forest clearing fee
    }

    if (this.stats.funds < cost) {
      return { changed: false, reason: 'insufficient_funds', cost };
    }
    return { changed: true, cost };
  }

  placeTool(x: number, z: number, tool: ToolType): PlaceResult {
    const check = this.canPlaceTool(x, z, tool);
    if (!check.changed) return check;

    const tile = this.grid.getTile(x, z)!;
    if (tool === 'bulldoze') {
      if (tile.zone === 'none' && tile.terrain === 'forest') {
        tile.terrain = 'grass';
      } else {
        this.grid.setZone(x, z, 'none');
      }
    } else {
      this.grid.setZone(x, z, tool as ZoneType);
    }

    this.stats.funds -= check.cost;
    this.recalculate();
    this.onChange?.();
    return check;
  }

  setTaxRate(rate: number): void {
    this.stats.taxRate = clamp(Math.round(rate), 5, 15);
    this.recalculate();
    this.onChange?.();
  }

  takeLoan(): boolean {
    if (this.stats.debt >= 3300) return false;
    this.stats.funds += 1000;
    this.stats.debt += 1100;
    this.recalculate();
    this.onChange?.();
    return true;
  }

  repayLoan(): boolean {
    if (this.stats.debt <= 0) return false;
    const pay = Math.min(500, this.stats.debt);
    if (this.stats.funds < pay) return false;
    this.stats.funds -= pay;
    this.stats.debt -= pay;
    this.recalculate();
    this.onChange?.();
    return true;
  }

  update(dtSeconds: number): void {
    if (this.speed === 0) return;
    const secondsPerDay = this.speed === 1 ? 1.2 : this.speed === 2 ? 0.5 : 0.2;
    this.dayAccumulator += dtSeconds;

    let stepped = false;
    while (this.dayAccumulator >= secondsPerDay) {
      this.dayAccumulator -= secondsPerDay;
      this.stepDay();
      stepped = true;
    }

    if (stepped) {
      this.onChange?.();
    }
  }

  stepDay(): void {
    this.stats.day += 1;
    if (this.stats.day > 30) {
      this.stats.day = 1;
      this.stats.month += 1;
      if (this.stats.month > 12) {
        this.stats.month = 1;
        this.stats.year += 1;
      }

      this.recalculate();
      const net =
        this.stats.incomePerMonth - this.stats.upkeepPerMonth - this.stats.loanInterestPerMonth;
      this.stats.funds += net;

      if (this.stats.debt > 0) {
        this.stats.debt = Math.max(0, this.stats.debt - 50);
      }

      if (this.stats.approval < 20 && this.stats.funds < -500) {
        this.stats.crisisMonths += 1;
        if (this.stats.crisisMonths >= 3) {
          this.speed = 0;
          this.onCrisis?.();
        }
      } else {
        this.stats.crisisMonths = 0;
      }
    }

    if (this.stats.day % 2 === 0) {
      this.evaluateGrowth();
      this.recalculate();
      this.checkMilestones();
    }
  }

  private checkMilestones(): void {
    for (const m of MILESTONES) {
      if (this.stats.population >= m.pop && !this.unlockedMilestones.has(m.pop)) {
        this.unlockedMilestones.add(m.pop);
        this.stats.cityTier = m.tier;
        this.stats.funds += m.bonus;
        this.onMilestone?.(m.tier, m.bonus);
      }
    }
    const next = MILESTONES.find((m) => m.pop > this.stats.population);
    this.stats.nextMilestonePop = next ? next.pop : 1000;
  }

  syncMilestonesFromPopulation(): void {
    this.unlockedMilestones.clear();
    let tier = '新興村落';
    for (const m of MILESTONES) {
      if (this.stats.population >= m.pop) {
        this.unlockedMilestones.add(m.pop);
        tier = m.tier;
      }
    }
    this.stats.cityTier = tier;
    const next = MILESTONES.find((m) => m.pop > this.stats.population);
    this.stats.nextMilestonePop = next ? next.pop : 1000;
  }

  seedStarterTown(): void {
    const cx = Math.floor(this.grid.size / 2) - 4;
    const cz = Math.floor(this.grid.size / 2);
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const t = this.grid.getTile(cx + dx, cz + dz);
        if (t && t.terrain !== 'water') t.terrain = 'grass';
      }
    }
    for (let dx = -2; dx <= 2; dx++) {
      this.grid.setZone(cx + dx, cz, 'road');
    }
    for (let dz = -2; dz <= 2; dz++) {
      this.grid.setZone(cx, cz + dz, 'road');
    }
    this.grid.setZone(cx - 2, cz - 1, 'solar_plant');
    this.grid.setZone(cx + 2, cz - 1, 'water_tower');
    this.grid.setZone(cx - 1, cz - 1, 'park');
    this.grid.setZone(cx + 1, cz - 1, 'commercial');
    this.grid.setZone(cx - 1, cz + 1, 'residential');
    this.grid.setZone(cx + 1, cz + 1, 'residential');
    this.grid.getTile(cx + 1, cz - 1)!.level = 1;
    this.grid.getTile(cx - 1, cz + 1)!.level = 1;
    this.grid.getTile(cx + 1, cz + 1)!.level = 1;
    this.recalculate();
    this.syncMilestonesFromPopulation();
  }

  private evaluateGrowth(): void {
    for (const tile of this.grid.tiles) {
      if (
        tile.zone !== 'residential' &&
        tile.zone !== 'commercial' &&
        tile.zone !== 'industrial'
      ) {
        continue;
      }

      const canOperate = tile.roadAccess && tile.powered && tile.watered;
      const demand =
        tile.zone === 'residential'
          ? this.stats.demandR
          : tile.zone === 'commercial'
            ? this.stats.demandC
            : this.stats.demandI;

      if (!canOperate) {
        if (tile.level > 1 && this.nextRandom() < 0.15) {
          tile.level -= 1;
        }
        continue;
      }

      if (tile.level === 0) {
        const chance = demand > 0 ? 0.26 + demand / 300 : 0.05;
        if (demand > -15 && this.nextRandom() < chance) {
          tile.level = 1;
          this.onLevelUp?.(tile);
        }
      } else if (tile.level < 3) {
        // Level 3 residential/commercial requires some city service coverage
        const needsService = tile.level === 2 && tile.zone !== 'industrial' && tile.serviceScore < 33;
        if (needsService) continue;

        const minDesirability = tile.zone === 'industrial' ? 20 : 42 + tile.level * 12;
        if (demand > 10 && tile.desirability >= minDesirability && this.nextRandom() < 0.13) {
          tile.level += 1;
          this.onLevelUp?.(tile);
        }
      }
    }
  }

  recalculate(): void {
    const net = recomputeNetworks(this.grid);
    this.stats.powerSupply = net.powerSupply;
    this.stats.powerDemand = net.powerDemand;
    this.stats.waterSupply = net.waterSupply;
    this.stats.waterDemand = net.waterDemand;

    let population = 0;
    let commercialJobs = 0;
    let industrialJobs = 0;
    let upkeep = 0;
    let rTiles = 0;
    let cTiles = 0;
    let iTiles = 0;
    let happySum = 0;
    let builtRes = 0;

    for (const tile of this.grid.tiles) {
      switch (tile.zone) {
        case 'residential':
          rTiles++;
          tile.population = tile.level === 0 ? 0 : tile.level === 1 ? 12 : tile.level === 2 ? 32 : 70;
          population += tile.population;
          if (tile.level > 0) {
            builtRes++;
            let tileHappy = 60 + (tile.desirability - 50) * 0.5;
            if (!tile.powered) tileHappy -= 22;
            if (!tile.watered) tileHappy -= 22;
            happySum += clamp(tileHappy, 5, 100);
          }
          break;
        case 'commercial':
          cTiles++;
          tile.population = tile.level === 0 ? 0 : tile.level === 1 ? 10 : tile.level === 2 ? 28 : 60;
          commercialJobs += tile.population;
          break;
        case 'industrial':
          iTiles++;
          tile.population = tile.level === 0 ? 0 : tile.level === 1 ? 14 : tile.level === 2 ? 34 : 65;
          industrialJobs += tile.population;
          break;
        case 'road':
        case 'power_plant':
        case 'solar_plant':
        case 'water_tower':
        case 'park':
        case 'clinic':
        case 'school':
        case 'safety_station':
          upkeep += TOOL_MAP[tile.zone].upkeep;
          break;
      }
    }

    const totalJobs = commercialJobs + industrialJobs;
    this.stats.population = population;
    this.stats.jobs = totalJobs;
    this.stats.upkeepPerMonth = upkeep;
    this.stats.loanInterestPerMonth = this.stats.debt > 0 ? Math.ceil(this.stats.debt * 0.035) : 0;

    const taxMultiplier = this.stats.taxRate / 9;
    this.stats.incomePerMonth = Math.round(
      (population * 0.65 + commercialJobs * 0.85 + industrialJobs * 0.55) * taxMultiplier,
    );

    // Approval rating affected by average resident happiness and tax rate
    const baseApproval = builtRes > 0 ? happySum / builtRes : 75;
    const taxPenalty = (this.stats.taxRate - 9) * 3.5;
    this.stats.approval = clamp(Math.round(baseApproval - taxPenalty), 0, 100);

    // RCI Demand balance (-100 to 100)
    const laborRatio = totalJobs - population * 0.85;
    const taxDemandMod = (9 - this.stats.taxRate) * 4;
    this.stats.demandR = clamp(Math.round(55 + laborRatio * 0.8 - rTiles * 0.5 + taxDemandMod), -100, 100);
    this.stats.demandC = clamp(
      Math.round(30 + (population * 0.45 - commercialJobs) * 1.1 - cTiles * 0.4 + taxDemandMod * 0.8),
      -100,
      100,
    );
    this.stats.demandI = clamp(
      Math.round(45 + (population * 0.4 - industrialJobs) * 0.9 - iTiles * 0.4 + taxDemandMod * 0.6),
      -100,
      100,
    );
  }

  getAdvisorTip(): AdvisorTip {
    if (this.stats.powerDemand > this.stats.powerSupply) {
      return { level: 'danger', message: '電力供應不足！請增建燃煤電廠或太陽能廠。' };
    }
    if (this.stats.waterDemand > this.stats.waterSupply) {
      return { level: 'danger', message: '水源供應吃緊！河岸旁建造水塔可獲得更高產量。' };
    }
    const net =
      this.stats.incomePerMonth - this.stats.upkeepPerMonth - this.stats.loanInterestPerMonth;
    if (this.stats.funds < 150 && net < 0) {
      return { level: 'danger', message: '財政持續赤字且資金見底，可開啟「預算」調整稅率或申請貸款。' };
    }
    if (this.stats.taxRate >= 12) {
      return { level: 'warn', message: '目前稅率偏高，正在壓抑市民滿意度與城市成長。' };
    }

    const pollutedHomes = this.grid.tiles.filter(
      (t) => t.zone === 'residential' && t.level > 0 && t.pollution >= 25,
    ).length;
    if (pollutedHomes > 0) {
      return { level: 'warn', message: `有 ${pollutedHomes} 處住宅受工業污染影響，建議種植公園或遠離工業區。` };
    }

    const unservedLv2 = this.grid.tiles.filter(
      (t) => (t.zone === 'residential' || t.zone === 'commercial') && t.level === 2 && t.serviceScore < 33,
    ).length;
    if (unservedLv2 > 0) {
      return { level: 'info', message: '部分 Lv.2 建築缺乏診所／學校／警消覆蓋，無法升級至 Lv.3 大樓！' };
    }

    if (this.stats.population === 0) {
      return { level: 'info', message: '歡迎就任市長！先鋪設道路連接電廠、水塔與住宅區吧。' };
    }
    return { level: 'info', message: `城市運作良好！距離下個里程碑還差 ${Math.max(0, this.stats.nextMilestonePop - this.stats.population)} 位市民。` };
  }

  reset(seed = 42): void {
    this.rngState = seed >>> 0 || 1;
    this.unlockedMilestones.clear();
    this.grid.regenerateTerrain(seed);
    this.stats = Simulation.createInitialStats();
    this.recalculate();
    this.onChange?.();
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
