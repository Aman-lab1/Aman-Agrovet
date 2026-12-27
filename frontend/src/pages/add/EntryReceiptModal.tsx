import { AlertCircle, AlertTriangle, Check, Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { getWeekdayShort } from '../../utils/flockMath';

export type ReceiptAccent = 'daily' | 'feed' | 'dispatch';

export type HeroStatTone = 'green' | 'red' | 'amber' | 'blue' | 'slate';

export interface ReceiptHeroStat {
  label: string;
  value: string;
  subtext?: string;
  tone: HeroStatTone;
}

export interface ReceiptRow {
  label: string;
  value: string;
  subtext?: string;
  bold?: boolean;
  dividerBefore?: boolean;
  accent?: 'primary' | 'alert' | 'muted';
}

export interface ReceiptSection {
  heading: string;
  layout?: 'list' | 'grid2';
  rows: ReceiptRow[];
}

export interface EntryReceiptModalProps {
  open: boolean;
  accent: ReceiptAccent;
  title: string;
  metadataLine: string;
  dateBadge: string;
  heroStats: ReceiptHeroStat[];
  sections: ReceiptSection[];
  warnings?: string[];
  duplicateConflict?: string | null;
  error?: string | null;
  submitting: boolean;
  savedSummary?: string | null;
  onConfirm: (allowDuplicate?: boolean) => void;
  onCancel: () => void;
  onDone: () => void;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function formatReceiptDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const day = parts[2];
  const month = MONTH_SHORT[monthIdx];
  if (!month) return isoDate;
  return `${day} ${month} ${year}`;
}

export function formatReceiptDatePill(isoDate: string, weekDayCompact?: string | null): string {
  const base = formatReceiptDate(isoDate);
  const weekday = getWeekdayShort(isoDate);
  const parts = [base];
  if (weekDayCompact) parts.push(weekDayCompact);
  if (weekday) parts.push(weekday);
  return parts.join(' · ');
}

export function formatKg(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

const TOP_STRIP_CLASS: Record<ReceiptAccent, string> = {
  daily: 'bg-[#166534]',
  feed: 'bg-[#B45309]',
  dispatch: 'bg-[#1D4ED8]',
};

const HERO_TONE_CLASSES: Record<
  HeroStatTone,
  { box: string; label: string; value: string; sub: string }
> = {
  green: {
    box: 'border-green-200 bg-green-50',
    label: 'text-green-900/75',
    value: 'text-[#166534]',
    sub: 'text-green-900/70',
  },
  red: {
    box: 'border-red-200 bg-red-50',
    label: 'text-red-900/75',
    value: 'text-[#DC2626]',
    sub: 'text-red-900/70',
  },
  amber: {
    box: 'border-amber-200 bg-amber-50',
    label: 'text-amber-900/75',
    value: 'text-[#B45309]',
    sub: 'text-amber-900/70',
  },
  blue: {
    box: 'border-blue-200 bg-blue-50',
    label: 'text-blue-900/75',
    value: 'text-[#1D4ED8]',
    sub: 'text-blue-900/70',
  },
  slate: {
    box: 'border-slate-200 bg-slate-50',
    label: 'text-slate-600',
    value: 'text-slate-700',
    sub: 'text-slate-500',
  },
};

export function EntryReceiptModal({
  open,
  accent,
  title,
  metadataLine,
  dateBadge,
  heroStats,
  sections,
  warnings,
  duplicateConflict,
  error,
  submitting,
  savedSummary,
  onConfirm,
  onCancel,
  onDone,
}: EntryReceiptModalProps) {
  // Auto-redirect to Dashboard ~1.5s after confirmed backend save
  useEffect(() => {
    if (!open || !savedSummary) return;
    const timer = setTimeout(() => {
      onDone();
    }, 1500);
    return () => clearTimeout(timer);
  }, [open, savedSummary, onDone]);

  if (!open) return null;

  const heroGridClass =
    heroStats.length === 1
      ? 'grid-cols-1'
      : heroStats.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-3';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-2 sm:items-center sm:p-4"
      onClick={() => {
        if (!submitting && !savedSummary) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-modal-title"
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-md"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 4px Colored Top Accent Strip */}
        <div
          className={`h-1 w-full shrink-0 ${savedSummary ? 'bg-[#166534]' : TOP_STRIP_CLASS[accent]}`}
          aria-hidden="true"
        />

        {savedSummary ? (
          /* Post-Save Success View */
          <div className="flex flex-col items-center px-5 py-8 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#166534] text-white">
              <Check className="h-7 w-7 stroke-[2.75]" aria-hidden="true" />
            </span>
            <h2
              id="receipt-modal-title"
              className="mt-4 font-display text-lg font-bold text-[#0F172A]"
            >
              Data Saved
            </h2>
            <p className="mt-1 font-mono text-xs text-slate-600">{savedSummary}</p>
            <button
              type="button"
              onClick={onDone}
              className="mt-6 min-h-[44px] rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-6 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#166534]/40 hover:bg-white"
            >
              Done
            </button>
          </div>
        ) : (
          /* Top Accent Strip + Tinted Hero Boxes + Quiet Breakdown */
          <>
            <div className="receipt-scroll flex-1 overflow-y-auto px-4 pb-4 pt-3.5 sm:px-5 sm:pb-4 sm:pt-4">
              {/* Header */}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h2
                    id="receipt-modal-title"
                    className="font-display text-base font-bold tracking-tight text-[#0F172A]"
                  >
                    {title}
                  </h2>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{metadataLine}</p>
                </div>
                <span className="inline-flex w-fit shrink-0 items-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#0F172A] tabular-nums">
                  {dateBadge}
                </span>
              </div>

              {/* Top Tier: Tinted Hero Stat Boxes */}
              {heroStats.length > 0 && (
                <div className={`mt-3.5 grid gap-2.5 ${heroGridClass}`}>
                  {heroStats.map((stat) => {
                    const palette = HERO_TONE_CLASSES[stat.tone];
                    return (
                      <div
                        key={stat.label}
                        className={`rounded-lg border px-3 py-2.5 ${palette.box}`}
                      >
                        <p
                          className={`text-[10px] font-bold uppercase tracking-wider ${palette.label}`}
                        >
                          {stat.label}
                        </p>
                        <p
                          className={`mt-1 font-mono text-lg font-bold leading-tight tabular-nums sm:text-xl ${palette.value}`}
                        >
                          {stat.value}
                        </p>
                        {stat.subtext && (
                          <p
                            className={`mt-1 truncate font-mono text-[11px] font-medium tabular-nums ${palette.sub}`}
                          >
                            {stat.subtext}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Quiet Detailed Breakdown (Single #F8FAFC Inner Card) */}
              {sections.length > 0 && (
                <div className="mt-3.5 divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
                  {sections.map((section) => (
                    <div key={section.heading} className="py-2 first:pt-0.5 last:pb-0.5">
                      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        {section.heading}
                      </p>

                      {section.layout === 'grid2' ? (
                        <div className="grid grid-cols-2 gap-2">
                          {section.rows.map((row, idx) => (
                            <div
                              key={`${row.label}-${idx}`}
                              className="flex items-baseline justify-between gap-2 rounded-md border border-[#E2E8F0]/80 bg-white px-2.5 py-1.5 text-xs"
                            >
                              <span className="font-medium text-slate-600">{row.label}</span>
                              <span className="font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                                {row.value}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="space-y-1">
                          {section.rows.map((row, idx) => {
                            const valColor =
                              row.accent === 'primary'
                                ? 'text-[#166534]'
                                : row.accent === 'alert'
                                  ? 'text-[#DC2626]'
                                  : row.accent === 'muted'
                                    ? 'text-slate-600'
                                    : 'text-[#0F172A]';

                            return (
                              <div
                                key={`${row.label}-${idx}`}
                                className={`flex items-baseline justify-between gap-3 py-0.5 text-xs ${
                                  row.dividerBefore
                                    ? 'mt-1.5 border-t border-[#E2E8F0] pt-1.5'
                                    : ''
                                }`}
                              >
                                <div className="min-w-0">
                                  <span
                                    className={
                                      row.bold
                                        ? 'font-bold text-[#0F172A]'
                                        : 'font-medium text-slate-700'
                                    }
                                  >
                                    {row.label}
                                  </span>
                                  {row.subtext && (
                                    <span className="ml-1.5 font-mono text-[11px] text-slate-500">
                                      {row.subtext}
                                    </span>
                                  )}
                                </div>
                                <span
                                  className={`shrink-0 text-right font-mono tabular-nums ${
                                    row.bold ? 'font-bold' : 'font-semibold'
                                  } ${valColor}`}
                                >
                                  {row.value}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Optional Outlier Sanity Warning */}
              {warnings && warnings.length > 0 && (
                <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-950">
                  <div className="flex items-start gap-2 font-semibold">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]"
                      aria-hidden="true"
                    />
                    <span>Please double-check these unusually high values:</span>
                  </div>
                  <ul className="mt-1 space-y-0.5 pl-6 text-[11px]">
                    {warnings.map((w, i) => (
                      <li key={i}>• {w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Optional 409 Duplicate Conflict Inline Override */}
              {duplicateConflict && (
                <div
                  role="alert"
                  className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-[#0F172A]"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-semibold text-[#0F172A]">{duplicateConflict}</p>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        Tap &ldquo;Save Anyway&rdquo; below only if you want to add an extra entry
                        for the same day.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Inline Error */}
              {error && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs font-medium text-[#DC2626]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            {/* Footer Actions (Sticky Bottom Inside Modal) */}
            <div className="grid shrink-0 grid-cols-2 gap-2.5 border-t border-[#E2E8F0] bg-[#FFFFFF] px-4 py-3 sm:px-5">
              <button
                type="button"
                disabled={submitting}
                onClick={onCancel}
                className="min-h-[44px] w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC] disabled:opacity-50"
              >
                Go Back &amp; Edit
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => onConfirm(Boolean(duplicateConflict))}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#166534] px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-[#14532D] disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                )}
                <span>
                  {submitting
                    ? 'Saving...'
                    : duplicateConflict
                      ? 'Save Anyway'
                      : 'Confirm & Save'}
                </span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
