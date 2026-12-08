import {
  createSampleRequests,
  DEFAULT_CHARGER_UNITS,
  DEFAULT_PLANNER_CONFIG,
  DEFAULT_SUSTAINABILITY_CONFIG,
} from '../data/presets';
import type {
  CampusPresetId,
  ChargerType,
  ChargerUnit,
  ChargingRequest,
  ColorSchemePreference,
  PlannerConfig,
  RequestStatus,
  SustainabilityConfig,
  VehicleType,
} from '../types/campusCharge';
import { calculateEnergyAndUrgency } from './energyCalculator';
import { finiteOr, isValidTimeString, sanitizeLabel } from './timeUtils';
import {
  validateChargingRequest,
  validatePlannerConfig,
  validateSustainabilityConfig,
} from './validation';

export interface CampusChargeSnapshot {
  requests: ChargingRequest[];
  plannerConfig: PlannerConfig;
  sustainabilityConfig: SustainabilityConfig;
  chargers: ChargerUnit[];
}

export interface StorageRepository {
  loadSnapshot(): CampusChargeSnapshot;
  saveRequests(requests: ChargingRequest[]): void;
  savePlannerConfig(config: PlannerConfig): void;
  saveSustainabilityConfig(config: SustainabilityConfig): void;
  saveChargers(chargers: ChargerUnit[]): void;
  resetDemoData(): CampusChargeSnapshot;
  loadColorScheme(): ColorSchemePreference;
  saveColorScheme(pref: ColorSchemePreference): void;
}

// v2 keys reflect the recalibrated Indian college campus schema
const KEYS = {
  requests: 'campuscharge_v2_requests',
  planner: 'campuscharge_v2_planner',
  sustainability: 'campuscharge_v2_sustainability',
  chargers: 'campuscharge_v2_chargers',
  colorScheme: 'campuscharge_color_scheme',
} as const;

const MAX_STORAGE_PAYLOAD_CHARS = 262_144;
const MAX_STORED_REQUESTS = 250;
const MAX_STORED_CHARGERS = 64;

const VALID_VEHICLE_TYPES = new Set<VehicleType>(['scooter', 'bike', 'car']);
const VALID_CHARGER_TYPES = new Set<ChargerType>(['slow_ac', 'fast_ac', 'dc_fast']);
const VALID_REQUEST_STATUSES = new Set<RequestStatus>([
  'pending',
  'scheduled',
  'unfulfillable',
  'completed',
  'cancelled',
]);
const VALID_PRESET_IDS = new Set<CampusPresetId>(['small', 'medium', 'large', 'custom']);
const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Safely parses JSON from localStorage with payload size limits and prototype-pollution guards.
 */
function safeParseStorageJson(key: string): unknown {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const raw = window.localStorage.getItem(key);
    if (!raw || raw.length > MAX_STORAGE_PAYLOAD_CHARS) {
      return null;
    }
    return JSON.parse(raw, (propKey, val: unknown) =>
      FORBIDDEN_JSON_KEYS.has(propKey) ? undefined : val
    );
  } catch {
    return null;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Gracefully ignore storage quota / private mode failures
  }
}

function sanitizePlannerConfig(raw: unknown): PlannerConfig {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_PLANNER_CONFIG };
  }

  const candidate: PlannerConfig = {
    presetId: VALID_PRESET_IDS.has(raw.presetId as CampusPresetId)
      ? (raw.presetId as CampusPresetId)
      : DEFAULT_PLANNER_CONFIG.presetId,
    scooterCount: finiteOr(raw.scooterCount, DEFAULT_PLANNER_CONFIG.scooterCount),
    carCount: finiteOr(raw.carCount, DEFAULT_PLANNER_CONFIG.carCount),
    operatingDaysPerMonth: finiteOr(
      raw.operatingDaysPerMonth,
      DEFAULT_PLANNER_CONFIG.operatingDaysPerMonth
    ),
    operatingStartHour: finiteOr(
      raw.operatingStartHour,
      DEFAULT_PLANNER_CONFIG.operatingStartHour
    ),
    operatingEndHour: finiteOr(raw.operatingEndHour, DEFAULT_PLANNER_CONFIG.operatingEndHour),
    availableCapacityKw: finiteOr(
      raw.availableCapacityKw,
      DEFAULT_PLANNER_CONFIG.availableCapacityKw
    ),
    electricityTariffInr: finiteOr(
      raw.electricityTariffInr,
      DEFAULT_PLANNER_CONFIG.electricityTariffInr
    ),
    dailyScooterChargingPct: finiteOr(
      raw.dailyScooterChargingPct,
      DEFAULT_PLANNER_CONFIG.dailyScooterChargingPct
    ),
    avgScooterEnergyKwh: finiteOr(
      raw.avgScooterEnergyKwh,
      DEFAULT_PLANNER_CONFIG.avgScooterEnergyKwh
    ),
    avgScooterDurationMin: finiteOr(
      raw.avgScooterDurationMin,
      DEFAULT_PLANNER_CONFIG.avgScooterDurationMin
    ),
    carChargingIntervalDays: finiteOr(
      raw.carChargingIntervalDays,
      DEFAULT_PLANNER_CONFIG.carChargingIntervalDays
    ),
    avgCarEnergyKwh: finiteOr(raw.avgCarEnergyKwh, DEFAULT_PLANNER_CONFIG.avgCarEnergyKwh),
    avgCarDurationMin: finiteOr(raw.avgCarDurationMin, DEFAULT_PLANNER_CONFIG.avgCarDurationMin),
    scooterChargerPowerKw: finiteOr(
      raw.scooterChargerPowerKw,
      DEFAULT_PLANNER_CONFIG.scooterChargerPowerKw
    ),
    carChargerPowerKw: finiteOr(raw.carChargerPowerKw, DEFAULT_PLANNER_CONFIG.carChargerPowerKw),
    includeOptionalCarCharger:
      typeof raw.includeOptionalCarCharger === 'boolean'
        ? raw.includeOptionalCarCharger
        : DEFAULT_PLANNER_CONFIG.includeOptionalCarCharger,
    includeDcFastCharger:
      typeof raw.includeDcFastCharger === 'boolean'
        ? raw.includeDcFastCharger
        : DEFAULT_PLANNER_CONFIG.includeDcFastCharger,
    chargingEfficiencyPct: finiteOr(
      raw.chargingEfficiencyPct,
      DEFAULT_PLANNER_CONFIG.chargingEfficiencyPct
    ),
    safetyHeadroomPct: finiteOr(raw.safetyHeadroomPct, DEFAULT_PLANNER_CONFIG.safetyHeadroomPct),
    peakConcurrencyFactor: finiteOr(
      raw.peakConcurrencyFactor,
      DEFAULT_PLANNER_CONFIG.peakConcurrencyFactor
    ),
    scooterChargerHardwareCostInr: finiteOr(
      raw.scooterChargerHardwareCostInr,
      DEFAULT_PLANNER_CONFIG.scooterChargerHardwareCostInr
    ),
    carChargerHardwareCostInr: finiteOr(
      raw.carChargerHardwareCostInr,
      DEFAULT_PLANNER_CONFIG.carChargerHardwareCostInr
    ),
    electricalWorkBaseCostInr: finiteOr(
      raw.electricalWorkBaseCostInr,
      DEFAULT_PLANNER_CONFIG.electricalWorkBaseCostInr
    ),
    electricalWorkPerPointInr: finiteOr(
      raw.electricalWorkPerPointInr,
      DEFAULT_PLANNER_CONFIG.electricalWorkPerPointInr
    ),
    annualMaintenancePerPointInr: finiteOr(
      raw.annualMaintenancePerPointInr,
      DEFAULT_PLANNER_CONFIG.annualMaintenancePerPointInr
    ),
    annualAdoptionGrowthPct: finiteOr(
      raw.annualAdoptionGrowthPct,
      DEFAULT_PLANNER_CONFIG.annualAdoptionGrowthPct
    ),
  };

  return validatePlannerConfig(candidate).isValid ? candidate : { ...DEFAULT_PLANNER_CONFIG };
}

function sanitizeSustainabilityConfig(raw: unknown): SustainabilityConfig {
  if (!isPlainRecord(raw)) {
    return { ...DEFAULT_SUSTAINABILITY_CONFIG };
  }

  const candidate: SustainabilityConfig = {
    gridEmissionFactorKgPerKwh: finiteOr(
      raw.gridEmissionFactorKgPerKwh,
      DEFAULT_SUSTAINABILITY_CONFIG.gridEmissionFactorKgPerKwh
    ),
    solarOffsetPct: finiteOr(raw.solarOffsetPct, DEFAULT_SUSTAINABILITY_CONFIG.solarOffsetPct),
    iceCarEmissionKgPerKm: finiteOr(
      raw.iceCarEmissionKgPerKm,
      DEFAULT_SUSTAINABILITY_CONFIG.iceCarEmissionKgPerKm
    ),
    iceTwoWheelerEmissionKgPerKm: finiteOr(
      raw.iceTwoWheelerEmissionKgPerKm,
      DEFAULT_SUSTAINABILITY_CONFIG.iceTwoWheelerEmissionKgPerKm
    ),
    petrolPricePerLitreInr: finiteOr(
      raw.petrolPricePerLitreInr,
      DEFAULT_SUSTAINABILITY_CONFIG.petrolPricePerLitreInr
    ),
    iceCarMileageKmPerL: finiteOr(
      raw.iceCarMileageKmPerL,
      DEFAULT_SUSTAINABILITY_CONFIG.iceCarMileageKmPerL
    ),
    iceTwoWheelerMileageKmPerL: finiteOr(
      raw.iceTwoWheelerMileageKmPerL,
      DEFAULT_SUSTAINABILITY_CONFIG.iceTwoWheelerMileageKmPerL
    ),
    electricityTariffInr: finiteOr(
      raw.electricityTariffInr,
      DEFAULT_SUSTAINABILITY_CONFIG.electricityTariffInr
    ),
  };

  return validateSustainabilityConfig(candidate).isValid
    ? candidate
    : { ...DEFAULT_SUSTAINABILITY_CONFIG };
}

function sanitizeChargerList(raw: unknown): ChargerUnit[] | null {
  if (!Array.isArray(raw) || raw.length === 0) {
    return null;
  }

  const clean: ChargerUnit[] = [];
  const seenIds = new Set<string>();
  for (const item of raw.slice(0, MAX_STORED_CHARGERS)) {
    if (!isPlainRecord(item)) continue;
    const id = sanitizeLabel(item.id, 40);
    if (!id || seenIds.has(id)) continue;
    const name = sanitizeLabel(item.name, 60);
    const location = sanitizeLabel(item.location, 60);
    const type = item.type as ChargerType;
    const powerKw = finiteOr(item.powerKw, NaN);
    const isActive = item.isActive;
    const supportedVehicles = Array.isArray(item.supportedVehicles)
      ? item.supportedVehicles.filter((v): v is VehicleType =>
          VALID_VEHICLE_TYPES.has(v as VehicleType)
        )
      : [];

    if (
      !id ||
      !name ||
      !location ||
      !VALID_CHARGER_TYPES.has(type) ||
      !Number.isFinite(powerKw) ||
      powerKw <= 0 ||
      powerKw > 150 ||
      typeof isActive !== 'boolean' ||
      supportedVehicles.length === 0
    ) {
      continue;
    }

    seenIds.add(id);
    clean.push({
      id,
      name,
      location,
      type,
      powerKw,
      supportedVehicles,
      isActive,
    });
  }

  return clean.length > 0 ? clean : null;
}

function sanitizeRequestList(raw: unknown, plannerConfig: PlannerConfig): ChargingRequest[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }

  const clean: ChargingRequest[] = [];
  const seenIds = new Set<string>();
  for (const item of raw.slice(0, MAX_STORED_REQUESTS)) {
    if (!isPlainRecord(item)) continue;

    const id = sanitizeLabel(item.id, 64);
    if (!id || seenIds.has(id)) continue;
    const requestCode = sanitizeLabel(item.requestCode, 20);
    const vehicleLabel = sanitizeLabel(item.vehicleLabel, 40);
    const vehicleType = item.vehicleType as VehicleType;
    const preferredChargerType = item.preferredChargerType as ChargerType;
    const status = item.status as RequestStatus;

    if (
      !id ||
      !requestCode ||
      !vehicleLabel ||
      !VALID_VEHICLE_TYPES.has(vehicleType) ||
      !VALID_CHARGER_TYPES.has(preferredChargerType) ||
      !VALID_REQUEST_STATUSES.has(status) ||
      typeof item.arrivalTime !== 'string' ||
      typeof item.departureTime !== 'string'
    ) {
      continue;
    }

    const baseInput = {
      vehicleLabel,
      vehicleType,
      batteryCapacityKwh: finiteOr(item.batteryCapacityKwh, NaN),
      maxVehicleChargeKw:
        item.maxVehicleChargeKw === undefined ? undefined : finiteOr(item.maxVehicleChargeKw, NaN),
      currentBatteryPct: finiteOr(item.currentBatteryPct, NaN),
      estimatedRemainingRangeKm: finiteOr(item.estimatedRemainingRangeKm, NaN),
      returnJourneyDistanceKm: finiteOr(item.returnJourneyDistanceKm, NaN),
      arrivalTime: item.arrivalTime,
      departureTime: item.departureTime,
      preferredChargerType,
    };

    if (!validateChargingRequest(baseInput).isValid) {
      continue;
    }

    const createdAt =
      typeof item.createdAt === 'string' && !Number.isNaN(Date.parse(item.createdAt))
        ? item.createdAt
        : new Date().toISOString();

    seenIds.add(id);
    clean.push({
      ...baseInput,
      id,
      requestCode,
      createdAt,
      status,
      waitingMinutes: Math.max(0, Math.round(finiteOr(item.waitingMinutes, 0))),
      isSample: typeof item.isSample === 'boolean' ? item.isSample : undefined,
      calculated: calculateEnergyAndUrgency(
        baseInput,
        plannerConfig.electricityTariffInr,
        plannerConfig.chargingEfficiencyPct
      ),
      assignedChargerId:
        typeof item.assignedChargerId === 'string'
          ? sanitizeLabel(item.assignedChargerId, 40)
          : undefined,
      assignedChargerName:
        typeof item.assignedChargerName === 'string'
          ? sanitizeLabel(item.assignedChargerName, 60)
          : undefined,
      scheduledStartTime:
        typeof item.scheduledStartTime === 'string' && isValidTimeString(item.scheduledStartTime)
          ? item.scheduledStartTime
          : undefined,
      scheduledEndTime:
        typeof item.scheduledEndTime === 'string' && isValidTimeString(item.scheduledEndTime)
          ? item.scheduledEndTime
          : undefined,
    });
  }

  // If the user intentionally cleared an empty array (`raw.length === 0`), preserve `[]`;
  // if `raw` had corrupted entries and zero valid items remained, fall back to defaults.
  if (raw.length > 0 && clean.length === 0) {
    return null;
  }

  return clean;
}

export class LocalStorageRepository implements StorageRepository {
  loadSnapshot(): CampusChargeSnapshot {
    const rawPlanner = safeParseStorageJson(KEYS.planner);
    const plannerConfig = sanitizePlannerConfig(rawPlanner);

    const rawSustainability = safeParseStorageJson(KEYS.sustainability);
    const sustainabilityConfig = sanitizeSustainabilityConfig(rawSustainability);

    const parsedChargers = sanitizeChargerList(safeParseStorageJson(KEYS.chargers));
    const chargers = parsedChargers ?? DEFAULT_CHARGER_UNITS.map((c) => ({ ...c }));

    const parsedRequests = sanitizeRequestList(safeParseStorageJson(KEYS.requests), plannerConfig);
    const requests =
      parsedRequests ?? createSampleRequests(plannerConfig.electricityTariffInr);

    if (parsedChargers === null) {
      safeWriteJson(KEYS.chargers, chargers);
    }
    if (parsedRequests === null) {
      safeWriteJson(KEYS.requests, requests);
    }

    return {
      requests,
      plannerConfig,
      sustainabilityConfig,
      chargers,
    };
  }

  saveRequests(requests: ChargingRequest[]): void {
    safeWriteJson(KEYS.requests, requests);
  }

  savePlannerConfig(config: PlannerConfig): void {
    safeWriteJson(KEYS.planner, sanitizePlannerConfig(config));
  }

  saveSustainabilityConfig(config: SustainabilityConfig): void {
    safeWriteJson(KEYS.sustainability, sanitizeSustainabilityConfig(config));
  }

  saveChargers(chargers: ChargerUnit[]): void {
    safeWriteJson(KEYS.chargers, chargers);
  }

  resetDemoData(): CampusChargeSnapshot {
    const plannerConfig = { ...DEFAULT_PLANNER_CONFIG };
    const sustainabilityConfig = { ...DEFAULT_SUSTAINABILITY_CONFIG };
    const chargers = DEFAULT_CHARGER_UNITS.map((c) => ({ ...c }));
    const requests = createSampleRequests(plannerConfig.electricityTariffInr);

    safeWriteJson(KEYS.planner, plannerConfig);
    safeWriteJson(KEYS.sustainability, sustainabilityConfig);
    safeWriteJson(KEYS.chargers, chargers);
    safeWriteJson(KEYS.requests, requests);

    return {
      requests,
      plannerConfig,
      sustainabilityConfig,
      chargers,
    };
  }

  loadColorScheme(): ColorSchemePreference {
    try {
      const val = window.localStorage.getItem(KEYS.colorScheme);
      if (val === 'light' || val === 'dark') return val;
      return 'system';
    } catch {
      return 'system';
    }
  }

  saveColorScheme(pref: ColorSchemePreference): void {
    try {
      if (pref === 'system') {
        window.localStorage.removeItem(KEYS.colorScheme);
      } else {
        window.localStorage.setItem(KEYS.colorScheme, pref);
      }
    } catch {
      // Ignore storage failures
    }
  }
}

export const storageRepository: StorageRepository = new LocalStorageRepository();
