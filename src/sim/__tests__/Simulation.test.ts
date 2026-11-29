import { describe, expect, it } from 'vitest';
import { CityGrid } from '../CityGrid';
import { deserializeSimulation, serializeSimulation } from '../SaveManager';
import { Simulation } from '../Simulation';

describe('CityGrid', () => {
  it('converts between grid and world coordinates symmetrically', () => {
    const { wx, wz } = CityGrid.gridToWorld(10, 15);
    const back = CityGrid.worldToGrid(wx, wz);
    expect(back).toEqual({ x: 10, z: 15 });
  });

  it('computes 4-directional road bitmask accurately', () => {
    const grid = new CityGrid(8);
    grid.setZone(4, 4, 'road');
    grid.setZone(4, 3, 'road'); // North (1)
    grid.setZone(5, 4, 'road'); // East (2)
    expect(grid.getRoadMask(4, 4)).toBe(3);
  });
});

describe('Simulation & PowerWaterGraph', () => {
  it('propagates power and water along roads and grows residential zones', () => {
    const sim = new Simulation(123, 16);
    // Place power plant, water tower, road, and residential zones
    expect(sim.placeTool(2, 2, 'power_plant').changed).toBe(true);
    expect(sim.placeTool(2, 3, 'water_tower').changed).toBe(true);
    expect(sim.placeTool(3, 2, 'road').changed).toBe(true);
    expect(sim.placeTool(4, 2, 'road').changed).toBe(true);
    expect(sim.placeTool(4, 3, 'residential').changed).toBe(true);
    expect(sim.placeTool(5, 2, 'industrial').changed).toBe(true);

    const resTile = sim.grid.getTile(4, 3)!;
    expect(resTile.powered).toBe(true);
    expect(resTile.watered).toBe(true);
    expect(resTile.roadAccess).toBe(true);

    // Advance 30 days
    for (let i = 0; i < 30; i++) {
      sim.stepDay();
    }

    expect(resTile.level).toBeGreaterThanOrEqual(1);
    expect(sim.stats.population).toBeGreaterThan(0);
    expect(sim.stats.incomePerMonth).toBeGreaterThan(0);
  });

  it('prevents placement when funds are insufficient and allows bulldoze', () => {
    const sim = new Simulation(1, 8);
    sim.stats.funds = 20;
    const fail = sim.placeTool(1, 1, 'power_plant');
    expect(fail.changed).toBe(false);
    expect(fail.reason).toBe('insufficient_funds');

    expect(sim.placeTool(1, 1, 'road').changed).toBe(true);
    expect(sim.stats.funds).toBe(5);
    expect(sim.placeTool(1, 1, 'bulldoze').changed).toBe(true);
    expect(sim.grid.getTile(1, 1)!.zone).toBe('none');
  });

  it('serializes and deserializes city state cleanly', () => {
    const sim1 = new Simulation(7, 12);
    sim1.placeTool(3, 3, 'power_plant');
    sim1.placeTool(4, 3, 'road');
    sim1.placeTool(4, 4, 'commercial');
    const payload = serializeSimulation(sim1);

    const sim2 = new Simulation(99, 12);
    expect(deserializeSimulation(sim2, payload)).toBe(true);
    expect(sim2.grid.getTile(3, 3)!.zone).toBe('power_plant');
    expect(sim2.grid.getTile(4, 4)!.powered).toBe(true);
    expect(sim2.stats.funds).toBe(sim1.stats.funds);
  });
});
