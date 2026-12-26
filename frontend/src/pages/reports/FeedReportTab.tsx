import { Pencil, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PaginationBar } from '../../components/common/PaginationBar';
import type { FeedConsumptionRecord } from '../../types';
import { formatNumber } from '../../utils/flockMath';
import type { FeedReportRow } from '../../utils/reportExports';
import { FeedCharts } from './ReportCharts';

interface FeedReportTabProps {
  feedReportRows: FeedReportRow[];
  feedConsumption: FeedConsumptionRecord[];
  onEditFeed: (record: FeedConsumptionRecord) => void;
  onDeleteFeed: (record: FeedConsumptionRecord) => void;
}

export function FeedReportTab({
  feedReportRows,
  feedConsumption,
  onEditFeed,
  onDeleteFeed,
}: FeedReportTabProps) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  useEffect(() => {
    setPage(1);
  }, [feedConsumption.length, pageSize]);

  const pagedFeed = useMemo(() => {
    const start = (page - 1) * pageSize;
    return feedConsumption.slice(start, start + pageSize);
  }, [feedConsumption, page, pageSize]);

  return (
    <div className="space-y-6">
      <FeedCharts summaryRows={feedReportRows} consumptionRecords={feedConsumption} />

      <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="font-display text-sm font-bold text-foreground">
            House-Wise &amp; Sex-Wise Feed Balance (kg)
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Received &amp; Given reflect the selected date range; Remaining Stock is live cumulative
            balance.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-background text-[11px] font-semibold uppercase tracking-wide text-muted">
                <th className="px-4 py-2.5">House</th>
                <th className="px-4 py-2.5">Bird Sex</th>
                <th className="px-4 py-2.5 text-right">Feed Received (kg)</th>
                <th className="px-4 py-2.5 text-right">Feed Given (kg)</th>
                <th className="px-4 py-2.5 text-right">Remaining Stock (kg)</th>
                <th className="px-4 py-2.5 text-right">Avg g/bird</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono">
              {feedReportRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center font-sans text-muted">
                    No active houses found.
                  </td>
                </tr>
              ) : (
                feedReportRows.map((row) => (
                  <tr key={`${row.houseId}-${row.birdSex}`} className="hover:bg-background/50">
                    <td className="px-4 py-2.5 font-sans font-semibold text-foreground">
                      {row.houseName}
                    </td>
                    <td className="px-4 py-2.5 font-sans">
                      {row.birdSex === 'female' ? 'Female' : 'Male'}
                    </td>
                    <td className="px-4 py-2.5 text-right">{row.feedReceivedKg.toFixed(2)}</td>
                    <td className="px-4 py-2.5 text-right">{row.feedGivenKg.toFixed(2)}</td>
                    <td
                      className={`px-4 py-2.5 text-right font-bold ${
                        row.remainingStockKg === null
                          ? 'font-sans font-normal text-muted'
                          : row.remainingStockKg < 0
                            ? 'text-status-alert'
                            : 'text-primary'
                      }`}
                    >
                      {row.remainingStockKg === null
                        ? '— (No inward logged)'
                        : row.remainingStockKg.toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-foreground">
                      {row.gramsPerBird > 0 ? `${row.gramsPerBird.toFixed(1)} g` : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Detailed Feed Given Logs */}
      <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="font-display text-sm font-bold text-foreground">
            Daily Feed Given Log ({feedConsumption.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-background text-[11px] font-semibold uppercase tracking-wide text-muted">
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">House / Batch</th>
                <th className="px-4 py-2.5">Sex</th>
                <th className="px-4 py-2.5 text-right">Feed Given (kg)</th>
                <th className="px-4 py-2.5 text-right">Opening Birds</th>
                <th className="px-4 py-2.5 text-right">g/bird</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono">
              {pagedFeed.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center font-sans text-muted">
                    No feed consumption records in the selected range.
                  </td>
                </tr>
              ) : (
                pagedFeed.map((c) => (
                  <tr key={c.id} className="hover:bg-background/50">
                    <td className="px-4 py-2.5">{c.feedDate}</td>
                    <td className="px-4 py-2.5 font-sans font-medium text-foreground">
                      {c.houseName}{' '}
                      <span className="font-mono text-[11px] text-muted">· {c.batchCode}</span>
                    </td>
                    <td className="px-4 py-2.5 font-sans">
                      {c.birdSex === 'female' ? 'Female' : 'Male'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold">
                      {Number(c.quantityKg).toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {formatNumber(c.openingLiveBirds ?? 0)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-primary">
                      {c.gramsPerBird ? `${c.gramsPerBird.toFixed(1)} g` : '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-right font-sans">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditFeed(c)}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded border border-border bg-background px-2 text-[11px] font-semibold text-foreground hover:border-primary/40 hover:text-primary"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteFeed(c)}
                          aria-label={`Delete feed log ${c.feedDate}`}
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
          totalItems={feedConsumption.length}
          currentPage={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </section>
    </div>
  );
}
