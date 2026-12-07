import type {
  ChargingRequest,
  PlannerConfig,
  SustainabilityConfig,
  SustainabilityMetrics,
} from '../types/campusCharge';
import { calculateInfrastructurePlan } from './infrastructurePlanner';
import { roundTo } from './timeUtils';

export function calculateSustainabilityMetrics(
  plannerConfig: PlannerConfig,
  sustainabilityConfig: SustainabilityConfig,
  requests: ChargingRequest[]
): SustainabilityMetrics {
  const plan = calculateInfrastructurePlan(plannerConfig);

  const registeredEnergyKwh = requests
    .filter((r) => r.status !== 'cancelled')
    .reduce((sum, r) => sum + r.calculated.energyRequiredKwh, 0);

  const dailyEnergyKwh = roundTo(
    plan.expectedDailyDemandKwh > 0 ? plan.expectedDailyDemandKwh : registeredEnergyKwh,
    2
  );
  const activeDaysPerMonth = Math.max(1, plannerConfig.operatingDaysPerMonth);
  const activeDaysPerYear = activeDaysPerMonth * 12;
  const monthlyEnergyKwh = roundTo(dailyEnergyKwh * activeDaysPerMonth, 1);
  const annualEnergyKwh = roundTo(dailyEnergyKwh * activeDaysPerYear, 0);

  const solarFraction = Math.min(1, Math.max(0, sustainabilityConfig.solarOffsetPct / 100));
  const effectiveGridFactorKgPerKwh = roundTo(
    sustainabilityConfig.gridEmissionFactorKgPerKwh * (1 - solarFraction),
    3
  );

  // EV charging is NOT zero-emission; grid electricity carries upstream generation emissions.
  const annualGridEmissionsKg = roundTo(annualEnergyKwh * effectiveGridFactorKgPerKwh, 0);

  // Equivalent travel distance calculation shared identically by EV and Petrol ICE comparisons
  const efficiency = Math.min(1, Math.max(0.5, plannerConfig.chargingEfficiencyPct / 100));
  const annualScooterGridKwh =
    plan.expectedDailyDemandKwh > 0
      ? plan.dailyScooterGridEnergyKwh * activeDaysPerYear
      : annualEnergyKwh * 0.7;
  const annualCarGridKwh =
    plan.expectedDailyDemandKwh > 0
      ? plan.dailyCarGridEnergyKwh * activeDaysPerYear
      : annualEnergyKwh * 0.3;

  const annualElectricScooterKm = roundTo(annualScooterGridKwh * efficiency * 32, 0);
  const annualElectricCarKm = roundTo(annualCarGridKwh * efficiency * 7.5, 0);
  const annualElectricTotalKm = annualElectricScooterKm + annualElectricCarKm;

  const annualIceBaselineEmissionsKg = roundTo(
    annualElectricScooterKm * sustainabilityConfig.iceTwoWheelerEmissionKgPerKm +
      annualElectricCarKm * sustainabilityConfig.iceCarEmissionKgPerKm,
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

  const annualElectricityCostInr = roundTo(
    annualEnergyKwh * sustainabilityConfig.electricityTariffInr,
    0
  );

  const annualFuelLitres =
    annualElectricScooterKm / sustainabilityConfig.iceTwoWheelerMileageKmPerL +
    annualElectricCarKm / sustainabilityConfig.iceCarMileageKmPerL;
  const annualIceFuelCostInr = roundTo(
    annualFuelLitres * sustainabilityConfig.petrolPricePerLitreInr,
    0
  );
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
      annualElectricityCostInr: Math.round(energyKwh * sustainabilityConfig.electricityTariffInr),
    };
  });

  const recommendations: string[] = [];
  if (sustainabilityConfig.solarOffsetPct < 40) {
    recommendations.push(
      `Pairing campus charging sheds with rooftop solar PV (raising solar offset from ${sustainabilityConfig.solarOffsetPct}% to 50%) lowers effective grid intensity to ${roundTo(sustainabilityConfig.gridEmissionFactorKgPerKwh * 0.5, 3)} kg CO₂/kWh.`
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
      `Grid intensity assumes ${sustainabilityConfig.gridEmissionFactorKgPerKwh} kg CO₂/kWh offset by ${sustainabilityConfig.solarOffsetPct}% campus solar generation.`,
      'Fuel and electricity cost savings vary with commercial institutional tariffs and local petrol prices.',
    ],
  };
}
