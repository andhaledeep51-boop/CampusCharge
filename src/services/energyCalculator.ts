import { CHARGER_SPECS, VEHICLE_SPECS } from '../data/presets';
import type {
  ChargingRequestInput,
  EnergyCalculationResult,
  UrgencyLevel,
} from '../types/campusCharge';
import { parseTimeToMinutes, roundTo } from './timeUtils';

export function calculateEnergyAndUrgency(
  input: ChargingRequestInput,
  electricityTariffInr = 8.5,
  chargingEfficiencyOverridePct?: number
): EnergyCalculationResult {
  const vehicleSpec = VEHICLE_SPECS[input.vehicleType];
  const chargerSpec = CHARGER_SPECS[input.preferredChargerType];

  const safeBatteryKwh = Math.max(0.5, input.batteryCapacityKwh);
  const safePct = Math.min(99, Math.max(0, input.currentBatteryPct));
  const safeRemRange = Math.max(0, input.estimatedRemainingRangeKm);
  const safeReturnDist = Math.max(1, input.returnJourneyDistanceKm);
  const safeTariff = Math.max(0, electricityTariffInr);

  const efficiencyUsed =
    chargingEfficiencyOverridePct !== undefined
      ? Math.min(1, Math.max(0.5, chargingEfficiencyOverridePct / 100))
      : chargerSpec.efficiency;

  const vehicleLimitKw = roundTo(
    Math.max(
      vehicleSpec.minChargeKw,
      Math.min(
        vehicleSpec.maxChargeKwLimit,
        input.maxVehicleChargeKw ?? vehicleSpec.maxVehicleChargeKw
      )
    ),
    2
  );

  // Derive implied vehicle efficiency from user inputs when battery > 5%, clamped to realistic bounds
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
  const tripPlusReserveKwh = (safeReturnDist / effectiveEfficiencyKmPerKwh) * 1.2;
  const availableHeadroomKwh = Math.max(0, safeBatteryKwh - currentStoredKwh);
  const tripDeficitKwh = Math.max(0, tripPlusReserveKwh - currentStoredKwh);

  // Baseline preventive top-up of at least 25% pack capacity (capped by headroom) when battery is below 75%
  const preventiveTopUpKwh =
    safePct < 75
      ? Math.min(availableHeadroomKwh, safeBatteryKwh * 0.25)
      : Math.min(availableHeadroomKwh, safeBatteryKwh * 0.15);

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
  const estimatedDurationMin = Math.max(15, Math.ceil(rawDurationMin));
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
      : 120;
  const timePressureRatio = Math.min(1.5, estimatedDurationMin / Math.max(15, stayWindowMin));
  const deadlineScore = Math.min(30, timePressureRatio * 20);

  const urgencyScore = Math.round(Math.min(100, rangeScore + socScore + deadlineScore));

  let urgencyLevel: UrgencyLevel = 'low';
  if (urgencyScore >= 72) {
    urgencyLevel = 'critical';
  } else if (urgencyScore >= 50) {
    urgencyLevel = 'high';
  } else if (urgencyScore >= 28) {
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
