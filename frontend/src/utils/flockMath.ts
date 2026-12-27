/**
 * Pure domain calculation helpers for AMAN Agrovet V3.
 * Follows docs/CALCULATIONS.md specifications.
 */

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function getWeekdayShort(isoDate: string): string {
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(ms)) return '';
  return WEEKDAY_SHORT[new Date(ms).getUTCDay()] ?? '';
}

export function formatFlockAge(
  placementDateIso: string,
  startingAgeWeeks: number,
  targetDateIso: string,
): string {
  const placementMs = Date.parse(`${placementDateIso}T00:00:00Z`);
  const targetMs = Date.parse(`${targetDateIso}T00:00:00Z`);
  const diffDays = Math.max(0, Math.floor((targetMs - placementMs) / (1000 * 60 * 60 * 24)));
  const weeks = startingAgeWeeks + Math.floor(diffDays / 7);
  const days = (diffDays % 7) + 1; // 1-indexed: Day 1 .. Day 7
  const weekday = getWeekdayShort(targetDateIso);
  return weekday ? `Week ${weeks} · Day ${days} · ${weekday}` : `Week ${weeks} · Day ${days}`;
}

export function formatFlockAgeCompact(
  placementDateIso: string,
  startingAgeWeeks: number,
  targetDateIso: string,
): string {
  const placementMs = Date.parse(`${placementDateIso}T00:00:00Z`);
  const targetMs = Date.parse(`${targetDateIso}T00:00:00Z`);
  const diffDays = Math.max(0, Math.floor((targetMs - placementMs) / (1000 * 60 * 60 * 24)));
  const weeks = startingAgeWeeks + Math.floor(diffDays / 7);
  const days = (diffDays % 7) + 1;
  return `Wk ${weeks} · Day ${days}`;
}

export function formatMaleFemaleRatio(females: number, males: number): string {
  if (males <= 0) return 'N/A';
  const ratio = females / males;
  return `1 : ${ratio.toFixed(1)}`;
}

export function formatPercent(numerator: number, denominator: number): string {
  if (denominator <= 0) return 'N/A';
  return `${((numerator / denominator) * 100).toFixed(2)}%`;
}

export function formatInrFromPaise(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-IN').format(value);
}

const IST_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getTodayIsoDate(): string {
  return IST_DATE_FORMATTER.format(new Date());
}

export interface BatchPerformanceKpiRow {
  label: string;
  value: string;
}

function safeDivideFixed(numerator: number, denominator: number, decimals = 2): string {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 'N/A';
  }
  const result = numerator / denominator;
  return Number.isFinite(result) ? result.toFixed(decimals) : 'N/A';
}

/**
 * Computes the 11 standard breeder/layer performance KPIs with zero-division safety
 * (always returns 'N/A' instead of NaN or Infinity).
 */
export function computeBatchPerformanceKpis(input: {
  femaleFeedKg: number;
  maleFeedKg: number;
  totalEggs: number;
  totalHe: number;
  initialHousedFemales: number;
  totalChicks?: number;
}): BatchPerformanceKpiRow[] {
  const totalFeedKg = input.femaleFeedKg + input.maleFeedKg;
  const totalChicks = input.totalChicks ?? 0;

  return [
    { label: 'Total Female Feed (Kg)', value: input.femaleFeedKg.toFixed(2) },
    { label: 'Total Male Feed (Kg)', value: input.maleFeedKg.toFixed(2) },
    { label: 'Total Feed (Kg)', value: totalFeedKg.toFixed(2) },
    {
      label: 'Total Feed (Kg) / Henhoused',
      value: safeDivideFixed(totalFeedKg, input.initialHousedFemales, 2),
    },
    {
      label: 'Total Eggs / Female',
      value: safeDivideFixed(input.totalEggs, input.initialHousedFemales, 2),
    },
    {
      label: 'Hatching Eggs / Female',
      value: safeDivideFixed(input.totalHe, input.initialHousedFemales, 2),
    },
    {
      label: 'Hatching Egg %',
      value: formatPercent(input.totalHe, input.totalEggs),
    },
    {
      label: 'Chicks / Female',
      value: totalChicks > 0 ? safeDivideFixed(totalChicks, input.initialHousedFemales, 2) : 'N/A',
    },
    {
      label: 'Feed (g) / HHE',
      value: safeDivideFixed(totalFeedKg * 1000, input.totalEggs, 2),
    },
    {
      label: 'Feed (g) / HHHE',
      value: safeDivideFixed(totalFeedKg * 1000, input.totalHe, 2),
    },
    {
      label: 'Feed (g) / Chick',
      value: totalChicks > 0 ? safeDivideFixed(totalFeedKg * 1000, totalChicks, 2) : 'N/A',
    },
  ];
}
