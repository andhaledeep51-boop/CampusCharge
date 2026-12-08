import { describe, expect, it } from 'vitest';
import {
  createSampleRequests,
  DEFAULT_PLANNER_CONFIG,
  DEFAULT_SUSTAINABILITY_CONFIG,
} from '../data/presets';
import { calculateSustainabilityMetrics } from '../services/sustainabilityCalculator';

describe('Sustainability Calculator', () => {
  it('models grid emissions, solar offsets, equivalent travel km, and non-zero lifecycle caveats', () => {
    const requests = createSampleRequests();
    const baseline = calculateSustainabilityMetrics(
      DEFAULT_PLANNER_CONFIG,
      DEFAULT_SUSTAINABILITY_CONFIG,
      requests
    );
    const highSolar = calculateSustainabilityMetrics(
      DEFAULT_PLANNER_CONFIG,
      { ...DEFAULT_SUSTAINABILITY_CONFIG, solarOffsetPct: 80 },
      requests
    );

    expect(baseline.annualEnergyKwh).toBeGreaterThan(0);
    expect(baseline.annualElectricTotalKm).toBe(
      baseline.annualElectricScooterKm + baseline.annualElectricCarKm
    );
    expect(baseline.annualElectricTotalKm).toBeGreaterThan(0);
    expect(baseline.annualGridEmissionsKg).toBeGreaterThan(0);
    expect(highSolar.annualGridEmissionsKg).toBeLessThan(baseline.annualGridEmissionsKg);
    expect(highSolar.annualNetCo2DifferenceKg).toBeGreaterThan(baseline.annualNetCo2DifferenceKg);
    expect(baseline.adoptionScenarios).toHaveLength(4);
    expect(baseline.caveats.some((c) => c.includes('NOT produce zero lifecycle emissions'))).toBe(true);
  });

  it('handles empty request list gracefully using planner estimates', () => {
    const metrics = calculateSustainabilityMetrics(
      DEFAULT_PLANNER_CONFIG,
      DEFAULT_SUSTAINABILITY_CONFIG,
      []
    );
    expect(metrics.annualEnergyKwh).toBeGreaterThan(0);
    expect(Number.isFinite(metrics.netReductionPct)).toBe(true);
  });

  it('handles 100% solar offset and guards against zero/NaN mileage without Infinity or NaN', () => {
    const solar100 = calculateSustainabilityMetrics(
      DEFAULT_PLANNER_CONFIG,
      { ...DEFAULT_SUSTAINABILITY_CONFIG, solarOffsetPct: 100 },
      []
    );
    expect(solar100.effectiveGridFactorKgPerKwh).toBe(0);
    expect(solar100.annualGridEmissionsKg).toBe(0);
    expect(solar100.netReductionPct).toBe(100);

    const zeroGuard = calculateSustainabilityMetrics(
      { ...DEFAULT_PLANNER_CONFIG, scooterCount: 0, carCount: 0 },
      {
        ...DEFAULT_SUSTAINABILITY_CONFIG,
        iceCarMileageKmPerL: 0,
        iceTwoWheelerMileageKmPerL: Number.NaN,
        gridEmissionFactorKgPerKwh: Number.POSITIVE_INFINITY,
      },
      []
    );
    expect(zeroGuard.annualEnergyKwh).toBe(0);
    expect(zeroGuard.annualIceFuelCostInr).toBe(0);
    expect(Number.isFinite(zeroGuard.annualEstimatedFuelSavingsInr)).toBe(true);
  });
});
