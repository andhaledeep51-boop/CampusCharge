import {
  createSampleRequests,
  DEFAULT_CHARGER_UNITS,
  DEFAULT_PLANNER_CONFIG,
  DEFAULT_SUSTAINABILITY_CONFIG,
} from '../data/presets';
import type {
  ChargerUnit,
  ChargingRequest,
  ColorSchemePreference,
  PlannerConfig,
  SustainabilityConfig,
} from '../types/campusCharge';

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

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return fallback;
    }
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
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

export class LocalStorageRepository implements StorageRepository {
  loadSnapshot(): CampusChargeSnapshot {
    const plannerConfig: PlannerConfig = {
      ...DEFAULT_PLANNER_CONFIG,
      ...safeReadJson<Partial<PlannerConfig>>(KEYS.planner, {}),
    };
    const sustainabilityConfig: SustainabilityConfig = {
      ...DEFAULT_SUSTAINABILITY_CONFIG,
      ...safeReadJson<Partial<SustainabilityConfig>>(KEYS.sustainability, {}),
    };
    const storedChargers = safeReadJson<ChargerUnit[] | null>(KEYS.chargers, null);
    const chargers =
      Array.isArray(storedChargers) && storedChargers.length > 0
        ? storedChargers
        : DEFAULT_CHARGER_UNITS.map((c) => ({ ...c }));

    const storedRequests = safeReadJson<ChargingRequest[] | null>(KEYS.requests, null);
    const requests = Array.isArray(storedRequests)
      ? storedRequests
      : createSampleRequests(plannerConfig.electricityTariffInr);

    if (storedRequests === null) {
      safeWriteJson(KEYS.requests, requests);
    }
    if (storedChargers === null) {
      safeWriteJson(KEYS.chargers, chargers);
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
    safeWriteJson(KEYS.planner, config);
  }

  saveSustainabilityConfig(config: SustainabilityConfig): void {
    safeWriteJson(KEYS.sustainability, config);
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
