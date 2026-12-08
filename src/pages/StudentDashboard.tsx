import { FormEvent, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Trash2,
} from 'lucide-react';
import { ChargerBadge, StatusBadge, UrgencyBadge, VehicleBadge } from '../components/StatusBadges';
import { AnimatedProgressBar, BatteryRing, VehicleSvg } from '../components/Visuals';
import { useCampusCharge } from '../context/CampusChargeContext';
import { CHARGER_SPECS, VEHICLE_MODEL_PRESETS, VEHICLE_SPECS } from '../data/presets';
import { calculateEnergyAndUrgency } from '../services/energyCalculator';
import { formatInr, parseNumberInput } from '../services/timeUtils';
import { validateChargingRequest } from '../services/validation';
import type { ChargerType, ChargingRequestInput, VehicleType } from '../types/campusCharge';

const INITIAL_FORM: ChargingRequestInput = {
  vehicleLabel: 'Ather 450X · Student Bay',
  vehicleType: 'scooter',
  batteryCapacityKwh: 3.7,
  maxVehicleChargeKw: 1.5,
  currentBatteryPct: 32,
  estimatedRemainingRangeKm: 30,
  returnJourneyDistanceKm: 34,
  arrivalTime: '09:00',
  departureTime: '13:30',
  preferredChargerType: 'slow_ac',
};

export function StudentDashboard() {
  const { requests, plannerConfig, submitChargingRequest, cancelRequest } = useCampusCharge();

  const [bookingStep, setBookingStep] = useState<1 | 2 | 3>(1);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('ather-450x');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [form, setForm] = useState<ChargingRequestInput>(INITIAL_FORM);
  const [touched, setTouched] = useState<Partial<Record<keyof ChargingRequestInput, boolean>>>({});
  const [submittedAttempt, setSubmittedAttempt] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [historyFilter, setHistoryFilter] = useState<'active' | 'history' | 'all'>('all');

  const formHeadingId = useId();
  const advancedPanelId = useId();
  const errorSummaryRef = useRef<HTMLDivElement>(null);

  const validation = useMemo(() => validateChargingRequest(form), [form]);
  const liveEstimate = useMemo(
    () =>
      calculateEnergyAndUrgency(
        form,
        plannerConfig.electricityTariffInr,
        plannerConfig.chargingEfficiencyPct
      ),
    [form, plannerConfig.electricityTariffInr, plannerConfig.chargingEfficiencyPct]
  );

  const visibleError = (field: keyof ChargingRequestInput) =>
    touched[field] || submittedAttempt ? validation.errors[field] : undefined;

  const activeSpec = VEHICLE_SPECS[form.vehicleType];

  const handleSelectModelPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    const preset = VEHICLE_MODEL_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setForm((prev) => ({
      ...prev,
      vehicleLabel: preset.name.split(' (')[0] ?? prev.vehicleLabel,
      vehicleType: preset.vehicleType,
      batteryCapacityKwh: preset.batteryCapacityKwh,
      maxVehicleChargeKw: preset.maxVehicleChargeKw,
      estimatedRemainingRangeKm: Math.round(
        preset.typicalRangeKm * (prev.currentBatteryPct / 100)
      ),
      preferredChargerType: preset.preferredChargerType,
    }));
  };

  const handleVehicleTypeChange = (vehicleType: VehicleType) => {
    setSelectedPresetId('custom');
    const spec = VEHICLE_SPECS[vehicleType];
    setForm((prev) => ({
      ...prev,
      vehicleType,
      batteryCapacityKwh: spec.defaultBatteryKwh,
      maxVehicleChargeKw: spec.maxVehicleChargeKw,
      estimatedRemainingRangeKm: Math.round(
        spec.defaultMaxRangeKm * (prev.currentBatteryPct / 100)
      ),
      preferredChargerType: spec.supportedChargers.includes(prev.preferredChargerType)
        ? prev.preferredChargerType
        : (spec.supportedChargers[0] ?? 'slow_ac'),
    }));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmittedAttempt(true);

    if (!validation.isValid) {
      setStatusMessage(`Please fix ${validation.summary.length} form validation issue(s).`);
      errorSummaryRef.current?.focus();
      return;
    }

    const created = submitChargingRequest(form);
    if (created.status === 'scheduled') {
      setStatusMessage(
        `Request ${created.requestCode} assigned to ${created.assignedChargerName} (${created.scheduledStartTime}–${created.scheduledEndTime}).`
      );
    } else {
      setStatusMessage(
        `Request ${created.requestCode} could not fit before ${created.departureTime}. See details below.`
      );
    }
    setSubmittedAttempt(false);
    setTouched({});
  };

  const filteredRequests = useMemo(() => {
    if (historyFilter === 'active') {
      return requests.filter(
        (r) => r.status === 'pending' || r.status === 'scheduled' || r.status === 'unfulfillable'
      );
    }
    if (historyFilter === 'history') {
      return requests.filter((r) => r.status === 'completed' || r.status === 'cancelled');
    }
    return requests;
  }, [requests, historyFilter]);

  const step1HasErrors = Boolean(
    validation.errors.vehicleType ||
      validation.errors.batteryCapacityKwh ||
      validation.errors.maxVehicleChargeKw ||
      validation.errors.preferredChargerType
  );
  const step2HasErrors = Boolean(
    validation.errors.vehicleLabel ||
      validation.errors.currentBatteryPct ||
      validation.errors.estimatedRemainingRangeKm ||
      validation.errors.returnJourneyDistanceKm ||
      validation.errors.arrivalTime ||
      validation.errors.departureTime
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Request Campus Charging
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Book a simulated charging slot in three quick steps. Estimates account for your vehicle&apos;s onboard charging limit and campus tariff.
          </p>
        </div>
        <div className="glass-card rounded-xl px-3.5 py-2 text-xs text-[var(--text-secondary)]">
          Campus Tariff:{' '}
          <strong className="text-[var(--text-primary)] tabular-nums">
            {formatInr(plannerConfig.electricityTariffInr, 2)}/kWh
          </strong>
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-2.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--text-primary)]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Guided 3-Step Booking Panel */}
      <section className="glass-card animate-stagger stagger-1 rounded-2xl p-5 sm:p-7">
        <div className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-center sm:justify-between">
          <h2 id={formHeadingId} className="text-base font-semibold">
            Guided Slot Booking
          </h2>

          <nav aria-label="Booking Steps" className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 p-1">
            {(
              [
                { step: 1, title: '1. Select Vehicle' },
                { step: 2, title: '2. Requirements' },
                { step: 3, title: '3. Review & Request' },
              ] as const
            ).map(({ step, title }) => {
              const active = bookingStep === step;
              return (
                <button
                  key={step}
                  type="button"
                  aria-current={active ? 'step' : undefined}
                  onClick={() => setBookingStep(step)}
                  className={`min-h-9 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
                    active
                      ? 'bg-[#065f46] text-white shadow-xs dark:bg-[#059669]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {title}
                </button>
              );
            })}
          </nav>
        </div>

        {submittedAttempt && !validation.isValid && (
          <div
            ref={errorSummaryRef}
            tabIndex={-1}
            role="alert"
            className="mt-5 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100"
          >
            <div className="flex items-center gap-2 font-semibold">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Please review the following fields:</span>
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
              {validation.summary.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        <form
          aria-labelledby={formHeadingId}
          onSubmit={handleSubmit}
          noValidate
          className="mt-6 space-y-6"
        >
          {/* STEP 1: Select Vehicle */}
          <div hidden={bookingStep !== 1} className="space-y-5">
            <div>
              <h3 className="text-sm font-semibold">Step 1: Select Your Vehicle</h3>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Choose a common Indian EV preset or pick your vehicle category and customize specifications.
              </p>
            </div>

            <div>
              <span className="block text-xs font-medium text-[var(--text-secondary)]">
                Quick Indian EV Presets (Optional)
              </span>
              <div className="mt-2 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {VEHICLE_MODEL_PRESETS.map((preset) => {
                  const active = selectedPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectModelPreset(preset.id)}
                      className={`flex min-h-12 items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-xs'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-elevated)]'
                      }`}
                    >
                      <span className="shrink-0 text-[var(--accent)]">
                        <VehicleSvg type={preset.vehicleType} className="h-6 w-8" />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold">{preset.name}</div>
                        <div className="mt-0.5 text-[11px] text-[var(--text-secondary)] tabular-nums">
                          Max draw {preset.maxVehicleChargeKw} kW
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-xs font-medium text-[var(--text-secondary)]">
                Vehicle Category
              </legend>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {(['scooter', 'bike', 'car'] as VehicleType[]).map((type) => {
                  const spec = VEHICLE_SPECS[type];
                  const selected = form.vehicleType === type;
                  return (
                    <label
                      key={type}
                      className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors ${
                        selected
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-elevated)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="vehicleType"
                        value={type}
                        checked={selected}
                        onChange={() => handleVehicleTypeChange(type)}
                        className="h-4 w-4 accent-[#065f46]"
                      />
                      <div>
                        <span className="block text-xs font-semibold">{spec.label}</span>
                        <span className="block text-[11px] text-[var(--text-secondary)]">
                          Default limit {spec.maxVehicleChargeKw} kW
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {/* Expandable Advanced Settings */}
            <div className="border-t border-[var(--border-subtle)] pt-4">
              <button
                type="button"
                aria-expanded={showAdvanced}
                aria-controls={advancedPanelId}
                onClick={() => setShowAdvanced((p) => !p)}
                className="flex min-h-10 w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
              >
                <span>Advanced Settings (Battery Capacity, Vehicle Power Limit &amp; Charger Type)</span>
                {showAdvanced ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              {showAdvanced && (
                <div id={advancedPanelId} className="mt-4 space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="req-battery-cap" className="block text-xs font-medium">
                        Battery Capacity (kWh)
                      </label>
                      <span id="req-cap-hint" className="block text-[11px] text-[var(--text-secondary)]">
                        Allowed for {activeSpec.shortLabel}: {activeSpec.minBatteryKwh}–{activeSpec.maxBatteryKwh} kWh
                      </span>
                      <input
                        id="req-battery-cap"
                        name="batteryCapacityKwh"
                        type="number"
                        step="0.1"
                        required
                        value={Number.isNaN(form.batteryCapacityKwh) ? '' : form.batteryCapacityKwh}
                        aria-describedby="req-cap-hint req-cap-err"
                        aria-invalid={visibleError('batteryCapacityKwh') ? 'true' : undefined}
                        onBlur={() => setTouched((p) => ({ ...p, batteryCapacityKwh: true }))}
                        onChange={(e) => {
                          setSelectedPresetId('custom');
                          setForm((p) => ({
                            ...p,
                            batteryCapacityKwh: parseNumberInput(e.target.value),
                          }));
                        }}
                        className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm tabular-nums"
                      />
                      {visibleError('batteryCapacityKwh') && (
                        <p id="req-cap-err" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                          {visibleError('batteryCapacityKwh')}
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="req-max-charge-kw" className="block text-xs font-medium">
                        Vehicle Max Charge Acceptance (kW)
                      </label>
                      <span id="req-kw-hint" className="block text-[11px] text-[var(--text-secondary)]">
                        Onboard/portable charger limit ({activeSpec.minChargeKw}–{activeSpec.maxChargeKwLimit} kW)
                      </span>
                      <input
                        id="req-max-charge-kw"
                        name="maxVehicleChargeKw"
                        type="number"
                        step="0.05"
                        value={
                          form.maxVehicleChargeKw === undefined || Number.isNaN(form.maxVehicleChargeKw)
                            ? ''
                            : form.maxVehicleChargeKw
                        }
                        aria-describedby="req-kw-hint req-kw-err"
                        aria-invalid={visibleError('maxVehicleChargeKw') ? 'true' : undefined}
                        onBlur={() => setTouched((p) => ({ ...p, maxVehicleChargeKw: true }))}
                        onChange={(e) => {
                          setSelectedPresetId('custom');
                          setForm((p) => ({
                            ...p,
                            maxVehicleChargeKw: parseNumberInput(e.target.value),
                          }));
                        }}
                        className="mt-1 min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm tabular-nums"
                      />
                      {visibleError('maxVehicleChargeKw') && (
                        <p id="req-kw-err" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                          {visibleError('maxVehicleChargeKw')}
                        </p>
                      )}
                    </div>
                  </div>

                  <fieldset className="space-y-2">
                    <legend className="text-xs font-medium">Preferred Charging Point Type</legend>
                    <div className="grid gap-2.5 sm:grid-cols-3">
                      {(['slow_ac', 'fast_ac', 'dc_fast'] as ChargerType[]).map((chargerType) => {
                        const spec = CHARGER_SPECS[chargerType];
                        const isSupported = activeSpec.supportedChargers.includes(chargerType);
                        const selected = form.preferredChargerType === chargerType;
                        return (
                          <label
                            key={chargerType}
                            className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-xs ${
                              selected
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface-solid)]'
                            }`}
                          >
                            <input
                              type="radio"
                              name="preferredChargerType"
                              value={chargerType}
                              checked={selected}
                              onChange={() => {
                                setTouched((p) => ({ ...p, preferredChargerType: true }));
                                setForm((p) => ({ ...p, preferredChargerType: chargerType }));
                              }}
                              className="mt-0.5 h-4 w-4 accent-[#065f46]"
                            />
                            <div>
                              <span className="block font-semibold">{spec.label}</span>
                              <span
                                className={`block text-[11px] ${
                                  isSupported
                                    ? 'text-[var(--text-secondary)]'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {isSupported ? 'Compatible' : `Not supported by ${activeSpec.shortLabel}`}
                              </span>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                    {visibleError('preferredChargerType') && (
                      <p className="text-xs text-rose-600 dark:text-rose-400">
                        {visibleError('preferredChargerType')}
                      </p>
                    )}
                  </fieldset>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2">
              {step1HasErrors ? (
                <span className="text-xs text-rose-600 dark:text-rose-400">
                  Fix vehicle configuration issues in Advanced Settings before continuing.
                </span>
              ) : (
                <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                  Selected: {form.batteryCapacityKwh} kWh pack · Effective limit {liveEstimate.effectivePowerKw} kW
                </span>
              )}
              <button
                type="button"
                onClick={() => setBookingStep(2)}
                className="min-h-10 rounded-xl bg-[#065f46] px-4 py-2 text-xs font-medium text-white hover:bg-[#044e3a] dark:bg-[#059669]"
              >
                Continue to Requirements
              </button>
            </div>
          </div>

          {/* STEP 2: Charging Requirements */}
          <div hidden={bookingStep !== 2} className="space-y-5">
            <div>
              <h3 className="text-sm font-semibold">Step 2: Charging Requirements &amp; Campus Timing</h3>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Enter your current battery level, return commute distance, and campus arrival/departure window.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="req-vehicle-label" className="block text-xs font-medium">
                  Vehicle Label / Tag <span aria-hidden="true" className="text-rose-600">*</span>
                </label>
                <span id="req-label-hint" className="block text-[11px] text-[var(--text-secondary)]">
                  Non-personal identifier (e.g., Ather 450X · Mech)
                </span>
                <input
                  id="req-vehicle-label"
                  name="vehicleLabel"
                  type="text"
                  required
                  maxLength={40}
                  value={form.vehicleLabel}
                  aria-describedby="req-label-hint req-label-err"
                  aria-invalid={visibleError('vehicleLabel') ? 'true' : undefined}
                  onBlur={() => setTouched((p) => ({ ...p, vehicleLabel: true }))}
                  onChange={(e) => setForm((p) => ({ ...p, vehicleLabel: e.target.value }))}
                  className="mt-1 min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm"
                />
                {visibleError('vehicleLabel') && (
                  <p id="req-label-err" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {visibleError('vehicleLabel')}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="req-soc" className="block text-xs font-medium">
                  Current Battery (%) <span aria-hidden="true" className="text-rose-600">*</span>
                </label>
                <span className="block text-[11px] text-[var(--text-secondary)]">
                  State of charge on arrival (0–99%)
                </span>
                <input
                  id="req-soc"
                  name="currentBatteryPct"
                  type="number"
                  step="1"
                  required
                  value={Number.isNaN(form.currentBatteryPct) ? '' : form.currentBatteryPct}
                  aria-invalid={visibleError('currentBatteryPct') ? 'true' : undefined}
                  aria-describedby="req-soc-err"
                  onBlur={() => setTouched((p) => ({ ...p, currentBatteryPct: true }))}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      currentBatteryPct: parseNumberInput(e.target.value),
                    }))
                  }
                  className="mt-1 min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm tabular-nums"
                />
                {visibleError('currentBatteryPct') && (
                  <p id="req-soc-err" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {visibleError('currentBatteryPct')}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="req-rem-range" className="block text-xs font-medium">
                  Estimated Remaining Range (km) <span aria-hidden="true" className="text-rose-600">*</span>
                </label>
                <input
                  id="req-rem-range"
                  name="estimatedRemainingRangeKm"
                  type="number"
                  step="1"
                  required
                  value={
                    Number.isNaN(form.estimatedRemainingRangeKm)
                      ? ''
                      : form.estimatedRemainingRangeKm
                  }
                  aria-invalid={visibleError('estimatedRemainingRangeKm') ? 'true' : undefined}
                  aria-describedby="req-range-err"
                  onBlur={() => setTouched((p) => ({ ...p, estimatedRemainingRangeKm: true }))}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      estimatedRemainingRangeKm: parseNumberInput(e.target.value),
                    }))
                  }
                  className="mt-1 min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm tabular-nums"
                />
                {visibleError('estimatedRemainingRangeKm') && (
                  <p id="req-range-err" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {visibleError('estimatedRemainingRangeKm')}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="req-return-dist" className="block text-xs font-medium">
                  Return Trip Distance (km) <span aria-hidden="true" className="text-rose-600">*</span>
                </label>
                <input
                  id="req-return-dist"
                  name="returnJourneyDistanceKm"
                  type="number"
                  step="1"
                  required
                  value={
                    Number.isNaN(form.returnJourneyDistanceKm)
                      ? ''
                      : form.returnJourneyDistanceKm
                  }
                  aria-invalid={visibleError('returnJourneyDistanceKm') ? 'true' : undefined}
                  aria-describedby="req-return-err"
                  onBlur={() => setTouched((p) => ({ ...p, returnJourneyDistanceKm: true }))}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      returnJourneyDistanceKm: parseNumberInput(e.target.value),
                    }))
                  }
                  className="mt-1 min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm tabular-nums"
                />
                {visibleError('returnJourneyDistanceKm') && (
                  <p id="req-return-err" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {visibleError('returnJourneyDistanceKm')}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="req-arrival" className="block text-xs font-medium">
                  Arrival Time <span aria-hidden="true" className="text-rose-600">*</span>
                </label>
                <input
                  id="req-arrival"
                  name="arrivalTime"
                  type="time"
                  required
                  value={form.arrivalTime}
                  aria-invalid={visibleError('arrivalTime') ? 'true' : undefined}
                  aria-describedby="req-arrival-err"
                  onBlur={() => setTouched((p) => ({ ...p, arrivalTime: true }))}
                  onChange={(e) => setForm((p) => ({ ...p, arrivalTime: e.target.value }))}
                  className="mt-1 min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm tabular-nums"
                />
                {visibleError('arrivalTime') && (
                  <p id="req-arrival-err" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {visibleError('arrivalTime')}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="req-departure" className="block text-xs font-medium">
                  Departure Deadline <span aria-hidden="true" className="text-rose-600">*</span>
                </label>
                <input
                  id="req-departure"
                  name="departureTime"
                  type="time"
                  required
                  value={form.departureTime}
                  aria-invalid={visibleError('departureTime') ? 'true' : undefined}
                  aria-describedby="req-dep-err"
                  onBlur={() => setTouched((p) => ({ ...p, departureTime: true }))}
                  onChange={(e) => setForm((p) => ({ ...p, departureTime: e.target.value }))}
                  className="mt-1 min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm tabular-nums"
                />
                {visibleError('departureTime') && (
                  <p id="req-dep-err" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {visibleError('departureTime')}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBookingStep(1)}
                className="min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setBookingStep(3)}
                className="min-h-10 rounded-xl bg-[#065f46] px-4 py-2 text-xs font-medium text-white hover:bg-[#044e3a] dark:bg-[#059669]"
              >
                Review &amp; Request Slot
              </button>
            </div>
          </div>

          {/* STEP 3: Review and Request Slot (with Animated Battery Ring) */}
          <div hidden={bookingStep !== 3} className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Step 3: Review Estimate &amp; Request Slot</h3>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Calculated using your vehicle&apos;s {liveEstimate.vehicleLimitKw} kW limit on {CHARGER_SPECS[form.preferredChargerType].label} ({Math.round(liveEstimate.efficiencyUsed * 100)}% efficiency).
                </p>
              </div>
              <UrgencyBadge level={liveEstimate.urgencyLevel} score={liveEstimate.urgencyScore} />
            </div>

            <div className="grid gap-5 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-4 flex flex-col items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-5 text-center">
                <BatteryRing
                  percent={liveEstimate.targetBatteryPct}
                  size={140}
                  strokeWidth={11}
                  showBoltTop
                  isActive
                />
                <div className="mt-2 text-xs font-medium text-[var(--text-secondary)] tabular-nums">
                  Target Battery ({form.currentBatteryPct || 0}% → {liveEstimate.targetBatteryPct}%)
                </div>
              </div>

              <dl className="lg:col-span-8 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3.5">
                  <dt className="text-xs text-[var(--text-secondary)]">Required Energy</dt>
                  <dd className="mt-1 text-xl font-semibold tabular-nums">
                    {liveEstimate.energyRequiredKwh} kWh
                  </dd>
                  <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    Net {liveEstimate.batteryEnergyNeededKwh} kWh added
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3.5">
                  <dt className="text-xs text-[var(--text-secondary)]">Estimated Charging Time</dt>
                  <dd className="mt-1 text-xl font-semibold tabular-nums">
                    {liveEstimate.estimatedDurationMin} min
                  </dd>
                  <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    Effective draw {liveEstimate.effectivePowerKw} kW
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3.5">
                  <dt className="text-xs text-[var(--text-secondary)]">Estimated Electricity Cost</dt>
                  <dd className="mt-1 text-xl font-semibold tabular-nums">
                    {formatInr(liveEstimate.estimatedCostInr, 2)}
                  </dd>
                  <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    @ {formatInr(plannerConfig.electricityTariffInr, 2)}/kWh
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3.5">
                  <dt className="text-xs text-[var(--text-secondary)]">Return Range Margin</dt>
                  <dd
                    className={`mt-1 text-xl font-semibold tabular-nums ${
                      liveEstimate.rangeDeficitKm > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-[var(--accent)]'
                    }`}
                  >
                    {liveEstimate.rangeDeficitKm > 0
                      ? `-${liveEstimate.rangeDeficitKm} km short`
                      : 'Covered'}
                  </dd>
                  <div className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    Stay: {form.arrivalTime}–{form.departureTime}
                  </div>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Urgency explanation:</strong>{' '}
              {liveEstimate.urgencyExplanation}
            </div>

            {step2HasErrors && (
              <p className="text-xs text-rose-600 dark:text-rose-400">
                Some details in Step 2 need correction before submitting.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBookingStep(2)}
                className="min-h-10 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
              >
                Back to Requirements
              </button>
              <button
                type="submit"
                className="min-h-11 rounded-xl bg-[#065f46] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#044e3a] dark:bg-[#059669]"
              >
                Request Simulated Charging Slot
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Slot Assignments & History */}
      <section className="glass-card animate-stagger stagger-2 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold">
              Charging Requests &amp; Assigned Slots ({filteredRequests.length})
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Includes pre-loaded demo requests and your browser-local submissions.
            </p>
          </div>

          <div className="flex flex-wrap gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 p-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'active', label: 'Active Queue' },
                { id: 'history', label: 'History' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={historyFilter === tab.id}
                onClick={() => setHistoryFilter(tab.id)}
                className={`min-h-8 rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                  historyFilter === tab.id
                    ? 'bg-[#065f46] text-white dark:bg-[#059669]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredRequests.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-sm text-[var(--text-secondary)]">
            No requests match this filter.
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {filteredRequests.map((req) => {
              const canCancel =
                req.status === 'pending' ||
                req.status === 'scheduled' ||
                req.status === 'unfulfillable';
              return (
                <article
                  key={req.id}
                  className="hover-lift rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-2 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[var(--accent)]">
                          <VehicleSvg type={req.vehicleType} className="h-4 w-6" />
                        </span>
                        <span className="font-mono text-xs font-semibold text-[var(--accent)]">
                          {req.requestCode}
                        </span>
                        <h3 className="text-sm font-semibold">{req.vehicleLabel}</h3>
                        <VehicleBadge type={req.vehicleType} />
                        <ChargerBadge type={req.preferredChargerType} />
                        <StatusBadge status={req.status} />
                        <UrgencyBadge
                          level={req.calculated.urgencyLevel}
                          score={req.calculated.urgencyScore}
                        />
                        {req.isSample && (
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            · Demo
                          </span>
                        )}
                      </div>

                      <div className="max-w-md space-y-1">
                        <div className="flex justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
                          <span>Battery: {req.currentBatteryPct}% → {req.calculated.targetBatteryPct}%</span>
                          <span>{req.calculated.energyRequiredKwh} kWh</span>
                        </div>
                        <AnimatedProgressBar
                          percent={req.currentBatteryPct}
                          tone={req.currentBatteryPct < 20 ? 'rose' : 'emerald'}
                          heightClass="h-1.5"
                        />
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)] tabular-nums">
                        <span>Range: {req.estimatedRemainingRangeKm} km / Return {req.returnJourneyDistanceKm} km</span>
                        <span>Window: {req.arrivalTime}–{req.departureTime}</span>
                        <span>Est. Time: {req.calculated.estimatedDurationMin} min @ {req.calculated.effectivePowerKw} kW</span>
                        <span>Cost: {formatInr(req.calculated.estimatedCostInr, 2)}</span>
                        <span>Wait: {req.waitingMinutes}m</span>
                      </div>

                      {req.status === 'scheduled' && req.assignedChargerName && (
                        <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 text-xs">
                          <strong>Assigned Slot:</strong> {req.assignedChargerName} ·{' '}
                          <span className="font-semibold tabular-nums">
                            {req.scheduledStartTime}–{req.scheduledEndTime}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-[var(--text-secondary)]">
                            {req.allocationExplanation}
                          </span>
                        </div>
                      )}

                      {req.status === 'unfulfillable' && (
                        <div className="space-y-1 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100">
                          <div>{req.unfulfillableReason}</div>
                          {req.suggestedAlternative && (
                            <div>
                              <strong>Alternative:</strong> {req.suggestedAlternative}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => {
                          cancelRequest(req.id);
                          setStatusMessage(`Cancelled request ${req.requestCode}.`);
                        }}
                        aria-label={`Cancel request ${req.requestCode} for ${req.vehicleLabel}`}
                        className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-rose-400 hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Cancel</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
