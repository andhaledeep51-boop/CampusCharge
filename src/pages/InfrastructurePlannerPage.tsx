import { useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  RotateCcw,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AnimatedProgressBar,
  RECHARTS_GRID_STROKE,
  RECHARTS_TOOLTIP_PROPS,
  useCountUp,
} from '../components/Visuals';
import { useCampusCharge } from '../context/CampusChargeContext';
import { CAMPUS_PRESETS, DEFAULT_PLANNER_CONFIG } from '../data/presets';
import { calculateInfrastructurePlan } from '../services/infrastructurePlanner';
import { formatInr, parseNumberInput } from '../services/timeUtils';
import { validatePlannerConfig } from '../services/validation';
import type { CampusPresetId, PlannerConfig } from '../types/campusCharge';

const PRESET_META: Array<{
  id: Exclude<CampusPresetId, 'custom'>;
  title: string;
  subtitle: string;
}> = [
  {
    id: 'small',
    title: 'Small Campus (Pilot)',
    subtitle: '25 scooters · 3 cars · 25 kW',
  },
  {
    id: 'medium',
    title: 'Medium Campus',
    subtitle: '100 scooters · 15 cars · 60 kW',
  },
  {
    id: 'large',
    title: 'Large Campus',
    subtitle: '240 scooters · 35 cars · 150 kW',
  },
];

export function InfrastructurePlannerPage() {
  const { plannerConfig, updatePlannerConfig } = useCampusCharge();
  const [draft, setDraft] = useState<PlannerConfig>(plannerConfig);

  const [showAdvancedInputs, setShowAdvancedInputs] = useState(false);
  const [showExpansionPlan, setShowExpansionPlan] = useState(true);
  const [showScenarios, setShowScenarios] = useState(false);
  const [showAuditAndFormulas, setShowAuditAndFormulas] = useState(false);

  const scenarioTableId = useId();
  const advancedPanelId = useId();
  const expansionPanelId = useId();
  const scenariosPanelId = useId();
  const auditPanelId = useId();

  const validation = useMemo(() => validatePlannerConfig(draft), [draft]);
  const livePlan = useMemo(
    () =>
      validation.isValid
        ? calculateInfrastructurePlan(draft)
        : calculateInfrastructurePlan(plannerConfig),
    [draft, plannerConfig, validation.isValid]
  );

  const dailyKwhAnim = useCountUp(livePlan.expectedDailyDemandKwh, 2);
  const monthlyElecAnim = useCountUp(livePlan.estimatedMonthlyOperatingCostInr, 0);

  const applyUpdate = (next: PlannerConfig, markCustom = true) => {
    const updated: PlannerConfig = markCustom ? { ...next, presetId: 'custom' } : next;
    setDraft(updated);
    if (validatePlannerConfig(updated).isValid) {
      updatePlannerConfig(updated);
    }
  };

  const selectPreset = (presetId: Exclude<CampusPresetId, 'custom'>) => {
    applyUpdate({ ...CAMPUS_PRESETS[presetId] }, false);
  };

  const handleResetPlannerDefaults = () => {
    setDraft(DEFAULT_PLANNER_CONFIG);
    updatePlannerConfig(DEFAULT_PLANNER_CONFIG);
  };

  const safeHeadroomPct =
    livePlan.safeUsableCapacityKw > 0
      ? Math.min(100, (livePlan.estimatedPeakLoadKw / livePlan.safeUsableCapacityKw) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Smart Infrastructure Planner
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Size AC-first campus charging bays, separate installation from operating and maintenance expenses, and model future expansion.
          </p>
        </div>

        <button
          type="button"
          onClick={handleResetPlannerDefaults}
          className="inline-flex min-h-10 items-center gap-1.5 self-start rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Restore Small Campus Default</span>
        </button>
      </div>

      {/* Campus Scale Presets */}
      <section
        aria-label="Campus Size Presets"
        className="glass-card animate-stagger stagger-1 rounded-2xl p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Campus Size Presets</h2>
          <span className="text-xs text-[var(--text-secondary)]">
            Profile:{' '}
            <strong className="text-[var(--text-primary)]">
              {draft.presetId === 'custom'
                ? 'Custom'
                : PRESET_META.find((p) => p.id === draft.presetId)?.title}
            </strong>
          </span>
        </div>

        <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
          {PRESET_META.map((preset) => {
            const active = draft.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => selectPreset(preset.id)}
                className={`min-h-11 rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-xs'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                <div className="text-sm font-semibold">{preset.title}</div>
                <div className="text-xs text-[var(--text-secondary)]">{preset.subtitle}</div>
              </button>
            );
          })}
        </div>
      </section>

      {!validation.isValid && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100"
        >
          <div className="font-semibold">
            Invalid planner parameter(s) — showing last valid calculation:
          </div>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-xs">
            {validation.summary.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Electrical Capacity & Planning Alerts */}
      {livePlan.warnings.length > 0 && (
        <section aria-label="Capacity and Infrastructure Alerts" className="space-y-2.5">
          {livePlan.warnings.map((w) => (
            <div
              key={w.title}
              role={w.severity === 'critical' ? 'alert' : 'status'}
              className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${
                w.severity === 'critical'
                  ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100'
                  : w.severity === 'warning'
                    ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100'
                    : 'glass-card text-[var(--text-primary)]'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold">{w.title}</h2>
                <p className="mt-0.5 text-xs leading-relaxed opacity-90">{w.detail}</p>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Essential Inputs & Core Outputs */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="lg:col-span-5 glass-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold">Essential Campus Inputs</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Fleet counts are treated as user-provided estimates unless verified by an institutional survey.
            </p>
          </div>

          <form onSubmit={(e) => e.preventDefault()} className="space-y-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-xs font-semibold">User-Provided Fleet Estimates</span>
                <span className="text-[11px] text-[var(--text-secondary)]">Unverified baseline</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="pl-scooters" className="block text-xs font-medium">
                    Electric Scooters (2W)
                  </label>
                  <input
                    id="pl-scooters"
                    type="number"
                    min={0}
                    max={20000}
                    value={Number.isNaN(draft.scooterCount) ? '' : draft.scooterCount}
                    onChange={(e) =>
                      applyUpdate({ ...draft, scooterCount: parseNumberInput(e.target.value) })
                    }
                    className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="pl-cars" className="block text-xs font-medium">
                    Electric Cars (4W)
                  </label>
                  <input
                    id="pl-cars"
                    type="number"
                    min={0}
                    max={5000}
                    value={Number.isNaN(draft.carCount) ? '' : draft.carCount}
                    onChange={(e) =>
                      applyUpdate({ ...draft, carCount: parseNumberInput(e.target.value) })
                    }
                    className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="pl-scooter-pct" className="block text-xs font-medium">
                  Scooters Charging Daily (%)
                </label>
                <input
                  id="pl-scooter-pct"
                  type="number"
                  min={0}
                  max={100}
                  value={
                    Number.isNaN(draft.dailyScooterChargingPct)
                      ? ''
                      : draft.dailyScooterChargingPct
                  }
                  onChange={(e) =>
                    applyUpdate({
                      ...draft,
                      dailyScooterChargingPct: parseNumberInput(e.target.value),
                    })
                  }
                  className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="pl-car-interval" className="block text-xs font-medium">
                  Car Charge Every N Days
                </label>
                <input
                  id="pl-car-interval"
                  type="number"
                  min={1}
                  max={60}
                  value={
                    Number.isNaN(draft.carChargingIntervalDays)
                      ? ''
                      : draft.carChargingIntervalDays
                  }
                  onChange={(e) =>
                    applyUpdate({
                      ...draft,
                      carChargingIntervalDays: parseNumberInput(e.target.value),
                    })
                  }
                  className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="pl-cap-kw" className="block text-xs font-medium">
                  Available Capacity (kW)
                </label>
                <input
                  id="pl-cap-kw"
                  type="number"
                  min={1}
                  max={10000}
                  value={Number.isNaN(draft.availableCapacityKw) ? '' : draft.availableCapacityKw}
                  onChange={(e) =>
                    applyUpdate({
                      ...draft,
                      availableCapacityKw: parseNumberInput(e.target.value),
                    })
                  }
                  className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="pl-tariff" className="block text-xs font-medium">
                  Electricity Tariff (₹/kWh)
                </label>
                <input
                  id="pl-tariff"
                  type="number"
                  step="0.25"
                  min={0}
                  max={100}
                  value={
                    Number.isNaN(draft.electricityTariffInr) ? '' : draft.electricityTariffInr
                  }
                  onChange={(e) =>
                    applyUpdate({
                      ...draft,
                      electricityTariffInr: parseNumberInput(e.target.value),
                    })
                  }
                  className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            <fieldset className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3.5">
              <legend className="px-1 text-xs font-medium">Optional Infrastructure</legend>
              <label className="flex cursor-pointer items-start gap-2.5 text-xs">
                <input
                  type="checkbox"
                  checked={draft.includeOptionalCarCharger}
                  onChange={(e) =>
                    applyUpdate({ ...draft, includeOptionalCarCharger: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 accent-[#065f46]"
                />
                <span>
                  <strong className="font-medium">Include optional {draft.carChargerPowerKw} kW AC car wallbox</strong>
                  <span className="block text-[11px] text-[var(--text-secondary)]">
                    Adds 1+ Type-2 AC point for faculty/staff cars alongside {draft.scooterChargerPowerKw} kW scooter bays.
                  </span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 text-xs">
                <input
                  type="checkbox"
                  checked={draft.includeDcFastCharger}
                  onChange={(e) =>
                    applyUpdate({ ...draft, includeDcFastCharger: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 accent-[#065f46]"
                />
                <span>
                  <strong className="font-medium">Evaluate 22 kW DC Fast bay</strong>
                  <span className="block text-[11px] text-[var(--text-secondary)]">
                    Unchecked by default—only economical for large campuses with frequent car turnovers.
                  </span>
                </span>
              </label>
            </fieldset>

            {/* Progressive Disclosure: Advanced Engineering & Cost Assumptions */}
            <div className="border-t border-[var(--border-subtle)] pt-3">
              <button
                type="button"
                aria-expanded={showAdvancedInputs}
                aria-controls={advancedPanelId}
                onClick={() => setShowAdvancedInputs((p) => !p)}
                className="flex min-h-10 w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
              >
                <span>Advanced Engineering &amp; Cost Assumptions</span>
                {showAdvancedInputs ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              {showAdvancedInputs && (
                <div id={advancedPanelId} className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="pl-sc-kwh" className="block text-xs font-medium">
                      Scooter Energy / Session (kWh)
                    </label>
                    <input
                      id="pl-sc-kwh"
                      type="number"
                      step="0.1"
                      value={Number.isNaN(draft.avgScooterEnergyKwh) ? '' : draft.avgScooterEnergyKwh}
                      onChange={(e) =>
                        applyUpdate({
                          ...draft,
                          avgScooterEnergyKwh: parseNumberInput(e.target.value),
                        })
                      }
                      className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="pl-car-kwh" className="block text-xs font-medium">
                      Car Energy / Session (kWh)
                    </label>
                    <input
                      id="pl-car-kwh"
                      type="number"
                      step="1"
                      value={Number.isNaN(draft.avgCarEnergyKwh) ? '' : draft.avgCarEnergyKwh}
                      onChange={(e) =>
                        applyUpdate({
                          ...draft,
                          avgCarEnergyKwh: parseNumberInput(e.target.value),
                        })
                      }
                      className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="pl-eff" className="block text-xs font-medium">
                      Charging Efficiency (%)
                    </label>
                    <input
                      id="pl-eff"
                      type="number"
                      min={50}
                      max={100}
                      value={Number.isNaN(draft.chargingEfficiencyPct) ? '' : draft.chargingEfficiencyPct}
                      onChange={(e) =>
                        applyUpdate({
                          ...draft,
                          chargingEfficiencyPct: parseNumberInput(e.target.value),
                        })
                      }
                      className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="pl-headroom" className="block text-xs font-medium">
                      Safety Headroom (%)
                    </label>
                    <input
                      id="pl-headroom"
                      type="number"
                      min={0}
                      max={60}
                      value={Number.isNaN(draft.safetyHeadroomPct) ? '' : draft.safetyHeadroomPct}
                      onChange={(e) =>
                        applyUpdate({
                          ...draft,
                          safetyHeadroomPct: parseNumberInput(e.target.value),
                        })
                      }
                      className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="pl-days" className="block text-xs font-medium">
                      Operating Days / Month
                    </label>
                    <input
                      id="pl-days"
                      type="number"
                      min={1}
                      max={31}
                      value={Number.isNaN(draft.operatingDaysPerMonth) ? '' : draft.operatingDaysPerMonth}
                      onChange={(e) =>
                        applyUpdate({
                          ...draft,
                          operatingDaysPerMonth: parseNumberInput(e.target.value),
                        })
                      }
                      className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="pl-growth" className="block text-xs font-medium">
                      Annual EV Growth (%)
                    </label>
                    <input
                      id="pl-growth"
                      type="number"
                      min={0}
                      max={200}
                      value={Number.isNaN(draft.annualAdoptionGrowthPct) ? '' : draft.annualAdoptionGrowthPct}
                      onChange={(e) =>
                        applyUpdate({
                          ...draft,
                          annualAdoptionGrowthPct: parseNumberInput(e.target.value),
                        })
                      }
                      className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="pl-sc-cost" className="block text-xs font-medium">
                      Scooter Charger HW (₹/unit)
                    </label>
                    <input
                      id="pl-sc-cost"
                      type="number"
                      step="1000"
                      value={
                        Number.isNaN(draft.scooterChargerHardwareCostInr)
                          ? ''
                          : draft.scooterChargerHardwareCostInr
                      }
                      onChange={(e) =>
                        applyUpdate({
                          ...draft,
                          scooterChargerHardwareCostInr: parseNumberInput(e.target.value),
                        })
                      }
                      className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="pl-car-cost" className="block text-xs font-medium">
                      Optional Car Wallbox (₹/unit)
                    </label>
                    <input
                      id="pl-car-cost"
                      type="number"
                      step="1000"
                      value={
                        Number.isNaN(draft.carChargerHardwareCostInr)
                          ? ''
                          : draft.carChargerHardwareCostInr
                      }
                      onChange={(e) =>
                        applyUpdate({
                          ...draft,
                          carChargerHardwareCostInr: parseNumberInput(e.target.value),
                        })
                      }
                      className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="pl-elec-base" className="block text-xs font-medium">
                      Base Electrical Work (₹)
                    </label>
                    <input
                      id="pl-elec-base"
                      type="number"
                      step="1000"
                      value={
                        Number.isNaN(draft.electricalWorkBaseCostInr)
                          ? ''
                          : draft.electricalWorkBaseCostInr
                      }
                      onChange={(e) =>
                        applyUpdate({
                          ...draft,
                          electricalWorkBaseCostInr: parseNumberInput(e.target.value),
                        })
                      }
                      className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="pl-elec-pt" className="block text-xs font-medium">
                      Cabling &amp; MCB / Point (₹)
                    </label>
                    <input
                      id="pl-elec-pt"
                      type="number"
                      step="500"
                      value={
                        Number.isNaN(draft.electricalWorkPerPointInr)
                          ? ''
                          : draft.electricalWorkPerPointInr
                      }
                      onChange={(e) =>
                        applyUpdate({
                          ...draft,
                          electricalWorkPerPointInr: parseNumberInput(e.target.value),
                        })
                      }
                      className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 text-xs tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="pl-maint-pt" className="block text-xs font-medium">
                      Annual Maintenance / Point (₹/yr)
                    </label>
                    <input
                      id="pl-maint-pt"
                      type="number"
                      step="250"
                      value={
                        Number.isNaN(draft.annualMaintenancePerPointInr)
                          ? ''
                          : draft.annualMaintenancePerPointInr
                      }
                      onChange={(e) =>
                        applyUpdate({
                          ...draft,
                          annualMaintenancePerPointInr: parseNumberInput(e.target.value),
                        })
                      }
                      className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 text-xs tabular-nums"
                    />
                  </div>
                </div>
              )}
            </div>
          </form>
        </section>

        {/* Computed Outputs */}
        <section className="lg:col-span-7 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="bento-hero-card rounded-2xl p-5">
              <div className="text-xs font-medium text-emerald-100/85">
                Recommended Charging Points
              </div>
              <div className="mt-2 text-2xl font-bold tabular-nums text-white">
                {livePlan.pilotRecommendedScooterPoints} Scooter + {livePlan.pilotRecommendedCarPoints} Car AC
              </div>
              <p className="mt-1 text-xs text-emerald-100/85 tabular-nums">
                {livePlan.totalRecommendedPoints} total bays · Concurrency floor {livePlan.recommendedMinScooterPoints} · Est. utilization {livePlan.estimatedBayUtilizationPct}%
              </p>
            </div>

            <div className="glass-card hover-lift rounded-2xl p-5">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                Daily &amp; Monthly Electricity
              </div>
              <div className="mt-2 text-2xl font-bold tabular-nums">
                {dailyKwhAnim} kWh/day
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
                {livePlan.dailyScooterSessions} scooter + {livePlan.dailyCarSessions} car sessions/day · {livePlan.expectedMonthlyDemandKwh} kWh/mo
              </p>
            </div>

            <div className="glass-card hover-lift rounded-2xl p-5 space-y-2">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                Electrical Capacity &amp; Safety Headroom
              </div>
              <div
                className={`text-2xl font-bold tabular-nums ${
                  livePlan.estimatedPeakLoadKw > draft.availableCapacityKw
                    ? 'text-rose-600 dark:text-rose-400'
                    : livePlan.estimatedPeakLoadKw > livePlan.safeUsableCapacityKw
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-[var(--accent)]'
                }`}
              >
                {livePlan.estimatedPeakLoadKw} / {livePlan.safeUsableCapacityKw} kW safe
              </div>
              <AnimatedProgressBar
                percent={safeHeadroomPct}
                tone={
                  livePlan.estimatedPeakLoadKw > draft.availableCapacityKw
                    ? 'rose'
                    : livePlan.estimatedPeakLoadKw > livePlan.safeUsableCapacityKw
                      ? 'amber'
                      : 'emerald'
                }
                heightClass="h-2"
              />
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                {draft.availableCapacityKw} kW less {draft.safetyHeadroomPct}% headroom · {livePlan.rawCapacityUtilizationPct}% raw load
              </p>
            </div>

            <div className="glass-card hover-lift rounded-2xl p-5">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                Monthly Electricity Expenditure
              </div>
              <div className="mt-2 text-2xl font-bold tabular-nums">
                ₹{monthlyElecAnim}/mo
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
                {formatInr(livePlan.estimatedDailyOperatingCostInr)}/day @ {formatInr(draft.electricityTariffInr, 2)}/kWh ({draft.operatingDaysPerMonth} days)
              </p>
            </div>
          </div>

          {/* Separated Expenditure Breakdown */}
          <div className="glass-card rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Separated Planning Cost Breakdown (INR)</h2>
              <span className="text-[11px] text-[var(--text-secondary)]">
                Planning estimates — not vendor quotations
              </span>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3">
                <dt className="text-[var(--text-secondary)]">Core Installation</dt>
                <dd className="mt-1 text-base font-semibold tabular-nums">
                  {formatInr(livePlan.coreInstallationExpenditureInr)}
                </dd>
                <div className="mt-0.5 text-[11px] text-[var(--text-secondary)] tabular-nums">
                  Scooter HW {formatInr(livePlan.coreInstallationHardwareInr)} + Elec {formatInr(livePlan.electricalWorkCostInr)}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3">
                <dt className="text-[var(--text-secondary)]">Optional Infrastructure</dt>
                <dd className="mt-1 text-base font-semibold tabular-nums">
                  {formatInr(livePlan.optionalInfrastructureCostInr)}
                </dd>
                <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  Optional AC car / DC bay
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3">
                <dt className="text-[var(--text-secondary)]">Total Pilot Capex</dt>
                <dd className="mt-1 text-base font-semibold tabular-nums">
                  {formatInr(livePlan.estimatedInstallationBudgetInr)}
                </dd>
                <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  Core + Optional + Electrical
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3">
                <dt className="text-[var(--text-secondary)]">Maintenance Cost</dt>
                <dd className="mt-1 text-base font-semibold tabular-nums">
                  {formatInr(livePlan.estimatedAnnualMaintenanceCostInr)}/yr
                </dd>
                <div className="mt-0.5 text-[11px] text-[var(--text-secondary)] tabular-nums">
                  ~{formatInr(livePlan.estimatedMonthlyMaintenanceCostInr)}/mo inspection &amp; upkeep
                </div>
              </div>
            </dl>

            <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Recommendation reasoning:</strong>{' '}
              {livePlan.recommendationReasoning}
            </p>
          </div>

          {/* 5-Year Projection Chart */}
          <div className="glass-card hover-lift rounded-2xl p-5">
            <h2 className="text-base font-semibold">
              Future Expansion Projection ({draft.annualAdoptionGrowthPct}% Annual Growth)
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Daily electricity demand (kWh) and scooter AC bays over a 5-year horizon.
            </p>
            <div
              role="region"
              aria-label={`Five-year daily grid energy and scooter bay expansion chart at ${draft.annualAdoptionGrowthPct}% annual growth`}
              className="mt-4 h-56 w-full"
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={livePlan.yearlyProjections}>
                  <CartesianGrid strokeDasharray="3 3" stroke={RECHARTS_GRID_STROKE} />
                  <XAxis dataKey="year" tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                  <YAxis yAxisId="left" tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                  <Tooltip {...RECHARTS_TOOLTIP_PROPS} />
                  <Legend
                    wrapperStyle={{ fontSize: 12 }}
                    formatter={(value) => (
                      <span style={{ color: 'var(--text-secondary)' }}>{value}</span>
                    )}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="dailyGridEnergyKwh"
                    name="Daily Grid kWh"
                    fill="#00b875"
                    radius={[8, 8, 0, 0]}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="recommendedScooterPoints"
                    name="Scooter AC Bays"
                    stroke="#059669"
                    strokeWidth={2.5}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      </div>

      {/* Progressive Disclosure 1: Phased Expansion Plan */}
      <section className="glass-card rounded-2xl p-5">
        <h2 className="text-base font-semibold">
          <button
            type="button"
            aria-expanded={showExpansionPlan}
            aria-controls={expansionPanelId}
            onClick={() => setShowExpansionPlan((p) => !p)}
            className="flex w-full items-center justify-between text-left"
          >
            <span>Phased Campus Expansion Plan (Adoption &amp; Utilization Triggers)</span>
            {showExpansionPlan ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </h2>

        {showExpansionPlan && (
          <div id={expansionPanelId} className="mt-4 grid gap-4 md:grid-cols-3">
            {livePlan.expansionPhases.map((phase) => (
              <article
                key={phase.phase}
                className="hover-lift space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--accent)]">{phase.phase}</span>
                  <span className="text-xs font-semibold tabular-nums">
                    {formatInr(phase.estimatedCapexInr)}
                  </span>
                </div>
                <h3 className="text-sm font-semibold">{phase.title}</h3>
                <p className="text-[11px] text-[var(--text-secondary)]">Trigger: {phase.trigger}</p>
                <div className="text-xs font-medium tabular-nums">
                  Bays: {phase.scooterPointsTotal} Scooter AC · {phase.carPointsTotal} Car AC
                  {phase.dcFastPointsTotal > 0 ? ` · ${phase.dcFastPointsTotal} DC Fast` : ''}
                </div>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {phase.rationale}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Progressive Disclosure 2: Scenarios */}
      <section className="glass-card rounded-2xl p-5">
        <h2 className="text-base font-semibold">
          <button
            type="button"
            aria-expanded={showScenarios}
            aria-controls={scenariosPanelId}
            onClick={() => setShowScenarios((p) => !p)}
            className="flex w-full items-center justify-between text-left"
          >
            <span>Low, Medium &amp; High Demand Sensitivity Scenarios (0.7× / 1.0× / 1.4×)</span>
            {showScenarios ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </h2>

        {showScenarios && (
          <div id={scenariosPanelId} className="mt-4 grid gap-6 lg:grid-cols-12">
            <div
              role="region"
              aria-label="Low, medium, and high demand sensitivity comparison chart"
              className="lg:col-span-5 h-52"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={livePlan.scenarios}>
                  <CartesianGrid strokeDasharray="3 3" stroke={RECHARTS_GRID_STROKE} />
                  <XAxis dataKey="label" interval={0} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                  <YAxis tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                  <Tooltip {...RECHARTS_TOOLTIP_PROPS} />
                  <Legend
                    wrapperStyle={{ fontSize: 12 }}
                    formatter={(value) => (
                      <span style={{ color: 'var(--text-secondary)' }}>{value}</span>
                    )}
                  />
                  <Bar
                    dataKey="dailyGridEnergyKwh"
                    name="Daily Grid kWh"
                    fill="#00b875"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="peakLoadKw"
                    name="Peak Load (kW)"
                    fill="#059669"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-labelledby={scenarioTableId}
              className="lg:col-span-7 table-wrapper rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)]"
            >
              <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                <caption id={scenarioTableId} className="px-3.5 py-2.5 text-left font-semibold">
                  Scenario Comparison Matrix
                </caption>
                <thead className="bg-[var(--bg-elevated)]/70 text-[var(--text-secondary)]">
                  <tr>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Scenario</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Sessions/Day</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">AC Bays</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Daily kWh</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Monthly Elec</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Capacity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                  {livePlan.scenarios.map((s) => (
                    <tr key={s.label}>
                      <th scope="row" className="px-3.5 py-3 font-medium">{s.label}</th>
                      <td className="px-3.5 py-3">
                        {s.dailyScooterSessions} sc · {s.dailyCarSessions} car
                      </td>
                      <td className="px-3.5 py-3 font-semibold">
                        {s.recommendedScooterPoints}S + {s.recommendedCarPoints}C
                      </td>
                      <td className="px-3.5 py-3">{s.dailyGridEnergyKwh}</td>
                      <td className="px-3.5 py-3">{formatInr(s.monthlyCostInr)}</td>
                      <td className="px-3.5 py-3">
                        <span className="font-medium">
                          {s.peakLoadKw} kW ({s.capacityStatus})
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Progressive Disclosure 3: User-Provided Estimates vs Assumptions & Formulas */}
      <section className="glass-card rounded-2xl p-5">
        <h2 className="text-base font-semibold">
          <button
            type="button"
            aria-expanded={showAuditAndFormulas}
            aria-controls={auditPanelId}
            onClick={() => setShowAuditAndFormulas((p) => !p)}
            className="flex w-full items-center justify-between text-left"
          >
            <span>User-Provided Estimates vs. Planning Assumptions, Formulas &amp; Limitations</span>
            {showAuditAndFormulas ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </h2>

        {showAuditAndFormulas && (
          <div id={auditPanelId} className="mt-4 space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-4">
                <h3 className="text-sm font-semibold">User-Provided Campus Estimates (Unverified)</h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {livePlan.userProvidedInputs.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-4">
                <h3 className="text-sm font-semibold">Model Planning Assumptions</h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {livePlan.estimatedAssumptions.map((assumption) => (
                    <li key={assumption}>{assumption}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {livePlan.formulas.map((f) => (
                <div
                  key={f.name}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-4"
                >
                  <h3 className="text-sm font-semibold">{f.name}</h3>
                  <code className="mt-1.5 block rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 px-2.5 py-1.5 text-xs font-mono">
                    {f.expression}
                  </code>
                  <p className="mt-1.5 text-xs text-[var(--text-secondary)]">{f.description}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
              <strong>Engineering &amp; Cost Limitation:</strong> {livePlan.disclaimer}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
