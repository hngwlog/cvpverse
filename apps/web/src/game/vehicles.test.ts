import { describe, expect, it } from 'vitest';
import { createCollisionGrid, isPositionOpen } from './movement';
import {
  VEHICLE_CATALOG,
  extractVehicles,
  findNearestParkedVehicle,
  findSafeDismountPosition,
  getVehicleSpec,
  isDrivableMap,
  stepVehicleDrive,
  vehicleTextureKey,
} from './vehicles';

describe('CVP underground garage vehicles & driving physics', () => {
  it('defines teacher cars, student e-bikes, and 50cc motorbikes with drivable map rules', () => {
    expect(Object.keys(VEHICLE_CATALOG)).toHaveLength(6);
    expect(getVehicleSpec('vehicle-car-white')?.kind).toBe('car');
    expect(getVehicleSpec('vehicle-ebike-mint')?.kind).toBe('ebike');
    expect(getVehicleSpec('vehicle-50cc-red')?.kind).toBe('moto50');
    expect(getVehicleSpec('vehicle-unknown')).toBeNull();

    expect(isDrivableMap('campus-cvp')).toBe(true);
    expect(isDrivableMap('room-garage')).toBe(true);
    expect(isDrivableMap('room-lobby')).toBe(false);
    expect(isDrivableMap('room-classroom')).toBe(false);
    expect(vehicleTextureKey('vehicle-car-white', true, 'right')).toBe('veh-vehicle-car-white-ride-right');
    expect(vehicleTextureKey('vehicle-ebike-mint', false, 'down')).toBe('veh-vehicle-ebike-mint-parked-down');
  });

  it('extracts parked vehicles from interaction markers and finds the nearest vehicle', () => {
    const vehicles = extractVehicles([
      { id: 1, name: 'seat-1', x: 100, y: 100, width: 0, height: 0 },
      { id: 2, name: 'vehicle-car-white', x: 300, y: 200, width: 0, height: 0 },
      { id: 3, name: 'vehicle-ebike-mint', x: 500, y: 200, width: 0, height: 0 },
    ]);
    expect(vehicles).toHaveLength(2);
    expect(findNearestParkedVehicle({ x: 315, y: 210 }, vehicles, 48)?.id).toBe('vehicle-car-white');
    expect(findNearestParkedVehicle({ x: 100, y: 100 }, vehicles, 48)).toBeNull();
  });

  it('accelerates smoothly, respects obstacle collisions, and decelerates cleanly to a stop', () => {
    const grid = createCollisionGrid({ x: 0, y: 0, width: 640, height: 320 }, [{ x: 300, y: 0, width: 32, height: 320 }]);
    const car = VEHICLE_CATALOG['vehicle-car-white'];
    let pos = { x: 120, y: 160 };
    let vel = { x: 0, y: 0 };
    let maxKmh = 0;

    // Accelerate East toward obstacle wall at x=300
    for (let i = 0; i < 30; i += 1) {
      const step = stepVehicleDrive(pos, vel, { x: 1, y: 0 }, 1 / 60, car, grid);
      pos = step.position;
      vel = step.velocity;
      maxKmh = Math.max(maxKmh, step.speedKmh);
    }
    expect(pos.x).toBeGreaterThan(150);
    expect(pos.x).toBeLessThanOrEqual(300 - car.bodyWidth / 2);
    expect(maxKmh).toBeGreaterThan(10);

    // Release input and coast to a full stop
    for (let i = 0; i < 60; i += 1) {
      const step = stepVehicleDrive(pos, vel, { x: 0, y: 0 }, 1 / 60, car, grid);
      pos = step.position;
      vel = step.velocity;
    }
    expect(Math.hypot(vel.x, vel.y)).toBe(0);
  });

  it('finds a safe walkable dismount position beside a wall-adjacent vehicle', () => {
    // Wall immediately to the left of the car (x=0..88)
    const grid = createCollisionGrid({ x: 0, y: 0, width: 320, height: 320 }, [{ x: 0, y: 0, width: 88, height: 320 }]);
    const dismount = findSafeDismountPosition({ x: 104, y: 160 }, 'up', grid);
    expect(isPositionOpen(dismount, grid)).toBe(true);
    expect(dismount.x).toBeGreaterThan(104);
  });
});
