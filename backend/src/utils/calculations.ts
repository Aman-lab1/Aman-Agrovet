const IST_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Returns today's calendar date (YYYY-MM-DD) in Indian Standard Time (Asia/Kolkata).
 * Ensures entries between 00:00 and 05:30 IST never roll back to yesterday on UTC servers.
 */
export function getTodayIsoDate(): string {
  return IST_DATE_FORMATTER.format(new Date());
}

/**
 * Shifts an ISO YYYY-MM-DD date string by deltaDays (positive or negative) using UTC math.
 */
export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function getWeekdayShort(isoDate: string): string {
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(ms)) return '';
  return WEEKDAY_SHORT[new Date(ms).getUTCDay()] ?? '';
}

export function calculateFlockAge(
  placementDateIso: string,
  startingAgeWeeks: number,
  targetDateIso: string,
): { weeks: number; days: number; weekday: string; label: string; shortLabel: string } {
  const placementMs = Date.parse(`${placementDateIso}T00:00:00Z`);
  const targetMs = Date.parse(`${targetDateIso}T00:00:00Z`);
  const diffDays = Math.max(0, Math.floor((targetMs - placementMs) / (1000 * 60 * 60 * 24)));
  const weeks = startingAgeWeeks + Math.floor(diffDays / 7);
  const days = (diffDays % 7) + 1; // 1-indexed: Day 1 .. Day 7 (Mon=1 .. Sun=7 for Mon housing)
  const weekday = getWeekdayShort(targetDateIso);
  return {
    weeks,
    days,
    weekday,
    label: weekday ? `Week ${weeks} · Day ${days} · ${weekday}` : `Week ${weeks} · Day ${days}`,
    shortLabel: `Wk ${weeks} · Day ${days}`,
  };
}

export type DashboardRange = 'today' | 'last_7_days' | 'this_month' | 'cumulative';

export function getDateRangeBounds(
  range: DashboardRange,
  referenceDateIso: string,
): { startDate: string | null; endDate: string } {
  const endDate = referenceDateIso;
  if (range === 'cumulative') {
    return { startDate: null, endDate };
  }
  if (range === 'today') {
    return { startDate: referenceDateIso, endDate };
  }
  if (range === 'last_7_days') {
    const ref = new Date(`${referenceDateIso}T00:00:00Z`);
    ref.setUTCDate(ref.getUTCDate() - 6);
    return { startDate: ref.toISOString().slice(0, 10), endDate };
  }
  // this_month
  return { startDate: `${referenceDateIso.slice(0, 7)}-01`, endDate };
}
