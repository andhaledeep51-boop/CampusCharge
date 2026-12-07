export type VehicleType = 'scooter' | 'bike' | 'car';

export type ChargerType = 'slow_ac' | 'fast_ac' | 'dc_fast';

export type CampusPresetId = 'small' | 'medium' | 'large' | 'custom';

export type RequestStatus =
  | 'pending'
  | 'scheduled'
  | 'unfulfillable'
  | 'completed'
  | 'cancelled';

export type UrgencyLevel = 'critical' | 'high' | 'moderate' | 'low';

export type ColorSchemePreference = 'system' | 'light' | 'dark';

export type AppPage =
  | 'landing'
  | 'student'
  | 'admin'
  | 'planner'
  | 'allocation'
  | 'sustainability';

export interface VehicleSpec {
  type: VehicleType;
  label: string;
  shortLabel: string;
  defaultBatteryKwh: number;
  minBatteryKwh: number;
  maxBatteryKwh: number;
  defaultEfficiencyKmPerKwh: number;
  defaultMaxRangeKm: number;
  supportedChargers: ChargerType[];
  maxVehicleChargeKw: number;
  minChargeKw: number;
  maxChargeKwLimit: number;
  description: string;
}

export interface VehicleModelPreset {
  id: string;
  name: string;
  vehicleType: VehicleType;
  batteryCapacityKwh: number;
  maxVehicleChargeKw: number;
  typicalRangeKm: number;
  preferredChargerType: ChargerType;
  note: string;
}

export interface ChargerSpec {
  type: ChargerType;
  label: string;
  powerKw: number;
  efficiency: number;
  typicalUse: string;
}

export interface ChargerUnit {
  id: string;
  name: string;
  location: string;
  type: ChargerType;
  powerKw: number;
  supportedVehicles: VehicleType[];
  isActive: boolean;
}

export interface ChargingRequestInput {
  vehicleLabel: string;
  vehicleType: VehicleType;
  batteryCapacityKwh: number;
  maxVehicleChargeKw?: number; // Vehicle onboard/portable AC limit in kW
  currentBatteryPct: number;
  estimatedRemainingRangeKm: number;
  returnJourneyDistanceKm: number;
  arrivalTime: string; // HH:MM (24h)
  departureTime: string; // HH:MM (24h)
  preferredChargerType: ChargerType;
}

export interface EnergyCalculationResult {
  energyRequiredKwh: number; // Grid energy needed including charger loss
  batteryEnergyNeededKwh: number; // Net kWh into battery
  targetBatteryPct: number;
  estimatedDurationMin: number;
  effectivePowerKw: number; // min(charger.powerKw, vehicleLimitKw)
  vehicleLimitKw: number;
  chargerRatedKw: number;
  efficiencyUsed: number;
  estimatedCostInr: number;
  rangeDeficitKm: number;
  urgencyScore: number; // 0-100
  urgencyLevel: UrgencyLevel;
  urgencyExplanation: string;
}

export interface ChargingRequest extends ChargingRequestInput {
  id: string;
  requestCode: string;
  createdAt: string; // ISO timestamp
  status: RequestStatus;
  waitingMinutes: number;
  isSample?: boolean;
  calculated: EnergyCalculationResult;
  assignedChargerId?: string;
  assignedChargerName?: string;
  scheduledStartTime?: string; // HH:MM
  scheduledEndTime?: string; // HH:MM
  allocationExplanation?: string;
  unfulfillableReason?: string;
  suggestedAlternative?: string;
}

export interface PlannerConfig {
  presetId: CampusPresetId;
  // User-provided campus estimates (not verified unless surveyed)
  scooterCount: number;
  carCount: number;
  operatingDaysPerMonth: number;
  operatingStartHour: number; // 0-23
  operatingEndHour: number; // 1-24
  availableCapacityKw: number;
  electricityTariffInr: number;

  // Demand & session assumptions
  dailyScooterChargingPct: number; // e.g., 25%
  avgScooterEnergyKwh: number; // e.g., 1.5 kWh
  avgScooterDurationMin: number; // e.g., 75 min dwell/charge with vehicle AC limits
  carChargingIntervalDays: number; // e.g., once every 12 operating days per car
  avgCarEnergyKwh: number; // e.g., 20 kWh
  avgCarDurationMin: number; // e.g., 180 min at 7.4 kW AC

  // Infrastructure & cost assumptions (AC-first)
  scooterChargerPowerKw: number; // e.g., 3.3 kW
  carChargerPowerKw: number; // e.g., 7.4 kW AC
  includeOptionalCarCharger: boolean;
  includeDcFastCharger: boolean; // false by default
  chargingEfficiencyPct: number; // e.g., 90%
  safetyHeadroomPct: number; // e.g., 20% electrical margin
  peakConcurrencyFactor: number; // e.g., 1.4x morning arrival clustering

  // Separated expenditure inputs (INR)
  scooterChargerHardwareCostInr: number; // per 3.3 kW AC point
  carChargerHardwareCostInr: number; // optional per 7.4 kW AC point
  electricalWorkBaseCostInr: number; // panel, earthing, RCCB, main cabling
  electricalWorkPerPointInr: number; // spur cabling & MCB per point
  annualMaintenancePerPointInr: number; // annual inspection, testing & upkeep
  annualAdoptionGrowthPct: number; // e.g., 25%
}

export interface ScenarioProjection {
  label: 'Low Demand' | 'Medium Demand' | 'High Demand';
  demandMultiplier: number;
  dailyScooterSessions: number;
  dailyCarSessions: number;
  recommendedScooterPoints: number;
  recommendedCarPoints: number;
  dailyGridEnergyKwh: number;
  monthlyGridEnergyKwh: number;
  monthlyCostInr: number;
  peakLoadKw: number;
  capacityStatus: 'healthy' | 'tight' | 'overload';
}

export interface YearlyAdoptionPoint {
  year: string;
  yearOffset: number;
  scooterCount: number;
  carCount: number;
  dailySessions: number;
  recommendedScooterPoints: number;
  recommendedCarPoints: number;
  dailyGridEnergyKwh: number;
  peakLoadKw: number;
}

export interface ExpansionPhase {
  phase: string;
  title: string;
  trigger: string;
  scooterPointsTotal: number;
  carPointsTotal: number;
  dcFastPointsTotal: number;
  estimatedCapexInr: number;
  rationale: string;
}

export interface PlannerResult {
  operatingHours: number;
  dailyScooterSessions: number;
  dailyCarSessions: number;
  expectedDailySessions: number;
  dailyNetBatteryEnergyKwh: number;
  dailyScooterGridEnergyKwh: number;
  dailyCarGridEnergyKwh: number;
  expectedDailyDemandKwh: number; // Grid kWh including charging efficiency
  expectedMonthlyDemandKwh: number;

  // Dynamic & pilot recommendations
  recommendedMinScooterPoints: number;
  recommendedPeakScooterPoints: number;
  recommendedCarPoints: number;
  pilotRecommendedScooterPoints: number;
  pilotRecommendedCarPoints: number;
  totalRecommendedPoints: number;
  estimatedBayUtilizationPct: number;
  recommendationReasoning: string;

  // Electrical capacity & safety headroom
  safeUsableCapacityKw: number;
  estimatedPeakLoadKw: number;
  rawCapacityUtilizationPct: number;
  safeCapacityUtilizationPct: number;

  // Separated cost breakdown (INR)
  coreInstallationHardwareInr: number; // Scooter AC hardware
  electricalWorkCostInr: number; // Panel, earthing, cabling, MCBs
  coreInstallationExpenditureInr: number; // Core hardware + electrical work
  optionalInfrastructureCostInr: number; // Optional AC car wallbox + optional DC fast
  chargerHardwareCostInr: number; // Total hardware (core + optional)
  estimatedInstallationBudgetInr: number; // Total capex (core + optional + electrical)
  estimatedDailyOperatingCostInr: number;
  estimatedMonthlyOperatingCostInr: number;
  estimatedAnnualMaintenanceCostInr: number;
  estimatedMonthlyMaintenanceCostInr: number;

  warnings: Array<{
    severity: 'warning' | 'critical' | 'info';
    title: string;
    detail: string;
  }>;
  scenarios: ScenarioProjection[];
  yearlyProjections: YearlyAdoptionPoint[];
  expansionPhases: ExpansionPhase[];
  userProvidedInputs: string[];
  estimatedAssumptions: string[];
  formulas: Array<{ name: string; expression: string; description: string }>;
  disclaimer: string;
}

export interface AllocationDecision {
  requestId: string;
  requestCode: string;
  vehicleLabel: string;
  vehicleType: VehicleType;
  priorityScore: number;
  urgencyLevel: UrgencyLevel;
  waitingMinutes: number;
  outcome: 'scheduled' | 'unfulfillable' | 'completed' | 'cancelled';
  chargerId?: string;
  chargerName?: string;
  scheduledStartMin?: number;
  scheduledEndMin?: number;
  scheduledStartTime?: string;
  scheduledEndTime?: string;
  effectivePowerKw?: number;
  estimatedEnergyKwh: number;
  explanation: string;
  alternative?: string;
}

export interface HourlyLoadPoint {
  hourLabel: string;
  hour: number;
  scheduledPowerKw: number;
  availableCapacityKw: number;
  activeSessions: number;
  utilizationPct: number;
}

export interface ChargerUtilizationSummary {
  chargerId: string;
  chargerName: string;
  type: ChargerType;
  powerKw: number;
  assignedSessions: number;
  busyMinutes: number;
  utilizationPct: number;
  energyDeliveredKwh: number;
}

export interface AllocationResult {
  decisions: AllocationDecision[];
  scheduledCount: number;
  unfulfillableCount: number;
  completedCount: number;
  cancelledCount: number;
  totalScheduledEnergyKwh: number;
  averageWaitBonusApplied: number;
  hourlyLoad: HourlyLoadPoint[];
  chargerUtilization: ChargerUtilizationSummary[];
  algorithmSteps: string[];
}

export interface SustainabilityConfig {
  gridEmissionFactorKgPerKwh: number; // India CEA baseline ~0.71 kg CO2/kWh
  solarOffsetPct: number; // 0-100% campus solar contribution
  iceCarEmissionKgPerKm: number; // e.g., 0.145 kg/km
  iceTwoWheelerEmissionKgPerKm: number; // e.g., 0.042 kg/km
  petrolPricePerLitreInr: number;
  iceCarMileageKmPerL: number;
  iceTwoWheelerMileageKmPerL: number;
  electricityTariffInr: number;
}

export interface SustainabilityMetrics {
  dailyEnergyKwh: number;
  monthlyEnergyKwh: number;
  annualEnergyKwh: number;
  annualElectricScooterKm: number;
  annualElectricCarKm: number;
  annualElectricTotalKm: number;
  effectiveGridFactorKgPerKwh: number;
  annualGridEmissionsKg: number;
  annualIceBaselineEmissionsKg: number;
  annualNetCo2DifferenceKg: number; // positive = avoided emissions under assumptions
  netReductionPct: number;
  annualElectricityCostInr: number;
  annualIceFuelCostInr: number;
  annualEstimatedFuelSavingsInr: number;
  adoptionScenarios: Array<{
    scenario: string;
    evSharePct: number;
    annualEnergyMwh: number;
    annualGridEmissionsTonnes: number;
    annualNetCo2AvoidedTonnes: number;
    annualElectricityCostInr: number;
  }>;
  recommendations: string[];
  caveats: string[];
}

export interface ValidationResult<T = Record<string, string>> {
  isValid: boolean;
  errors: T;
  summary: string[];
}
