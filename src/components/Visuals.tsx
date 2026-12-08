import { useEffect, useState } from 'react';
import { Zap } from 'lucide-react';
import type { VehicleType } from '../types/campusCharge';

export const RECHARTS_GRID_STROKE = 'rgba(16,185,129,0.14)';

export const RECHARTS_TOOLTIP_PROPS = {
  contentStyle: {
    backgroundColor: 'var(--bg-surface-solid)',
    borderColor: 'var(--border-subtle)',
    color: 'var(--text-primary)',
    borderRadius: '0.75rem',
  },
  labelStyle: { color: 'var(--text-primary)', fontWeight: 600 },
  itemStyle: { color: 'var(--text-primary)' },
} as const;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Smoothly counts from 0 (or previous value) to target while respecting prefers-reduced-motion.
 */
export function useCountUp(target: number, decimals = 0, durationMs = 650): string {
  const [display, setDisplay] = useState<number>(() =>
    prefersReducedMotion() ? target : 0
  );

  useEffect(() => {
    if (!Number.isFinite(target)) {
      setDisplay(0);
      return;
    }
    if (prefersReducedMotion()) {
      setDisplay(target);
      return;
    }

    let rafId = 0;
    const startVal = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(startVal + (target - startVal) * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return display.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

interface BatteryRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  statusLabel?: string;
  showBoltTop?: boolean;
  isActive?: boolean;
}

/**
 * Animated circular SVG battery ring inspired by the reference visual.
 * Animates smoothly from 0% to the actual target percentage.
 */
export function BatteryRing({
  percent,
  size = 152,
  strokeWidth = 12,
  statusLabel = 'Charging',
  showBoltTop = false,
  isActive = true,
}: BatteryRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const [animatedPct, setAnimatedPct] = useState<number>(() =>
    prefersReducedMotion() ? clamped : 0
  );

  useEffect(() => {
    if (prefersReducedMotion()) {
      setAnimatedPct(clamped);
      return;
    }
    const id = requestAnimationFrame(() => {
      setAnimatedPct(clamped);
    });
    return () => cancelAnimationFrame(id);
  }, [clamped]);

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (animatedPct / 100) * circumference;
  const countText = useCountUp(clamped, 0, 750);

  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Battery status ${clamped}% (${statusLabel})`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--ring-track)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#00b875"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{
            transition: 'stroke-dashoffset 850ms cubic-bezier(0.22, 1, 0.36, 1)',
            filter: isActive ? 'drop-shadow(0 0 6px rgba(0, 184, 117, 0.28))' : undefined,
          }}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {showBoltTop && (
          <Zap
            className={`mb-0.5 h-5 w-5 text-[#00b875] ${isActive ? 'animate-charge-pulse' : ''}`}
            aria-hidden="true"
          />
        )}
        <span className="text-3xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
          {countText}%
        </span>
        {!showBoltTop && (
          <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)]">
            <Zap
              className={`h-3.5 w-3.5 ${isActive ? 'animate-charge-pulse' : ''}`}
              aria-hidden="true"
            />
            <span>{statusLabel}</span>
          </span>
        )}
      </div>
    </div>
  );
}

interface AnimatedProgressBarProps {
  percent: number;
  tone?: 'emerald' | 'amber' | 'rose';
  heightClass?: string;
}

export function AnimatedProgressBar({
  percent,
  tone = 'emerald',
  heightClass = 'h-2.5',
}: AnimatedProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const [widthPct, setWidthPct] = useState<number>(() =>
    prefersReducedMotion() ? clamped : 0
  );

  useEffect(() => {
    if (prefersReducedMotion()) {
      setWidthPct(clamped);
      return;
    }
    const id = requestAnimationFrame(() => setWidthPct(clamped));
    return () => cancelAnimationFrame(id);
  }, [clamped]);

  const fillClass =
    tone === 'rose'
      ? 'bg-rose-500'
      : tone === 'amber'
        ? 'bg-amber-500'
        : 'bg-[#00b875]';

  return (
    <div className={`w-full overflow-hidden rounded-full bg-[var(--ring-track)] ${heightClass}`}>
      <div
        className={`h-full rounded-full ${fillClass}`}
        style={{
          width: `${widthPct}%`,
          transition: 'width 800ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />
    </div>
  );
}

/**
 * Lightweight smooth SVG wave sparkline derived from real CampusCharge hourly or yearly data.
 */
export function SparkWaveSvg({ values }: { values: number[] }) {
  const safeValues = values.length >= 2 ? values : [1, 2, 1.5, 3, 2.5, 4];
  const maxVal = Math.max(1, ...safeValues);
  const w = 260;
  const h = 58;
  const padX = 6;
  const padY = 8;

  const points = safeValues.map((v, idx) => {
    const x = padX + (idx / (safeValues.length - 1)) * (w - padX * 2);
    const y = h - padY - (v / maxVal) * (h - padY * 2);
    return { x, y };
  });

  const first = points[0];
  if (!first) return '';
  let d = `M ${first.x.toFixed(1)} ${first.y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    if (!curr || !next) continue;
    const midX = ((curr.x + next.x) / 2).toFixed(1);
    d += ` C ${midX} ${curr.y.toFixed(1)}, ${midX} ${next.y.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`;
  }

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="h-14 w-full overflow-visible"
      aria-hidden="true"
    >
      <path
        d={d}
        fill="none"
        stroke="#6ee7b7"
        strokeWidth="3"
        strokeLinecap="round"
        className="animate-wave-path"
      />
    </svg>
  );
}

/**
 * Compact rounded emerald mini-bars inspired by the Monthly Cost reference tile.
 */
export function MiniCostBars({ values }: { values: number[] }) {
  const safe = values.length > 0 ? values : [10, 14, 12, 18, 22, 26];
  const max = Math.max(1, ...safe);
  const [mounted, setMounted] = useState(() => prefersReducedMotion());

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div className="flex h-8 items-end gap-1.5" aria-hidden="true">
      {safe.map((val, idx) => {
        const pct = Math.max(24, Math.round((val / max) * 100));
        return (
          <div
            key={idx}
            className="flex-1 rounded-md bg-[#00b875]/85"
            style={{
              height: mounted ? `${pct}%` : '18%',
              transition: `height 650ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 45}ms`,
            }}
          />
        );
      })}
    </div>
  );
}

export interface PillBarPoint {
  label: string;
  value: number;
  tooltip: string;
}

/**
 * Animated rounded vertical pill bar chart matching the light/dark reference aesthetic.
 */
export function RoundedPillBarChart({ points }: { points: PillBarPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [mounted, setMounted] = useState(() => prefersReducedMotion());

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const maxVal = Math.max(1, ...points.map((p) => p.value));

  return (
    <div className="space-y-2" role="group" aria-label="Hourly charging demand distribution">
      <div className="relative flex h-40 items-end justify-between gap-2 pt-5">
        {points.map((pt, idx) => {
          const pct = pt.value > 0 ? Math.max(14, Math.round((pt.value / maxVal) * 100)) : 8;
          const isEven = idx % 2 === 1;
          const isHovered = hoveredIdx === idx;
          return (
            <div
              key={pt.label}
              className="relative flex h-full flex-1 flex-col items-center justify-end"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {isHovered && (
                <div className="pointer-events-none absolute -top-2 z-10 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] shadow-md">
                  {pt.tooltip}
                </div>
              )}
              <button
                type="button"
                aria-label={pt.tooltip}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
                className={`w-full max-w-[26px] rounded-full focus-visible:outline-offset-2 ${
                  isEven
                    ? 'bg-[#067a4b] dark:bg-[#059669]'
                    : 'bg-[#a6e6c8] dark:bg-[#34d399]/70'
                } ${isHovered ? 'brightness-110' : ''}`}
                style={{
                  height: mounted ? `${pct}%` : '6%',
                  transition: `height 700ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 45}ms, filter 150ms ease`,
                }}
              />
            </div>
          );
        })}
      </div>

      <div className="flex justify-between gap-2 text-center text-[11px] font-medium text-[var(--text-secondary)] tabular-nums">
        {points.map((pt) => (
          <span key={pt.label} className="flex-1 truncate">
            {pt.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Lightweight inline SVG illustrations for Electric Scooter, Electric Car, and Charging Station.
 */
export function VehicleSvg({
  type,
  className = 'h-5 w-5',
}: {
  type: VehicleType;
  className?: string;
}) {
  if (type === 'car') {
    return (
      <svg
        viewBox="0 0 32 24"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M5 14.5L7.8 8.5C8.3 7.5 9.3 7 10.4 7H20.6C21.7 7 22.7 7.6 23.2 8.6L26 14.5H28C28.8 14.5 29.5 15.2 29.5 16V18.5C29.5 19.1 29 19.5 28.5 19.5H26.5M5 14.5H3.5C2.7 14.5 2 15.2 2 16V18.5C2 19.1 2.5 19.5 3 19.5H5.5M5 14.5H26M10 19.5H21.5"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="8" cy="19.5" r="2.3" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="24" cy="19.5" r="2.3" stroke="currentColor" strokeWidth="1.8" />
        <path d="M16.5 9.5L14.5 12.2H17L15.5 14.5" stroke="#00b875" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  // Electric Scooter / E-Bike minimalist side silhouette
  return (
    <svg
      viewBox="0 0 32 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="7.5" cy="18.5" r="3" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="24.5" cy="18.5" r="3" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M10.5 18.5H18.5L21 11.5H14.5L12 14.5H7.5M21 11.5L19 5.5H22.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M24.5 15.5L21 11.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M15.5 8.5L14 10.5H16L14.8 12.5" stroke="#00b875" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ChargingStationSvg({ className = 'h-12 w-12' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <rect
        x="10"
        y="7"
        width="20"
        height="34"
        rx="4"
        stroke="currentColor"
        strokeWidth="2.2"
        fill="var(--bg-elevated)"
      />
      <rect x="14.5" y="12" width="11" height="7" rx="1.5" fill="#064e3b" />
      <path
        d="M20.8 13.4L18.8 16H20.8L19.4 18.2"
        stroke="#6ee7b7"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M30 17H34C35.7 17 37 18.3 37 20V31C37 32.7 35.7 34 34 34H30"
        stroke="#00b875"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <rect x="34.5" y="13" width="5" height="5" rx="1.2" fill="#00b875" />
      <path d="M7 41H33" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
