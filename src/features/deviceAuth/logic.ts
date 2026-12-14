import type { TFunction } from 'i18next';

/** "1 hour", "8 hours", "3 days" (whole days only from 24 h on). */
export function formatHours(hours: number, t: TFunction): string {
  if (hours >= 24 && hours % 24 === 0) return t('proxx.device.days', { count: hours / 24 });
  return t('proxx.device.hours', { count: hours });
}

/** Minutes until `iso` (negative when past); NaN for a bad date. */
export function minutesUntil(iso: string, now: number): number {
  return (new Date(iso).getTime() - now) / 60_000;
}

/** Short remaining-time label: "45 min", "5 h", "3 d". */
export function formatRemaining(iso: string, now: number, t: TFunction): string {
  const minutes = minutesUntil(iso, now);
  if (!Number.isFinite(minutes)) return '—';
  if (minutes < 60)
    return t('proxx.device.remaining_min', { count: Math.max(0, Math.round(minutes)) });
  if (minutes < 48 * 60)
    return t('proxx.device.remaining_hours', { count: Math.round(minutes / 60) });
  return t('proxx.device.remaining_days', { count: Math.round(minutes / 1440) });
}

/** Short elapsed-time label: "just now", "3 min ago", "2 h ago", "4 d ago". */
export function formatAgo(iso: string | null, now: number, t: TFunction): string {
  if (!iso) return t('proxx.device.never_used');
  const minutes = -minutesUntil(iso, now);
  if (!Number.isFinite(minutes)) return '—';
  if (minutes < 1) return t('proxx.device.just_now');
  if (minutes < 60) return t('proxx.device.ago_min', { count: Math.round(minutes) });
  if (minutes < 48 * 60) return t('proxx.device.ago_hours', { count: Math.round(minutes / 60) });
  return t('proxx.device.ago_days', { count: Math.round(minutes / 1440) });
}
