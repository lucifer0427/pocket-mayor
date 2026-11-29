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

describe('Simulation Strategy & Economy', () => {
  it('propagates power, water, and service coverage and grows zones', () => {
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
    expect(sim.placeTool(3, 3, 'clinic').changed).toBe(true);

    const resTile = sim.grid.getTile(4, 3)!;
    expect(resTile.powered).toBe(true);
    expect(resTile.watered).toBe(true);
    expect(resTile.hasClinic).toBe(true);

    for (let i = 0; i < 30; i++) {
      sim.stepDay();
    }

    expect(resTile.level).toBeGreaterThanOrEqual(1);
    expect(sim.stats.population).toBeGreaterThan(0);
    expect(sim.stats.incomePerMonth).toBeGreaterThan(0);
  });

  it('allows bridges on water but blocks buildings on water and hills', () => {
    const sim = new Simulation(1, 8);
    sim.grid.setTerrain(2, 2, 'water');
    sim.grid.setTerrain(3, 3, 'hill');

    expect(sim.placeTool(2, 2, 'residential').changed).toBe(false);
    expect(sim.placeTool(3, 3, 'road').changed).toBe(false);
    const bridge = sim.placeTool(2, 2, 'road');
    expect(bridge.changed).toBe(true);
    expect(bridge.cost).toBe(45);
  });

  it('adjusts tax rate, loans, and serializes v2 saves cleanly', () => {
    const sim1 = new Simulation(7, 12);
    sim1.grid.setTerrain(3, 3, 'grass');
    sim1.grid.setTerrain(4, 3, 'grass');
    sim1.grid.setTerrain(4, 4, 'grass');
    sim1.placeTool(3, 3, 'power_plant');
    sim1.placeTool(4, 3, 'road');
    sim1.placeTool(4, 4, 'commercial');
    sim1.setTaxRate(13);
    expect(sim1.stats.approval).toBeLessThan(75);
    expect(sim1.takeLoan()).toBe(true);
    expect(sim1.stats.debt).toBe(1100);

    const payload = serializeSimulation(sim1);
    const sim2 = new Simulation(99, 12);
    expect(deserializeSimulation(sim2, payload)).toBe(true);
    expect(sim2.stats.taxRate).toBe(13);
    expect(sim2.stats.debt).toBe(1100);
    expect(sim2.grid.getTile(4, 4)!.powered).toBe(true);
  });

  it('charges extra fee for clearing forest and prevents duplicate milestone bonuses on load', () => {
    const sim = new Simulation(5, 12);
    sim.grid.setTerrain(2, 2, 'forest');
    const before = sim.stats.funds;
    const res = sim.placeTool(2, 2, 'road');
    expect(res.changed).toBe(true);
    expect(res.cost).toBe(20); // 15 + 5 clearing fee
    expect(sim.stats.funds).toBe(before - 20);

    // Simulate loaded high-pop city (Lv.3 residential = 70 pop >= 60 milestone)
    sim.grid.setTerrain(3, 3, 'grass');
    sim.placeTool(3, 3, 'residential');
    sim.grid.getTile(3, 3)!.level = 3;
    sim.recalculate();
    const saved = serializeSimulation(sim);
    const loaded = new Simulation(5, 12);
    deserializeSimulation(loaded, saved);
    expect(loaded.stats.cityTier).toBe('繁榮小鎮');
    const fundsBeforeStep = loaded.stats.funds;
    loaded.stepDay();
    loaded.stepDay();
    expect(loaded.stats.funds).toBe(fundsBeforeStep);
  });

  it('triggers onCrisis after 3 consecutive months of low approval and deep debt', () => {
    const sim = new Simulation(9, 10);
    let crisisFired = false;
    sim.onCrisis = () => {
      crisisFired = true;
    };
    sim.grid.setTerrain(2, 2, 'grass');
    sim.placeTool(2, 2, 'residential');
    sim.grid.getTile(2, 2)!.level = 1; // unpowered & unwatered -> very low happiness
    sim.setTaxRate(15);
    sim.stats.funds = -800;

    for (let i = 0; i < 95; i++) {
      sim.stepDay();
    }
    expect(crisisFired).toBe(true);
    expect(sim.speed).toBe(0);
  });
});
