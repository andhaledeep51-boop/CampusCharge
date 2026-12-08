import { ArrowRight, BatteryCharging, Leaf, Sliders } from 'lucide-react';
import {
  AnimatedProgressBar,
  BatteryRing,
  ChargingStationSvg,
  MiniCostBars,
  RoundedPillBarChart,
  SparkWaveSvg,
  useCountUp,
  VehicleSvg,
} from '../components/Visuals';
import { useCampusCharge } from '../context/CampusChargeContext';
import { formatInr } from '../services/timeUtils';

export function LandingPage() {
  const {
    setCurrentPage,
    requests,
    chargers,
    plannerConfig,
    plannerResult,
    allocationResult,
    sustainabilityMetrics,
  } = useCampusCharge();

  const dailyDemandDisplay = useCountUp(plannerResult.expectedDailyDemandKwh, 2);
  const monthlyCostDisplay = useCountUp(plannerResult.estimatedMonthlyOperatingCostInr, 0);
  const capexDisplay = useCountUp(plannerResult.estimatedInstallationBudgetInr, 0);

  // Real average target battery % across active scheduled requests (or 0 if none)
  const scheduledReqs = requests.filter((r) => r.status === 'scheduled');
  const avgScheduledTargetPct =
    scheduledReqs.length > 0
      ? Math.round(
          scheduledReqs.reduce((sum, r) => sum + r.calculated.targetBatteryPct, 0) /
            scheduledReqs.length
        )
      : 0;

  const waveValues = allocationResult.hourlyLoad.map((h) => h.scheduledPowerKw);
  const miniCostValues = plannerResult.yearlyProjections.map((y) => y.dailyGridEnergyKwh);

  const pillChartPoints = allocationResult.hourlyLoad.slice(0, 8).map((h) => ({
    label: `${String(h.hour).padStart(2, '0')}h`,
    value: h.scheduledPowerKw,
    tooltip: `${h.hourLabel}: ${h.scheduledPowerKw} kW (${h.activeSessions} active)`,
  }));

  const activeBaysCount = chargers.filter((c) => c.isActive).length;
  const safeLoadPct =
    plannerResult.safeUsableCapacityKw > 0
      ? Math.min(
          100,
          Math.round((plannerResult.estimatedPeakLoadKw / plannerResult.safeUsableCapacityKw) * 100)
        )
      : 0;

  return (
    <div className="space-y-6">
      {/* Compact Hero Bento Strip */}
      <section className="glass-card animate-stagger stagger-1 rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-3.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 text-xs font-medium text-[var(--accent)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#00b875] active-dot-glow" aria-hidden="true" />
              <span>Campus EV Infrastructure · Simulation Prototype</span>
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
              Smarter Charging. Greener Campuses.
            </h1>

            <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              CampusCharge helps educational institutions plan affordable AC charging infrastructure and fairly allocate charging slots for student and staff electric scooters, bikes, and cars.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setCurrentPage('student')}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#065f46] px-5 py-2.5 text-sm font-medium text-white transition-all hover:bg-[#044e3a] dark:bg-[#059669] dark:hover:bg-[#047857]"
              >
                <BatteryCharging className="h-4 w-4" aria-hidden="true" />
                <span>Request Charging</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setCurrentPage('planner')}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-5 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
              >
                <Sliders className="h-4 w-4" aria-hidden="true" />
                <span>Explore Infrastructure Planning</span>
              </button>
            </div>

            <p className="text-xs text-[var(--text-secondary)]">
              Browser-local planning and simulation prototype (localStorage). Not connected to live physical charger hardware.
            </p>
          </div>

          {/* Lightweight Inline SVG Fleet & Station Illustration Card */}
          <div className="shrink-0 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4 sm:p-5 lg:w-72">
            <div className="flex items-center justify-between gap-3">
              <ChargingStationSvg className="h-12 w-12 text-[var(--text-primary)]" />
              <div className="flex items-center gap-2 text-[var(--text-primary)]">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-2">
                  <VehicleSvg type="scooter" className="h-6 w-8" />
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-2">
                  <VehicleSvg type="car" className="h-6 w-8" />
                </div>
              </div>
            </div>
            <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                Campus Pilot Fleet Baseline
              </div>
              <div className="mt-0.5 text-base font-semibold tabular-nums">
                {plannerConfig.scooterCount} Scooters · {plannerConfig.carCount} Cars
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                {plannerResult.pilotRecommendedScooterPoints}S + {plannerResult.pilotRecommendedCarPoints}C AC Bays ({activeBaysCount}/{chargers.length} sim active)
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Primary Bento Grid (Inspired by Light/Dark Reference Dashboards) */}
      <section aria-label="Key Campus Metrics" className="grid gap-5 md:grid-cols-2">
        {/* Forest Green Hero Card: Daily Energy Demand + Smooth Mint Wave */}
        <div className="bento-hero-card animate-stagger stagger-2 flex flex-col justify-between rounded-2xl p-6">
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-emerald-100/85">
              <span>Daily energy demand</span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px]">
                Simulated Pilot
              </span>
            </div>
            <div className="mt-2.5 text-4xl font-bold tracking-tight tabular-nums text-white">
              {dailyDemandDisplay}
            </div>
            <div className="mt-1 text-xs text-emerald-100/85 tabular-nums">
              kWh / day · {plannerResult.expectedDailySessions} sessions/day
            </div>
          </div>

          <div className="mt-4">
            <SparkWaveSvg values={waveValues} />
          </div>
        </div>

        {/* Monthly Electricity Cost Card + Rounded Mini Bars */}
        <div className="glass-card hover-lift animate-stagger stagger-3 flex flex-col justify-between rounded-2xl p-6">
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
              <span>Monthly electricity cost</span>
              <button
                type="button"
                onClick={() => setCurrentPage('planner')}
                className="text-xs font-medium text-[var(--accent)] hover:underline"
              >
                Adjust tariff
              </button>
            </div>
            <div className="mt-2.5 text-4xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
              ₹{monthlyCostDisplay}
            </div>
            <div className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
              Estimated operating cost · {plannerConfig.operatingDaysPerMonth} days @ {formatInr(plannerConfig.electricityTariffInr, 2)}/kWh
            </div>
          </div>

          <div className="mt-6">
            <MiniCostBars values={miniCostValues} />
          </div>
        </div>

        {/* Circular Battery Ring Card */}
        <div className="glass-card hover-lift animate-stagger stagger-4 flex flex-col items-center justify-between rounded-2xl p-6 text-center">
          <div className="flex w-full items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
            <span>Avg target battery</span>
            <span className="tabular-nums">
              {allocationResult.scheduledCount}/{requests.length} slots assigned
            </span>
          </div>

          <div className="my-4">
            <BatteryRing
              percent={avgScheduledTargetPct}
              size={156}
              strokeWidth={12}
              statusLabel={allocationResult.scheduledCount > 0 ? 'Charging' : 'Idle'}
              isActive={allocationResult.scheduledCount > 0}
            />
          </div>

          <div className="text-xs text-[var(--text-secondary)]">
            Simulated queue target · Priority scheduling active
          </div>
        </div>

        {/* Animated Rounded Vertical Pill Bar Chart Card */}
        <div className="glass-card hover-lift animate-stagger stagger-5 flex flex-col justify-between rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Charging demand
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Simulated hourly schedule (kW)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCurrentPage('allocation')}
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              Timeline
            </button>
          </div>

          <div className="mt-3">
            <RoundedPillBarChart points={pillChartPoints} />
          </div>
        </div>
      </section>

      {/* Charging Infrastructure Bay Progress Card (Inspired by Reference Image 2) */}
      <section className="glass-card hover-lift animate-stagger stagger-6 rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Charging infrastructure</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Simulated bay utilization across pilot AC points ({activeBaysCount}/{chargers.length} online)
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCurrentPage('admin')}
            className="text-xs font-medium text-[var(--accent)] hover:underline"
          >
            Manage bays
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {chargers.map((bay) => {
            const util = allocationResult.chargerUtilization.find(
              (u) => u.chargerId === bay.id
            );
            const pct = util?.utilizationPct ?? 0;
            const isCarBay = bay.id === 'bay-ac-car' || bay.powerKw >= 7.4;

            return (
              <div key={bay.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-[var(--accent)]">
                      <VehicleSvg type={isCarBay ? 'car' : 'scooter'} className="h-4 w-6" />
                    </span>
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {bay.name}
                    </span>
                    <span className="hidden sm:inline text-[11px] text-[var(--text-secondary)] tabular-nums">
                      ({bay.powerKw} kW · {util?.assignedSessions ?? 0} sessions)
                    </span>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums text-[var(--text-primary)]">
                    {bay.isActive ? `${pct}%` : 'Offline'}
                  </span>
                </div>
                <AnimatedProgressBar
                  percent={bay.isActive ? pct : 0}
                  tone={pct > 80 ? 'amber' : 'emerald'}
                  heightClass="h-2.5"
                />
              </div>
            );
          })}
        </div>

        <p className="mt-4 text-[11px] text-[var(--text-secondary)]">
          Simulated pilot telemetry · Values update dynamically from student queue &amp; bay availability
        </p>
      </section>

      {/* Bottom Bento Trio: Investment, Sustainability, How It Works */}
      <section className="grid gap-5 md:grid-cols-3">
        <div className="glass-card hover-lift rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
            <span>Pilot infrastructure capex</span>
            <span>AC-first</span>
          </div>
          <div className="text-2xl font-bold tabular-nums">₹{capexDisplay}</div>
          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
            Core {formatInr(plannerResult.coreInstallationExpenditureInr)} + Optional {formatInr(plannerResult.optionalInfrastructureCostInr)}
          </p>
          <div className="space-y-1 pt-1">
            <div className="flex justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
              <span>Safe headroom ({plannerResult.safeUsableCapacityKw} kW limit)</span>
              <span>{safeLoadPct}%</span>
            </div>
            <AnimatedProgressBar
              percent={safeLoadPct}
              tone={safeLoadPct > 100 ? 'rose' : safeLoadPct > 85 ? 'amber' : 'emerald'}
              heightClass="h-2"
            />
          </div>
        </div>

        <div className="glass-card hover-lift rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
            <span>Sustainability estimate</span>
            <Leaf className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold tabular-nums">
            {(sustainabilityMetrics.annualNetCo2DifferenceKg / 1000).toFixed(2)} t CO₂/yr
          </div>
          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
            Est. avoided vs. petrol over {sustainabilityMetrics.annualElectricTotalKm.toLocaleString('en-IN')} km/yr (grid emissions included).
          </p>
          <button
            type="button"
            onClick={() => setCurrentPage('sustainability')}
            className="text-xs font-medium text-[var(--accent)] hover:underline"
          >
            View assumptions →
          </button>
        </div>

        <div className="glass-card hover-lift rounded-2xl p-5 space-y-2.5">
          <h2 className="text-sm font-semibold">How CampusCharge Works</h2>
          <ol className="space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <li>
              <strong className="text-[var(--text-primary)]">01.</strong> Students book slots with vehicle power limits.
            </li>
            <li>
              <strong className="text-[var(--text-primary)]">02.</strong> Deterministic engine assigns non-overlapping bays.
            </li>
            <li>
              <strong className="text-[var(--text-primary)]">03.</strong> Admins size AC pilots &amp; phase expansion.
            </li>
          </ol>
        </div>
      </section>
    </div>
  );
}
