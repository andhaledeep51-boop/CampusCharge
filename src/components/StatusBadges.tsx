import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  XCircle,
} from 'lucide-react';
import { CHARGER_SPECS, VEHICLE_SPECS } from '../data/presets';
import type {
  ChargerType,
  RequestStatus,
  UrgencyLevel,
  VehicleType,
} from '../types/campusCharge';

export function UrgencyBadge({ level, score }: { level: UrgencyLevel; score?: number }) {
  const styles: Record<UrgencyLevel, { cls: string; label: string; Icon: typeof AlertCircle }> = {
    critical: {
      cls: 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200',
      label: 'Critical',
      Icon: AlertCircle,
    },
    high: {
      cls: 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200',
      label: 'High',
      Icon: AlertTriangle,
    },
    moderate: {
      cls: 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]',
      label: 'Moderate',
      Icon: Info,
    },
    low: {
      cls: 'border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] text-[var(--text-secondary)]',
      label: 'Low',
      Icon: CheckCircle2,
    },
  };

  const { cls, label, Icon } = styles[level];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${cls}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>
        {label}
        {score !== undefined ? ` · ${score}` : ''}
      </span>
    </span>
  );
}

export function StatusBadge({ status }: { status: RequestStatus }) {
  const map: Record<RequestStatus, { cls: string; label: string; Icon: typeof Clock }> = {
    scheduled: {
      cls: 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]',
      label: 'Slot Assigned',
      Icon: CheckCircle2,
    },
    pending: {
      cls: 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]',
      label: 'Pending',
      Icon: Clock,
    },
    unfulfillable: {
      cls: 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200',
      label: 'Unfulfillable',
      Icon: AlertCircle,
    },
    completed: {
      cls: 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
      label: 'Completed',
      Icon: CheckCircle2,
    },
    cancelled: {
      cls: 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]',
      label: 'Cancelled',
      Icon: XCircle,
    },
  };

  const { cls, label, Icon } = map[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${cls}`}
    >
      {status === 'scheduled' ? (
        <span className="h-1.5 w-1.5 rounded-full bg-[#00b875] active-dot-glow" aria-hidden="true" />
      ) : (
        <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      )}
      <span>{label}</span>
    </span>
  );
}

export function VehicleBadge({ type }: { type: VehicleType }) {
  return (
    <span className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
      {VEHICLE_SPECS[type].shortLabel}
    </span>
  );
}

export function ChargerBadge({ type }: { type: ChargerType }) {
  return (
    <span className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
      {CHARGER_SPECS[type].label}
    </span>
  );
}
