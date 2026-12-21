export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function calculateFlockAge(
  placementDateIso: string,
  startingAgeWeeks: number,
  targetDateIso: string,
): { weeks: number; days: number; label: string } {
  const placementMs = Date.parse(`${placementDateIso}T00:00:00Z`);
  const targetMs = Date.parse(`${targetDateIso}T00:00:00Z`);
  const diffDays = Math.max(0, Math.floor((targetMs - placementMs) / (1000 * 60 * 60 * 24)));
  const weeks = startingAgeWeeks + Math.floor(diffDays / 7);
  const days = diffDays % 7;
  return {
    weeks,
    days,
    label: `Week ${weeks} + ${days}d`,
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
