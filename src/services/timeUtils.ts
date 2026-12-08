/** Returns the number if finite, otherwise returns fallback. */
export function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Parses controlled `<input type="number">` text cleanly without turning `""` into `0`. */
export function parseNumberInput(raw: string): number {
  return raw.trim() === '' ? Number.NaN : Number(raw);
}

/** Clamps a numeric value into [min, max], returning fallback when non-finite. */
export function clampFinite(
  value: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const num = finiteOr(value, fallback);
  return Math.min(max, Math.max(min, num));
}

/** Strips ASCII control characters, normalizes whitespace, and bounds label length. */
export function sanitizeLabel(value: unknown, maxLength = 40): string {
  if (typeof value !== 'string') return '';
  let cleaned = '';
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 32 && code !== 127) {
      cleaned += value[i] ?? '';
    }
  }
  return cleaned.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

export function isValidTimeString(value: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(value)) {
    return false;
  }
  const parts = value.split(':');
  const hours = Number(parts[0]);
  const minutes = Number(parts[1]);
  return (
    Number.isInteger(hours) &&
    Number.isInteger(minutes) &&
    hours >= 0 &&
    hours <= 23 &&
    minutes >= 0 &&
    minutes <= 59
  );
}

export function parseTimeToMinutes(value: string): number {
  if (!isValidTimeString(value)) {
    return NaN;
  }
  const parts = value.split(':');
  return Number(parts[0]) * 60 + Number(parts[1]);
}

export function formatMinutesToTime(totalMinutes: number): string {
  const safeMinutes = finiteOr(totalMinutes, 0);
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.round(safeMinutes)));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function formatInr(amount: number, maximumFractionDigits = 0): string {
  if (!Number.isFinite(amount)) {
    return '₹0';
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits,
  }).format(amount);
}

export function roundTo(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}
