import { Download, FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { OwnerOnlyNotice } from '../../components/common/OwnerOnlyNotice';
import { RefreshingBar, TableSkeleton } from '../../components/common/Skeletons';
import { useAuth } from '../../contexts/AuthContext';
import {
  fetchBatches,
  fetchEggProduction,
  fetchEggSales,
  fetchEggSalesSummary,
  fetchFeedConsumption,
  fetchFeedStock,
  fetchFeedStockSummary,
  fetchHouses,
  fetchMortality,
} from '../../services/apiClient';
import type {
  EggProductionRecord,
  EggSaleRecord,
  EggSalesSummary,
  FeedConsumptionRecord,
  FeedStockEntry,
  FeedStockSummaryRow,
  FlockBatch,
  House,
  MortalityRecord,
} from '../../types';
import { formatNumber, formatPercent, getTodayIsoDate } from '../../utils/flockMath';
import {
  exportReportCsv,
  exportReportExcel,
  exportReportPdf,
  type ReportExportContext,
  type ReportTab,
} from '../../utils/reportExports';
import { EggsCharts, FeedCharts, MortalityCharts } from './ReportCharts';

type RangePreset = 'today' | 'last_7_days' | 'this_month' | 'cumulative' | 'custom';

const RANGE_PRESETS: { id: RangePreset; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'last_7_days', label: 'Last 7 Days' },
  { id: 'this_month', label: 'This Month' },
  { id: 'cumulative', label: 'Cumulative' },
  { id: 'custom', label: 'Custom Range' },
];

function computePresetBounds(
  preset: RangePreset,
  customStart: string,
  customEnd: string,
): { startDate?: string; endDate?: string } {
  const today = getTodayIsoDate();
  if (preset === 'cumulative') return {};
  if (preset === 'today') return { startDate: today, endDate: today };
  if (preset === 'last_7_days') {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 6);
    return { startDate: d.toISOString().slice(0, 10), endDate: today };
  }
  if (preset === 'this_month') {
    return { startDate: `${today.slice(0, 7)}-01`, endDate: today };
  }
  return {
    startDate: customStart || undefined,
    endDate: customEnd || undefined,
  };
}

export function ReportsPage() {
  const { isOwner } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const today = useMemo(() => getTodayIsoDate(), []);

  const initialBatchParam = searchParams.get('batchId') || 'all';
  const initialPresetParam = searchParams.get('preset') as RangePreset | null;
  const validInitialPreset: RangePreset =
    initialPresetParam && RANGE_PRESETS.some((p) => p.id === initialPresetParam)
      ? initialPresetParam
      : initialBatchParam !== 'all'
        ? 'cumulative'
        : 'this_month';

  const [activeTab, setActiveTab] = useState<ReportTab>('eggs');
  const [rangePreset, setRangePreset] = useState<RangePreset>(validInitialPreset);
  const [customStart, setCustomStart] = useState<string>(`${today.slice(0, 7)}-01`);
  const [customEnd, setCustomEnd] = useState<string>(today);
  const [selectedHouseId, setSelectedHouseId] = useState<string>('all');
  const [selectedBatchId, setSelectedBatchId] = useState<string>(initialBatchParam);

  const [houses, setHouses] = useState<House[]>([]);
  const [batches, setBatches] = useState<FlockBatch[]>([]);
  const [eggRecords, setEggRecords] = useState<EggProductionRecord[]>([]);
  const [eggSales, setEggSales] = useState<EggSaleRecord[]>([]);
  const [eggSalesSummary, setEggSalesSummary] = useState<EggSalesSummary | null>(null);
  const [feedConsumption, setFeedConsumption] = useState<FeedConsumptionRecord[]>([]);
  const [feedStockEntries, setFeedStockEntries] = useState<FeedStockEntry[]>([]);
  const [feedStockSummary, setFeedStockSummary] = useState<FeedStockSummaryRow[]>([]);
  const [mortalityRecords, setMortalityRecords] = useState<MortalityRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'csv' | 'xlsx' | 'pdf' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    if (!isOwner) return;
    setLoading(true);
    setError(null);
    try {
      const batchIdNum = selectedBatchId === 'all' ? undefined : Number(selectedBatchId);
      const houseIdNum =
        batchIdNum !== undefined
          ? undefined
          : selectedHouseId === 'all'
            ? undefined
            : Number(selectedHouseId);
      const { startDate, endDate } = computePresetBounds(rangePreset, customStart, customEnd);

      const [
        housesList,
        batchesList,
        eggsList,
        salesData,
        salesSummary,
        feedUsedData,
        feedInwardData,
        stockSummary,
        mortList,
      ] = await Promise.all([
        fetchHouses(),
        fetchBatches(),
        fetchEggProduction({ houseId: houseIdNum, batchId: batchIdNum, startDate, endDate }),
        fetchEggSales({ houseId: houseIdNum, batchId: batchIdNum, startDate, endDate }),
        fetchEggSalesSummary({
          houseId: houseIdNum,
          batchId: batchIdNum,
          includeClosed: batchIdNum === undefined,
        }),
        fetchFeedConsumption({ houseId: houseIdNum, batchId: batchIdNum, startDate, endDate }),
        fetchFeedStock({ houseId: houseIdNum, batchId: batchIdNum, startDate, endDate }),
        fetchFeedStockSummary({ houseId: houseIdNum, batchId: batchIdNum }),
        fetchMortality({ houseId: houseIdNum, batchId: batchIdNum, startDate, endDate }),
      ]);

      setHouses(housesList.filter((h) => h.isActive));
      setBatches(batchesList);
      setEggRecords(eggsList);
      setEggSales(salesData.records);
      setEggSalesSummary(salesSummary);
      setFeedConsumption(feedUsedData.records);
      setFeedStockEntries(feedInwardData.records);
      setFeedStockSummary(stockSummary);
      setMortalityRecords(mortList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reports');
    } finally {
      setLoading(false);
    }
  }, [isOwner, selectedHouseId, selectedBatchId, rangePreset, customStart, customEnd]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  // Sync URL query params cleanly when batchId or preset changes
  const updateUrlParams = useCallback(
    (nextBatchId: string, nextPreset: RangePreset) => {
      const params = new URLSearchParams();
      if (nextBatchId !== 'all') params.set('batchId', nextBatchId);
      if (nextPreset === 'cumulative' || nextBatchId !== 'all') {
        params.set('preset', nextPreset);
      }
      setSearchParams(params, { replace: true });
    },
    [setSearchParams],
  );

  const handleBatchChange = (nextBatchId: string) => {
    setSelectedBatchId(nextBatchId);
    if (nextBatchId !== 'all') {
      setRangePreset('cumulative');
      updateUrlParams(nextBatchId, 'cumulative');
    } else {
      updateUrlParams('all', rangePreset);
    }
  };

  const handlePresetChange = (nextPreset: RangePreset) => {
    setRangePreset(nextPreset);
    updateUrlParams(selectedBatchId, nextPreset);
  };

  const batchMap = useMemo(() => {
    const map = new Map<number, FlockBatch>();
    for (const b of batches) map.set(b.id, b);
    return map;
  }, [batches]);

  const selectedBatch = useMemo(() => {
    if (selectedBatchId === 'all') return null;
    return batchMap.get(Number(selectedBatchId)) ?? null;
  }, [selectedBatchId, batchMap]);

  const activeBatchesList = useMemo(
    () => batches.filter((b) => b.status === 'active'),
    [batches],
  );
  const closedBatchesList = useMemo(
    () => batches.filter((b) => b.status !== 'active'),
    [batches],
  );

  // Tab 1: Egg totals
  const eggTotals = useMemo(() => {
    return eggRecords.reduce(
      (acc, r) => ({
        hatching: acc.hatching + r.hatchingEggs,
        commercial: acc.commercial + r.commercialEggs,
        jumbo: acc.jumbo + r.jumboEggs,
        crack: acc.crack + r.crackEggs,
        kacha: acc.kacha + r.kachaEggs,
        total: acc.total + r.totalEggs,
      }),
      { hatching: 0, commercial: 0, jumbo: 0, crack: 0, kacha: 0, total: 0 },
    );
  }, [eggRecords]);

  // Tab 2: House & Sex feed summary (combining period received, period given, all-time remaining, and avg g/bird)
  const feedReportRows = useMemo(() => {
    return feedStockSummary.map((row) => {
      const periodReceivedKg = feedStockEntries
        .filter((e) => e.houseId === row.houseId && e.birdSex === row.birdSex)
        .reduce((acc, e) => acc + Number(e.quantityKg), 0);

      const matchingUsed = feedConsumption.filter(
        (c) => c.houseId === row.houseId && c.birdSex === row.birdSex,
      );
      const periodGivenKg = matchingUsed.reduce((acc, c) => acc + Number(c.quantityKg), 0);

      // Deduplicate openingLiveBirds per (batchId, feedDate) so multiple feed entries
      // on the same day never double-count bird-days or halve average g/bird.
      const birdDaysByBatchDate = new Map<string, number>();
      for (const c of matchingUsed) {
        const key = `${c.batchId}:${c.feedDate}`;
        if (!birdDaysByBatchDate.has(key)) {
          birdDaysByBatchDate.set(key, c.openingLiveBirds ?? 0);
        }
      }
      let totalBirdDays = 0;
      for (const birds of birdDaysByBatchDate.values()) {
        totalBirdDays += birds;
      }
      const gramsPerBird =
        totalBirdDays > 0 ? Number(((periodGivenKg * 1000) / totalBirdDays).toFixed(2)) : 0;

      const hasInwardEntries = row.hasInwardEntries ?? Number(row.inwardKg) > 0;
      const isClosedBatch = Boolean(row.isClosedBatch || selectedBatch?.status === 'closed');
      const remainingStockKg =
        row.remainingKg === null || (!hasInwardEntries && isClosedBatch)
          ? null
          : Number(Number(row.remainingKg).toFixed(2));

      return {
        houseId: row.houseId,
        houseName: row.houseName,
        birdSex: row.birdSex,
        feedReceivedKg: Number(periodReceivedKg.toFixed(2)),
        feedGivenKg: Number(periodGivenKg.toFixed(2)),
        remainingStockKg,
        hasInwardEntries,
        isClosedBatch,
        gramsPerBird,
      };
    });
  }, [feedStockSummary, feedStockEntries, feedConsumption, selectedBatch?.status]);

  const feedTotals = useMemo(() => {
    const femaleKg = feedConsumption
      .filter((c) => c.birdSex === 'female')
      .reduce((acc, c) => acc + Number(c.quantityKg), 0);
    const maleKg = feedConsumption
      .filter((c) => c.birdSex === 'male')
      .reduce((acc, c) => acc + Number(c.quantityKg), 0);
    return {
      femaleKg,
      maleKg,
      combinedKg: femaleKg + maleKg,
    };
  }, [feedConsumption]);

  // Tab 3: Mortality totals
  const mortalityTotals = useMemo(() => {
    return mortalityRecords.reduce(
      (acc, r) => ({
        fMort: acc.fMort + r.femaleMortality,
        fCull: acc.fCull + r.femaleCulls,
        mMort: acc.mMort + r.maleMortality,
        mCull: acc.mCull + r.maleCulls,
        total: acc.total + r.totalFemaleDepletion + r.totalMaleDepletion,
      }),
      { fMort: 0, fCull: 0, mMort: 0, mCull: 0, total: 0 },
    );
  }, [mortalityRecords]);

  if (!isOwner) {
    return <OwnerOnlyNotice moduleName="Reports & Analytics" />;
  }

  const buildExportContext = (): ReportExportContext => {
    const bounds = computePresetBounds(rangePreset, customStart, customEnd);
    const rangeLabel = RANGE_PRESETS.find((p) => p.id === rangePreset)?.label ?? 'Custom';
    const houseLabel = selectedBatch
      ? selectedBatch.houseName
      : selectedHouseId === 'all'
        ? 'All Houses'
        : houses.find((h) => String(h.id) === selectedHouseId)?.houseName ?? 'Selected House';
    const batchLabel = selectedBatch
      ? `${selectedBatch.batchCode} (${selectedBatch.status === 'closed' ? 'Closed' : 'Active'})`
      : 'All Batches';
    const batchSlug = selectedBatch
      ? selectedBatch.batchCode.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      : undefined;

    return {
      rangeLabel,
      startDateLabel:
        bounds.startDate ?? (selectedBatch ? selectedBatch.placementDate : 'All-Time'),
      endDateLabel:
        bounds.endDate ?? (selectedBatch?.closedDate ? selectedBatch.closedDate : today),
      houseLabel,
      batchLabel,
      batchSlug,
      eggRecords,
      eggSales,
      eggSalesSummary,
      feedReportRows,
      feedConsumption,
      mortalityRecords,
      batchMap,
    };
  };

  const handleExportCsv = () => {
    setExportError(null);
    try {
      exportReportCsv(activeTab, buildExportContext());
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to export CSV');
    }
  };

  const handleExportExcel = async () => {
    setExportError(null);
    setExporting('xlsx');
    try {
      await exportReportExcel(buildExportContext());
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to export Excel workbook');
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    setExportError(null);
    setExporting('pdf');
    try {
      await exportReportPdf(activeTab, buildExportContext());
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to export PDF');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Export Controls (CSV, Excel, PDF) */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Reports &amp; Analytics
          </h1>
          <p className="mt-1 text-sm text-muted">
            Interactive charts and downloadable reports for Eggs, HE Dispatches, Feed (kg), and Mortality &amp; Culls
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={loading || exporting !== null}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-background disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportExcel()}
            disabled={loading || exporting !== null}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-primary/40 bg-surface px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/5 disabled:opacity-50"
          >
            {exporting === 'xlsx' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{exporting === 'xlsx' ? 'Generating...' : 'Excel (.xlsx)'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportPdf()}
            disabled={loading || exporting !== null}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-primary-hover disabled:opacity-50"
          >
            {exporting === 'pdf' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{exporting === 'pdf' ? 'Generating...' : 'PDF'}</span>
          </button>
        </div>
      </div>

      {exportError && (
        <div
          role="alert"
          className="rounded-lg border border-status-alert/40 bg-surface px-4 py-3 text-xs font-medium text-status-alert"
        >
          {exportError}
        </div>
      )}

      {/* Filters: Date Presets + Custom Range + House + Batch */}
      <div className="space-y-3 rounded-xl border border-border bg-surface p-4 shadow-sm">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Date range">
            {RANGE_PRESETS.map((preset) => {
              const active = rangePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetChange(preset.id)}
                  className={`min-h-[38px] rounded-full border px-3.5 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-primary bg-primary text-white'
                      : 'border-border bg-background text-foreground hover:border-primary/40'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by Batch"
              value={selectedBatchId}
              onChange={(e) => handleBatchChange(e.target.value)}
              className="min-h-[40px] rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground focus:border-primary focus:outline-none"
            >
              <option value="all">All Batches ({batches.length})</option>
              {activeBatchesList.length > 0 && (
                <optgroup label="Active Batches">
                  {activeBatchesList.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batchCode} — {b.houseName} (Active)
                    </option>
                  ))}
                </optgroup>
              )}
              {closedBatchesList.length > 0 && (
                <optgroup label="Closed Batches">
                  {closedBatchesList.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batchCode} — {b.houseName} (Closed)
                    </option>
                  ))}
                </optgroup>
              )}
            </select>

            <select
              aria-label="Filter by House"
              value={selectedBatch ? String(selectedBatch.houseId) : selectedHouseId}
              disabled={Boolean(selectedBatch)}
              onChange={(e) => setSelectedHouseId(e.target.value)}
              className="min-h-[40px] rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground focus:border-primary focus:outline-none disabled:opacity-60"
            >
              <option value="all">All Houses ({houses.length})</option>
              {houses.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.houseName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {rangePreset === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-3 text-xs">
            <label className="flex items-center gap-2 font-medium text-foreground">
              From:
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="min-h-[38px] rounded-md border border-border bg-background px-2.5 font-mono text-xs text-foreground"
              />
            </label>
            <label className="flex items-center gap-2 font-medium text-foreground">
              To:
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="min-h-[38px] rounded-md border border-border bg-background px-2.5 font-mono text-xs text-foreground"
              />
            </label>
          </div>
        )}
      </div>

      {/* 3 Report Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-border">
        {[
          { id: 'eggs', label: '1. Eggs & HE Dispatches' },
          { id: 'feed', label: '2. Feed (kg & g/bird)' },
          { id: 'mortality', label: '3. Mortality & Culls' },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as ReportTab)}
              className={`min-h-[44px] border-b-2 px-4 py-2 text-sm font-semibold transition-colors ${
                active
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <RefreshingBar active={loading && Boolean(eggSalesSummary)} />

      {/* Lifetime Batch Summary Strip (shown whenever a specific batch is selected) */}
      {selectedBatch && (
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
              Housing Date: {selectedBatch.placementDate} → {selectedBatch.closedDate || 'Ongoing'}{' '}
              · Start Week {selectedBatch.startingAgeWeeks}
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
                    {formatNumber(eggSalesSummary?.totalHeDispatched ?? 0)}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Standalone Total Eggs Card */}
            <div className="rounded-lg border border-border bg-background p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Total Eggs
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-foreground">
                {formatNumber(eggTotals.total)}
              </p>
              <dl className="mt-2 grid grid-cols-2 gap-2 border-t border-border/70 pt-1.5 text-[11px]">
                <div>
                  <dt className="text-muted">Daily Logs</dt>
                  <dd className="font-mono font-semibold text-foreground">
                    {formatNumber(eggRecords.length)}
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
      )}

      {/* Helpful one-click switch to Cumulative when a narrow date preset has 0 records */}
      {!loading &&
        eggRecords.length === 0 &&
        rangePreset !== 'cumulative' &&
        rangePreset !== 'custom' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-xs">
            <span className="font-medium text-foreground">
              No egg records found in <strong>{RANGE_PRESETS.find((p) => p.id === rangePreset)?.label}</strong>. Historical or closed batch data may exist outside this window.
            </span>
            <button
              type="button"
              onClick={() => handlePresetChange('cumulative')}
              className="min-h-[36px] rounded-lg bg-primary px-3.5 py-1.5 text-xs font-bold text-white hover:bg-primary-hover"
            >
              View Cumulative (All Time)
            </button>
          </div>
        )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-status-alert/40 bg-surface px-4 py-3 text-xs font-medium text-status-alert"
        >
          {error}
        </div>
      )}

      {loading && !eggSalesSummary ? (
        <TableSkeleton rows={6} />
      ) : (
        <>
          {/* TAB 1: EGGS & HE DISPATCHES */}
          {activeTab === 'eggs' && (
            <div className="space-y-6">
              {/* Top Eggs KPI Strip (shown when All Batches is selected so HE always stands out) */}
              {!selectedBatch && (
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
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                      Total Eggs
                    </p>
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
                              <span className="font-mono text-[11px] text-muted">
                                · {r.batchCode}
                              </span>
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
                          <td className="px-3 py-2.5 text-right">
                            {formatNumber(eggTotals.jumbo)}
                          </td>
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
                        Total HE Produced: <strong>{formatNumber(eggSalesSummary?.totalHeProduced ?? 0)}</strong>
                      </span>
                      <span className="rounded-md border border-border bg-background px-2.5 py-1 text-foreground">
                        Total HE Dispatched: <strong>{formatNumber(eggSalesSummary?.totalHeDispatched ?? 0)}</strong>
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
                            <td className="px-4 py-2.5 font-mono text-muted">
                              {s.vehicleNumber || '—'}
                            </td>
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
          )}

          {/* TAB 2: FEED */}
          {activeTab === 'feed' && (
            <div className="space-y-6">
              <FeedCharts summaryRows={feedReportRows} consumptionRecords={feedConsumption} />

              <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
                <div className="border-b border-border px-5 py-3.5">
                  <h2 className="font-display text-sm font-bold text-foreground">
                    House-Wise &amp; Sex-Wise Feed Balance (kg)
                  </h2>
                  <p className="mt-0.5 text-xs text-muted">
                    Received &amp; Given reflect the selected date range; Remaining Stock is live cumulative balance.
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
                            <td className="px-4 py-2.5 text-right">
                              {row.feedReceivedKg.toFixed(2)}
                            </td>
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
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border font-mono">
                      {feedConsumption.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-6 text-center font-sans text-muted">
                            No feed consumption records in the selected range.
                          </td>
                        </tr>
                      ) : (
                        feedConsumption.map((c) => (
                          <tr key={c.id} className="hover:bg-background/50">
                            <td className="px-4 py-2.5">{c.feedDate}</td>
                            <td className="px-4 py-2.5 font-sans font-medium text-foreground">
                              {c.houseName}{' '}
                              <span className="font-mono text-[11px] text-muted">
                                · {c.batchCode}
                              </span>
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
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* TAB 3: MORTALITY & CULLS */}
          {activeTab === 'mortality' && (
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
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border font-mono">
                    {mortalityRecords.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center font-sans text-muted">
                          No mortality or cull records in the selected range.
                        </td>
                      </tr>
                    ) : (
                      mortalityRecords.map((r) => {
                        const batch = batchMap.get(r.batchId);
                        const initialTotal = batch
                          ? batch.initialFemales + batch.initialMales
                          : 0;
                        const totalDep = r.totalFemaleDepletion + r.totalMaleDepletion;
                        return (
                          <tr key={r.id} className="hover:bg-background/50">
                            <td className="px-4 py-2.5">{r.mortalityDate}</td>
                            <td className="px-4 py-2.5 font-sans font-medium text-foreground">
                              {r.houseName}{' '}
                              <span className="font-mono text-[11px] text-muted">
                                · {r.batchCode}
                              </span>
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
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
