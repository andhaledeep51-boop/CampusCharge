import { useMemo, useState } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useCampusCharge } from '../context/CampusChargeContext';
import { DEFAULT_SUSTAINABILITY_CONFIG } from '../data/presets';
import { calculateSustainabilityMetrics } from '../services/sustainabilityCalculator';
import { formatInr } from '../services/timeUtils';
import { validateSustainabilityConfig } from '../services/validation';
import type { SustainabilityConfig } from '../types/campusCharge';

export function SustainabilityPage() {
  const {
    sustainabilityConfig,
    updateSustainabilityConfig,
    plannerConfig,
    requests,
  } = useCampusCharge();

  const [draft, setDraft] = useState<SustainabilityConfig>(sustainabilityConfig);
  const validation = useMemo(() => validateSustainabilityConfig(draft), [draft]);

  const metrics = useMemo(
    () =>
      validation.isValid
        ? calculateSustainabilityMetrics(plannerConfig, draft, requests)
        : calculateSustainabilityMetrics(plannerConfig, sustainabilityConfig, requests),
    [draft, sustainabilityConfig, plannerConfig, requests, validation.isValid]
  );

  const applyUpdate = (next: SustainabilityConfig) => {
    setDraft(next);
    if (validateSustainabilityConfig(next).isValid) {
      updateSustainabilityConfig(next);
    }
  };

  const resetDefaults = () => {
    setDraft(DEFAULT_SUSTAINABILITY_CONFIG);
    updateSustainabilityConfig(DEFAULT_SUSTAINABILITY_CONFIG);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Sustainability &amp; Grid Impact
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Evaluates annual energy consumption, grid emissions, equivalent petrol comparisons, and solar offset scenarios under transparent assumptions.
          </p>
        </div>

        <button
          type="button"
          onClick={resetDefaults}
          className="inline-flex min-h-10 items-center gap-1.5 self-start rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Restore Defaults</span>
        </button>
      </div>

      {/* Non-Zero Lifecycle Emissions Notice */}
      <div
        role="note"
        className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100"
      >
        <strong>Methodology Notice:</strong> Electric vehicles do <strong>not</strong> produce zero lifecycle emissions—regional grid electricity and battery manufacturing both generate emissions. Petrol vs. EV comparisons below evaluate an equivalent{' '}
        <span className="font-semibold tabular-nums">
          {metrics.annualElectricTotalKm.toLocaleString('en-IN')} km/year
        </span>{' '}
        of travel.
      </div>

      {!validation.isValid && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            <span>Please fix invalid sustainability assumption(s):</span>
          </div>
          <ul className="mt-1 list-disc pl-5">
            {validation.summary.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Key Metrics */}
      <section aria-label="Sustainability Metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Annual Energy Consumption
          </div>
          <div className="mt-1.5 text-2xl font-semibold tabular-nums">
            {metrics.annualEnergyKwh.toLocaleString('en-IN')} kWh
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
            {metrics.dailyEnergyKwh} kWh/day · {metrics.monthlyEnergyKwh} kWh/mo
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Estimated Charging Emissions
          </div>
          <div className="mt-1.5 text-2xl font-semibold tabular-nums">
            {(metrics.annualGridEmissionsKg / 1000).toFixed(2)} t CO₂/yr
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
            Effective intensity: {metrics.effectiveGridFactorKgPerKwh} kg CO₂/kWh
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Est. CO₂ Avoided vs. Petrol
          </div>
          <div
            className={`mt-1.5 text-2xl font-semibold tabular-nums ${
              metrics.annualNetCo2DifferenceKg >= 0
                ? 'text-[var(--accent)]'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {(metrics.annualNetCo2DifferenceKg / 1000).toFixed(2)} t/yr ({metrics.netReductionPct}%)
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
            Petrol baseline: {(metrics.annualIceBaselineEmissionsKg / 1000).toFixed(2)} t CO₂/yr
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Estimated Annual Fuel Savings
          </div>
          <div className="mt-1.5 text-2xl font-semibold tabular-nums text-[var(--accent)]">
            {formatInr(metrics.annualEstimatedFuelSavingsInr)}/yr
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
            Elec {formatInr(metrics.annualElectricityCostInr)} vs Petrol {formatInr(metrics.annualIceFuelCostInr)}
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Assumptions Form */}
        <section className="lg:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
          <h2 className="text-base font-semibold">Grid &amp; Baseline Assumptions</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Adjust regional grid intensity, rooftop solar offset, and petrol vehicle mileage.
          </p>

          <form onSubmit={(e) => e.preventDefault()} className="mt-4 space-y-4">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="sus-grid-ef" className="block text-xs font-medium">
                  Grid Intensity (kg CO₂/kWh)
                </label>
                <input
                  id="sus-grid-ef"
                  type="number"
                  step="0.01"
                  min={0}
                  max={2.5}
                  value={
                    Number.isNaN(draft.gridEmissionFactorKgPerKwh)
                      ? ''
                      : draft.gridEmissionFactorKgPerKwh
                  }
                  onChange={(e) =>
                    applyUpdate({ ...draft, gridEmissionFactorKgPerKwh: Number(e.target.value) })
                  }
                  className="mt-1 min-h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="sus-solar-pct" className="block text-xs font-medium">
                  Solar PV Offset (%)
                </label>
                <input
                  id="sus-solar-pct"
                  type="number"
                  step="1"
                  min={0}
                  max={100}
                  value={Number.isNaN(draft.solarOffsetPct) ? '' : draft.solarOffsetPct}
                  onChange={(e) =>
                    applyUpdate({ ...draft, solarOffsetPct: Number(e.target.value) })
                  }
                  className="mt-1 min-h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="sus-ice-car" className="block text-xs font-medium">
                  Petrol Car (kg CO₂/km)
                </label>
                <input
                  id="sus-ice-car"
                  type="number"
                  step="0.005"
                  min={0}
                  value={
                    Number.isNaN(draft.iceCarEmissionKgPerKm)
                      ? ''
                      : draft.iceCarEmissionKgPerKm
                  }
                  onChange={(e) =>
                    applyUpdate({ ...draft, iceCarEmissionKgPerKm: Number(e.target.value) })
                  }
                  className="mt-1 min-h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="sus-ice-2w" className="block text-xs font-medium">
                  Petrol 2W (kg CO₂/km)
                </label>
                <input
                  id="sus-ice-2w"
                  type="number"
                  step="0.005"
                  min={0}
                  value={
                    Number.isNaN(draft.iceTwoWheelerEmissionKgPerKm)
                      ? ''
                      : draft.iceTwoWheelerEmissionKgPerKm
                  }
                  onChange={(e) =>
                    applyUpdate({
                      ...draft,
                      iceTwoWheelerEmissionKgPerKm: Number(e.target.value),
                    })
                  }
                  className="mt-1 min-h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="sus-petrol" className="block text-xs font-medium">
                  Petrol Price (₹/Litre)
                </label>
                <input
                  id="sus-petrol"
                  type="number"
                  step="1"
                  min={0}
                  value={
                    Number.isNaN(draft.petrolPricePerLitreInr)
                      ? ''
                      : draft.petrolPricePerLitreInr
                  }
                  onChange={(e) =>
                    applyUpdate({ ...draft, petrolPricePerLitreInr: Number(e.target.value) })
                  }
                  className="mt-1 min-h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="sus-tariff" className="block text-xs font-medium">
                  Electricity Tariff (₹/kWh)
                </label>
                <input
                  id="sus-tariff"
                  type="number"
                  step="0.25"
                  min={0}
                  value={
                    Number.isNaN(draft.electricityTariffInr) ? '' : draft.electricityTariffInr
                  }
                  onChange={(e) =>
                    applyUpdate({ ...draft, electricityTariffInr: Number(e.target.value) })
                  }
                  className="mt-1 min-h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
          </form>
        </section>

        {/* Adoption & Solar Integration Scenarios */}
        <section className="lg:col-span-7 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
          <h2 className="text-base font-semibold">Campus EV Growth &amp; Solar Scenarios</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Compares annual charging grid emissions against estimated net avoided petrol tailpipe CO₂ (tonnes/year).
          </p>

          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.adoptionScenarios}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(113,113,122,0.2)" />
                <XAxis dataKey="scenario" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 12 }} unit=" t" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                    borderRadius: '0.5rem',
                  }}
                  labelStyle={{ color: 'var(--text-primary)', fontWeight: 600 }}
                  itemStyle={{ color: 'var(--text-primary)' }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="annualGridEmissionsTonnes"
                  name="Grid Charging CO₂ (t/yr)"
                  fill="#71717a"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="annualNetCo2AvoidedTonnes"
                  name="Net CO₂ Avoided vs Petrol (t/yr)"
                  fill="#245c46"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Recommendations & Methodology */}
      <section className="grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
          <h2 className="text-base font-semibold">Operational Recommendations</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-xs leading-relaxed text-[var(--text-secondary)]">
            {metrics.recommendations.map((rec) => (
              <li key={rec}>{rec}</li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
          <h2 className="text-base font-semibold">Emissions Methodology &amp; Limitations</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-xs leading-relaxed text-[var(--text-secondary)]">
            {metrics.caveats.map((caveat) => (
              <li key={caveat}>{caveat}</li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
