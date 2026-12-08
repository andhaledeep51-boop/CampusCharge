import { Clock, Sliders } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StatusBadge, UrgencyBadge, VehicleBadge } from '../components/StatusBadges';
import { useCountUp } from '../components/Visuals';
import { useCampusCharge } from '../context/CampusChargeContext';

export function AllocationEnginePage() {
  const { allocationResult, chargers, plannerConfig, simulateQueueWait, setCurrentPage } =
    useCampusCharge();

  const scheduledCountAnim = useCountUp(allocationResult.scheduledCount, 0);
  const unfulfillableAnim = useCountUp(allocationResult.unfulfillableCount, 0);
  const waitBonusAnim = useCountUp(allocationResult.averageWaitBonusApplied, 1);

  const opStartMin = plannerConfig.operatingStartHour * 60;
  const opEndMin = Math.max(opStartMin + 60, plannerConfig.operatingEndHour * 60);
  const totalSpanMin = opEndMin - opStartMin;

  const hourTicks = [];
  for (let h = plannerConfig.operatingStartHour; h <= plannerConfig.operatingEndHour; h += 2) {
    hourTicks.push(h);
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Deterministic Allocation Engine
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Rule-based priority scheduler balancing return-trip urgency, vehicle power limits, charger compatibility, capacity ceilings, and waiting-time fairness.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => simulateQueueWait(15)}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#065f46] px-4 py-2 text-xs font-medium text-white hover:bg-[#044e3a] dark:bg-[#059669]"
          >
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Simulate +15m Queue Wait</span>
          </button>
          <button
            type="button"
            onClick={() => setCurrentPage('planner')}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
          >
            <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Capacity: {plannerConfig.availableCapacityKw} kW</span>
          </button>
        </div>
      </div>

      {/* Allocation Summary */}
      <section aria-label="Allocation Summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="bento-hero-card animate-stagger stagger-1 rounded-2xl p-5">
          <div className="text-xs font-medium text-emerald-100/85">Assigned Slots</div>
          <div className="mt-1.5 text-3xl font-bold tabular-nums text-white">
            {scheduledCountAnim}
          </div>
          <div className="mt-1 text-xs text-emerald-100/85 tabular-nums">
            {allocationResult.totalScheduledEnergyKwh} kWh scheduled
          </div>
        </div>

        <div className="glass-card hover-lift animate-stagger stagger-2 rounded-2xl p-5">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Unfulfillable Before Deadline
          </div>
          <div className="mt-1.5 text-3xl font-bold tabular-nums text-[var(--text-primary)]">
            {unfulfillableAnim}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            Bottleneck &amp; alternative provided
          </div>
        </div>

        <div className="glass-card hover-lift animate-stagger stagger-3 rounded-2xl p-5">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Avg Wait-Fairness Bonus
          </div>
          <div className="mt-1.5 text-3xl font-bold tabular-nums text-[var(--text-primary)]">
            +{waitBonusAnim} pts
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            Prevents queue starvation
          </div>
        </div>

        <div className="glass-card hover-lift animate-stagger stagger-4 rounded-2xl p-5">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Completed / Cancelled
          </div>
          <div className="mt-1.5 text-3xl font-bold tabular-nums text-[var(--text-primary)]">
            {allocationResult.completedCount} / {allocationResult.cancelledCount}
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)]">
            Slots freed automatically
          </div>
        </div>
      </section>

      {/* Visual Charging Bay Schedule / Timeline */}
      <section className="glass-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Visual Charging Bay Timeline</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Non-overlapping slot reservations per simulated bay across campus hours ({plannerConfig.operatingStartHour}:00–{plannerConfig.operatingEndHour}:00).
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <div className="min-w-[640px] space-y-3">
            <div className="flex items-center gap-3 text-[11px] text-[var(--text-secondary)] tabular-nums">
              <div className="w-44 shrink-0 font-medium">Simulated Bay</div>
              <div className="relative flex-1 h-5 border-b border-[var(--border-subtle)]">
                {hourTicks.map((h) => {
                  const pct = ((h * 60 - opStartMin) / totalSpanMin) * 100;
                  return (
                    <span
                      key={h}
                      className="absolute -translate-x-1/2"
                      style={{ left: `${Math.min(98, Math.max(2, pct))}%` }}
                    >
                      {String(h).padStart(2, '0')}:00
                    </span>
                  );
                })}
              </div>
            </div>

            {chargers.map((bay) => {
              const baySlots = allocationResult.decisions.filter(
                (d) =>
                  d.outcome === 'scheduled' &&
                  d.chargerId === bay.id &&
                  d.scheduledStartMin !== undefined &&
                  d.scheduledEndMin !== undefined
              );

              return (
                <div key={bay.id} className="flex items-center gap-3">
                  <div className="w-44 shrink-0">
                    <div className="text-xs font-semibold truncate">{bay.name}</div>
                    <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                      {bay.powerKw} kW · {bay.isActive ? 'Online' : 'Offline'}
                    </div>
                  </div>

                  <div className="relative h-10 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] overflow-hidden">
                    {baySlots.length === 0 ? (
                      <div className="flex h-full items-center px-3 text-[11px] text-[var(--text-secondary)]">
                        {bay.isActive ? 'No sessions assigned' : 'Bay offline (simulated)'}
                      </div>
                    ) : (
                      baySlots.map((slot) => {
                        const start = Math.max(opStartMin, slot.scheduledStartMin ?? opStartMin);
                        const end = Math.min(opEndMin, slot.scheduledEndMin ?? opStartMin);
                        const leftPct = ((start - opStartMin) / totalSpanMin) * 100;
                        const widthPct = Math.max(4, ((end - start) / totalSpanMin) * 100);
                        return (
                          <div
                            key={slot.requestId}
                            title={`${slot.requestCode} · ${slot.vehicleLabel} (${slot.scheduledStartTime}–${slot.scheduledEndTime})`}
                            className="absolute top-1 bottom-1 flex items-center overflow-hidden rounded-lg bg-[#065f46] dark:bg-[#059669] px-1.5 text-[10px] font-medium text-white border border-white/25 tabular-nums transition-all hover:brightness-110"
                            style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          >
                            <span className="truncate">
                              {slot.requestCode} ({slot.scheduledStartTime})
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Hourly Load & Deterministic Pipeline */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 glass-card hover-lift rounded-2xl p-5">
          <h2 className="text-base font-semibold">Simultaneous Grid Load vs. Capacity Ceiling</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Total concurrent power never exceeds {plannerConfig.availableCapacityKw} kW.
          </p>
          <div className="mt-4 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={allocationResult.hourlyLoad}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,185,129,0.14)" />
                <XAxis dataKey="hourLabel" tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                <YAxis tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} unit=" kW" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface-solid)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                    borderRadius: '0.75rem',
                  }}
                  labelStyle={{ color: 'var(--text-primary)', fontWeight: 600 }}
                  itemStyle={{ color: 'var(--text-primary)' }}
                />
                <ReferenceLine
                  y={plannerConfig.availableCapacityKw}
                  stroke="#dc2626"
                  strokeDasharray="4 4"
                />
                <Bar
                  dataKey="scheduledPowerKw"
                  name="Scheduled Peak Draw (kW)"
                  fill="#00b875"
                  radius={[8, 8, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 glass-card rounded-2xl p-5">
          <h2 className="text-base font-semibold">Deterministic Rule Pipeline</h2>
          <ol className="mt-3 space-y-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            {allocationResult.algorithmSteps.map((step) => (
              <li
                key={step}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 py-2"
              >
                {step}
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Transparent Decision Log */}
      <section className="glass-card rounded-2xl p-5 sm:p-6">
        <h2 className="text-base font-semibold">
          Allocation Decisions ({allocationResult.decisions.length})
        </h2>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Every decision is deterministic, reproducible, and accompanied by a plain-English rationale.
        </p>

        {allocationResult.decisions.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-sm text-[var(--text-secondary)]">
            No charging requests in queue.
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {allocationResult.decisions.map((decision) => (
              <article
                key={decision.requestId}
                className="hover-lift rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[var(--accent)]">
                      {decision.requestCode}
                    </span>
                    <h3 className="text-sm font-semibold">{decision.vehicleLabel}</h3>
                    <VehicleBadge type={decision.vehicleType} />
                    <StatusBadge status={decision.outcome} />
                    <UrgencyBadge level={decision.urgencyLevel} />
                  </div>

                  <div className="flex items-center gap-3 text-xs tabular-nums text-[var(--text-secondary)]">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Priority {decision.priorityScore}
                    </span>
                    <span>
                      Wait {decision.waitingMinutes}m · {decision.estimatedEnergyKwh} kWh
                    </span>
                  </div>
                </div>

                {decision.outcome === 'scheduled' && decision.chargerName && (
                  <div className="mt-1.5 text-xs font-medium text-[var(--accent)] tabular-nums">
                    {decision.chargerName} · {decision.scheduledStartTime}–{decision.scheduledEndTime}
                    {decision.effectivePowerKw ? ` (${decision.effectivePowerKw} kW draw)` : ''}
                  </div>
                )}

                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {decision.explanation}
                </p>

                {decision.alternative && (
                  <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
                    <strong>Suggested Alternative:</strong> {decision.alternative}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
