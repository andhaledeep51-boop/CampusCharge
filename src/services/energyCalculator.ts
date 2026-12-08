import { CHARGER_SPECS, VEHICLE_SPECS } from '../data/presets';
import type {
  ChargingRequestInput,
  EnergyCalculationResult,
  UrgencyLevel,
} from '../types/campusCharge';
import { clampFinite, finiteOr, parseTimeToMinutes, roundTo } from './timeUtils';

const DEFAULT_ELECTRICITY_TARIFF_INR = 8.5;
const MIN_BATTERY_CAPACITY_KWH = 0.5;
const MAX_CURRENT_BATTERY_PCT = 99;
const RETURN_RESERVE_MULTIPLIER = 1.2;
const PREVENTIVE_LOW_SOC_THRESHOLD_PCT = 75;
const PREVENTIVE_TOPUP_LOW_SOC_RATIO = 0.25;
const PREVENTIVE_TOPUP_HIGH_SOC_RATIO = 0.15;
const MIN_CHARGE_DURATION_MIN = 15;
const DEFAULT_STAY_FALLBACK_MIN = 120;
const URGENCY_CRITICAL_THRESHOLD = 72;
const URGENCY_HIGH_THRESHOLD = 50;
const URGENCY_MODERATE_THRESHOLD = 28;

/**
 * Computes required grid energy (accounting for conversion efficiency), effective draw
 * (`min(chargerRatedKw, vehicleLimitKw)`), INR cost, and an explainable 0–100 urgency score.
 */
export function calculateEnergyAndUrgency(
  input: ChargingRequestInput,
  electricityTariffInr = DEFAULT_ELECTRICITY_TARIFF_INR,
  chargingEfficiencyOverridePct?: number
): EnergyCalculationResult {
  const vehicleSpec = VEHICLE_SPECS[input.vehicleType] ?? VEHICLE_SPECS.scooter;
  const chargerSpec = CHARGER_SPECS[input.preferredChargerType] ?? CHARGER_SPECS.slow_ac;

  const safeBatteryKwh = clampFinite(
    input.batteryCapacityKwh,
    MIN_BATTERY_CAPACITY_KWH,
    500,
    vehicleSpec.defaultBatteryKwh
  );
  const safePct = clampFinite(input.currentBatteryPct, 0, MAX_CURRENT_BATTERY_PCT, 0);
  const safeRemRange = clampFinite(input.estimatedRemainingRangeKm, 0, 2000, 0);
  const safeReturnDist = clampFinite(input.returnJourneyDistanceKm, 1, 2000, 1);
  const safeTariff = Math.max(0, finiteOr(electricityTariffInr, DEFAULT_ELECTRICITY_TARIFF_INR));

  const efficiencyUsed =
    chargingEfficiencyOverridePct !== undefined
      ? clampFinite(chargingEfficiencyOverridePct / 100, 0.5, 1, chargerSpec.efficiency)
      : chargerSpec.efficiency;

  const vehicleLimitKw = roundTo(
    clampFinite(
      input.maxVehicleChargeKw,
      vehicleSpec.minChargeKw,
      vehicleSpec.maxChargeKwLimit,
      vehicleSpec.maxVehicleChargeKw
    ),
    2
  );

  // Derive implied vehicle efficiency from user inputs when battery >= 5%, clamped to realistic bounds
  const currentStoredKwh = safeBatteryKwh * (safePct / 100);
  let effectiveEfficiencyKmPerKwh = vehicleSpec.defaultEfficiencyKmPerKwh;
  if (safePct >= 5 && safeRemRange > 0 && currentStoredKwh > 0.1) {
    const implied = safeRemRange / currentStoredKwh;
    effectiveEfficiencyKmPerKwh = Math.min(
      vehicleSpec.defaultEfficiencyKmPerKwh * 1.5,
      Math.max(vehicleSpec.defaultEfficiencyKmPerKwh * 0.5, implied)
    );
  }

  // Return trip energy requirement plus a 20% safety reserve
  const tripPlusReserveKwh =
    (safeReturnDist / effectiveEfficiencyKmPerKwh) * RETURN_RESERVE_MULTIPLIER;
  const availableHeadroomKwh = Math.max(0, safeBatteryKwh - currentStoredKwh);
  const tripDeficitKwh = Math.max(0, tripPlusReserveKwh - currentStoredKwh);

  // Baseline preventive top-up of at least 25% pack capacity when battery is below 75%
  const preventiveRatio =
    safePct < PREVENTIVE_LOW_SOC_THRESHOLD_PCT
      ? PREVENTIVE_TOPUP_LOW_SOC_RATIO
      : PREVENTIVE_TOPUP_HIGH_SOC_RATIO;
  const preventiveTopUpKwh = Math.min(availableHeadroomKwh, safeBatteryKwh * preventiveRatio);

  const batteryEnergyNeededKwh = roundTo(
    Math.min(availableHeadroomKwh, Math.max(tripDeficitKwh, preventiveTopUpKwh)),
    2
  );

  const targetBatteryPct = roundTo(
    Math.min(100, safePct + (batteryEnergyNeededKwh / safeBatteryKwh) * 100),
    1
  );

  const energyRequiredKwh = roundTo(batteryEnergyNeededKwh / efficiencyUsed, 2);

  // Effective charging power respects BOTH the charger rating and the vehicle's onboard/portable limit
  const effectivePowerKw = roundTo(Math.min(chargerSpec.powerKw, vehicleLimitKw), 2);

  // Duration = grid energy / effective draw (equivalently batteryEnergy / (effectivePower * efficiency))
  const rawDurationMin = effectivePowerKw > 0 ? (energyRequiredKwh / effectivePowerKw) * 60 : 0;
  const estimatedDurationMin = Math.max(MIN_CHARGE_DURATION_MIN, Math.ceil(rawDurationMin));
  const estimatedCostInr = roundTo(energyRequiredKwh * safeTariff, 2);

  const rangeDeficitKm = roundTo(Math.max(0, safeReturnDist - safeRemRange), 1);

  // Urgency scoring (0-100):
  // 1) Return-trip range deficit (up to 40 points)
  const rangeDeficitRatio = Math.min(1, rangeDeficitKm / safeReturnDist);
  const rangeScore = rangeDeficitKm > 0 ? 14 + rangeDeficitRatio * 26 : 0;

  // 2) Low battery state-of-charge severity (up to 30 points)
  const socScore = (Math.max(0, 80 - safePct) / 80) * 30;

  // 3) Departure deadline slack pressure (up to 30 points)
  const arrivalMin = parseTimeToMinutes(input.arrivalTime);
  const departureMin = parseTimeToMinutes(input.departureTime);
  const stayWindowMin =
    Number.isFinite(arrivalMin) && Number.isFinite(departureMin) && departureMin > arrivalMin
      ? departureMin - arrivalMin
      : DEFAULT_STAY_FALLBACK_MIN;
  const timePressureRatio = Math.min(
    1.5,
    estimatedDurationMin / Math.max(MIN_CHARGE_DURATION_MIN, stayWindowMin)
  );
  const deadlineScore = Math.min(30, timePressureRatio * 20);

  const urgencyScore = Math.round(Math.min(100, rangeScore + socScore + deadlineScore));

  let urgencyLevel: UrgencyLevel = 'low';
  if (urgencyScore >= URGENCY_CRITICAL_THRESHOLD) {
    urgencyLevel = 'critical';
  } else if (urgencyScore >= URGENCY_HIGH_THRESHOLD) {
    urgencyLevel = 'high';
  } else if (urgencyScore >= URGENCY_MODERATE_THRESHOLD) {
    urgencyLevel = 'moderate';
  }

  const reasons: string[] = [];
  if (rangeDeficitKm > 0) {
    reasons.push(
      `Remaining range (${safeRemRange} km) is ${rangeDeficitKm} km short of the ${safeReturnDist} km return trip.`
    );
  } else {
    reasons.push(
      `Remaining range (${safeRemRange} km) covers the ${safeReturnDist} km return trip (preventive top-up).`
    );
  }

  reasons.push(`Battery is at ${safePct}% with ${effectivePowerKw} kW effective AC draw.`);

  if (estimatedDurationMin > stayWindowMin) {
    reasons.push(
      `Estimated ${estimatedDurationMin} min charge exceeds the ${stayWindowMin} min campus stay.`
    );
  } else {
    reasons.push(
      `Requires ~${estimatedDurationMin} min inside a ${stayWindowMin} min stay window.`
    );
  }

  return {
    energyRequiredKwh,
    batteryEnergyNeededKwh,
    targetBatteryPct,
    estimatedDurationMin,
    effectivePowerKw,
    vehicleLimitKw,
    chargerRatedKw: chargerSpec.powerKw,
    efficiencyUsed,
    estimatedCostInr,
    rangeDeficitKm,
    urgencyScore,
    urgencyLevel,
    urgencyExplanation: reasons.join(' '),
  };
}
