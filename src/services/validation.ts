import { VEHICLE_SPECS } from '../data/presets';
import type {
  ChargingRequestInput,
  PlannerConfig,
  SustainabilityConfig,
  ValidationResult,
} from '../types/campusCharge';
import { isValidTimeString, parseTimeToMinutes, sanitizeLabel } from './timeUtils';

export const MIN_STAY_WINDOW_MINUTES = 15;
export const MAX_VEHICLE_LABEL_LENGTH = 40;
export const MAX_REMAINING_RANGE_KM = 700;
export const MAX_RETURN_JOURNEY_KM = 500;

export function validateChargingRequest(
  input: ChargingRequestInput
): ValidationResult<Partial<Record<keyof ChargingRequestInput, string>>> {
  const errors: Partial<Record<keyof ChargingRequestInput, string>> = {};
  const summary: string[] = [];

  const sanitizedLabel = sanitizeLabel(input.vehicleLabel, MAX_VEHICLE_LABEL_LENGTH + 1);
  if (!sanitizedLabel) {
    errors.vehicleLabel = 'Enter a short vehicle nickname or tag (e.g., Ather 450X · CSE).';
  } else if (input.vehicleLabel.trim().length > MAX_VEHICLE_LABEL_LENGTH) {
    errors.vehicleLabel = `Vehicle label must be ${MAX_VEHICLE_LABEL_LENGTH} characters or fewer.`;
  }

  const spec = VEHICLE_SPECS[input.vehicleType];
  if (!spec) {
    errors.vehicleType = 'Select a supported electric vehicle type.';
  } else {
    if (
      !Number.isFinite(input.batteryCapacityKwh) ||
      input.batteryCapacityKwh < spec.minBatteryKwh ||
      input.batteryCapacityKwh > spec.maxBatteryKwh
    ) {
      errors.batteryCapacityKwh = `Battery capacity for ${spec.shortLabel} must be between ${spec.minBatteryKwh} and ${spec.maxBatteryKwh} kWh.`;
    }

    if (
      input.maxVehicleChargeKw !== undefined &&
      (!Number.isFinite(input.maxVehicleChargeKw) ||
        input.maxVehicleChargeKw < spec.minChargeKw ||
        input.maxVehicleChargeKw > spec.maxChargeKwLimit)
    ) {
      errors.maxVehicleChargeKw = `Vehicle charge limit for ${spec.shortLabel} must be between ${spec.minChargeKw} and ${spec.maxChargeKwLimit} kW.`;
    }

    if (!spec.supportedChargers.includes(input.preferredChargerType)) {
      errors.preferredChargerType = `${spec.label} does not support ${input.preferredChargerType.replace('_', ' ').toUpperCase()} charging.`;
    }
  }

  if (
    !Number.isFinite(input.currentBatteryPct) ||
    input.currentBatteryPct < 0 ||
    input.currentBatteryPct >= 100
  ) {
    errors.currentBatteryPct = 'Current battery percentage must be between 0% and 99%.';
  }

  if (
    !Number.isFinite(input.estimatedRemainingRangeKm) ||
    input.estimatedRemainingRangeKm < 0 ||
    input.estimatedRemainingRangeKm > 700
  ) {
    errors.estimatedRemainingRangeKm = 'Remaining range must be between 0 and 700 km.';
  }

  if (
    !Number.isFinite(input.returnJourneyDistanceKm) ||
    input.returnJourneyDistanceKm <= 0 ||
    input.returnJourneyDistanceKm > 500
  ) {
    errors.returnJourneyDistanceKm = 'Return journey distance must be greater than 0 and at most 500 km.';
  }

  const validArrival = isValidTimeString(input.arrivalTime);
  const validDeparture = isValidTimeString(input.departureTime);

  if (!validArrival) {
    errors.arrivalTime = 'Enter a valid arrival time (HH:MM).';
  }
  if (!validDeparture) {
    errors.departureTime = 'Enter a valid departure time (HH:MM).';
  }

  if (validArrival && validDeparture) {
    const arrivalMin = parseTimeToMinutes(input.arrivalTime);
    const departureMin = parseTimeToMinutes(input.departureTime);
    if (departureMin <= arrivalMin) {
      errors.departureTime = 'Departure time must be later than arrival time on the same campus day.';
    } else if (departureMin - arrivalMin < MIN_STAY_WINDOW_MINUTES) {
      errors.departureTime = `Campus stay window must be at least ${MIN_STAY_WINDOW_MINUTES} minutes to schedule a slot.`;
    }
  }

  for (const msg of Object.values(errors)) {
    if (msg) {
      summary.push(msg);
    }
  }

  return {
    isValid: summary.length === 0,
    errors,
    summary,
  };
}

export function validatePlannerConfig(
  config: PlannerConfig
): ValidationResult<Partial<Record<keyof PlannerConfig, string>>> {
  const errors: Partial<Record<keyof PlannerConfig, string>> = {};
  const summary: string[] = [];

  if (!Number.isFinite(config.scooterCount) || config.scooterCount < 0 || config.scooterCount > 20000) {
    errors.scooterCount = 'Electric scooter count must be between 0 and 20,000.';
  }
  if (!Number.isFinite(config.carCount) || config.carCount < 0 || config.carCount > 5000) {
    errors.carCount = 'Electric car count must be between 0 and 5,000.';
  }
  if (
    !Number.isFinite(config.operatingDaysPerMonth) ||
    config.operatingDaysPerMonth < 1 ||
    config.operatingDaysPerMonth > 31
  ) {
    errors.operatingDaysPerMonth = 'Campus operating days per month must be between 1 and 31.';
  }
  if (
    !Number.isFinite(config.dailyScooterChargingPct) ||
    config.dailyScooterChargingPct < 0 ||
    config.dailyScooterChargingPct > 100
  ) {
    errors.dailyScooterChargingPct = 'Scooters charging daily (%) must be between 0% and 100%.';
  }
  if (
    !Number.isFinite(config.avgScooterEnergyKwh) ||
    config.avgScooterEnergyKwh <= 0 ||
    config.avgScooterEnergyKwh > 15
  ) {
    errors.avgScooterEnergyKwh = 'Avg scooter energy per session must be between 0.2 and 15 kWh.';
  }
  if (
    !Number.isFinite(config.avgScooterDurationMin) ||
    config.avgScooterDurationMin < 15 ||
    config.avgScooterDurationMin > 480
  ) {
    errors.avgScooterDurationMin = 'Avg scooter session duration must be between 15 and 480 minutes.';
  }
  if (
    !Number.isFinite(config.carChargingIntervalDays) ||
    config.carChargingIntervalDays < 1 ||
    config.carChargingIntervalDays > 60
  ) {
    errors.carChargingIntervalDays = 'Car charging frequency must be once every 1 to 60 operating days.';
  }
  if (!Number.isFinite(config.avgCarEnergyKwh) || config.avgCarEnergyKwh <= 0 || config.avgCarEnergyKwh > 100) {
    errors.avgCarEnergyKwh = 'Avg car energy per session must be between 1 and 100 kWh.';
  }
  if (
    !Number.isFinite(config.avgCarDurationMin) ||
    config.avgCarDurationMin < 15 ||
    config.avgCarDurationMin > 600
  ) {
    errors.avgCarDurationMin = 'Avg car session duration must be between 15 and 600 minutes.';
  }
  if (
    !Number.isInteger(config.operatingStartHour) ||
    config.operatingStartHour < 0 ||
    config.operatingStartHour > 23
  ) {
    errors.operatingStartHour = 'Operating start hour must be an integer between 0 and 23.';
  }
  if (
    !Number.isInteger(config.operatingEndHour) ||
    config.operatingEndHour < 1 ||
    config.operatingEndHour > 24 ||
    config.operatingEndHour <= config.operatingStartHour
  ) {
    errors.operatingEndHour = 'Operating end hour must be greater than start hour (up to 24).';
  }
  if (
    !Number.isFinite(config.scooterChargerPowerKw) ||
    config.scooterChargerPowerKw <= 0 ||
    config.scooterChargerPowerKw > 22
  ) {
    errors.scooterChargerPowerKw = 'Scooter AC point power must be between 0.5 and 22 kW.';
  }
  if (
    !Number.isFinite(config.carChargerPowerKw) ||
    config.carChargerPowerKw <= 0 ||
    config.carChargerPowerKw > 50
  ) {
    errors.carChargerPowerKw = 'Car AC charger power must be between 1 and 50 kW.';
  }
  if (
    !Number.isFinite(config.availableCapacityKw) ||
    config.availableCapacityKw <= 0 ||
    config.availableCapacityKw > 10000
  ) {
    errors.availableCapacityKw = 'Available electrical capacity must be greater than 0 kW.';
  }
  if (
    !Number.isFinite(config.chargingEfficiencyPct) ||
    config.chargingEfficiencyPct < 50 ||
    config.chargingEfficiencyPct > 100
  ) {
    errors.chargingEfficiencyPct = 'Charging efficiency must be between 50% and 100%.';
  }
  if (
    !Number.isFinite(config.safetyHeadroomPct) ||
    config.safetyHeadroomPct < 0 ||
    config.safetyHeadroomPct > 60
  ) {
    errors.safetyHeadroomPct = 'Electrical safety headroom must be between 0% and 60%.';
  }
  if (
    !Number.isFinite(config.electricityTariffInr) ||
    config.electricityTariffInr < 0 ||
    config.electricityTariffInr > 100
  ) {
    errors.electricityTariffInr = 'Electricity tariff must be between ₹0 and ₹100 per kWh.';
  }
  if (
    !Number.isFinite(config.scooterChargerHardwareCostInr) ||
    config.scooterChargerHardwareCostInr < 0 ||
    !Number.isFinite(config.carChargerHardwareCostInr) ||
    config.carChargerHardwareCostInr < 0 ||
    !Number.isFinite(config.electricalWorkBaseCostInr) ||
    config.electricalWorkBaseCostInr < 0 ||
    !Number.isFinite(config.electricalWorkPerPointInr) ||
    config.electricalWorkPerPointInr < 0 ||
    !Number.isFinite(config.annualMaintenancePerPointInr) ||
    config.annualMaintenancePerPointInr < 0
  ) {
    errors.scooterChargerHardwareCostInr =
      'Charger hardware, electrical work, and maintenance costs cannot be negative.';
  }
  if (
    !Number.isFinite(config.annualAdoptionGrowthPct) ||
    config.annualAdoptionGrowthPct < 0 ||
    config.annualAdoptionGrowthPct > 200
  ) {
    errors.annualAdoptionGrowthPct = 'Expected EV adoption growth must be between 0% and 200% per year.';
  }
  if (
    !Number.isFinite(config.peakConcurrencyFactor) ||
    config.peakConcurrencyFactor < 1 ||
    config.peakConcurrencyFactor > 3
  ) {
    errors.peakConcurrencyFactor = 'Peak clustering multiplier must be between 1.0 and 3.0.';
  }

  for (const msg of Object.values(errors)) {
    if (msg) {
      summary.push(msg);
    }
  }

  return {
    isValid: summary.length === 0,
    errors,
    summary,
  };
}

export function validateSustainabilityConfig(
  config: SustainabilityConfig
): ValidationResult<Partial<Record<keyof SustainabilityConfig, string>>> {
  const errors: Partial<Record<keyof SustainabilityConfig, string>> = {};
  const summary: string[] = [];

  if (
    !Number.isFinite(config.gridEmissionFactorKgPerKwh) ||
    config.gridEmissionFactorKgPerKwh < 0 ||
    config.gridEmissionFactorKgPerKwh > 2.5
  ) {
    errors.gridEmissionFactorKgPerKwh = 'Grid emission factor must be between 0 and 2.5 kg CO₂/kWh.';
  }
  if (!Number.isFinite(config.solarOffsetPct) || config.solarOffsetPct < 0 || config.solarOffsetPct > 100) {
    errors.solarOffsetPct = 'Campus solar offset percentage must be between 0% and 100%.';
  }
  if (!Number.isFinite(config.iceCarEmissionKgPerKm) || config.iceCarEmissionKgPerKm < 0 || config.iceCarEmissionKgPerKm > 2) {
    errors.iceCarEmissionKgPerKm = 'ICE car emission factor must be between 0 and 2 kg CO₂/km.';
  }
  if (!Number.isFinite(config.iceTwoWheelerEmissionKgPerKm) || config.iceTwoWheelerEmissionKgPerKm < 0 || config.iceTwoWheelerEmissionKgPerKm > 2) {
    errors.iceTwoWheelerEmissionKgPerKm = 'ICE two-wheeler emission factor must be between 0 and 2 kg CO₂/km.';
  }
  if (!Number.isFinite(config.petrolPricePerLitreInr) || config.petrolPricePerLitreInr < 0 || config.petrolPricePerLitreInr > 500) {
    errors.petrolPricePerLitreInr = 'Fuel price must be between ₹0 and ₹500/L.';
  }
  if (!Number.isFinite(config.iceCarMileageKmPerL) || config.iceCarMileageKmPerL <= 0 || config.iceCarMileageKmPerL > 100) {
    errors.iceCarMileageKmPerL = 'ICE car mileage must be between 1 and 100 km/L.';
  }
  if (!Number.isFinite(config.iceTwoWheelerMileageKmPerL) || config.iceTwoWheelerMileageKmPerL <= 0 || config.iceTwoWheelerMileageKmPerL > 150) {
    errors.iceTwoWheelerMileageKmPerL = 'ICE two-wheeler mileage must be between 1 and 150 km/L.';
  }
  if (!Number.isFinite(config.electricityTariffInr) || config.electricityTariffInr < 0 || config.electricityTariffInr > 100) {
    errors.electricityTariffInr = 'Electricity tariff must be between ₹0 and ₹100/kWh.';
  }

  for (const msg of Object.values(errors)) {
    if (msg) {
      summary.push(msg);
    }
  }

  return {
    isValid: summary.length === 0,
    errors,
    summary,
  };
}
