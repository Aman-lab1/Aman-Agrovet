import type { EggProductionRecord, EggSaleRecord, EggSalesSummary } from '../../types';
import { formatNumber, formatPercent } from '../../utils/flockMath';
import type { EggTotals } from './BatchSummaryStrip';
import { EggsCharts } from './ReportCharts';

interface EggsReportTabProps {
  showKpiStrip: boolean;
  eggRecords: EggProductionRecord[];
  eggTotals: EggTotals;
  eggSales: EggSaleRecord[];
  eggSalesSummary: EggSalesSummary | null;
}

export function EggsReportTab({
  showKpiStrip,
  eggRecords,
  eggTotals,
  eggSales,
  eggSalesSummary,
}: EggsReportTabProps) {
  return (
    <div className="space-y-6">
      {/* Top Eggs KPI Strip (shown when All Batches is selected so HE always stands out) */}
      {showKpiStrip && (
        <section
          aria-label="Eggs tab KPI summary"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <div className="rounded-xl border border-primary/35 bg-primary/[0.04] p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide text-primary">
                Hatching Eggs (HE)
              </p>
              <span className="rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-bold text-primary">
                Stock: {formatNumber(eggSalesSummary?.remainingHeStock ?? 0)}
              </span>
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-primary">
              {formatNumber(eggTotals.hatching)}
            </p>
            <dl className="mt-2.5 grid grid-cols-2 gap-2 border-t border-primary/15 pt-2 text-xs">
              <div>
                <dt className="text-[11px] text-muted">HE %</dt>
                <dd className="font-mono font-semibold text-foreground">
                  {formatPercent(eggTotals.hatching, eggTotals.total)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted">Dispatched</dt>
                <dd className="font-mono font-semibold text-foreground">
                  {formatNumber(eggSalesSummary?.totalHeDispatched ?? 0)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-border bg-surface p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Total Eggs</p>
            <p className="mt-2 font-mono text-2xl font-bold text-foreground">
              {formatNumber(eggTotals.total)}
            </p>
            <dl className="mt-2.5 grid grid-cols-2 gap-2 border-t border-border/70 pt-2 text-xs">
              <div>
                <dt className="text-[11px] text-muted">Daily Logs</dt>
                <dd className="font-mono font-semibold text-foreground">
                  {formatNumber(eggRecords.length)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted">HE Produced</dt>
                <dd className="font-mono font-semibold text-foreground">
                  {formatNumber(eggSalesSummary?.totalHeProduced ?? 0)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-border bg-surface p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Commercial (Total)
            </p>
            <p className="mt-2 font-mono text-2xl font-bold text-foreground">
              {formatNumber(eggTotals.commercial + eggTotals.jumbo)}
            </p>
            <dl className="mt-2.5 grid grid-cols-2 gap-2 border-t border-border/70 pt-2 text-xs">
              <div>
                <dt className="text-[11px] text-muted">Commercial</dt>
                <dd className="font-mono font-semibold text-foreground">
                  {formatNumber(eggTotals.commercial)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted">Jumbo</dt>
                <dd className="font-mono font-semibold text-foreground">
                  {formatNumber(eggTotals.jumbo)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-border bg-surface p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              Reject (Total)
            </p>
            <p className="mt-2 font-mono text-2xl font-bold text-status-alert">
              {formatNumber(eggTotals.crack + eggTotals.kacha)}
            </p>
            <dl className="mt-2.5 grid grid-cols-2 gap-2 border-t border-border/70 pt-2 text-xs">
              <div>
                <dt className="text-[11px] text-muted">Crack</dt>
                <dd className="font-mono font-semibold text-foreground">
                  {formatNumber(eggTotals.crack)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted">Kacha</dt>
                <dd className="font-mono font-semibold text-foreground">
                  {formatNumber(eggTotals.kacha)}
                </dd>
              </div>
            </dl>
          </div>
        </section>
      )}

      <EggsCharts records={eggRecords} />

      <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
          <h2 className="font-display text-sm font-bold text-foreground">
            Egg Production (All 5 Categories)
          </h2>
          <span className="font-mono text-xs font-semibold text-primary">
            HE: {formatNumber(eggTotals.hatching)} · Total: {formatNumber(eggTotals.total)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-background text-[11px] font-semibold uppercase tracking-wide text-muted">
                <th className="px-3.5 py-2.5">Date</th>
                <th className="px-3.5 py-2.5">House / Batch</th>
                <th className="border-l border-border/70 px-3 py-2.5 text-right">
                  <span className="inline-block rounded bg-primary/10 px-1.5 py-0.5 text-primary">
                    Hatching (HE)
                  </span>
                </th>
                <th className="border-l border-border/70 px-3 py-2.5 text-right">
                  <span className="inline-block rounded bg-slate-200/70 px-1.5 py-0.5 text-foreground">
                    Commercial
                  </span>
                </th>
                <th className="px-3 py-2.5 text-right">
                  <span className="inline-block rounded bg-slate-200/70 px-1.5 py-0.5 text-foreground">
                    Jumbo
                  </span>
                </th>
                <th className="border-l border-border/70 px-3 py-2.5 text-right">
                  <span className="inline-block rounded bg-status-alert/10 px-1.5 py-0.5 text-status-alert">
                    Crack
                  </span>
                </th>
                <th className="px-3 py-2.5 text-right">
                  <span className="inline-block rounded bg-status-alert/10 px-1.5 py-0.5 text-status-alert">
                    Kacha
                  </span>
                </th>
                <th className="border-l border-border/70 px-3 py-2.5 text-right">Total</th>
                <th className="px-3 py-2.5 text-right">HE %</th>
                <th className="px-3 py-2.5 text-right">HD %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono">
              {eggRecords.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center font-sans text-muted">
                    No egg production records in the selected range.
                  </td>
                </tr>
              ) : (
                eggRecords.map((r) => (
                  <tr key={r.id} className="hover:bg-background/50">
                    <td className="px-3.5 py-2.5">{r.collectionDate}</td>
                    <td className="px-3.5 py-2.5 font-sans font-medium text-foreground">
                      {r.houseName}{' '}
                      <span className="font-mono text-[11px] text-muted">· {r.batchCode}</span>
                    </td>
                    <td className="border-l border-border/60 bg-primary/[0.02] px-3 py-2.5 text-right font-bold text-primary">
                      {formatNumber(r.hatchingEggs)}
                    </td>
                    <td className="border-l border-border/60 px-3 py-2.5 text-right">
                      {formatNumber(r.commercialEggs)}
                    </td>
                    <td className="px-3 py-2.5 text-right">{formatNumber(r.jumboEggs)}</td>
                    <td className="border-l border-border/60 px-3 py-2.5 text-right text-status-alert">
                      {formatNumber(r.crackEggs)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-status-alert">
                      {formatNumber(r.kachaEggs)}
                    </td>
                    <td className="border-l border-border/60 px-3 py-2.5 text-right font-bold text-foreground">
                      {formatNumber(r.totalEggs)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-primary">
                      {formatPercent(r.hatchingEggs, r.totalEggs)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {formatPercent(r.totalEggs, r.openingLiveFemales)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {eggRecords.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-border bg-background font-mono font-bold text-foreground">
                  <td colSpan={2} className="px-3.5 py-2.5 font-sans">
                    Total ({eggRecords.length} logs)
                  </td>
                  <td className="border-l border-border/60 px-3 py-2.5 text-right text-primary">
                    {formatNumber(eggTotals.hatching)}
                  </td>
                  <td className="border-l border-border/60 px-3 py-2.5 text-right">
                    {formatNumber(eggTotals.commercial)}
                  </td>
                  <td className="px-3 py-2.5 text-right">{formatNumber(eggTotals.jumbo)}</td>
                  <td className="border-l border-border/60 px-3 py-2.5 text-right text-status-alert">
                    {formatNumber(eggTotals.crack)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-status-alert">
                    {formatNumber(eggTotals.kacha)}
                  </td>
                  <td className="border-l border-border/60 px-3 py-2.5 text-right">
                    {formatNumber(eggTotals.total)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-primary">
                    {formatPercent(eggTotals.hatching, eggTotals.total)}
                  </td>
                  <td className="px-3 py-2.5 text-right">—</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {/* HE Dispatches (Egg Sell) Section */}
      <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
        <div className="border-b border-border px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-sm font-bold text-foreground">
              HE Dispatches (Egg Sell)
            </h2>
            <div className="flex flex-wrap gap-2 font-mono text-xs">
              <span className="rounded-md border border-border bg-background px-2.5 py-1 text-foreground">
                Total HE Produced:{' '}
                <strong>{formatNumber(eggSalesSummary?.totalHeProduced ?? 0)}</strong>
              </span>
              <span className="rounded-md border border-border bg-background px-2.5 py-1 text-foreground">
                Total HE Dispatched:{' '}
                <strong>{formatNumber(eggSalesSummary?.totalHeDispatched ?? 0)}</strong>
              </span>
              <span className="rounded-md border border-primary/30 bg-primary/5 px-2.5 py-1 font-bold text-primary">
                Remaining HE Stock: {formatNumber(eggSalesSummary?.remainingHeStock ?? 0)}
              </span>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-background text-[11px] font-semibold uppercase tracking-wide text-muted">
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">House</th>
                <th className="px-4 py-2.5 text-right">Quantity (HE)</th>
                <th className="px-4 py-2.5">Vehicle</th>
                <th className="px-4 py-2.5">Buyer / Party</th>
                <th className="px-4 py-2.5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {eggSales.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-muted">
                    No HE dispatches recorded in the selected range.
                  </td>
                </tr>
              ) : (
                eggSales.map((s) => (
                  <tr key={s.id} className="hover:bg-background/50">
                    <td className="px-4 py-2.5 font-mono">{s.saleDate}</td>
                    <td className="px-4 py-2.5 font-medium text-foreground">
                      {s.houseName || 'Farm-Wide'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-primary">
                      {formatNumber(s.quantity)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-muted">{s.vehicleNumber || '—'}</td>
                    <td className="px-4 py-2.5 text-foreground">{s.buyerParty || '—'}</td>
                    <td className="px-4 py-2.5 text-muted">{s.notes || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
