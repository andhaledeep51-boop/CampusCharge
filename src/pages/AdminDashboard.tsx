import { useId, useMemo, useState } from 'react';
import {
  ArrowRight,
  Power,
  Search,
  Sliders,
  Trash2,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StatusBadge, UrgencyBadge, VehicleBadge } from '../components/StatusBadges';
import { AnimatedProgressBar, useCountUp, VehicleSvg } from '../components/Visuals';
import { useCampusCharge } from '../context/CampusChargeContext';
import { VEHICLE_SPECS } from '../data/presets';
import { formatInr, roundTo } from '../services/timeUtils';
import type { RequestStatus } from '../types/campusCharge';

const VEHICLE_BAR_COLORS = ['#00b875', '#065f46', '#6ee7b7'];

export function AdminDashboard() {
  const {
    requests,
    chargers,
    plannerConfig,
    plannerResult,
    allocationResult,
    setCurrentPage,
    cancelRequest,
    markRequestCompleted,
    toggleChargerActive,
  } = useCampusCharge();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RequestStatus>('all');
  const tableTitleId = useId();

  const activeQueueRequests = useMemo(
    () =>
      requests.filter(
        (r) => r.status === 'scheduled' || r.status === 'pending' || r.status === 'unfulfillable'
      ),
    [requests]
  );

  const nonCancelledRequests = useMemo(
    () => requests.filter((r) => r.status !== 'cancelled'),
    [requests]
  );

  const totalDemandKwh = useMemo(
    () =>
      roundTo(
        nonCancelledRequests.reduce((s, r) => s + r.calculated.energyRequiredKwh, 0),
        2
      ),
    [nonCancelledRequests]
  );

  const estimatedQueueCostInr = useMemo(
    () => roundTo(totalDemandKwh * plannerConfig.electricityTariffInr, 0),
    [totalDemandKwh, plannerConfig.electricityTariffInr]
  );

  const peakScheduledKw = useMemo(
    () => Math.max(0, ...allocationResult.hourlyLoad.map((h) => h.scheduledPowerKw)),
    [allocationResult.hourlyLoad]
  );

  const activeBaysCount = useMemo(
    () => chargers.filter((c) => c.isActive).length,
    [chargers]
  );

  const activeCountAnim = useCountUp(activeQueueRequests.length, 0);
  const peakLoadAnim = useCountUp(peakScheduledKw, 1);
  const queueCostAnim = useCountUp(estimatedQueueCostInr, 0);

  const vehicleDistribution = useMemo(() => {
    const counts = { scooter: 0, bike: 0, car: 0 };
    const kwh = { scooter: 0, bike: 0, car: 0 };
    for (const req of nonCancelledRequests) {
      counts[req.vehicleType] += 1;
      kwh[req.vehicleType] += req.calculated.energyRequiredKwh;
    }
    return [
      {
        name: VEHICLE_SPECS.scooter.shortLabel,
        count: counts.scooter,
        energyKwh: roundTo(kwh.scooter, 2),
      },
      {
        name: VEHICLE_SPECS.bike.shortLabel,
        count: counts.bike,
        energyKwh: roundTo(kwh.bike, 2),
      },
      {
        name: VEHICLE_SPECS.car.shortLabel,
        count: counts.car,
        energyKwh: roundTo(kwh.car, 2),
      },
    ];
  }, [nonCancelledRequests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((r) => {
      const matchesStatus = statusFilter === 'all' || r.status === statusFilter;
      const matchesQuery =
        !q ||
        r.requestCode.toLowerCase().includes(q) ||
        r.vehicleLabel.toLowerCase().includes(q) ||
        r.vehicleType.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [requests, searchQuery, statusFilter]);

  return (
    <div className="space-y-7">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Administration Dashboard
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Simulated campus operational overview combining student requests, bay capacity, and projected electricity expenditure.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCurrentPage('planner')}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#065f46] px-4 py-2 text-xs font-medium text-white hover:bg-[#044e3a] dark:bg-[#059669]"
          >
            <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Infrastructure Planner</span>
          </button>
          <button
            type="button"
            onClick={() => setCurrentPage('allocation')}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
          >
            <span>Allocation Timeline</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Bento KPI Row */}
      <section aria-label="Operational Summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="bento-hero-card animate-stagger stagger-1 rounded-2xl p-5">
          <div className="text-xs font-medium text-emerald-100/85">
            Active Charging Requests
          </div>
          <div className="mt-2 text-3xl font-bold tabular-nums text-white">
            {activeCountAnim} Active
          </div>
          <div className="mt-1 text-xs text-emerald-100/85 tabular-nums">
            {allocationResult.scheduledCount} assigned · {allocationResult.unfulfillableCount} unfulfillable
          </div>
        </div>

        <div className="glass-card hover-lift animate-stagger stagger-2 rounded-2xl p-5">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Available Charging Points (Sim)
          </div>
          <div className="mt-2 text-3xl font-bold tabular-nums">
            {activeBaysCount} / {chargers.length} Online
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
            Pilot target: {plannerResult.pilotRecommendedScooterPoints}S + {plannerResult.pilotRecommendedCarPoints}C AC
          </div>
        </div>

        <div className="glass-card hover-lift animate-stagger stagger-3 rounded-2xl p-5">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Scheduled Electrical Load
          </div>
          <div className="mt-2 text-3xl font-bold tabular-nums">
            {peakLoadAnim} kW{' '}
            <span className="text-sm font-normal text-[var(--text-secondary)]">
              / {plannerConfig.availableCapacityKw} kW
            </span>
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
            Safe headroom ceiling: {plannerResult.safeUsableCapacityKw} kW
          </div>
        </div>

        <div className="glass-card hover-lift animate-stagger stagger-4 rounded-2xl p-5">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Est. Electricity Expenditure
          </div>
          <div className="mt-2 text-3xl font-bold tabular-nums">
            ₹{queueCostAnim}{' '}
            <span className="text-xs font-normal text-[var(--text-secondary)]">queue</span>
          </div>
          <div className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
            Planner monthly opex: {formatInr(plannerResult.estimatedMonthlyOperatingCostInr)}/mo
          </div>
        </div>
      </section>

      {/* Bento Charts Row */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 glass-card hover-lift rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">Scheduled Load vs. Electrical Capacity</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Simulated hourly peak kW across {plannerConfig.operatingStartHour}:00–{plannerConfig.operatingEndHour}:00
              </p>
            </div>
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-2.5 py-0.5 text-xs font-medium text-[var(--text-secondary)] tabular-nums">
              Limit: {plannerConfig.availableCapacityKw} kW
            </span>
          </div>

          <div className="mt-4 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={allocationResult.hourlyLoad}
                margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
              >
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
                  formatter={(value) => [`${value} kW`, 'Scheduled Peak Load']}
                />
                <ReferenceLine
                  y={plannerConfig.availableCapacityKw}
                  stroke="#dc2626"
                  strokeDasharray="4 4"
                  label={{
                    value: 'Capacity Limit',
                    fill: '#dc2626',
                    fontSize: 11,
                    position: 'insideTopRight',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="scheduledPowerKw"
                  stroke="#00b875"
                  fill="#00b875"
                  fillOpacity={0.18}
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 glass-card hover-lift rounded-2xl p-5">
          <h2 className="text-base font-semibold">Charging Demand by Vehicle Type</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Simulated demand distribution ({totalDemandKwh} kWh total across {nonCancelledRequests.length} requests)
          </p>

          <div className="mt-4 h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={vehicleDistribution}
                margin={{ top: 10, right: 10, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,185,129,0.14)" />
                <XAxis dataKey="name" tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface-solid)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                    borderRadius: '0.75rem',
                  }}
                  labelStyle={{ color: 'var(--text-primary)', fontWeight: 600 }}
                  itemStyle={{ color: 'var(--text-primary)' }}
                  formatter={(val) => [`${val} requests`, 'Requests']}
                />
                <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                  {vehicleDistribution.map((entry, idx) => (
                    <Cell key={entry.name} fill={VEHICLE_BAR_COLORS[idx % VEHICLE_BAR_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
            {vehicleDistribution.map((v) => (
              <div
                key={v.name}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-2 py-2"
              >
                <dt className="text-[var(--text-secondary)]">{v.name}</dt>
                <dd className="mt-0.5 font-semibold tabular-nums">
                  {v.count} ({v.energyKwh} kWh)
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Simulated Bay Inventory with Animated Progress Bars */}
      <section className="glass-card rounded-2xl p-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold">Simulated Charging Points</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Toggle simulated bays online/offline to verify fault fallback. Note: bay telemetry is simulated locally, not live hardware data.
            </p>
          </div>
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
            Simulated Pilot Inventory
          </span>
        </div>

        <div className="mt-4 grid gap-3.5 md:grid-cols-2">
          {chargers.map((bay) => {
            const util = allocationResult.chargerUtilization.find(
              (u) => u.chargerId === bay.id
            );
            const pct = util?.utilizationPct ?? 0;
            const isCarBay = bay.id === 'bay-ac-car' || bay.powerKw >= 7.4;

            return (
              <div
                key={bay.id}
                className="hover-lift rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-4 space-y-3"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="text-[var(--accent)]">
                      <VehicleSvg type={isCarBay ? 'car' : 'scooter'} className="h-5 w-7" />
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">{bay.name}</span>
                        <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 px-2 py-0.5 text-[11px] font-medium tabular-nums">
                          {bay.powerKw} kW
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                            bay.isActive ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {bay.isActive && (
                            <span className="h-1.5 w-1.5 rounded-full bg-[#00b875] active-dot-glow" aria-hidden="true" />
                          )}
                          {bay.isActive ? 'Online (Sim)' : 'Offline (Sim)'}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--text-secondary)] tabular-nums">
                        {bay.location} · {util?.assignedSessions ?? 0} session(s) · {util?.energyDeliveredKwh ?? 0} kWh
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-pressed={bay.isActive}
                    onClick={() => toggleChargerActive(bay.id)}
                    className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-elevated)]"
                  >
                    <Power className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{bay.isActive ? 'Set Offline' : 'Set Online'}</span>
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
                    <span>Simulated utilization</span>
                    <span className="font-semibold text-[var(--text-primary)]">{bay.isActive ? `${pct}%` : '0%'}</span>
                  </div>
                  <AnimatedProgressBar
                    percent={bay.isActive ? pct : 0}
                    tone={pct > 80 ? 'amber' : 'emerald'}
                    heightClass="h-2"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Request Management Table */}
      <section className="glass-card rounded-2xl p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id={tableTitleId} className="text-base font-semibold">
              Charging Request Queue ({filteredRequests.length})
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Manage simulated commuter requests and inspect slot assignments.
            </p>
          </div>

          <div role="search">
            <form onSubmit={(e) => e.preventDefault()} className="flex flex-wrap items-center gap-2">
              <label htmlFor="admin-req-search" className="visually-hidden">
                Search requests
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]"
                  aria-hidden="true"
                />
                <input
                  id="admin-req-search"
                  type="search"
                  placeholder="Search code or vehicle..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="min-h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] pl-8 pr-3 text-xs"
                />
              </div>

              <label htmlFor="admin-status-filter" className="visually-hidden">
                Filter by status
              </label>
              <select
                id="admin-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | RequestStatus)}
                className="min-h-9 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 text-xs"
              >
                <option value="all">All Statuses</option>
                <option value="scheduled">Slot Assigned</option>
                <option value="unfulfillable">Unfulfillable</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </form>
          </div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby={tableTitleId}
          className="table-wrapper mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)]"
        >
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <caption className="visually-hidden">
              Simulated campus charging request queue
            </caption>
            <thead className="bg-[var(--bg-elevated)]/70 text-[var(--text-secondary)]">
              <tr>
                <th scope="col" className="px-3.5 py-2.5 font-medium">Request</th>
                <th scope="col" className="px-3.5 py-2.5 font-medium">Type</th>
                <th scope="col" className="px-3.5 py-2.5 font-medium">Battery / Trip</th>
                <th scope="col" className="px-3.5 py-2.5 font-medium">Energy / Cost</th>
                <th scope="col" className="px-3.5 py-2.5 font-medium">Urgency</th>
                <th scope="col" className="px-3.5 py-2.5 font-medium">Assigned Slot</th>
                <th scope="col" className="px-3.5 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[var(--text-secondary)]">
                    No matching charging requests found.
                  </td>
                </tr>
              ) : (
                filteredRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-[var(--bg-elevated)]/40">
                    <th scope="row" className="px-3.5 py-3 font-medium">
                      <div className="font-mono text-[var(--accent)]">{req.requestCode}</div>
                      <div className="font-semibold text-[var(--text-primary)]">{req.vehicleLabel}</div>
                      <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                        {req.arrivalTime}–{req.departureTime} · Wait {req.waitingMinutes}m
                      </div>
                    </th>
                    <td className="px-3.5 py-3">
                      <VehicleBadge type={req.vehicleType} />
                    </td>
                    <td className="px-3.5 py-3 tabular-nums">
                      <div>{req.currentBatteryPct}% ({req.estimatedRemainingRangeKm} km)</div>
                      <div className="text-[var(--text-secondary)]">Return {req.returnJourneyDistanceKm} km</div>
                    </td>
                    <td className="px-3.5 py-3 tabular-nums">
                      <div className="font-medium">{req.calculated.energyRequiredKwh} kWh</div>
                      <div className="text-[var(--text-secondary)]">
                        {formatInr(req.calculated.estimatedCostInr, 2)} · {req.calculated.estimatedDurationMin}m @ {req.calculated.effectivePowerKw} kW
                      </div>
                    </td>
                    <td className="px-3.5 py-3">
                      <UrgencyBadge
                        level={req.calculated.urgencyLevel}
                        score={req.calculated.urgencyScore}
                      />
                    </td>
                    <td className="px-3.5 py-3">
                      <StatusBadge status={req.status} />
                      {req.assignedChargerName && (
                        <div className="mt-1 text-[11px] text-[var(--text-secondary)] tabular-nums">
                          {req.assignedChargerName} ({req.scheduledStartTime}–{req.scheduledEndTime})
                        </div>
                      )}
                    </td>
                    <td className="px-3.5 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {req.status === 'scheduled' && (
                          <button
                            type="button"
                            onClick={() => markRequestCompleted(req.id)}
                            aria-label={`Mark ${req.requestCode} completed`}
                            className="min-h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--bg-elevated)]"
                          >
                            Complete
                          </button>
                        )}
                        {(req.status === 'pending' ||
                          req.status === 'scheduled' ||
                          req.status === 'unfulfillable') && (
                          <button
                            type="button"
                            onClick={() => cancelRequest(req.id)}
                            aria-label={`Cancel ${req.requestCode}`}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-2.5 py-1 text-[11px] font-medium hover:border-rose-400 hover:text-rose-600 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            <span>Cancel</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
