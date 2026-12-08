import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_CHARGER_UNITS, DEFAULT_PLANNER_CONFIG, DEFAULT_SUSTAINABILITY_CONFIG } from '../data/presets';
import { LocalStorageRepository } from '../services/storageService';
import { parseNumberInput, sanitizeLabel } from '../services/timeUtils';

describe('Storage Schema Security, Persistence & Label Sanitization', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('recovers safely from corrupted JSON, wrong types, negative config bounds, and prototype-pollution keys', () => {
    window.localStorage.setItem('campuscharge_v2_planner', '{"operatingEndHour":99,"scooterCount":-50,"__proto__":{"polluted":true}}');
    window.localStorage.setItem('campuscharge_v2_sustainability', 'not-valid-json[');
    window.localStorage.setItem(
      'campuscharge_v2_chargers',
      JSON.stringify([{ id: '', name: 'Bad', location: 'X', type: 'invalid', powerKw: -5, isActive: true, supportedVehicles: [] }])
    );
    window.localStorage.setItem(
      'campuscharge_v2_requests',
      JSON.stringify([
        { id: null, vehicleLabel: '<bad>', status: 'unknown' },
        {
          id: 'valid-req-1',
          requestCode: 'CC-7777',
          vehicleLabel: 'Ather 450X\u0000\u0007 · Safe Tag',
          vehicleType: 'scooter',
          batteryCapacityKwh: 3.7,
          maxVehicleChargeKw: 1.5,
          currentBatteryPct: 25,
          estimatedRemainingRangeKm: 20,
          returnJourneyDistanceKm: 30,
          arrivalTime: '09:00',
          departureTime: '13:00',
          preferredChargerType: 'slow_ac',
          status: 'scheduled',
          waitingMinutes: 10,
          calculated: { energyRequiredKwh: 99999 }, // Should be recomputed cleanly
        },
      ])
    );

    const repo = new LocalStorageRepository();
    const snapshot = repo.loadSnapshot();

    expect(snapshot.plannerConfig).toEqual(DEFAULT_PLANNER_CONFIG);
    expect(snapshot.sustainabilityConfig).toEqual(DEFAULT_SUSTAINABILITY_CONFIG);
    expect(snapshot.chargers).toHaveLength(DEFAULT_CHARGER_UNITS.length);
    expect(Object.prototype).not.toHaveProperty('polluted');

    // Only the valid request survives, its control characters are stripped, and calculated values are recomputed
    expect(snapshot.requests).toHaveLength(1);
    expect(snapshot.requests[0]?.vehicleLabel).toBe('Ather 450X · Safe Tag');
    expect(snapshot.requests[0]?.calculated.energyRequiredKwh).toBeLessThan(10);
  });

  it('falls back cleanly when stored request array contains exclusively corrupted objects', () => {
    window.localStorage.setItem(
      'campuscharge_v2_requests',
      JSON.stringify([
        {
          id: 'bad-1',
          requestCode: 'CC-BAD',
          vehicleLabel: 'Broken Time',
          vehicleType: 'scooter',
          batteryCapacityKwh: 3.7,
          currentBatteryPct: 200, // invalid percentage
          estimatedRemainingRangeKm: 10,
          returnJourneyDistanceKm: 20,
          arrivalTime: '15:00',
          departureTime: '11:00', // impossible departure
          preferredChargerType: 'dc_fast', // incompatible
          status: 'pending',
          waitingMinutes: 0,
        },
      ])
    );

    const repo = new LocalStorageRepository();
    const snapshot = repo.loadSnapshot();
    expect(snapshot.requests.length).toBeGreaterThanOrEqual(5);
  });

  it('persists updated planner/requests across instances and restores defaults on resetDemoData()', () => {
    const repo = new LocalStorageRepository();
    const updatedPlanner = { ...DEFAULT_PLANNER_CONFIG, scooterCount: 60 };
    repo.savePlannerConfig(updatedPlanner);

    const reloaded = repo.loadSnapshot();
    expect(reloaded.plannerConfig.scooterCount).toBe(60);

    const reset = repo.resetDemoData();
    expect(reset.plannerConfig.scooterCount).toBe(DEFAULT_PLANNER_CONFIG.scooterCount);
    expect(repo.loadSnapshot().plannerConfig.scooterCount).toBe(DEFAULT_PLANNER_CONFIG.scooterCount);
  });

  it('strips ASCII control characters and enforces bounded label lengths', () => {
    expect(sanitizeLabel('  Ola\u0000 S1\u001F\u007F   Pro  ', 40)).toBe('Ola S1 Pro');
    expect(sanitizeLabel('A'.repeat(100), 40)).toHaveLength(40);
    expect(sanitizeLabel(12345 as unknown as string, 40)).toBe('');
  });

  it('validates completed slot timestamps and deduplicates repeated IDs from localStorage', () => {
    const validCompleted = {
      id: 'dup-id',
      requestCode: 'CC-8801',
      vehicleLabel: 'Ather 450X · Dup 1',
      vehicleType: 'scooter',
      batteryCapacityKwh: 3.7,
      maxVehicleChargeKw: 1.5,
      currentBatteryPct: 30,
      estimatedRemainingRangeKm: 25,
      returnJourneyDistanceKm: 30,
      arrivalTime: '09:00',
      departureTime: '13:00',
      preferredChargerType: 'slow_ac',
      status: 'completed',
      waitingMinutes: 5,
      scheduledStartTime: 'invalid-time-payload',
      scheduledEndTime: '99:99',
    };
    const duplicateEntry = {
      ...validCompleted,
      requestCode: 'CC-8802',
      vehicleLabel: 'Duplicate ID Entry',
    };
    window.localStorage.setItem(
      'campuscharge_v2_requests',
      JSON.stringify([validCompleted, duplicateEntry])
    );

    const repo = new LocalStorageRepository();
    const snapshot = repo.loadSnapshot();
    expect(snapshot.requests).toHaveLength(1);
    expect(snapshot.requests[0]?.requestCode).toBe('CC-8801');
    expect(snapshot.requests[0]?.scheduledStartTime).toBeUndefined();
    expect(snapshot.requests[0]?.scheduledEndTime).toBeUndefined();

    expect(Number.isNaN(parseNumberInput(''))).toBe(true);
    expect(Number.isNaN(parseNumberInput('   '))).toBe(true);
    expect(parseNumberInput('0')).toBe(0);
    expect(parseNumberInput('42.5')).toBe(42.5);
  });
});
