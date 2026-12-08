import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { allocateChargingSlots, applyAllocationToRequests } from '../services/allocationEngine';
import { calculateEnergyAndUrgency } from '../services/energyCalculator';
import { calculateInfrastructurePlan } from '../services/infrastructurePlanner';
import { storageRepository } from '../services/storageService';
import { calculateSustainabilityMetrics } from '../services/sustainabilityCalculator';
import { finiteOr, sanitizeLabel } from '../services/timeUtils';
import {
  validateChargingRequest,
  validatePlannerConfig,
  validateSustainabilityConfig,
} from '../services/validation';
import type {
  AllocationResult,
  AppPage,
  ChargerUnit,
  ChargingRequest,
  ChargingRequestInput,
  ColorSchemePreference,
  PlannerConfig,
  PlannerResult,
  SustainabilityConfig,
  SustainabilityMetrics,
} from '../types/campusCharge';

interface CampusChargeContextValue {
  currentPage: AppPage;
  setCurrentPage: (page: AppPage) => void;
  requests: ChargingRequest[];
  chargers: ChargerUnit[];
  plannerConfig: PlannerConfig;
  sustainabilityConfig: SustainabilityConfig;
  plannerResult: PlannerResult;
  allocationResult: AllocationResult;
  sustainabilityMetrics: SustainabilityMetrics;
  colorScheme: ColorSchemePreference;
  resolvedTheme: 'light' | 'dark';
  setColorScheme: (pref: ColorSchemePreference) => void;
  submitChargingRequest: (input: ChargingRequestInput) => ChargingRequest;
  cancelRequest: (requestId: string) => void;
  markRequestCompleted: (requestId: string) => void;
  simulateQueueWait: (addedMinutes: number) => void;
  toggleChargerActive: (chargerId: string) => void;
  updatePlannerConfig: (next: PlannerConfig) => void;
  updateSustainabilityConfig: (next: SustainabilityConfig) => void;
  resetDemoData: () => void;
}

const CampusChargeContext = createContext<CampusChargeContextValue | null>(null);

function resolveScheme(pref: ColorSchemePreference): 'light' | 'dark' {
  if (pref === 'light' || pref === 'dark') {
    return pref;
  }
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

function applyColorSchemeToDom(pref: ColorSchemePreference, resolved: 'light' | 'dark'): void {
  if (typeof document === 'undefined') return;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', pref === 'system' ? 'light dark' : pref);
  }
  document.documentElement.setAttribute('data-resolved-theme', resolved);
}

function generateRequestCode(existing: ChargingRequest[]): string {
  const maxNum = existing.reduce((max, req) => {
    const match = /^CC-(\d+)$/.exec(req.requestCode);
    const num = match ? Math.min(999_999, Number(match[1])) : 1000;
    return Math.max(max, num);
  }, 1047);
  return `CC-${maxNum + 1}`;
}

export function CampusChargeProvider({ children }: { children: React.ReactNode }) {
  const initialSnapshot = useMemo(() => storageRepository.loadSnapshot(), []);

  const [currentPage, setCurrentPage] = useState<AppPage>('landing');
  const [rawRequests, setRawRequests] = useState<ChargingRequest[]>(initialSnapshot.requests);
  const [chargers, setChargers] = useState<ChargerUnit[]>(initialSnapshot.chargers);
  const [plannerConfig, setPlannerConfig] = useState<PlannerConfig>(initialSnapshot.plannerConfig);
  const [sustainabilityConfig, setSustainabilityConfig] = useState<SustainabilityConfig>(
    initialSnapshot.sustainabilityConfig
  );
  const [colorScheme, setColorSchemeState] = useState<ColorSchemePreference>(() =>
    storageRepository.loadColorScheme()
  );
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>(() =>
    resolveScheme(storageRepository.loadColorScheme())
  );

  // Sync color-scheme preference, OS media changes, and cross-tab storage events
  useEffect(() => {
    const nextResolved = resolveScheme(colorScheme);
    setResolvedTheme(nextResolved);
    applyColorSchemeToDom(colorScheme, nextResolved);

    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = () => {
      if (colorScheme === 'system') {
        const updated = mediaQuery.matches ? 'dark' : 'light';
        setResolvedTheme(updated);
        applyColorSchemeToDom('system', updated);
      }
    };
    mediaQuery.addEventListener('change', handleMediaChange);
    return () => mediaQuery.removeEventListener('change', handleMediaChange);
  }, [colorScheme]);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'campuscharge_color_scheme') {
        const nextPref =
          e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'system';
        setColorSchemeState(nextPref);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setColorScheme = useCallback((pref: ColorSchemePreference) => {
    setColorSchemeState(pref);
    storageRepository.saveColorScheme(pref);
  }, []);

  // Dynamically recompute request energy/costs if tariff or efficiency changes
  const tariffAdjustedRequests = useMemo(
    () =>
      rawRequests.map((req) => ({
        ...req,
        calculated: calculateEnergyAndUrgency(
          req,
          plannerConfig.electricityTariffInr,
          plannerConfig.chargingEfficiencyPct
        ),
      })),
    [rawRequests, plannerConfig.electricityTariffInr, plannerConfig.chargingEfficiencyPct]
  );

  const allocationResult = useMemo(
    () =>
      allocateChargingSlots({
        requests: tariffAdjustedRequests,
        chargers,
        availableCapacityKw: plannerConfig.availableCapacityKw,
        operatingStartHour: plannerConfig.operatingStartHour,
        operatingEndHour: plannerConfig.operatingEndHour,
      }),
    [
      tariffAdjustedRequests,
      chargers,
      plannerConfig.availableCapacityKw,
      plannerConfig.operatingStartHour,
      plannerConfig.operatingEndHour,
    ]
  );

  const requests = useMemo(
    () => applyAllocationToRequests(tariffAdjustedRequests, allocationResult),
    [tariffAdjustedRequests, allocationResult]
  );

  const plannerResult = useMemo(
    () => calculateInfrastructurePlan(plannerConfig),
    [plannerConfig]
  );

  const sustainabilityMetrics = useMemo(
    () => calculateSustainabilityMetrics(plannerConfig, sustainabilityConfig, requests),
    [plannerConfig, sustainabilityConfig, requests]
  );

  // Skip redundant initial write if storage already holds valid baseline state
  const isFirstRequestsRender = useRef(true);
  useEffect(() => {
    if (isFirstRequestsRender.current) {
      isFirstRequestsRender.current = false;
      return;
    }
    storageRepository.saveRequests(requests);
  }, [requests]);

  const submitChargingRequest = useCallback(
    (input: ChargingRequestInput): ChargingRequest => {
      const sanitizedInput: ChargingRequestInput = {
        ...input,
        vehicleLabel: sanitizeLabel(input.vehicleLabel, 40) || 'Campus EV',
      };
      const validation = validateChargingRequest(sanitizedInput);
      if (!validation.isValid) {
        throw new Error(validation.summary[0] ?? 'Invalid charging request input.');
      }

      const id =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `req-${Date.now()}`;
      const newReq: ChargingRequest = {
        ...sanitizedInput,
        id,
        requestCode: generateRequestCode(rawRequests),
        createdAt: new Date().toISOString(),
        status: 'pending',
        waitingMinutes: 0,
        isSample: false,
        calculated: calculateEnergyAndUrgency(
          sanitizedInput,
          plannerConfig.electricityTariffInr,
          plannerConfig.chargingEfficiencyPct
        ),
      };

      const updatedRaw = [newReq, ...rawRequests];
      setRawRequests(updatedRaw);

      // Compute immediate allocation preview to return enriched request
      const nextAlloc = allocateChargingSlots({
        requests: updatedRaw,
        chargers,
        availableCapacityKw: plannerConfig.availableCapacityKw,
        operatingStartHour: plannerConfig.operatingStartHour,
        operatingEndHour: plannerConfig.operatingEndHour,
      });
      const enriched = applyAllocationToRequests(updatedRaw, nextAlloc);
      return enriched.find((r) => r.id === id) ?? newReq;
    },
    [rawRequests, chargers, plannerConfig]
  );

  const cancelRequest = useCallback((requestId: string) => {
    setRawRequests((prev) =>
      prev.map((req) =>
        req.id === requestId && req.status !== 'completed'
          ? { ...req, status: 'cancelled' }
          : req
      )
    );
  }, []);

  const markRequestCompleted = useCallback((requestId: string) => {
    setRawRequests((prev) =>
      prev.map((req) =>
        req.id === requestId && req.status !== 'cancelled'
          ? { ...req, status: 'completed' }
          : req
      )
    );
  }, []);

  const simulateQueueWait = useCallback((addedMinutes: number) => {
    const safeAddedMin = Math.max(0, Math.round(finiteOr(addedMinutes, 0)));
    if (safeAddedMin === 0) return;
    setRawRequests((prev) =>
      prev.map((req) =>
        req.status !== 'completed' && req.status !== 'cancelled'
          ? { ...req, waitingMinutes: Math.max(0, req.waitingMinutes + safeAddedMin) }
          : req
      )
    );
  }, []);

  const toggleChargerActive = useCallback((chargerId: string) => {
    setChargers((prev) => {
      const next = prev.map((c) =>
        c.id === chargerId ? { ...c, isActive: !c.isActive } : c
      );
      storageRepository.saveChargers(next);
      return next;
    });
  }, []);

  const updatePlannerConfig = useCallback((next: PlannerConfig) => {
    if (!validatePlannerConfig(next).isValid) return;
    setPlannerConfig(next);
    storageRepository.savePlannerConfig(next);
    setSustainabilityConfig((prev) => {
      if (prev.electricityTariffInr === next.electricityTariffInr) return prev;
      const synced = { ...prev, electricityTariffInr: next.electricityTariffInr };
      storageRepository.saveSustainabilityConfig(synced);
      return synced;
    });
  }, []);

  const updateSustainabilityConfig = useCallback((next: SustainabilityConfig) => {
    if (!validateSustainabilityConfig(next).isValid) return;
    setSustainabilityConfig(next);
    storageRepository.saveSustainabilityConfig(next);
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh = storageRepository.resetDemoData();
    setRawRequests(fresh.requests);
    setChargers(fresh.chargers);
    setPlannerConfig(fresh.plannerConfig);
    setSustainabilityConfig(fresh.sustainabilityConfig);
  }, []);

  const value = useMemo<CampusChargeContextValue>(
    () => ({
      currentPage,
      setCurrentPage,
      requests,
      chargers,
      plannerConfig,
      sustainabilityConfig,
      plannerResult,
      allocationResult,
      sustainabilityMetrics,
      colorScheme,
      resolvedTheme,
      setColorScheme,
      submitChargingRequest,
      cancelRequest,
      markRequestCompleted,
      simulateQueueWait,
      toggleChargerActive,
      updatePlannerConfig,
      updateSustainabilityConfig,
      resetDemoData,
    }),
    [
      currentPage,
      requests,
      chargers,
      plannerConfig,
      sustainabilityConfig,
      plannerResult,
      allocationResult,
      sustainabilityMetrics,
      colorScheme,
      resolvedTheme,
      setColorScheme,
      submitChargingRequest,
      cancelRequest,
      markRequestCompleted,
      simulateQueueWait,
      toggleChargerActive,
      updatePlannerConfig,
      updateSustainabilityConfig,
      resetDemoData,
    ]
  );

  return (
    <CampusChargeContext.Provider value={value}>
      {children}
    </CampusChargeContext.Provider>
  );
}

export function useCampusCharge(): CampusChargeContextValue {
  const ctx = useContext(CampusChargeContext);
  if (!ctx) {
    throw new Error('useCampusCharge must be used within a CampusChargeProvider');
  }
  return ctx;
}
