import { CityGrid } from './CityGrid';
import { recomputeNetworks } from './PowerWaterGraph';
import {
  FUN_EVENTS,
  QUEST_DEFINITIONS,
  STICKER_LIST,
  evaluateQuests,
  evaluateStickers,
} from './QuestAndEvents';
import {
  type AdvisorTip,
  type CityEvent,
  type CityStats,
  GRID_SIZE,
  type QuestProgress,
  type SimSpeed,
  type StickerId,
  type StickerMeta,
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
  { pop: 60, tier: '熱鬧小村', bonus: 350 },
  { pop: 180, tier: '陽光小鎮', bonus: 700 },
  { pop: 400, tier: '夢想大都會', bonus: 1200 },
];

export class Simulation {
  readonly grid: CityGrid;
  stats: CityStats;
  speed: SimSpeed = 1;
  private rngState: number;
  private dayAccumulator = 0;
  private eventCooldownDays = 22;
  private eventCounter = 0;

  private unlockedMilestones = new Set<number>();
  readonly completedQuests = new Set<string>();
  readonly unlockedStickers = new Set<StickerId>();
  activeEvent: CityEvent | null = null;

  onChange?: () => void;
  onLevelUp?: (tile: TileData) => void;
  onMilestone?: (tier: string, bonus: number) => void;
  onQuestComplete?: (quest: QuestProgress) => void;
  onStickerUnlock?: (sticker: StickerMeta) => void;
  onEventTrigger?: (event: CityEvent) => void;

  constructor(seed = 42, size = GRID_SIZE) {
    this.grid = new CityGrid(size, seed);
    this.rngState = seed >>> 0 || 1;
    this.stats = Simulation.createInitialStats();
    this.recalculate();
  }

  static createInitialStats(): CityStats {
    return {
      funds: 2600,
      taxRate: 9,
      approval: 80,
      eventApprovalBoost: 0,
      cityTier: '黏土新村',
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
      powerSupply: 0,
      powerDemand: 0,
      waterSupply: 0,
      waterDemand: 0,
      piggyBankCooldown: 0,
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
      cost = 45;
    } else if (tile.terrain === 'forest') {
      cost += 5;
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
    this.checkProgressRewards();
    this.onChange?.();
    return check;
  }

  setTaxRate(rate: number): void {
    this.stats.taxRate = clamp(Math.round(rate), 6, 12);
    this.recalculate();
    this.onChange?.();
  }

  claimPiggyBankAid(): boolean {
    if (this.stats.piggyBankCooldown > 0 || this.stats.funds >= 250) {
      return false;
    }
    this.stats.funds += 250;
    this.stats.piggyBankCooldown = 3; // 3 months cooldown
    this.onChange?.();
    return true;
  }

  resolveActiveEvent(choiceIndex: 0 | 1): string | null {
    if (!this.activeEvent) return null;
    const choice = this.activeEvent.choices[choiceIndex];
    if (choice.cost > 0 && this.stats.funds < choice.cost) {
      return null;
    }
    this.stats.funds += choice.fundsDelta;
    this.stats.eventApprovalBoost = clamp(
      this.stats.eventApprovalBoost + choice.approvalBonus,
      -15,
      25,
    );
    const toast = choice.resultToast;
    this.activeEvent = null;
    this.recalculate();
    this.checkProgressRewards();
    this.onChange?.();
    return toast;
  }

  getQuests(): QuestProgress[] {
    return evaluateQuests(this.grid, this.stats, this.completedQuests);
  }

  getActiveQuest(): QuestProgress | null {
    return this.getQuests().find((q) => !q.completed) ?? null;
  }

  update(dtSeconds: number): void {
    if (this.speed === 0 || this.activeEvent) return;
    const secondsPerDay = this.speed === 1 ? 1.15 : this.speed === 2 ? 0.5 : 0.2;
    this.dayAccumulator += dtSeconds;

    let stepped = false;
    while (this.dayAccumulator >= secondsPerDay) {
      this.dayAccumulator -= secondsPerDay;
      this.stepDay();
      stepped = true;
      if (this.activeEvent) break;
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
      const net = this.stats.incomePerMonth - this.stats.upkeepPerMonth;
      this.stats.funds = Math.max(0, this.stats.funds + net);

      if (this.stats.piggyBankCooldown > 0) {
        this.stats.piggyBankCooldown -= 1;
      }
      // Gently decay temporary event approval boost back toward 0
      if (this.stats.eventApprovalBoost > 0) {
        this.stats.eventApprovalBoost = Math.max(0, this.stats.eventApprovalBoost - 2);
      } else if (this.stats.eventApprovalBoost < 0) {
        this.stats.eventApprovalBoost = Math.min(0, this.stats.eventApprovalBoost + 2);
      }
    }

    if (this.stats.day % 2 === 0) {
      this.evaluateGrowth();
      this.recalculate();
      this.checkProgressRewards();
    }

    // Trigger fun kid-friendly decision event periodically
    this.eventCooldownDays -= 1;
    if (this.eventCooldownDays <= 0 && !this.activeEvent && this.stats.population >= 20) {
      this.eventCooldownDays = 26;
      const evt = FUN_EVENTS[this.eventCounter % FUN_EVENTS.length];
      this.eventCounter += 1;
      this.activeEvent = evt;
      this.onEventTrigger?.(evt);
    }
  }

  private checkProgressRewards(): void {
    // 1. Milestones
    for (const m of MILESTONES) {
      if (this.stats.population >= m.pop && !this.unlockedMilestones.has(m.pop)) {
        this.unlockedMilestones.add(m.pop);
        this.stats.cityTier = m.tier;
        this.stats.funds += m.bonus;
        this.onMilestone?.(m.tier, m.bonus);
      }
    }
    const next = MILESTONES.find((m) => m.pop > this.stats.population);
    this.stats.nextMilestonePop = next ? next.pop : 600;

    // 2. Quests
    for (const qDef of QUEST_DEFINITIONS) {
      if (this.completedQuests.has(qDef.id)) continue;
      const current = qDef.measure(this.grid, this.stats);
      if (current >= qDef.target) {
        this.completedQuests.add(qDef.id);
        this.stats.funds += qDef.reward;
        this.onQuestComplete?.({
          id: qDef.id,
          emoji: qDef.emoji,
          title: qDef.title,
          description: qDef.description,
          reward: qDef.reward,
          current: qDef.target,
          target: qDef.target,
          completed: true,
        });
      }
    }

    // 3. Stickers
    const earned = evaluateStickers(this.grid, this.stats);
    for (const id of earned) {
      if (!this.unlockedStickers.has(id)) {
        this.unlockedStickers.add(id);
        const meta = STICKER_LIST.find((s) => s.id === id);
        if (meta) this.onStickerUnlock?.(meta);
      }
    }
  }

  syncMilestonesFromPopulation(): void {
    this.unlockedMilestones.clear();
    let tier = '黏土新村';
    for (const m of MILESTONES) {
      if (this.stats.population >= m.pop) {
        this.unlockedMilestones.add(m.pop);
        tier = m.tier;
      }
    }
    this.stats.cityTier = tier;
    const next = MILESTONES.find((m) => m.pop > this.stats.population);
    this.stats.nextMilestonePop = next ? next.pop : 600;
  }

  seedStarterTown(): void {
    const cx = Math.floor(this.grid.size / 2) - 4;
    const cz = Math.floor(this.grid.size / 2);
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const t = this.grid.getTile(cx + dx, cz + dz);
        if (t) t.terrain = 'grass';
      }
    }
    this.grid.recomputeWaterfront();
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
    // Pre-mark green_hero only when user builds their own or keep initial unlocked cleanly
    const initialStickers = evaluateStickers(this.grid, this.stats);
    for (const s of initialStickers) this.unlockedStickers.add(s);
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
        if (tile.level > 1 && this.nextRandom() < 0.12) {
          tile.level -= 1;
        }
        continue;
      }

      if (tile.level === 0) {
        const chance = demand > 0 ? 0.28 + demand / 280 : 0.06;
        if (demand > -15 && this.nextRandom() < chance) {
          tile.level = 1;
          this.onLevelUp?.(tile);
        }
      } else if (tile.level < 3) {
        const needsService = tile.level === 2 && tile.zone !== 'industrial' && tile.serviceScore < 33;
        if (needsService) continue;

        const minDesirability = tile.zone === 'industrial' ? 20 : 40 + tile.level * 12;
        if (demand > 8 && tile.desirability >= minDesirability && this.nextRandom() < 0.14) {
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
            let tileHappy = 68 + (tile.desirability - 50) * 0.45;
            if (tile.hasFerris) tileHappy += 12;
            if (!tile.powered) tileHappy -= 22;
            if (!tile.watered) tileHappy -= 22;
            happySum += clamp(tileHappy, 10, 100);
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
        case 'ferris_wheel':
          upkeep += TOOL_MAP[tile.zone].upkeep;
          break;
      }
    }

    const totalJobs = commercialJobs + industrialJobs;
    this.stats.population = population;
    this.stats.jobs = totalJobs;
    this.stats.upkeepPerMonth = upkeep;

    const taxMultiplier = this.stats.taxRate / 9;
    this.stats.incomePerMonth = Math.round(
      (population * 0.72 + commercialJobs * 0.9 + industrialJobs * 0.6) * taxMultiplier,
    );

    const baseApproval = builtRes > 0 ? happySum / builtRes : 80;
    const taxPenalty = (this.stats.taxRate - 9) * 3.2;
    this.stats.approval = clamp(
      Math.round(baseApproval - taxPenalty + this.stats.eventApprovalBoost),
      0,
      100,
    );

    const laborRatio = totalJobs - population * 0.85;
    const taxDemandMod = (9 - this.stats.taxRate) * 4;
    this.stats.demandR = clamp(Math.round(55 + laborRatio * 0.8 - rTiles * 0.5 + taxDemandMod), -100, 100);
    this.stats.demandC = clamp(
      Math.round(32 + (population * 0.45 - commercialJobs) * 1.1 - cTiles * 0.4 + taxDemandMod * 0.8),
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
      return { level: 'danger', message: '⚡ 電力不夠囉！蓋一座太陽能或發電廠幫大家亮燈吧。' };
    }
    if (this.stats.waterDemand > this.stats.waterSupply) {
      return { level: 'danger', message: '💧 自來水不夠啦！在河邊蓋水塔水量會變更大喔！' };
    }
    if (this.stats.funds < 100 && this.stats.piggyBankCooldown === 0) {
      return { level: 'warn', message: '🐷 零用錢快花光了！點上方「小豬撲滿」領取補助金吧！' };
    }

    const pollutedHomes = this.grid.tiles.filter(
      (t) => t.zone === 'residential' && t.level > 0 && t.pollution >= 25,
    ).length;
    if (pollutedHomes > 0) {
      return { level: 'warn', message: `🌳 有 ${pollutedHomes} 間小房子附近煙霧太多，種座小公園趕走灰塵吧！` };
    }

    const unservedLv2 = this.grid.tiles.filter(
      (t) => (t.zone === 'residential' || t.zone === 'commercial') && t.level === 2 && t.serviceScore < 33,
    ).length;
    if (unservedLv2 > 0) {
      return { level: 'info', message: '🏫 蓋一間小診所、學校或消防警局，Lv.2 房子就能升級成大高樓囉！' };
    }

    const activeQuest = this.getActiveQuest();
    if (activeQuest) {
      return { level: 'info', message: `${activeQuest.emoji} 任務提示：${activeQuest.description}` };
    }
    return { level: 'info', message: '🎉 你把這座黏土小鎮經營得超棒！繼續自由裝飾你的夢想城市吧！' };
  }

  reset(seed = 42): void {
    this.rngState = seed >>> 0 || 1;
    this.unlockedMilestones.clear();
    this.completedQuests.clear();
    this.unlockedStickers.clear();
    this.activeEvent = null;
    this.eventCooldownDays = 22;
    this.grid.regenerateTerrain(seed);
    this.stats = Simulation.createInitialStats();
    this.recalculate();
    this.onChange?.();
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
