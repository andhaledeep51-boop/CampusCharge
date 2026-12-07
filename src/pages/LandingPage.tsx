import { ArrowRight, BatteryCharging, Sliders } from 'lucide-react';
import { useCampusCharge } from '../context/CampusChargeContext';
import { formatInr } from '../services/timeUtils';

export function LandingPage() {
  const { setCurrentPage, requests, plannerConfig, plannerResult, allocationResult, chargers } =
    useCampusCharge();

  const activeChargersCount = chargers.filter((c) => c.isActive).length;

  return (
    <div className="space-y-10">
      {/* Hero Section */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7 sm:p-10">
        <div className="max-w-3xl space-y-5">
          <div className="text-xs font-medium uppercase tracking-wider text-[var(--accent)]">
            CampusCharge · Planning &amp; Allocation Prototype
          </div>

          <h1 className="text-3xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-4xl lg:text-5xl">
            Smarter Charging. Greener Campuses.
          </h1>

          <p className="text-base leading-relaxed text-[var(--text-secondary)]">
            CampusCharge helps educational institutions plan affordable AC charging infrastructure and allocate charging slots fairly for students and staff commuting on electric scooters, bikes, and cars.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCurrentPage('student')}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              <BatteryCharging className="h-4 w-4" aria-hidden="true" />
              <span>Request Charging</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setCurrentPage('planner')}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-5 py-2.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <Sliders className="h-4 w-4" aria-hidden="true" />
              <span>Explore Infrastructure Planning</span>
            </button>
          </div>

          <p className="pt-1 text-xs text-[var(--text-secondary)]">
            Browser-local planning and simulation prototype (localStorage). Not connected to live physical charger hardware.
          </p>
        </div>
      </section>

      {/* Key Campus Metrics */}
      <section aria-label="Key Campus Metrics">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              Estimated Campus EV Fleet
            </div>
            <div className="mt-2 text-2xl font-semibold tabular-nums">
              {plannerConfig.scooterCount} Scooters · {plannerConfig.carCount} Cars
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
              {plannerResult.expectedDailySessions} daily charging sessions
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              Recommended AC Pilot
            </div>
            <div className="mt-2 text-2xl font-semibold tabular-nums">
              {plannerResult.pilotRecommendedScooterPoints}S + {plannerResult.pilotRecommendedCarPoints}C Bays
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
              {activeChargersCount}/{chargers.length} simulated bays active
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              Daily Electricity Demand
            </div>
            <div className="mt-2 text-2xl font-semibold tabular-nums">
              {plannerResult.expectedDailyDemandKwh} kWh/day
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
              Est. opex {formatInr(plannerResult.estimatedMonthlyOperatingCostInr)}/month
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              Active Queue &amp; Pilot Capex
            </div>
            <div className="mt-2 text-2xl font-semibold tabular-nums">
              {allocationResult.scheduledCount}/{requests.length} Slots
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
              Est. budget {formatInr(plannerResult.estimatedInstallationBudgetInr)}
            </div>
          </div>
        </div>
      </section>

      {/* Problem & Solution */}
      <section className="grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-3">
          <h2 className="text-base font-semibold">The Campus Challenge</h2>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            Across Indian colleges, dozens of students and staff already commute on electric two-wheelers alongside a smaller number of electric cars—yet most campuses have zero dedicated charging bays. Without structured demand data, administrators risk either stranding low-battery commuters or overspending on oversized fast chargers that exceed transformer headroom.
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-3">
          <h2 className="text-base font-semibold">The CampusCharge Approach</h2>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            CampusCharge pairs a guided commuter slot-request workflow with an AC-first infrastructure planner and a deterministic scheduling engine. Administrators see realistic capex, electrical work, monthly electricity costs, and fair slot allocations before committing capital.
          </p>
        </div>
      </section>

      {/* How It Works */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <h2 className="text-base font-semibold">How CampusCharge Works</h2>
        <div className="mt-5 grid gap-6 md:grid-cols-3">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold tabular-nums text-[var(--accent)]">01</div>
            <h3 className="text-sm font-semibold">Submit Commuter Need</h3>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Students pick a vehicle preset, enter battery percentage and return trip distance, and request a slot within their campus stay window.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-semibold tabular-nums text-[var(--accent)]">02</div>
            <h3 className="text-sm font-semibold">Allocate Slots Deterministically</h3>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              A transparent priority algorithm balances range deficit, departure deadlines, vehicle charge limits, and waiting-time fairness within feeder capacity.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-semibold tabular-nums text-[var(--accent)]">03</div>
            <h3 className="text-sm font-semibold">Plan &amp; Scale AC Infrastructure</h3>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Estates teams model pilot bays, separated installation and electrical costs, safety headroom, and phased expansion as campus EV adoption grows.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
