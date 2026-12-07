import { describe, expect, it } from 'vitest';
import { DEFAULT_CHARGER_UNITS } from '../data/presets';
import { allocateChargingSlots } from '../services/allocationEngine';
import { calculateEnergyAndUrgency } from '../services/energyCalculator';
import type { ChargerUnit, ChargingRequest, ChargingRequestInput } from '../types/campusCharge';

function makeRequest(
  id: string,
  code: string,
  input: ChargingRequestInput,
  waitingMinutes = 0
): ChargingRequest {
  return {
    ...input,
    id,
    requestCode: code,
    createdAt: '2026-12-07T08:00:00+05:30',
    status: 'pending',
    waitingMinutes,
    calculated: calculateEnergyAndUrgency(input, 8.5),
  };
}

describe('Intelligent Charging Allocation Engine', () => {
  it('enforces vehicle-to-charger compatibility (scooters never placed on DC Fast)', () => {
    const onlyDcCharger: ChargerUnit[] = [
      {
        id: 'dc-only',
        name: 'Bay DC-1',
        location: 'Main Gate',
        type: 'dc_fast',
        powerKw: 22,
        supportedVehicles: ['car'],
        isActive: true,
      },
    ];

    const scooterReq = makeRequest('r1', 'CC-2001', {
      vehicleLabel: 'Scooter A',
      vehicleType: 'scooter',
      batteryCapacityKwh: 3.2,
      currentBatteryPct: 20,
      estimatedRemainingRangeKm: 18,
      returnJourneyDistanceKm: 30,
      arrivalTime: '09:00',
      departureTime: '14:00',
      preferredChargerType: 'slow_ac',
    });

    const result = allocateChargingSlots({
      requests: [scooterReq],
      chargers: onlyDcCharger,
      availableCapacityKw: 50,
      operatingStartHour: 8,
      operatingEndHour: 20,
    });

    expect(result.scheduledCount).toBe(0);
    expect(result.unfulfillableCount).toBe(1);
    expect(result.decisions[0].explanation).toContain('No active campus bay supports');
  });

  it('prevents overlapping reservations on the same charger bay', () => {
    const singleBay: ChargerUnit[] = [
      {
        id: 'ac-1',
        name: 'Single AC Bay',
        location: 'North Lot',
        type: 'slow_ac',
        powerKw: 3.3,
        supportedVehicles: ['scooter', 'bike', 'car'],
        isActive: true,
      },
    ];

    const r1 = makeRequest('r1', 'CC-2001', {
      vehicleLabel: 'Scooter 1',
      vehicleType: 'scooter',
      batteryCapacityKwh: 3.2,
      currentBatteryPct: 20,
      estimatedRemainingRangeKm: 15,
      returnJourneyDistanceKm: 35,
      arrivalTime: '09:00',
      departureTime: '14:00',
      preferredChargerType: 'slow_ac',
    });

    const r2 = makeRequest('r2', 'CC-2002', {
      vehicleLabel: 'Scooter 2',
      vehicleType: 'scooter',
      batteryCapacityKwh: 3.2,
      currentBatteryPct: 25,
      estimatedRemainingRangeKm: 20,
      returnJourneyDistanceKm: 30,
      arrivalTime: '09:00',
      departureTime: '14:00',
      preferredChargerType: 'slow_ac',
    });

    const result = allocateChargingSlots({
      requests: [r1, r2],
      chargers: singleBay,
      availableCapacityKw: 20,
      operatingStartHour: 8,
      operatingEndHour: 20,
    });

    expect(result.scheduledCount).toBe(2);
    const [d1, d2] = result.decisions;
    expect(d1.scheduledEndMin).toBeLessThanOrEqual(d2.scheduledStartMin!);
  });

  it('prioritizes urgent range-deficit requests while preventing starvation of long-waiting requests', () => {
    const singleBay: ChargerUnit[] = [
      {
        id: 'ac-1',
        name: 'Single AC Bay',
        location: 'North Lot',
        type: 'slow_ac',
        powerKw: 3.3,
        supportedVehicles: ['scooter'],
        isActive: true,
      },
    ];

    const urgentNew = makeRequest(
      'urgent',
      'CC-2010',
      {
        vehicleLabel: 'Urgent Scooter',
        vehicleType: 'scooter',
        batteryCapacityKwh: 3.2,
        currentBatteryPct: 18,
        estimatedRemainingRangeKm: 14,
        returnJourneyDistanceKm: 32,
        arrivalTime: '10:00',
        departureTime: '11:30',
        preferredChargerType: 'slow_ac',
      },
      0
    );

    const lowFresh = makeRequest(
      'low-fresh',
      'CC-2011',
      {
        vehicleLabel: 'TopUp Scooter Fresh',
        vehicleType: 'scooter',
        batteryCapacityKwh: 3.2,
        currentBatteryPct: 72,
        estimatedRemainingRangeKm: 70,
        returnJourneyDistanceKm: 15,
        arrivalTime: '10:00',
        departureTime: '14:00',
        preferredChargerType: 'slow_ac',
      },
      0
    );

    const lowStarved = makeRequest(
      'low-starved',
      'CC-2012',
      {
        vehicleLabel: 'TopUp Scooter Waiting',
        vehicleType: 'scooter',
        batteryCapacityKwh: 3.2,
        currentBatteryPct: 68,
        estimatedRemainingRangeKm: 65,
        returnJourneyDistanceKm: 15,
        arrivalTime: '10:00',
        departureTime: '14:00',
        preferredChargerType: 'slow_ac',
      },
      90 // +35 anti-starvation wait bonus
    );

    const result = allocateChargingSlots({
      requests: [lowFresh, lowStarved, urgentNew],
      chargers: singleBay,
      availableCapacityKw: 20,
      operatingStartHour: 8,
      operatingEndHour: 20,
    });

    expect(result.decisions[0].requestId).toBe('urgent');
    // Waiting scooter must overtake the fresh low-urgency scooter due to anti-starvation bonus
    const starvedIdx = result.decisions.findIndex((d) => d.requestId === 'low-starved');
    const freshIdx = result.decisions.findIndex((d) => d.requestId === 'low-fresh');
    expect(starvedIdx).toBeLessThan(freshIdx);
  });

  it('respects insufficient electrical capacity and explains unfulfillable bottlenecks', () => {
    const carReq1 = makeRequest('c1', 'CC-3001', {
      vehicleLabel: 'Car 1',
      vehicleType: 'car',
      batteryCapacityKwh: 40,
      currentBatteryPct: 20,
      estimatedRemainingRangeKm: 55,
      returnJourneyDistanceKm: 90,
      arrivalTime: '09:00',
      departureTime: '11:00',
      preferredChargerType: 'dc_fast',
    });

    const result = allocateChargingSlots({
      requests: [carReq1],
      chargers: DEFAULT_CHARGER_UNITS,
      availableCapacityKw: 2.0, // Below minimum 3.3 kW bay draw!
      operatingStartHour: 8,
      operatingEndHour: 20,
    });

    expect(result.scheduledCount).toBe(0);
    expect(result.unfulfillableCount).toBe(1);
    expect(result.decisions[0].explanation.toLowerCase()).toContain('capacity');
    expect(result.decisions[0].alternative).toBeDefined();
  });

  it('handles empty request datasets cleanly', () => {
    const result = allocateChargingSlots({
      requests: [],
      chargers: DEFAULT_CHARGER_UNITS,
      availableCapacityKw: 45,
      operatingStartHour: 8,
      operatingEndHour: 20,
    });

    expect(result.decisions).toHaveLength(0);
    expect(result.scheduledCount).toBe(0);
    expect(result.totalScheduledEnergyKwh).toBe(0);
    expect(result.hourlyLoad.length).toBe(12);
  });
});
