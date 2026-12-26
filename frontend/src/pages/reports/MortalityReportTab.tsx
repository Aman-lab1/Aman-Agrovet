import { Pencil, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PaginationBar } from '../../components/common/PaginationBar';
import type { FlockBatch, MortalityRecord } from '../../types';
import { formatNumber, formatPercent } from '../../utils/flockMath';
import type { MortalityTotals } from './BatchSummaryStrip';
import { MortalityCharts } from './ReportCharts';

interface MortalityReportTabProps {
  mortalityRecords: MortalityRecord[];
  mortalityTotals: MortalityTotals;
  batchMap: Map<number, FlockBatch>;
  onEditMortality: (record: MortalityRecord) => void;
  onDeleteMortality: (record: MortalityRecord) => void;
}

export function MortalityReportTab({
  mortalityRecords,
  mortalityTotals,
  batchMap,
  onEditMortality,
  onDeleteMortality,
}: MortalityReportTabProps) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  useEffect(() => {
    setPage(1);
  }, [mortalityRecords.length, pageSize]);

  const pagedMortality = useMemo(() => {
    const start = (page - 1) * pageSize;
    return mortalityRecords.slice(start, start + pageSize);
  }, [mortalityRecords, page, pageSize]);

  return (
    <div className="space-y-6">
      <MortalityCharts records={mortalityRecords} batchMap={batchMap} />

      <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
          <h2 className="font-display text-sm font-bold text-foreground">
            Mortality &amp; Culls Report
          </h2>
          <span className="font-mono text-xs font-semibold text-status-alert">
            Total Depletion: {formatNumber(mortalityTotals.total)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-background text-[11px] font-semibold uppercase tracking-wide text-muted">
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">House / Batch</th>
                <th className="px-3 py-2.5 text-right">Female Mort</th>
                <th className="px-3 py-2.5 text-right">Female Culls</th>
                <th className="px-3 py-2.5 text-right">Male Mort</th>
                <th className="px-3 py-2.5 text-right">Male Culls</th>
                <th className="px-3 py-2.5 text-right">Total Depletion</th>
                <th className="px-3 py-2.5 text-right">Depletion %</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono">
              {pagedMortality.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center font-sans text-muted">
                    No mortality or cull records in the selected range.
                  </td>
                </tr>
              ) : (
                pagedMortality.map((r) => {
                  const batch = batchMap.get(r.batchId);
                  const initialTotal = batch ? batch.initialFemales + batch.initialMales : 0;
                  const totalDep = r.totalFemaleDepletion + r.totalMaleDepletion;
                  return (
                    <tr key={r.id} className="hover:bg-background/50">
                      <td className="px-4 py-2.5">{r.mortalityDate}</td>
                      <td className="px-4 py-2.5 font-sans font-medium text-foreground">
                        {r.houseName}{' '}
                        <span className="font-mono text-[11px] text-muted">· {r.batchCode}</span>
                      </td>
                      <td className="px-3 py-2.5 text-right">{r.femaleMortality}</td>
                      <td className="px-3 py-2.5 text-right">{r.femaleCulls}</td>
                      <td className="px-3 py-2.5 text-right">{r.maleMortality}</td>
                      <td className="px-3 py-2.5 text-right">{r.maleCulls}</td>
                      <td className="px-3 py-2.5 text-right font-bold text-status-alert">
                        {totalDep}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {formatPercent(totalDep, initialTotal)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-sans">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditMortality(r)}
                            className="inline-flex min-h-[30px] items-center gap-1 rounded border border-border bg-background px-2 text-[11px] font-semibold text-foreground hover:border-primary/40 hover:text-primary"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteMortality(r)}
                            aria-label={`Delete mortality log ${r.mortalityDate}`}
                            className="inline-flex min-h-[30px] items-center rounded border border-status-alert/30 bg-background px-2 text-[11px] font-semibold text-status-alert hover:bg-status-alert/5"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {mortalityRecords.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-border bg-background font-mono font-bold text-foreground">
                  <td colSpan={2} className="px-4 py-2.5 font-sans">
                    Total ({mortalityRecords.length} logs)
                  </td>
                  <td className="px-3 py-2.5 text-right">{mortalityTotals.fMort}</td>
                  <td className="px-3 py-2.5 text-right">{mortalityTotals.fCull}</td>
                  <td className="px-3 py-2.5 text-right">{mortalityTotals.mMort}</td>
                  <td className="px-3 py-2.5 text-right">{mortalityTotals.mCull}</td>
                  <td className="px-3 py-2.5 text-right text-status-alert">
                    {mortalityTotals.total}
                  </td>
                  <td className="px-3 py-2.5 text-right">—</td>
                  <td className="px-3 py-2.5" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        <PaginationBar
          totalItems={mortalityRecords.length}
          currentPage={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </section>
    </div>
  );
}
