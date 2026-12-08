import type {
  ExpansionPhase,
  PlannerConfig,
  PlannerResult,
  ScenarioProjection,
  YearlyAdoptionPoint,
} from '../types/campusCharge';
import { clampFinite, finiteOr, formatInr, roundTo } from './timeUtils';

const DC_FAST_CAPEX_INR = 450000;
const DC_FAST_POWER_KW = 22;
const DC_FAST_CAR_FLEET_THRESHOLD = 15;
const SCOOTER_PILOT_FLEET_THRESHOLD = 15;
const PILOT_MIN_SCOOTER_BAYS = 3;
const SIMULTANEOUS_DIVERSITY_FACTOR = 0.85;
const BASE_BAY_TARGET_LOAD_RATIO = 0.8;
const PHASE2_CIVIL_WORK_INR = 25000;
const PHASE3_CIVIL_WORK_INR = 65000;

/**
 * Computes demand, AC-first bay sizing, peak draw, and utilization for a campus snapshot.
 */
function computeCampusSizing(
  scooterCount: number,
  carCount: number,
  config: PlannerConfig,
  demandMultiplier = 1.0
) {
  const safeStartHour = clampFinite(config.operatingStartHour, 0, 23, 8);
  const safeEndHour = clampFinite(config.operatingEndHour, safeStartHour + 1, 24, 18);
  const operatingHours = Math.max(1, safeEndHour - safeStartHour);
  const efficiency = clampFinite(config.chargingEfficiencyPct / 100, 0.5, 1, 0.9);
  const peakFactor = clampFinite(config.peakConcurrencyFactor, 1, 3, 1.4);

  const safeScooterPct = clampFinite(config.dailyScooterChargingPct, 0, 100, 25);
  const safeCarInterval = clampFinite(config.carChargingIntervalDays, 1, 60, 12);
  const safeScooterEnergy = clampFinite(config.avgScooterEnergyKwh, 0.1, 15, 1.5);
  const safeCarEnergy = clampFinite(config.avgCarEnergyKwh, 0.5, 100, 20);
  const safeScooterDurationMin = clampFinite(config.avgScooterDurationMin, 15, 480, 75);
  const safeCarDurationMin = clampFinite(config.avgCarDurationMin, 15, 600, 180);
  const safeScooterChargerKw = clampFinite(config.scooterChargerPowerKw, 0.5, 22, 3.3);
  const safeCarChargerKw = clampFinite(config.carChargerPowerKw, 1, 50, 7.4);

  const dailyScooterSessions = roundTo(
    Math.max(0, scooterCount) * (safeScooterPct / 100) * demandMultiplier,
    2
  );
  const dailyCarSessions = roundTo(
    (Math.max(0, carCount) / safeCarInterval) * demandMultiplier,
    2
  );
  const expectedDailySessions = roundTo(dailyScooterSessions + dailyCarSessions, 2);

  const netScooterKwh = dailyScooterSessions * safeScooterEnergy;
  const netCarKwh = dailyCarSessions * safeCarEnergy;
  const dailyNetBatteryEnergyKwh = roundTo(netScooterKwh + netCarKwh, 2);

  const dailyScooterGridEnergyKwh = roundTo(netScooterKwh / efficiency, 2);
  const dailyCarGridEnergyKwh = roundTo(netCarKwh / efficiency, 2);
  const dailyGridEnergyKwh = roundTo(dailyScooterGridEnergyKwh + dailyCarGridEnergyKwh, 2);

  // Typical scooter AC draw (~1.0 kW portable/onboard limit on 3.3 kW socket) vs configured dwell duration
  const scooterEffectiveChargeMin = Math.max(
    safeScooterDurationMin,
    Math.ceil(
      ((safeScooterEnergy / efficiency) / Math.min(1.5, Math.max(0.5, safeScooterChargerKw))) * 60
    ) + 10
  );
  const carEffectiveChargeMin = Math.max(
    safeCarDurationMin,
    Math.ceil(((safeCarEnergy / efficiency) / Math.max(1, safeCarChargerKw)) * 60) + 15
  );

  const avgConcurrentScooters =
    (dailyScooterSessions * (scooterEffectiveChargeMin / 60)) / operatingHours;
  const minScooterPoints =
    dailyScooterSessions <= 0
      ? 0
      : Math.max(1, Math.ceil(avgConcurrentScooters / BASE_BAY_TARGET_LOAD_RATIO));
  const peakScooterPoints =
    dailyScooterSessions <= 0
      ? 0
      : Math.max(minScooterPoints, Math.ceil(avgConcurrentScooters * peakFactor));

  const pilotScooterPoints =
    dailyScooterSessions <= 0
      ? 0
      : Math.max(
          peakScooterPoints,
          scooterCount >= SCOOTER_PILOT_FLEET_THRESHOLD ? PILOT_MIN_SCOOTER_BAYS : peakScooterPoints
        );

  const avgConcurrentCars =
    (dailyCarSessions * (carEffectiveChargeMin / 60)) / operatingHours;
  const recommendedCarPoints =
    dailyCarSessions <= 0 || !config.includeOptionalCarCharger
      ? 0
      : Math.max(1, Math.ceil(avgConcurrentCars * peakFactor));

  const dcFastPoints =
    config.includeDcFastCharger && carCount >= DC_FAST_CAR_FLEET_THRESHOLD ? 1 : 0;

  const rawConnectedKw =
    pilotScooterPoints * safeScooterChargerKw +
    recommendedCarPoints * safeCarChargerKw +
    dcFastPoints * DC_FAST_POWER_KW;
  const peakLoadKw = roundTo(rawConnectedKw * SIMULTANEOUS_DIVERSITY_FACTOR, 1);

  const totalBayCapacityHours = (pilotScooterPoints + recommendedCarPoints) * operatingHours;
  const totalOccupiedHours =
    dailyScooterSessions * (scooterEffectiveChargeMin / 60) +
    dailyCarSessions * (carEffectiveChargeMin / 60);
  const estimatedBayUtilizationPct =
    totalBayCapacityHours > 0
      ? roundTo(Math.min(100, (totalOccupiedHours / totalBayCapacityHours) * 100), 1)
      : 0;

  return {
    operatingHours,
    dailyScooterSessions,
    dailyCarSessions,
    expectedDailySessions,
    dailyNetBatteryEnergyKwh,
    dailyScooterGridEnergyKwh,
    dailyCarGridEnergyKwh,
    dailyGridEnergyKwh,
    minScooterPoints,
    peakScooterPoints,
    pilotScooterPoints,
    recommendedCarPoints,
    dcFastPoints,
    peakLoadKw,
    estimatedBayUtilizationPct,
  };
}

/**
 * Generates an AC-first campus EV charging infrastructure sizing plan with strictly separated
 * capex, optional upgrades, electricity opex, maintenance, safety headroom warnings, and projections.
 */
export function calculateInfrastructurePlan(config: PlannerConfig): PlannerResult {
  const safeScooters = Math.max(0, finiteOr(config.scooterCount, 0));
  const safeCars = Math.max(0, finiteOr(config.carCount, 0));
  const safeDaysPerMonth = clampFinite(config.operatingDaysPerMonth, 1, 31, 26);
  const safeCapacityKw = clampFinite(config.availableCapacityKw, 1, 10000, 25);
  const safeHeadroomPct = clampFinite(config.safetyHeadroomPct, 0, 60, 20);
  const safeTariff = clampFinite(config.electricityTariffInr, 0, 100, 8.5);
  const safeGrowth = clampFinite(config.annualAdoptionGrowthPct, 0, 200, 25) / 100;
  const safeScooterHwInr = Math.max(0, finiteOr(config.scooterChargerHardwareCostInr, 0));
  const safeCarHwInr = Math.max(0, finiteOr(config.carChargerHardwareCostInr, 0));
  const safeElectricalBaseInr = Math.max(0, finiteOr(config.electricalWorkBaseCostInr, 0));
  const safeElectricalPerPointInr = Math.max(0, finiteOr(config.electricalWorkPerPointInr, 0));
  const safeMaintPerPointInr = Math.max(0, finiteOr(config.annualMaintenancePerPointInr, 0));

  const base = computeCampusSizing(safeScooters, safeCars, config, 1.0);

  const expectedMonthlyDemandKwh = roundTo(base.dailyGridEnergyKwh * safeDaysPerMonth, 1);
  const safeUsableCapacityKw = roundTo(safeCapacityKw * (1 - safeHeadroomPct / 100), 1);
  const rawCapacityUtilizationPct = roundTo((base.peakLoadKw / safeCapacityKw) * 100, 1);
  const safeCapacityUtilizationPct =
    safeUsableCapacityKw > 0
      ? roundTo((base.peakLoadKw / safeUsableCapacityKw) * 100, 1)
      : 999;

  const totalRecommendedPoints =
    base.pilotScooterPoints + base.recommendedCarPoints + base.dcFastPoints;

  // Strictly separated cost categories:
  // 1) Core Installation Expenditure (Scooter AC points + campus electrical work)
  // 2) Optional Infrastructure Expenses (Optional AC car wallbox + optional DC fast)
  // 3) Electricity Expenditure (daily & monthly opex)
  // 4) Maintenance Costs (annual inspection, cleaning, RCCB test & upkeep)
  const coreInstallationHardwareInr = Math.round(
    base.pilotScooterPoints * safeScooterHwInr
  );
  const optionalInfrastructureCostInr = Math.round(
    base.recommendedCarPoints * safeCarHwInr +
      base.dcFastPoints * DC_FAST_CAPEX_INR
  );
  const chargerHardwareCostInr = coreInstallationHardwareInr + optionalInfrastructureCostInr;

  const electricalWorkCostInr =
    totalRecommendedPoints === 0
      ? 0
      : Math.round(
          safeElectricalBaseInr +
            totalRecommendedPoints * safeElectricalPerPointInr
        );

  const coreInstallationExpenditureInr = coreInstallationHardwareInr + electricalWorkCostInr;
  const estimatedInstallationBudgetInr =
    coreInstallationExpenditureInr + optionalInfrastructureCostInr;

  const estimatedDailyOperatingCostInr = roundTo(base.dailyGridEnergyKwh * safeTariff, 0);
  const estimatedMonthlyOperatingCostInr = roundTo(expectedMonthlyDemandKwh * safeTariff, 0);

  const estimatedAnnualMaintenanceCostInr = Math.round(
    totalRecommendedPoints * safeMaintPerPointInr
  );
  const estimatedMonthlyMaintenanceCostInr = Math.round(
    estimatedAnnualMaintenanceCostInr / 12
  );

  const recommendationReasoning =
    base.expectedDailySessions === 0
      ? 'No active charging demand configured. Increase estimated EV counts or charging frequency to size campus bays.'
      : `Concurrency math requires a minimum of ${base.minScooterPoints} scooter bay(s) for ${base.dailyScooterSessions} scooter sessions/day, scaled to a ${base.pilotScooterPoints}-bay AC scooter pilot to absorb morning arrival clustering (${config.peakConcurrencyFactor}×) without queues.${
          base.recommendedCarPoints > 0
            ? ` Includes ${base.recommendedCarPoints} optional ${config.carChargerPowerKw} kW Type-2 AC wallbox for ${safeCars} campus car(s) (~${base.dailyCarSessions} sessions/day) instead of an oversized DC fast charger.`
            : ' Excludes the optional AC car wallbox per current configuration.'
        }`;

  const warnings: PlannerResult['warnings'] = [];

  if (base.expectedDailySessions === 0) {
    warnings.push({
      severity: 'info',
      title: 'Zero Active Charging Demand Configured',
      detail:
        'Scooter and car charging demand are both 0 sessions/day. Increase EV counts or daily charging rates to size pilot bays.',
    });
  } else {
    if (base.peakLoadKw > safeCapacityKw) {
      const overKw = roundTo(base.peakLoadKw - safeCapacityKw, 1);
      warnings.push({
        severity: 'critical',
        title: 'Peak Load Exceeds Total Available Campus Capacity',
        detail: `Estimated peak draw (${base.peakLoadKw} kW) exceeds available electrical capacity (${safeCapacityKw} kW) by ${overKw} kW. Use staggered slot scheduling or reduce concurrent bays.`,
      });
    } else if (base.peakLoadKw > safeUsableCapacityKw) {
      warnings.push({
        severity: 'warning',
        title: `Breaches ${safeHeadroomPct}% Electrical Safety Headroom`,
        detail: `Peak load (${base.peakLoadKw} kW) stays below raw capacity (${safeCapacityKw} kW) but exceeds the safe usable ceiling (${safeUsableCapacityKw} kW after ${safeHeadroomPct}% headroom). Stagger car and scooter peak slots.`,
      });
    }

    if (safeCars > 0 && !config.includeOptionalCarCharger) {
      warnings.push({
        severity: 'info',
        title: 'Optional AC Car Point Excluded from Pilot',
        detail: `Campus estimate includes ${safeCars} electric car(s) (~${base.dailyCarSessions} sessions/day). Without the optional ${config.carChargerPowerKw} kW AC wallbox, car owners rely on slow 3.3 kW points or off-campus charging.`,
      });
    }

    if (config.includeDcFastCharger && safeCars < 15) {
      warnings.push({
        severity: 'warning',
        title: 'DC Fast Charger Over-Sized for Current Fleet',
        detail: `With ${safeCars} electric car(s) (~${base.dailyCarSessions} car sessions/day), a ₹4.5L+ 22 kW DC fast charger delivers minimal utilization compared to a ${formatInr(config.carChargerHardwareCostInr)} ${config.carChargerPowerKw} kW AC wallbox.`,
      });
    }
  }

  const scenarioDefs: Array<{ label: ScenarioProjection['label']; mult: number }> = [
    { label: 'Low Demand', mult: 0.7 },
    { label: 'Medium Demand', mult: 1.0 },
    { label: 'High Demand', mult: 1.4 },
  ];

  const scenarios: ScenarioProjection[] = scenarioDefs.map((s) => {
    const sized = computeCampusSizing(safeScooters, safeCars, config, s.mult);
    const monthlyKwh = roundTo(sized.dailyGridEnergyKwh * safeDaysPerMonth, 1);
    const monthlyCostInr = roundTo(monthlyKwh * safeTariff, 0);
    const capacityStatus: ScenarioProjection['capacityStatus'] =
      sized.peakLoadKw > safeCapacityKw
        ? 'overload'
        : sized.peakLoadKw > safeUsableCapacityKw
          ? 'tight'
          : 'healthy';

    return {
      label: s.label,
      demandMultiplier: s.mult,
      dailyScooterSessions: sized.dailyScooterSessions,
      dailyCarSessions: sized.dailyCarSessions,
      recommendedScooterPoints: sized.pilotScooterPoints,
      recommendedCarPoints: sized.recommendedCarPoints,
      dailyGridEnergyKwh: sized.dailyGridEnergyKwh,
      monthlyGridEnergyKwh: monthlyKwh,
      monthlyCostInr,
      peakLoadKw: sized.peakLoadKw,
      capacityStatus,
    };
  });

  const currentYear = new Date().getFullYear();
  const yearlyProjections: YearlyAdoptionPoint[] = [0, 1, 2, 3, 4].map((offset) => {
    const factor = Math.pow(1 + safeGrowth, offset);
    const yrScooters = Math.round(safeScooters * factor);
    const yrCars = Math.round(safeCars * factor);
    const yrSized = computeCampusSizing(yrScooters, yrCars, config, 1.0);

    return {
      year: `${currentYear + offset}`,
      yearOffset: offset,
      scooterCount: yrScooters,
      carCount: yrCars,
      dailySessions: yrSized.expectedDailySessions,
      recommendedScooterPoints: yrSized.pilotScooterPoints,
      recommendedCarPoints: yrSized.recommendedCarPoints,
      dailyGridEnergyKwh: yrSized.dailyGridEnergyKwh,
      peakLoadKw: yrSized.peakLoadKw,
    };
  });

  const phase2Scooters = Math.max(
    base.pilotScooterPoints + 2,
    Math.ceil(base.pilotScooterPoints * 1.7)
  );
  const phase2Cars = Math.max(1, base.recommendedCarPoints + 1);
  const phase2IncrementalCapex =
    (phase2Scooters - base.pilotScooterPoints) * safeScooterHwInr +
    (phase2Cars - base.recommendedCarPoints) * safeCarHwInr +
    (phase2Scooters - base.pilotScooterPoints + (phase2Cars - base.recommendedCarPoints)) *
      safeElectricalPerPointInr +
    PHASE2_CIVIL_WORK_INR;

  const phase3Scooters = Math.max(phase2Scooters + 4, Math.ceil(phase2Scooters * 1.6));
  const phase3Cars = Math.max(2, phase2Cars + 1);
  const phase3IncrementalCapex =
    (phase3Scooters - phase2Scooters) * safeScooterHwInr +
    (phase3Cars - phase2Cars) * safeCarHwInr +
    (phase3Scooters - phase2Scooters + (phase3Cars - phase2Cars)) *
      safeElectricalPerPointInr +
    PHASE3_CIVIL_WORK_INR;

  const expansionPhases: ExpansionPhase[] = [
    {
      phase: 'Phase 1',
      title: 'AC Campus Pilot (Initial)',
      trigger: `Current baseline (~${safeScooters} scooters, ~${safeCars} cars; est. ${base.estimatedBayUtilizationPct}% bay utilization)`,
      scooterPointsTotal: base.pilotScooterPoints,
      carPointsTotal: base.recommendedCarPoints,
      dcFastPointsTotal: base.dcFastPoints,
      estimatedCapexInr: estimatedInstallationBudgetInr,
      rationale: `Deploys affordable ${config.scooterChargerPowerKw} kW AC points for two-wheelers${
        base.recommendedCarPoints > 0
          ? ` plus ${base.recommendedCarPoints} optional ${config.carChargerPowerKw} kW AC wallbox`
          : ''
      }, avoiding high-capex DC fast hardware while gathering actual campus demand data.`,
    },
    {
      phase: 'Phase 2',
      title: 'Utilization-Triggered Expansion',
      trigger: `Peak bay utilization > 65% OR fleet reaches ~${Math.round(safeScooters * 1.8)} scooters / ${Math.max(6, safeCars * 2)} cars`,
      scooterPointsTotal: phase2Scooters,
      carPointsTotal: phase2Cars,
      dcFastPointsTotal: 0,
      estimatedCapexInr: Math.round(phase2IncrementalCapex),
      rationale:
        'Adds AC two-wheeler points near hostel/academic blocks and enables staggered slot scheduling before morning queues build.',
    },
    {
      phase: 'Phase 3',
      title: 'Solar Carport & Feeder Scale-Up',
      trigger: `Peak utilization > 80% OR load approaches ${safeUsableCapacityKw} kW safe feeder ceiling`,
      scooterPointsTotal: phase3Scooters,
      carPointsTotal: phase3Cars,
      dcFastPointsTotal: safeCars * 3 >= 15 ? 1 : 0,
      estimatedCapexInr: Math.round(phase3IncrementalCapex),
      rationale:
        'Pairs distribution panel upgrade with rooftop solar generation; evaluates a shared DC fast bay only when car turnaround exceeds 5+ sessions/day.',
    },
  ];

  return {
    operatingHours: base.operatingHours,
    dailyScooterSessions: base.dailyScooterSessions,
    dailyCarSessions: base.dailyCarSessions,
    expectedDailySessions: base.expectedDailySessions,
    dailyNetBatteryEnergyKwh: base.dailyNetBatteryEnergyKwh,
    dailyScooterGridEnergyKwh: base.dailyScooterGridEnergyKwh,
    dailyCarGridEnergyKwh: base.dailyCarGridEnergyKwh,
    expectedDailyDemandKwh: base.dailyGridEnergyKwh,
    expectedMonthlyDemandKwh,
    recommendedMinScooterPoints: base.minScooterPoints,
    recommendedPeakScooterPoints: base.peakScooterPoints,
    recommendedCarPoints: base.recommendedCarPoints,
    pilotRecommendedScooterPoints: base.pilotScooterPoints,
    pilotRecommendedCarPoints: base.recommendedCarPoints,
    totalRecommendedPoints,
    estimatedBayUtilizationPct: base.estimatedBayUtilizationPct,
    recommendationReasoning,
    safeUsableCapacityKw,
    estimatedPeakLoadKw: base.peakLoadKw,
    rawCapacityUtilizationPct,
    safeCapacityUtilizationPct,
    coreInstallationHardwareInr,
    electricalWorkCostInr,
    coreInstallationExpenditureInr,
    optionalInfrastructureCostInr,
    chargerHardwareCostInr,
    estimatedInstallationBudgetInr,
    estimatedDailyOperatingCostInr,
    estimatedMonthlyOperatingCostInr,
    estimatedAnnualMaintenanceCostInr,
    estimatedMonthlyMaintenanceCostInr,
    warnings,
    scenarios,
    yearlyProjections,
    expansionPhases,
    userProvidedInputs: [
      `User-provided fleet estimate (not independently surveyed): ~${safeScooters} electric scooters and ~${safeCars} electric car(s), with 0 dedicated campus chargers currently installed.`,
      `Campus schedule & tariff inputs: ${safeDaysPerMonth} operating days/month, ${config.operatingStartHour}:00–${config.operatingEndHour}:00 (${base.operatingHours} hrs/day), electricity tariff ${formatInr(safeTariff, 2)}/kWh.`,
      `User-entered available electrical capacity: ${safeCapacityKw} kW.`,
    ],
    estimatedAssumptions: [
      `Demand assumptions: ${config.dailyScooterChargingPct}% of scooters/day (${config.avgScooterEnergyKwh} kWh/session, ${config.avgScooterDurationMin} min dwell) and 1 charge per ${config.carChargingIntervalDays} operating days per car (${config.avgCarEnergyKwh} kWh/session, ${config.avgCarDurationMin} min dwell).`,
      `Electrical assumptions: ${config.chargingEfficiencyPct}% AC charger efficiency, 85% load diversity, ${config.peakConcurrencyFactor}× morning clustering factor, and ${safeHeadroomPct}% safety headroom.`,
      `Cost planning estimates (not vendor quotations): ${formatInr(config.scooterChargerHardwareCostInr)}/scooter AC unit, ${formatInr(config.carChargerHardwareCostInr)}/optional car AC wallbox, ${formatInr(config.electricalWorkBaseCostInr)} base electrical work + ${formatInr(config.electricalWorkPerPointInr)}/point cabling & MCB, plus ${formatInr(config.annualMaintenancePerPointInr)}/point/yr maintenance.`,
    ],
    formulas: [
      {
        name: 'Daily Sessions (Scooters + Cars)',
        expression: '(Scooters × Daily Charge %) + (Cars ÷ Car Charge Interval Days)',
        description:
          'Models frequent two-wheeler top-ups separately from periodic four-wheeler charging.',
      },
      {
        name: 'Daily Grid Electricity Demand (kWh)',
        expression: '((Scooter Sessions × Scooter kWh) + (Car Sessions × Car kWh)) ÷ Efficiency',
        description:
          'Accounts for AC conversion losses before computing daily and monthly INR expenditure.',
      },
      {
        name: 'Safe Electrical Capacity Ceiling (kW)',
        expression: 'Available Capacity (kW) × (1 − Safety Headroom %)',
        description:
          'Reserves transformer margin for simultaneous campus lighting, lab, and HVAC loads.',
      },
      {
        name: 'Separated Expenditure Model (INR)',
        expression:
          'Core Install (Scooter HW + Electrical Work) + Optional Infra (Car/DC HW) + Monthly Electricity + Annual Maintenance',
        description:
          'Keeps core pilot deployment costs distinct from optional upgrades and recurring upkeep.',
      },
    ],
    disclaimer:
      'Planning Estimate Notice: All fleet figures are treated as user-provided estimates unless verified by a campus survey. Cost figures are preliminary planning estimates—not vendor quotations—and electrical headroom checks do NOT certify site safety without an on-site inspection by a licensed electrical engineer.',
  };
}
