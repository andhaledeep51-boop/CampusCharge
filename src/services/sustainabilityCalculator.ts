import type {
  ChargingRequest,
  PlannerConfig,
  SustainabilityConfig,
  SustainabilityMetrics,
} from '../types/campusCharge';
import { calculateInfrastructurePlan } from './infrastructurePlanner';
import { clampFinite, finiteOr, roundTo } from './timeUtils';

const SCOOTER_KM_PER_NET_KWH = 32;
const CAR_KM_PER_NET_KWH = 7.5;
const FALLBACK_SCOOTER_SHARE = 0.7;
const FALLBACK_CAR_SHARE = 0.3;
const SOLAR_RECOMMENDATION_THRESHOLD_PCT = 40;

/**
 * Evaluates annual campus grid emissions, equivalent-distance petrol baselines,
 * rooftop solar PV offsets, and multi-scenario adoption impacts.
 */
export function calculateSustainabilityMetrics(
  plannerConfig: PlannerConfig,
  sustainabilityConfig: SustainabilityConfig,
  requests: ChargingRequest[]
): SustainabilityMetrics {
  const plan = calculateInfrastructurePlan(plannerConfig);

  const registeredEnergyKwh = requests
    .filter((r) => r.status !== 'cancelled')
    .reduce((sum, r) => sum + Math.max(0, finiteOr(r.calculated?.energyRequiredKwh, 0)), 0);

  const dailyEnergyKwh = roundTo(
    plan.expectedDailyDemandKwh > 0 ? plan.expectedDailyDemandKwh : registeredEnergyKwh,
    2
  );
  const activeDaysPerMonth = clampFinite(plannerConfig.operatingDaysPerMonth, 1, 31, 26);
  const activeDaysPerYear = activeDaysPerMonth * 12;
  const monthlyEnergyKwh = roundTo(dailyEnergyKwh * activeDaysPerMonth, 1);
  const annualEnergyKwh = roundTo(dailyEnergyKwh * activeDaysPerYear, 0);

  const safeGridEf = clampFinite(sustainabilityConfig.gridEmissionFactorKgPerKwh, 0, 2.5, 0.71);
  const safeSolarOffsetPct = clampFinite(sustainabilityConfig.solarOffsetPct, 0, 100, 0);
  const safeIceScooterEf = clampFinite(sustainabilityConfig.iceTwoWheelerEmissionKgPerKm, 0, 2, 0.042);
  const safeIceCarEf = clampFinite(sustainabilityConfig.iceCarEmissionKgPerKm, 0, 2, 0.145);
  const safeScooterMileage = clampFinite(sustainabilityConfig.iceTwoWheelerMileageKmPerL, 1, 150, 48);
  const safeCarMileage = clampFinite(sustainabilityConfig.iceCarMileageKmPerL, 1, 100, 16);
  const safePetrolPrice = clampFinite(sustainabilityConfig.petrolPricePerLitreInr, 0, 500, 102);
  const safeTariff = clampFinite(sustainabilityConfig.electricityTariffInr, 0, 100, 8.5);

  const solarFraction = safeSolarOffsetPct / 100;
  const effectiveGridFactorKgPerKwh = roundTo(safeGridEf * (1 - solarFraction), 3);

  // EV charging is NOT zero-emission; grid electricity carries upstream generation emissions.
  const annualGridEmissionsKg = roundTo(annualEnergyKwh * effectiveGridFactorKgPerKwh, 0);

  // Equivalent travel distance calculation shared identically by EV and Petrol ICE comparisons
  const efficiency = clampFinite(plannerConfig.chargingEfficiencyPct / 100, 0.5, 1, 0.9);
  const annualScooterGridKwh =
    plan.expectedDailyDemandKwh > 0
      ? plan.dailyScooterGridEnergyKwh * activeDaysPerYear
      : annualEnergyKwh * FALLBACK_SCOOTER_SHARE;
  const annualCarGridKwh =
    plan.expectedDailyDemandKwh > 0
      ? plan.dailyCarGridEnergyKwh * activeDaysPerYear
      : annualEnergyKwh * FALLBACK_CAR_SHARE;

  const annualElectricScooterKm = roundTo(
    annualScooterGridKwh * efficiency * SCOOTER_KM_PER_NET_KWH,
    0
  );
  const annualElectricCarKm = roundTo(annualCarGridKwh * efficiency * CAR_KM_PER_NET_KWH, 0);
  const annualElectricTotalKm = annualElectricScooterKm + annualElectricCarKm;

  const annualIceBaselineEmissionsKg = roundTo(
    annualElectricScooterKm * safeIceScooterEf + annualElectricCarKm * safeIceCarEf,
    0
  );

  const annualNetCo2DifferenceKg = roundTo(
    annualIceBaselineEmissionsKg - annualGridEmissionsKg,
    0
  );
  const netReductionPct =
    annualIceBaselineEmissionsKg > 0
      ? roundTo((annualNetCo2DifferenceKg / annualIceBaselineEmissionsKg) * 100, 1)
      : 0;

  const annualElectricityCostInr = roundTo(annualEnergyKwh * safeTariff, 0);

  const annualFuelLitres =
    annualElectricScooterKm / safeScooterMileage + annualElectricCarKm / safeCarMileage;
  const annualIceFuelCostInr = roundTo(annualFuelLitres * safePetrolPrice, 0);
  const annualEstimatedFuelSavingsInr = roundTo(
    annualIceFuelCostInr - annualElectricityCostInr,
    0
  );

  const scenarioDefs = [
    { scenario: 'Current Pilot (1.0×)', multiplier: 1.0, evSharePct: 12 },
    { scenario: 'Year-2 Growth (1.5×)', multiplier: 1.5, evSharePct: 18 },
    { scenario: 'Year-3 Campus Shift (2.2×)', multiplier: 2.2, evSharePct: 28 },
    { scenario: 'Medium Campus Scale (3.2×)', multiplier: 3.2, evSharePct: 40 },
  ];

  const adoptionScenarios = scenarioDefs.map((s) => {
    const energyKwh = annualEnergyKwh * s.multiplier;
    const gridKg = energyKwh * effectiveGridFactorKgPerKwh;
    const iceKg = annualIceBaselineEmissionsKg * s.multiplier;
    return {
      scenario: s.scenario,
      evSharePct: s.evSharePct,
      annualEnergyMwh: roundTo(energyKwh / 1000, 2),
      annualGridEmissionsTonnes: roundTo(gridKg / 1000, 2),
      annualNetCo2AvoidedTonnes: roundTo((iceKg - gridKg) / 1000, 2),
      annualElectricityCostInr: Math.round(energyKwh * safeTariff),
    };
  });

  const recommendations: string[] = [];
  if (safeSolarOffsetPct < SOLAR_RECOMMENDATION_THRESHOLD_PCT) {
    recommendations.push(
      `Pairing campus charging sheds with rooftop solar PV (raising solar offset from ${safeSolarOffsetPct}% to 50%) lowers effective grid intensity to ${roundTo(safeGridEf * 0.5, 3)} kg CO₂/kWh.`
    );
  }
  recommendations.push(
    'Two-wheeler AC charging yields ~32 km per battery kWh—over 4× more commuter km/kWh than passenger cars—making scooter bays the highest-efficiency campus investment.'
  );
  recommendations.push(
    'Schedule longer car AC sessions during daytime solar hours (10:00–15:30) rather than evening thermal-peak grid hours.'
  );

  return {
    dailyEnergyKwh,
    monthlyEnergyKwh,
    annualEnergyKwh,
    annualElectricScooterKm,
    annualElectricCarKm,
    annualElectricTotalKm,
    effectiveGridFactorKgPerKwh,
    annualGridEmissionsKg,
    annualIceBaselineEmissionsKg,
    annualNetCo2DifferenceKg,
    netReductionPct,
    annualElectricityCostInr,
    annualIceFuelCostInr,
    annualEstimatedFuelSavingsInr,
    adoptionScenarios,
    recommendations,
    caveats: [
      'Electric vehicles do NOT produce zero lifecycle emissions: grid electricity generation and battery manufacturing both carry upstream emissions.',
      `Operational comparison evaluates an equivalent ${annualElectricTotalKm.toLocaleString('en-IN')} km/yr of travel (${annualElectricScooterKm.toLocaleString('en-IN')} km 2W + ${annualElectricCarKm.toLocaleString('en-IN')} km 4W) across ${activeDaysPerYear} operating days/year.`,
      `Grid intensity assumes ${safeGridEf} kg CO₂/kWh offset by ${safeSolarOffsetPct}% campus solar generation.`,
      'Fuel and electricity cost savings vary with commercial institutional tariffs and local petrol prices.',
    ],
  };
}
