import { Pencil, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PaginationBar } from '../../components/common/PaginationBar';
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
  onEditEgg: (record: EggProductionRecord) => void;
  onDeleteEgg: (record: EggProductionRecord) => void;
  onEditSale: (record: EggSaleRecord) => void;
  onDeleteSale: (record: EggSaleRecord) => void;
}

export function EggsReportTab({
  showKpiStrip,
  eggRecords,
  eggTotals,
  eggSales,
  eggSalesSummary,
  onEditEgg,
  onDeleteEgg,
  onEditSale,
  onDeleteSale,
}: EggsReportTabProps) {
  const [eggPage, setEggPage] = useState(1);
  const [eggPageSize, setEggPageSize] = useState(20);
  const [salesPage, setSalesPage] = useState(1);
  const [salesPageSize, setSalesPageSize] = useState(20);

  useEffect(() => {
    setEggPage(1);
  }, [eggRecords.length, eggPageSize]);

  useEffect(() => {
    setSalesPage(1);
  }, [eggSales.length, salesPageSize]);

  const pagedEggs = useMemo(() => {
    const start = (eggPage - 1) * eggPageSize;
    return eggRecords.slice(start, start + eggPageSize);
  }, [eggRecords, eggPage, eggPageSize]);

  const pagedSales = useMemo(() => {
    const start = (salesPage - 1) * salesPageSize;
    return eggSales.slice(start, start + salesPageSize);
  }, [eggSales, salesPage, salesPageSize]);

  // Period-scoped KPIs strictly obey both the active batch filter AND the selected date range
  const periodHeProduced = eggSalesSummary?.periodHeProduced ?? eggTotals.hatching;
  const periodHeDispatched =
    eggSalesSummary?.periodHeDispatched ?? eggSales.reduce((acc, s) => acc + s.quantity, 0);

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
                  {formatNumber(periodHeDispatched)}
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
                  {formatNumber(periodHeProduced)}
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
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono">
              {pagedEggs.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-8 text-center font-sans text-muted">
                    No egg production records in the selected range.
                  </td>
                </tr>
              ) : (
                pagedEggs.map((r) => (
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
                    <td className="whitespace-nowrap px-3 py-2 text-right font-sans">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditEgg(r)}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded border border-border bg-background px-2 text-[11px] font-semibold text-foreground hover:border-primary/40 hover:text-primary"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEgg(r)}
                          aria-label={`Delete egg log ${r.collectionDate}`}
                          className="inline-flex min-h-[30px] items-center rounded border border-status-alert/30 bg-background px-2 text-[11px] font-semibold text-status-alert hover:bg-status-alert/5"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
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
                  <td className="px-3 py-2.5" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        <PaginationBar
          totalItems={eggRecords.length}
          currentPage={eggPage}
          pageSize={eggPageSize}
          onPageChange={setEggPage}
          onPageSizeChange={setEggPageSize}
        />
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
                HE Produced (Period): <strong>{formatNumber(periodHeProduced)}</strong>
              </span>
              <span className="rounded-md border border-border bg-background px-2.5 py-1 text-foreground">
                HE Dispatched (Period): <strong>{formatNumber(periodHeDispatched)}</strong>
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
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {pagedSales.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-muted">
                    No HE dispatches recorded in the selected range.
                  </td>
                </tr>
              ) : (
                pagedSales.map((s) => (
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
                    <td className="whitespace-nowrap px-4 py-2 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditSale(s)}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded border border-border bg-background px-2 text-[11px] font-semibold text-foreground hover:border-primary/40 hover:text-primary"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSale(s)}
                          aria-label={`Delete HE dispatch ${s.saleDate}`}
                          className="inline-flex min-h-[30px] items-center rounded border border-status-alert/30 bg-background px-2 text-[11px] font-semibold text-status-alert hover:bg-status-alert/5"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          totalItems={eggSales.length}
          currentPage={salesPage}
          pageSize={salesPageSize}
          onPageChange={setSalesPage}
          onPageSizeChange={setSalesPageSize}
        />
      </section>
    </div>
  );
}
