import { describe, expect, it } from 'vitest';
import { CAMPUS_PRESETS, DEFAULT_PLANNER_CONFIG } from '../data/presets';
import { calculateEnergyAndUrgency } from '../services/energyCalculator';
import { calculateInfrastructurePlan } from '../services/infrastructurePlanner';
import { validateChargingRequest, validatePlannerConfig, validateSustainabilityConfig } from '../services/validation';

describe('Energy, Cost, Vehicle Limit, and Urgency Calculations', () => {
  it('computes higher energy and critical urgency when return trip exceeds remaining range', () => {
    const urgent = calculateEnergyAndUrgency(
      {
        vehicleLabel: 'Test Scooter',
        vehicleType: 'scooter',
        batteryCapacityKwh: 3.4,
        maxVehicleChargeKw: 1.5,
        currentBatteryPct: 14,
        estimatedRemainingRangeKm: 12,
        returnJourneyDistanceKm: 32,
        arrivalTime: '09:00',
        departureTime: '10:30',
        preferredChargerType: 'slow_ac',
      },
      8.5
    );

    const relaxed = calculateEnergyAndUrgency(
      {
        vehicleLabel: 'Relaxed Scooter',
        vehicleType: 'scooter',
        batteryCapacityKwh: 3.4,
        maxVehicleChargeKw: 1.5,
        currentBatteryPct: 78,
        estimatedRemainingRangeKm: 74,
        returnJourneyDistanceKm: 15,
        arrivalTime: '09:00',
        departureTime: '17:00',
        preferredChargerType: 'slow_ac',
      },
      8.5
    );

    expect(urgent.rangeDeficitKm).toBe(20);
    expect(urgent.energyRequiredKwh).toBeGreaterThan(relaxed.energyRequiredKwh);
    expect(urgent.estimatedCostInr).toBeCloseTo(urgent.energyRequiredKwh * 8.5, 1);
    expect(urgent.urgencyScore).toBeGreaterThan(relaxed.urgencyScore);
    expect(['critical', 'high']).toContain(urgent.urgencyLevel);
    expect(relaxed.urgencyLevel).toBe('low');
    expect(urgent.urgencyExplanation).toContain('20 km short');
  });

  it('caps effective charging power at vehicle onboard limit on a 3.3 kW AC socket', () => {
    const ola750w = calculateEnergyAndUrgency(
      {
        vehicleLabel: 'Ola S1',
        vehicleType: 'scooter',
        batteryCapacityKwh: 4.0,
        maxVehicleChargeKw: 0.75,
        currentBatteryPct: 25,
        estimatedRemainingRangeKm: 28,
        returnJourneyDistanceKm: 36,
        arrivalTime: '09:00',
        departureTime: '16:00',
        preferredChargerType: 'slow_ac',
      },
      8.5
    );

    const ather1500w = calculateEnergyAndUrgency(
      {
        vehicleLabel: 'Ather 450X',
        vehicleType: 'scooter',
        batteryCapacityKwh: 4.0,
        maxVehicleChargeKw: 1.5,
        currentBatteryPct: 25,
        estimatedRemainingRangeKm: 28,
        returnJourneyDistanceKm: 36,
        arrivalTime: '09:00',
        departureTime: '16:00',
        preferredChargerType: 'slow_ac',
      },
      8.5
    );

    expect(ola750w.effectivePowerKw).toBe(0.75);
    expect(ather1500w.effectivePowerKw).toBe(1.5);
    expect(ola750w.estimatedDurationMin).toBeGreaterThan(ather1500w.estimatedDurationMin);
  });

  it('scales charging cost dynamically with electricity tariff', () => {
    const lowTariff = calculateEnergyAndUrgency(
      {
        vehicleLabel: 'Tariff EV',
        vehicleType: 'car',
        batteryCapacityKwh: 40,
        currentBatteryPct: 30,
        estimatedRemainingRangeKm: 90,
        returnJourneyDistanceKm: 120,
        arrivalTime: '09:00',
        departureTime: '15:00',
        preferredChargerType: 'fast_ac',
      },
      5.0
    );
    const highTariff = calculateEnergyAndUrgency(
      {
        vehicleLabel: 'Tariff EV',
        vehicleType: 'car',
        batteryCapacityKwh: 40,
        currentBatteryPct: 30,
        estimatedRemainingRangeKm: 90,
        returnJourneyDistanceKm: 120,
        arrivalTime: '09:00',
        departureTime: '15:00',
        preferredChargerType: 'fast_ac',
      },
      10.0
    );

    expect(highTariff.estimatedCostInr).toBeCloseTo(lowTariff.estimatedCostInr * 2, 1);
  });
});

describe('Small Indian College Campus Infrastructure Planner', () => {
  it('models 25 scooters, 3 cars, separated core/optional/maintenance costs, and AC pilot sizing', () => {
    const plan = calculateInfrastructurePlan(DEFAULT_PLANNER_CONFIG);

    expect(plan.dailyScooterSessions).toBeCloseTo(6.25, 2);
    expect(plan.dailyCarSessions).toBeCloseTo(0.25, 2);
    expect(plan.expectedDailySessions).toBeCloseTo(6.5, 2);

    expect(plan.dailyNetBatteryEnergyKwh).toBeCloseTo(14.38, 1);
    expect(plan.expectedDailyDemandKwh).toBeCloseTo(15.98, 1);
    expect(plan.expectedMonthlyDemandKwh).toBeCloseTo(415.5, 0);

    expect(plan.pilotRecommendedScooterPoints).toBe(3);
    expect(plan.pilotRecommendedCarPoints).toBe(1);
    expect(plan.totalRecommendedPoints).toBe(4);
    expect(plan.expansionPhases[0]?.dcFastPointsTotal).toBe(0);

    // Core install = 3*18000 (54k) + electrical 35000 + 4*6500 (61k) = 115,000
    // Optional infra = 1*55000 = 55,000 -> Total 170,000
    // Annual maintenance = 4*2500 = 10,000
    expect(plan.coreInstallationHardwareInr).toBe(54000);
    expect(plan.electricalWorkCostInr).toBe(61000);
    expect(plan.coreInstallationExpenditureInr).toBe(115000);
    expect(plan.optionalInfrastructureCostInr).toBe(55000);
    expect(plan.estimatedInstallationBudgetInr).toBe(170000);
    expect(plan.estimatedAnnualMaintenanceCostInr).toBe(10000);

    expect(plan.safeUsableCapacityKw).toBe(20);
    expect(plan.estimatedPeakLoadKw).toBeCloseTo(14.7, 1);
    expect(plan.warnings.some((w) => w.severity === 'critical')).toBe(false);

    expect(plan.userProvidedInputs.length).toBeGreaterThan(0);
    expect(plan.estimatedAssumptions.length).toBeGreaterThan(0);
    expect(plan.disclaimer.toLowerCase()).toContain('not vendor quotations');
  });

  it('excludes optional car wallbox and lowers optional cost to 0 when disabled', () => {
    const plan = calculateInfrastructurePlan({
      ...DEFAULT_PLANNER_CONFIG,
      includeOptionalCarCharger: false,
    });

    expect(plan.pilotRecommendedScooterPoints).toBe(3);
    expect(plan.pilotRecommendedCarPoints).toBe(0);
    expect(plan.optionalInfrastructureCostInr).toBe(0);
    expect(plan.coreInstallationHardwareInr).toBe(54000);
    expect(plan.electricalWorkCostInr).toBe(35000 + 3 * 6500);
    expect(plan.warnings.some((w) => w.title.includes('Optional AC Car Point Excluded'))).toBe(true);
  });

  it('scales consistently across Small, Medium, and Large campus presets', () => {
    const small = calculateInfrastructurePlan(CAMPUS_PRESETS.small);
    const medium = calculateInfrastructurePlan(CAMPUS_PRESETS.medium);
    const large = calculateInfrastructurePlan(CAMPUS_PRESETS.large);

    expect(medium.expectedDailyDemandKwh).toBeGreaterThan(small.expectedDailyDemandKwh);
    expect(large.expectedDailyDemandKwh).toBeGreaterThan(medium.expectedDailyDemandKwh);
    expect(large.totalRecommendedPoints).toBeGreaterThan(medium.totalRecommendedPoints);
    expect(medium.totalRecommendedPoints).toBeGreaterThan(small.totalRecommendedPoints);
  });

  it('triggers headroom warning and critical overload alerts when capacity is constrained', () => {
    const tightPlan = calculateInfrastructurePlan({
      ...DEFAULT_PLANNER_CONFIG,
      availableCapacityKw: 16,
    });
    expect(tightPlan.warnings.some((w) => w.severity === 'warning')).toBe(true);
    expect(tightPlan.warnings.some((w) => w.severity === 'critical')).toBe(false);

    const overloadPlan = calculateInfrastructurePlan({
      ...DEFAULT_PLANNER_CONFIG,
      availableCapacityKw: 10,
    });
    expect(overloadPlan.warnings.some((w) => w.severity === 'critical')).toBe(true);
  });

  it('handles zero campus EVs gracefully without NaN', () => {
    const plan = calculateInfrastructurePlan({
      ...DEFAULT_PLANNER_CONFIG,
      scooterCount: 0,
      carCount: 0,
    });

    expect(plan.expectedDailySessions).toBe(0);
    expect(plan.totalRecommendedPoints).toBe(0);
    expect(plan.estimatedInstallationBudgetInr).toBe(0);
    expect(plan.estimatedAnnualMaintenanceCostInr).toBe(0);
    expect(Number.isFinite(plan.safeCapacityUtilizationPct)).toBe(true);
  });
});

describe('Input Validation Rules', () => {
  it('rejects negative values, invalid percentages, impossible time ranges, and incompatible chargers', () => {
    const invalidReq = validateChargingRequest({
      vehicleLabel: '',
      vehicleType: 'scooter',
      batteryCapacityKwh: -5,
      maxVehicleChargeKw: 10,
      currentBatteryPct: 120,
      estimatedRemainingRangeKm: -10,
      returnJourneyDistanceKm: 0,
      arrivalTime: '14:00',
      departureTime: '11:00',
      preferredChargerType: 'dc_fast',
    });

    expect(invalidReq.isValid).toBe(false);
    expect(invalidReq.errors.vehicleLabel).toBeDefined();
    expect(invalidReq.errors.batteryCapacityKwh).toBeDefined();
    expect(invalidReq.errors.maxVehicleChargeKw).toBeDefined();
    expect(invalidReq.errors.currentBatteryPct).toBeDefined();
    expect(invalidReq.errors.estimatedRemainingRangeKm).toBeDefined();
    expect(invalidReq.errors.returnJourneyDistanceKm).toBeDefined();
    expect(invalidReq.errors.departureTime).toBeDefined();
    expect(invalidReq.errors.preferredChargerType).toBeDefined();
  });

  it('rejects invalid planner configuration inputs', () => {
    const invalidPlanner = validatePlannerConfig({
      ...DEFAULT_PLANNER_CONFIG,
      scooterCount: -5,
      dailyScooterChargingPct: 150,
      carChargingIntervalDays: 0,
      chargingEfficiencyPct: 20,
      safetyHeadroomPct: 80,
      operatingStartHour: 18,
      operatingEndHour: 10,
      availableCapacityKw: 0,
      annualMaintenancePerPointInr: -50,
    });

    expect(invalidPlanner.isValid).toBe(false);
    expect(invalidPlanner.errors.scooterCount).toBeDefined();
    expect(invalidPlanner.errors.dailyScooterChargingPct).toBeDefined();
    expect(invalidPlanner.errors.carChargingIntervalDays).toBeDefined();
    expect(invalidPlanner.errors.chargingEfficiencyPct).toBeDefined();
    expect(invalidPlanner.errors.safetyHeadroomPct).toBeDefined();
    expect(invalidPlanner.errors.operatingEndHour).toBeDefined();
    expect(invalidPlanner.errors.availableCapacityKw).toBeDefined();
    expect(invalidPlanner.errors.scooterChargerHardwareCostInr).toBeDefined();
  });

  it('rejects NaN, Infinity, boundary battery percentages (100% / -1%), short stays (<15 min), and extreme inputs', () => {
    const nanBattery = validateChargingRequest({
      vehicleLabel: 'Edge EV',
      vehicleType: 'scooter',
      batteryCapacityKwh: Number.NaN,
      maxVehicleChargeKw: Number.POSITIVE_INFINITY,
      currentBatteryPct: 100,
      estimatedRemainingRangeKm: 701,
      returnJourneyDistanceKm: 501,
      arrivalTime: '25:00',
      departureTime: '09:10',
      preferredChargerType: 'slow_ac',
    });

    expect(nanBattery.isValid).toBe(false);
    expect(nanBattery.errors.batteryCapacityKwh).toBeDefined();
    expect(nanBattery.errors.maxVehicleChargeKw).toBeDefined();
    expect(nanBattery.errors.currentBatteryPct).toBeDefined();
    expect(nanBattery.errors.estimatedRemainingRangeKm).toBeDefined();
    expect(nanBattery.errors.returnJourneyDistanceKm).toBeDefined();
    expect(nanBattery.errors.arrivalTime).toBeDefined();

    const shortStay = validateChargingRequest({
      vehicleLabel: 'Short Stay EV',
      vehicleType: 'scooter',
      batteryCapacityKwh: 3.4,
      maxVehicleChargeKw: 1.5,
      currentBatteryPct: 0,
      estimatedRemainingRangeKm: 0,
      returnJourneyDistanceKm: 10,
      arrivalTime: '10:00',
      departureTime: '10:14',
      preferredChargerType: 'slow_ac',
    });
    expect(shortStay.isValid).toBe(false);
    expect(shortStay.errors.departureTime).toContain('15 minutes');

    const extremePlanner = validatePlannerConfig({
      ...DEFAULT_PLANNER_CONFIG,
      scooterCount: 25000,
      electricityTariffInr: Number.POSITIVE_INFINITY,
      safetyHeadroomPct: Number.NaN,
    });
    expect(extremePlanner.isValid).toBe(false);
    expect(extremePlanner.errors.scooterCount).toBeDefined();
    expect(extremePlanner.errors.electricityTariffInr).toBeDefined();
    expect(extremePlanner.errors.safetyHeadroomPct).toBeDefined();

    const invalidSustainability = validateSustainabilityConfig({
      gridEmissionFactorKgPerKwh: -0.5,
      solarOffsetPct: 105,
      iceCarEmissionKgPerKm: Number.NaN,
      iceTwoWheelerEmissionKgPerKm: 5,
      petrolPricePerLitreInr: -10,
      iceCarMileageKmPerL: 0,
      iceTwoWheelerMileageKmPerL: 0,
      electricityTariffInr: 200,
    });
    expect(invalidSustainability.isValid).toBe(false);
    expect(invalidSustainability.summary.length).toBe(8);
  });

  it('guards energyCalculator and infrastructurePlanner against NaN/Infinity inputs without producing NaN outputs', () => {
    const energy = calculateEnergyAndUrgency(
      {
        vehicleLabel: 'NaN Defense',
        vehicleType: 'scooter',
        batteryCapacityKwh: Number.NaN,
        maxVehicleChargeKw: Number.NEGATIVE_INFINITY,
        currentBatteryPct: Number.NaN,
        estimatedRemainingRangeKm: Number.NaN,
        returnJourneyDistanceKm: Number.NaN,
        arrivalTime: '09:00',
        departureTime: '12:00',
        preferredChargerType: 'slow_ac',
      },
      Number.NaN
    );

    expect(Number.isFinite(energy.energyRequiredKwh)).toBe(true);
    expect(Number.isFinite(energy.estimatedDurationMin)).toBe(true);
    expect(Number.isFinite(energy.estimatedCostInr)).toBe(true);
    expect(Number.isFinite(energy.urgencyScore)).toBe(true);

    const plan = calculateInfrastructurePlan({
      ...DEFAULT_PLANNER_CONFIG,
      scooterCount: Number.NaN,
      carCount: Number.POSITIVE_INFINITY,
      operatingDaysPerMonth: 0,
      availableCapacityKw: Number.NaN,
    });

    expect(Number.isFinite(plan.expectedDailyDemandKwh)).toBe(true);
    expect(Number.isFinite(plan.estimatedInstallationBudgetInr)).toBe(true);
    expect(Number.isFinite(plan.estimatedMonthlyOperatingCostInr)).toBe(true);
  });
});
