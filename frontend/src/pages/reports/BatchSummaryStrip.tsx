import type { EggSalesSummary, FlockBatch } from '../../types';
import {
  computeBatchPerformanceKpis,
  formatNumber,
  formatPercent,
} from '../../utils/flockMath';

export interface EggTotals {
  hatching: number;
  commercial: number;
  jumbo: number;
  crack: number;
  kacha: number;
  total: number;
}

export interface FeedTotals {
  femaleKg: number;
  maleKg: number;
  combinedKg: number;
}

export interface MortalityTotals {
  fMort: number;
  fCull: number;
  mMort: number;
  mCull: number;
  total: number;
}

interface BatchSummaryStripProps {
  selectedBatch: FlockBatch;
  eggTotals: EggTotals;
  eggRecordsCount: number;
  eggSalesSummary: EggSalesSummary | null;
  feedTotals: FeedTotals;
  mortalityTotals: MortalityTotals;
}

export function BatchSummaryStrip({
  selectedBatch,
  eggTotals,
  eggRecordsCount,
  eggSalesSummary,
  feedTotals,
  mortalityTotals,
}: BatchSummaryStripProps) {
  const periodDispatched =
    eggSalesSummary?.periodHeDispatched ?? eggSalesSummary?.totalHeDispatched ?? 0;

  return (
    <section
      aria-label="Selected batch lifetime summary"
      className="rounded-xl border border-primary/25 bg-surface p-4 shadow-sm sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-base font-bold text-foreground">
            {selectedBatch.batchCode} · {selectedBatch.houseName}
          </h2>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
              selectedBatch.status === 'active'
                ? 'border-status-nominal/40 bg-status-nominal/5 text-status-nominal'
                : 'border-border bg-background text-muted'
            }`}
          >
            {selectedBatch.status}
          </span>
        </div>
        <span className="font-mono text-xs text-muted">
          Housing Date: {selectedBatch.placementDate} → {selectedBatch.closedDate || 'Ongoing'} ·
          Start Week {selectedBatch.startingAgeWeeks}
        </span>
      </div>

      <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {/* Standalone Prominent Hatching Eggs (HE) Card */}
        <div className="rounded-lg border border-primary/35 bg-primary/[0.04] p-3.5">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wide text-primary">
              Hatching Eggs (HE)
            </p>
            <span className="rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-primary">
              Stock: {formatNumber(eggSalesSummary?.remainingHeStock ?? 0)}
            </span>
          </div>
          <p className="mt-1 font-mono text-xl font-bold text-primary">
            {formatNumber(eggTotals.hatching)}
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-2 border-t border-primary/15 pt-1.5 text-[11px]">
            <div>
              <dt className="text-muted">HE %</dt>
              <dd className="font-mono font-semibold text-foreground">
                {formatPercent(eggTotals.hatching, eggTotals.total)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Dispatched</dt>
              <dd className="font-mono font-semibold text-foreground">
                {formatNumber(periodDispatched)}
              </dd>
            </div>
          </dl>
        </div>

        {/* Standalone Total Eggs Card */}
        <div className="rounded-lg border border-border bg-background p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Total Eggs</p>
          <p className="mt-1 font-mono text-xl font-bold text-foreground">
            {formatNumber(eggTotals.total)}
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-2 border-t border-border/70 pt-1.5 text-[11px]">
            <div>
              <dt className="text-muted">Daily Logs</dt>
              <dd className="font-mono font-semibold text-foreground">
                {formatNumber(eggRecordsCount)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Initial Birds</dt>
              <dd className="font-mono font-semibold text-foreground">
                {formatNumber(selectedBatch.initialFemales)} F /{' '}
                {formatNumber(selectedBatch.initialMales)} M
              </dd>
            </div>
          </dl>
        </div>

        {/* Commercial Card (Commercial + Jumbo) */}
        <div className="rounded-lg border border-border bg-background p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            Commercial (Total)
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-foreground">
            {formatNumber(eggTotals.commercial + eggTotals.jumbo)}
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-2 border-t border-border/70 pt-1.5 text-[11px]">
            <div>
              <dt className="text-muted">Commercial</dt>
              <dd className="font-mono font-semibold text-foreground">
                {formatNumber(eggTotals.commercial)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Jumbo</dt>
              <dd className="font-mono font-semibold text-foreground">
                {formatNumber(eggTotals.jumbo)}
              </dd>
            </div>
          </dl>
        </div>

        {/* Reject Card (Crack + Kacha) */}
        <div className="rounded-lg border border-border bg-background p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            Reject (Total)
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-status-alert">
            {formatNumber(eggTotals.crack + eggTotals.kacha)}
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-2 border-t border-border/70 pt-1.5 text-[11px]">
            <div>
              <dt className="text-muted">Crack</dt>
              <dd className="font-mono font-semibold text-foreground">
                {formatNumber(eggTotals.crack)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Kacha</dt>
              <dd className="font-mono font-semibold text-foreground">
                {formatNumber(eggTotals.kacha)}
              </dd>
            </div>
          </dl>
        </div>

        {/* Total Feed Consumed Card */}
        <div className="rounded-lg border border-border bg-background p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            Total Feed Consumed
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-foreground">
            {formatNumber(Number(feedTotals.combinedKg.toFixed(0)))} kg
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-2 border-t border-border/70 pt-1.5 text-[11px]">
            <div>
              <dt className="text-muted">Female</dt>
              <dd className="font-mono font-semibold text-foreground">
                {feedTotals.femaleKg.toFixed(1)} kg
              </dd>
            </div>
            <div>
              <dt className="text-muted">Male</dt>
              <dd className="font-mono font-semibold text-foreground">
                {feedTotals.maleKg.toFixed(1)} kg
              </dd>
            </div>
          </dl>
        </div>

        {/* Cumulative Depletion Card */}
        <div className="rounded-lg border border-border bg-background p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            Cumulative Depletion
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-status-alert">
            {formatNumber(mortalityTotals.total)}{' '}
            <span className="text-xs font-semibold">
              (
              {formatPercent(
                mortalityTotals.total,
                selectedBatch.initialFemales + selectedBatch.initialMales,
              )}
              )
            </span>
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-2 border-t border-border/70 pt-1.5 text-[11px]">
            <div>
              <dt className="text-muted">Female</dt>
              <dd className="font-mono font-semibold text-foreground">
                {mortalityTotals.fMort} mort · {mortalityTotals.fCull} culls
              </dd>
            </div>
            <div>
              <dt className="text-muted">Male</dt>
              <dd className="font-mono font-semibold text-foreground">
                {mortalityTotals.mMort} mort · {mortalityTotals.mCull} culls
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}

interface BatchPerformanceCardProps {
  title?: string;
  initialHousedFemales: number;
  eggTotals: EggTotals;
  feedTotals: FeedTotals;
}

/**
 * Green-tinted 11-KPI Batch Performance Summary Card rendered at the bottom of Reports
 * (below KPIs, Charts, and Paginated Data Tables).
 */
export function BatchPerformanceCard({
  title = 'Batch Performance Summary',
  initialHousedFemales,
  eggTotals,
  feedTotals,
}: BatchPerformanceCardProps) {
  const performanceKpis = computeBatchPerformanceKpis({
    femaleFeedKg: feedTotals.femaleKg,
    maleFeedKg: feedTotals.maleKg,
    totalEggs: eggTotals.total,
    totalHe: eggTotals.hatching,
    initialHousedFemales,
  });

  return (
    <section
      aria-label="Batch Performance Summary"
      className="rounded-xl border border-primary/35 bg-primary/[0.05] p-4 shadow-sm sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-primary/20 pb-2">
        <h3 className="font-display text-xs font-bold uppercase tracking-wide text-primary">
          {title}
        </h3>
        <span className="font-mono text-[11px] text-muted">
          Base: {formatNumber(initialHousedFemales)} Housed Females
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3 lg:grid-cols-4">
        {performanceKpis.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-lg border border-primary/15 bg-surface/90 px-3 py-2"
          >
            <dt className="text-[11px] font-medium text-muted">{kpi.label}</dt>
            <dd className="mt-0.5 font-mono text-sm font-bold text-primary">{kpi.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
