import { describe, expect, it } from 'vitest';
import { CityGrid } from '../CityGrid';
import { deserializeSimulation, serializeSimulation } from '../SaveManager';
import { Simulation } from '../Simulation';

describe('CityGrid & Terrain', () => {
  it('converts between grid and world coordinates symmetrically', () => {
    const { wx, wz } = CityGrid.gridToWorld(10, 15);
    const back = CityGrid.worldToGrid(wx, wz);
    expect(back).toEqual({ x: 10, z: 15 });
  });

  it('generates water, forest, and grass terrain deterministically', () => {
    const g1 = new CityGrid(16, 42);
    const g2 = new CityGrid(16, 42);
    expect(g1.tiles.map((t) => t.terrain)).toEqual(g2.tiles.map((t) => t.terrain));
    expect(g1.tiles.some((t) => t.terrain === 'water')).toBe(true);
  });

  it('computes 4-directional road bitmask accurately', () => {
    const grid = new CityGrid(8, 1);
    grid.setTerrain(4, 4, 'grass');
    grid.setTerrain(4, 3, 'grass');
    grid.setTerrain(5, 4, 'grass');
    grid.setZone(4, 4, 'road');
    grid.setZone(4, 3, 'road');
    grid.setZone(5, 4, 'road');
    expect(grid.getRoadMask(4, 4)).toBe(3);
  });
});

describe('Simulation Kids Clay Edition', () => {
  it('propagates power, water, services, and Ferris Wheel happiness boost', () => {
    const sim = new Simulation(123, 16);
    for (let z = 1; z <= 6; z++) {
      for (let x = 1; x <= 6; x++) {
        sim.grid.setTerrain(x, z, 'grass');
      }
    }

    expect(sim.placeTool(2, 2, 'solar_plant').changed).toBe(true);
    expect(sim.placeTool(2, 3, 'water_tower').changed).toBe(true);
    expect(sim.placeTool(3, 2, 'road').changed).toBe(true);
    expect(sim.placeTool(4, 2, 'road').changed).toBe(true);
    expect(sim.placeTool(4, 3, 'residential').changed).toBe(true);
    expect(sim.placeTool(5, 2, 'industrial').changed).toBe(true);
    expect(sim.placeTool(3, 3, 'ferris_wheel').changed).toBe(true);

    const resTile = sim.grid.getTile(4, 3)!;
    expect(resTile.powered).toBe(true);
    expect(resTile.watered).toBe(true);
    expect(resTile.hasFerris).toBe(true);
    expect(sim.unlockedStickers.has('ferris_night')).toBe(true);

    for (let i = 0; i < 30; i++) {
      sim.stepDay();
    }

    expect(resTile.level).toBeGreaterThanOrEqual(1);
    expect(sim.stats.population).toBeGreaterThan(0);
  });

  it('completes bridge quest, unlocks sticker, and awards bonus coins', () => {
    const sim = new Simulation(1, 10);
    sim.grid.setTerrain(2, 2, 'water');
    sim.grid.setTerrain(3, 3, 'hill');

    expect(sim.placeTool(2, 2, 'residential').changed).toBe(false);
    expect(sim.placeTool(3, 3, 'road').changed).toBe(false);

    const fundsBefore = sim.stats.funds;
    const bridge = sim.placeTool(2, 2, 'road');
    expect(bridge.changed).toBe(true);
    expect(bridge.cost).toBe(45);
    expect(sim.completedQuests.has('q_bridge_1')).toBe(true);
    expect(sim.unlockedStickers.has('bridge_master')).toBe(true);
    // Bridge cost 45, quest reward +260 => net +215
    expect(sim.stats.funds).toBe(fundsBefore - 45 + 260);
  });

  it('supports 3-tier tax rate, piggy bank aid, and v3 save serialization', () => {
    const sim1 = new Simulation(7, 12);
    sim1.grid.setTerrain(3, 3, 'grass');
    sim1.grid.setTerrain(4, 3, 'grass');
    sim1.placeTool(3, 3, 'solar_plant');
    sim1.placeTool(4, 3, 'park');
    sim1.setTaxRate(12);
    expect(sim1.stats.taxRate).toBe(12);

    sim1.stats.funds = 100;
    expect(sim1.claimPiggyBankAid()).toBe(true);
    expect(sim1.stats.funds).toBe(350);
    expect(sim1.claimPiggyBankAid()).toBe(false); // cooldown active

    const payload = serializeSimulation(sim1);
    const sim2 = new Simulation(99, 12);
    expect(deserializeSimulation(sim2, payload)).toBe(true);
    expect(sim2.stats.taxRate).toBe(12);
    expect(sim2.unlockedStickers.has('green_hero')).toBe(true);
  });

  it('triggers and resolves fun two-choice decision events', () => {
    const sim = new Simulation(42, 16);
    sim.seedStarterTown();
    let triggered = false;
    sim.onEventTrigger = () => {
      triggered = true;
    };

    for (let i = 0; i < 25; i++) {
      sim.stepDay();
      if (sim.activeEvent) break;
    }

    expect(triggered).toBe(true);
    expect(sim.activeEvent).not.toBeNull();
    const msg = sim.resolveActiveEvent(1);
    expect(msg).toBeTruthy();
    expect(sim.activeEvent).toBeNull();
  });
});
