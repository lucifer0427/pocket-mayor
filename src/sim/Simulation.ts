import { CityGrid } from './CityGrid';
import { recomputeNetworks } from './PowerWaterGraph';
import {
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
  reason?: 'insufficient_funds' | 'occupied' | 'invalid' | 'empty';
  cost: number;
}

export class Simulation {
  readonly grid: CityGrid;
  stats: CityStats;
  speed: SimSpeed = 1;
  private rngState: number;
  private dayAccumulator = 0;

  onChange?: () => void;
  onLevelUp?: (tile: TileData) => void;

  constructor(seed = 42, size = GRID_SIZE) {
    this.grid = new CityGrid(size);
    this.rngState = seed >>> 0 || 1;
    this.stats = Simulation.createInitialStats();
    this.recalculate();
  }

  static createInitialStats(): CityStats {
    return {
      funds: 2500,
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
      powerSupply: 0,
      powerDemand: 0,
      waterSupply: 0,
      waterDemand: 0,
    };
  }

  private nextRandom(): number {
    // Mulberry32 deterministic PRNG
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
      if (tile.zone === 'none') return { changed: false, reason: 'empty', cost: 0 };
      if (this.stats.funds < meta.cost) {
        return { changed: false, reason: 'insufficient_funds', cost: meta.cost };
      }
      return { changed: true, cost: meta.cost };
    }

    if (tile.zone !== 'none') {
      return { changed: false, reason: 'occupied', cost: 0 };
    }
    if (this.stats.funds < meta.cost) {
      return { changed: false, reason: 'insufficient_funds', cost: meta.cost };
    }
    return { changed: true, cost: meta.cost };
  }

  placeTool(x: number, z: number, tool: ToolType): PlaceResult {
    const check = this.canPlaceTool(x, z, tool);
    if (!check.changed) return check;

    const targetZone: ZoneType = tool === 'bulldoze' ? 'none' : (tool as ZoneType);
    this.grid.setZone(x, z, targetZone);
    this.stats.funds -= check.cost;
    this.recalculate();
    this.onChange?.();
    return check;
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
      // Monthly budget settlement
      this.recalculate();
      this.stats.funds += this.stats.incomePerMonth - this.stats.upkeepPerMonth;
    }

    // Evaluate zone growth every 2 days
    if (this.stats.day % 2 === 0) {
      this.evaluateGrowth();
      this.recalculate();
    }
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
        // Stagnate or downgrade if utilities lost
        if (tile.level > 1 && this.nextRandom() < 0.15) {
          tile.level -= 1;
        }
        continue;
      }

      if (tile.level === 0) {
        const chance = demand > 0 ? 0.28 + demand / 300 : 0.05;
        if (demand > -15 && this.nextRandom() < chance) {
          tile.level = 1;
          this.onLevelUp?.(tile);
        }
      } else if (tile.level < 3) {
        const minDesirability = tile.zone === 'industrial' ? 20 : 42 + tile.level * 14;
        if (demand > 12 && tile.desirability >= minDesirability && this.nextRandom() < 0.12) {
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

    for (const tile of this.grid.tiles) {
      switch (tile.zone) {
        case 'residential':
          rTiles++;
          tile.population = tile.level === 0 ? 0 : tile.level === 1 ? 12 : tile.level === 2 ? 32 : 70;
          population += tile.population;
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
          upkeep += TOOL_MAP.road.upkeep;
          break;
        case 'power_plant':
          upkeep += TOOL_MAP.power_plant.upkeep;
          break;
        case 'water_tower':
          upkeep += TOOL_MAP.water_tower.upkeep;
          break;
        case 'park':
          upkeep += TOOL_MAP.park.upkeep;
          break;
      }
    }

    const totalJobs = commercialJobs + industrialJobs;
    this.stats.population = population;
    this.stats.jobs = totalJobs;
    this.stats.upkeepPerMonth = upkeep;
    this.stats.incomePerMonth = Math.round(
      population * 0.65 + commercialJobs * 0.8 + industrialJobs * 0.55,
    );

    // RCI Demand balance (-100 to 100)
    const laborRatio = totalJobs - population * 0.85;
    this.stats.demandR = clamp(Math.round(55 + laborRatio * 0.8 - rTiles * 0.5), -100, 100);
    this.stats.demandC = clamp(Math.round(30 + (population * 0.45 - commercialJobs) * 1.1 - cTiles * 0.4), -100, 100);
    this.stats.demandI = clamp(Math.round(45 + (population * 0.4 - industrialJobs) * 0.9 - iTiles * 0.4), -100, 100);
  }

  reset(seed = 42): void {
    this.rngState = seed >>> 0 || 1;
    for (const tile of this.grid.tiles) {
      this.grid.setZone(tile.x, tile.z, 'none');
    }
    this.stats = Simulation.createInitialStats();
    this.recalculate();
    this.onChange?.();
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
