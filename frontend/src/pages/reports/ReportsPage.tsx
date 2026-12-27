import { Download, FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { OwnerOnlyNotice } from '../../components/common/OwnerOnlyNotice';
import { RefreshingBar, TableSkeleton } from '../../components/common/Skeletons';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  ApiError,
  deleteEggSale,
  deleteFeedConsumption,
  deleteMortality,
  fetchBatches,
  fetchEggProduction,
  fetchEggSales,
  fetchEggSalesSummary,
  fetchFeedConsumption,
  fetchFeedStock,
  fetchFeedStockSummary,
  fetchHouses,
  fetchMortality,
  voidEggProduction,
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
import { getTodayIsoDate } from '../../utils/flockMath';
import {
  exportReportCsv,
  exportReportExcel,
  exportReportPdf,
  type FeedReportRow,
  type ReportExportContext,
  type ReportTab,
} from '../../utils/reportExports';
import { BatchPerformanceCard, BatchSummaryStrip } from './BatchSummaryStrip';
import { EggsReportTab } from './EggsReportTab';
import { FeedReportTab } from './FeedReportTab';
import { MortalityReportTab } from './MortalityReportTab';
import { RecordEditModal, type EditableReportRecord } from './RecordEditModal';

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

function buildFeedReportRows(
  feedStockSummary: FeedStockSummaryRow[],
  feedStockEntries: FeedStockEntry[],
  feedConsumption: FeedConsumptionRecord[],
  selectedBatch: FlockBatch | null,
): FeedReportRow[] {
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
}

export function ReportsPage() {
  const { isOwner } = useAuth();
  const { toast } = useToast();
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
  const [hasLoadedCurrentTab, setHasLoadedCurrentTab] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'csv' | 'xlsx' | 'pdf' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [editTarget, setEditTarget] = useState<EditableReportRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EditableReportRecord | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Track which tabs have been loaded for the current filter key so switching tabs is lazy
  const loadedFilterKeyRef = useRef<string>('');
  const loadedTabsRef = useRef<Set<ReportTab>>(new Set());

  const filterKey = `${selectedHouseId}|${selectedBatchId}|${rangePreset}|${customStart}|${customEnd}|${reloadNonce}`;

  const getQueryParams = useCallback(() => {
    const batchIdNum = selectedBatchId === 'all' ? undefined : Number(selectedBatchId);
    const houseIdNum =
      batchIdNum !== undefined
        ? undefined
        : selectedHouseId === 'all'
          ? undefined
          : Number(selectedHouseId);
    const { startDate, endDate } = computePresetBounds(rangePreset, customStart, customEnd);
    return { batchIdNum, houseIdNum, startDate, endDate };
  }, [selectedBatchId, selectedHouseId, rangePreset, customStart, customEnd]);

  // Load reference houses & batches once on mount
  useEffect(() => {
    if (!isOwner) return;
    let active = true;
    Promise.all([fetchHouses(), fetchBatches()])
      .then(([housesList, batchesList]) => {
        if (!active) return;
        setHouses(housesList.filter((h) => h.isActive));
        setBatches(batchesList);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load houses and batches');
      });
    return () => {
      active = false;
    };
  }, [isOwner]);

  const fetchTabSlice = useCallback(
    async (tab: ReportTab) => {
      const { batchIdNum, houseIdNum, startDate, endDate } = getQueryParams();

      if (tab === 'eggs') {
        const [eggsList, salesData, salesSummary] = await Promise.all([
          fetchEggProduction({ houseId: houseIdNum, batchId: batchIdNum, startDate, endDate }),
          fetchEggSales({ houseId: houseIdNum, batchId: batchIdNum, startDate, endDate }),
          fetchEggSalesSummary({
            houseId: houseIdNum,
            batchId: batchIdNum,
            startDate,
            endDate,
          }),
        ]);
        setEggRecords(eggsList);
        setEggSales(salesData.records);
        setEggSalesSummary(salesSummary);
        return {
          eggRecords: eggsList,
          eggSales: salesData.records,
          eggSalesSummary: salesSummary,
        };
      }

      if (tab === 'feed') {
        const [feedUsedData, feedInwardData, stockSummary] = await Promise.all([
          fetchFeedConsumption({ houseId: houseIdNum, batchId: batchIdNum, startDate, endDate }),
          fetchFeedStock({ houseId: houseIdNum, batchId: batchIdNum, startDate, endDate }),
          fetchFeedStockSummary({ houseId: houseIdNum, batchId: batchIdNum }),
        ]);
        setFeedConsumption(feedUsedData.records);
        setFeedStockEntries(feedInwardData.records);
        setFeedStockSummary(stockSummary);
        return {
          feedConsumption: feedUsedData.records,
          feedStockEntries: feedInwardData.records,
          feedStockSummary: stockSummary,
        };
      }

      const mortList = await fetchMortality({
        houseId: houseIdNum,
        batchId: batchIdNum,
        startDate,
        endDate,
      });
      setMortalityRecords(mortList);
      return { mortalityRecords: mortList };
    },
    [getQueryParams],
  );

  // Lazy-fetch only the active tab (plus lifetime strip slices when a specific batch is selected)
  useEffect(() => {
    if (!isOwner) return;

    if (loadedFilterKeyRef.current !== filterKey) {
      loadedFilterKeyRef.current = filterKey;
      loadedTabsRef.current = new Set();
    }

    const tabsToLoad: ReportTab[] = [];
    if (selectedBatchId !== 'all') {
      // BatchSummaryStrip + bottom 11-KPI card display Eggs, Feed, and Mortality together
      for (const t of ['eggs', 'feed', 'mortality'] as const) {
        if (!loadedTabsRef.current.has(t)) tabsToLoad.push(t);
      }
    } else {
      // Always include activeTab plus eggs & feed slices so the bottom 11-KPI card is accurate
      const needed = new Set<ReportTab>([activeTab, 'eggs', 'feed']);
      for (const t of needed) {
        if (!loadedTabsRef.current.has(t)) tabsToLoad.push(t);
      }
    }

    if (tabsToLoad.length === 0) {
      setLoading(false);
      setHasLoadedCurrentTab(true);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setHasLoadedCurrentTab(false);

    Promise.all(tabsToLoad.map((t) => fetchTabSlice(t)))
      .then(() => {
        if (cancelled) return;
        for (const t of tabsToLoad) loadedTabsRef.current.add(t);
        setHasLoadedCurrentTab(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load reports');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOwner, filterKey, activeTab, selectedBatchId, fetchTabSlice]);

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

  const activeBatchesList = useMemo(() => batches.filter((b) => b.status === 'active'), [batches]);
  const closedBatchesList = useMemo(() => batches.filter((b) => b.status !== 'active'), [batches]);

  const matchingActiveBatches = useMemo(
    () =>
      activeBatchesList.filter(
        (b) => selectedHouseId === 'all' || String(b.houseId) === selectedHouseId,
      ),
    [activeBatchesList, selectedHouseId],
  );

  const performanceInitialFemales = selectedBatch
    ? selectedBatch.initialFemales
    : matchingActiveBatches.reduce((acc, b) => acc + b.initialFemales, 0);

  const showPerformanceCard = Boolean(selectedBatch || matchingActiveBatches.length > 0);

  const eggTotals = useMemo(
    () =>
      eggRecords.reduce(
        (acc, r) => ({
          hatching: acc.hatching + r.hatchingEggs,
          commercial: acc.commercial + r.commercialEggs,
          jumbo: acc.jumbo + r.jumboEggs,
          crack: acc.crack + r.crackEggs,
          kacha: acc.kacha + r.kachaEggs,
          total: acc.total + r.totalEggs,
        }),
        { hatching: 0, commercial: 0, jumbo: 0, crack: 0, kacha: 0, total: 0 },
      ),
    [eggRecords],
  );

  const feedReportRows = useMemo(
    () => buildFeedReportRows(feedStockSummary, feedStockEntries, feedConsumption, selectedBatch),
    [feedStockSummary, feedStockEntries, feedConsumption, selectedBatch],
  );

  const feedTotals = useMemo(() => {
    const femaleKg = feedConsumption
      .filter((c) => c.birdSex === 'female')
      .reduce((acc, c) => acc + Number(c.quantityKg), 0);
    const maleKg = feedConsumption
      .filter((c) => c.birdSex === 'male')
      .reduce((acc, c) => acc + Number(c.quantityKg), 0);
    return { femaleKg, maleKg, combinedKg: femaleKg + maleKg };
  }, [feedConsumption]);

  const mortalityTotals = useMemo(
    () =>
      mortalityRecords.reduce(
        (acc, r) => ({
          fMort: acc.fMort + r.femaleMortality,
          fCull: acc.fCull + r.femaleCulls,
          mMort: acc.mMort + r.maleMortality,
          mCull: acc.mCull + r.maleCulls,
          total: acc.total + r.totalFemaleDepletion + r.totalMaleDepletion,
        }),
        { fMort: 0, fCull: 0, mMort: 0, mCull: 0, total: 0 },
      ),
    [mortalityRecords],
  );

  if (!isOwner) {
    return <OwnerOnlyNotice moduleName="Reports & Analytics" />;
  }

  const buildExportContext = (overrides?: Partial<ReportExportContext>): ReportExportContext => {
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
      initialHousedFemales: selectedBatch
        ? selectedBatch.initialFemales
        : activeBatchesList
            .filter((b) => selectedHouseId === 'all' || String(b.houseId) === selectedHouseId)
            .reduce((acc, b) => acc + b.initialFemales, 0),
      eggRecords,
      eggSales,
      eggSalesSummary,
      feedReportRows,
      feedConsumption,
      mortalityRecords,
      batchMap,
      ...overrides,
    };
  };

  const handleExportCsv = () => {
    setExportError(null);
    try {
      exportReportCsv(activeTab, buildExportContext());
      toast.success('CSV report downloaded.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to export CSV';
      setExportError(msg);
      toast.error(msg);
    }
  };

  const handleExportExcel = async () => {
    setExportError(null);
    setExporting('xlsx');
    try {
      // Ensure all 3 sheets have data by lazily fetching any unloaded tabs on demand
      const missingTabs = (['eggs', 'feed', 'mortality'] as const).filter(
        (t) => !loadedTabsRef.current.has(t),
      );
      const overrides: Partial<ReportExportContext> = {};

      if (missingTabs.length > 0) {
        const fetched = await Promise.all(
          missingTabs.map(async (tab) => ({ tab, data: await fetchTabSlice(tab) })),
        );
        for (const item of fetched) {
          loadedTabsRef.current.add(item.tab);
          if (item.tab === 'eggs' && 'eggRecords' in item.data) {
            overrides.eggRecords = item.data.eggRecords;
            overrides.eggSales = item.data.eggSales;
            overrides.eggSalesSummary = item.data.eggSalesSummary;
          } else if (item.tab === 'feed' && 'feedConsumption' in item.data) {
            overrides.feedConsumption = item.data.feedConsumption;
            overrides.feedReportRows = buildFeedReportRows(
              item.data.feedStockSummary ?? [],
              item.data.feedStockEntries ?? [],
              item.data.feedConsumption ?? [],
              selectedBatch,
            );
          } else if (item.tab === 'mortality' && 'mortalityRecords' in item.data) {
            overrides.mortalityRecords = item.data.mortalityRecords;
          }
        }
      }

      await exportReportExcel(buildExportContext(overrides));
      toast.success('Excel workbook (.xlsx) downloaded.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to export Excel workbook';
      setExportError(msg);
      toast.error(msg);
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    setExportError(null);
    setExporting('pdf');
    try {
      const overrides: Partial<ReportExportContext> = {};
      if (activeTab === 'eggs' && !loadedTabsRef.current.has('feed')) {
        const feedData = await fetchTabSlice('feed');
        loadedTabsRef.current.add('feed');
        if ('feedConsumption' in feedData) {
          overrides.feedConsumption = feedData.feedConsumption;
          overrides.feedReportRows = buildFeedReportRows(
            feedData.feedStockSummary ?? [],
            feedData.feedStockEntries ?? [],
            feedData.feedConsumption ?? [],
            selectedBatch,
          );
        }
      }
      await exportReportPdf(activeTab, buildExportContext(overrides));
      toast.success('PDF report downloaded.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to export PDF';
      setExportError(msg);
      toast.error(msg);
    } finally {
      setExporting(null);
    }
  };

  const handleConfirmDelete = async (reason: string) => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setActionBanner(null);
    const effectiveReason = reason.trim() || 'Deleted by Business Owner';
    try {
      let successMsg = '';
      if (deleteTarget.kind === 'egg') {
        await voidEggProduction(deleteTarget.record.id, {
          version: deleteTarget.record.version,
          reason: effectiveReason,
        });
        successMsg = `Deleted egg log (${deleteTarget.record.collectionDate}).`;
      } else if (deleteTarget.kind === 'sale') {
        await deleteEggSale(deleteTarget.record.id, {
          version: deleteTarget.record.version,
          reason: effectiveReason,
        });
        successMsg = `Deleted HE dispatch (${deleteTarget.record.saleDate}).`;
      } else if (deleteTarget.kind === 'feed') {
        await deleteFeedConsumption(deleteTarget.record.id, {
          version: deleteTarget.record.version,
          reason: effectiveReason,
        });
        successMsg = `Deleted feed log (${deleteTarget.record.feedDate}).`;
      } else {
        await deleteMortality(deleteTarget.record.id, {
          version: deleteTarget.record.version,
          reason: effectiveReason,
        });
        successMsg = `Deleted mortality & culls log (${deleteTarget.record.mortalityDate}).`;
      }
      setActionBanner({ type: 'success', text: successMsg });
      toast.success(successMsg);
      setDeleteTarget(null);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete record.';
      setActionBanner({ type: 'error', text: msg });
      if (err instanceof ApiError && err.statusCode === 409) {
        toast.warning(msg);
      } else {
        toast.error(msg);
      }
    } finally {
      setDeleteBusy(false);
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
            Interactive charts and downloadable reports for Eggs, HE Dispatches, Feed (kg), and
            Mortality &amp; Culls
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

      <RefreshingBar active={loading && hasLoadedCurrentTab} />

      {selectedBatch && (
        <BatchSummaryStrip
          selectedBatch={selectedBatch}
          eggTotals={eggTotals}
          eggRecordsCount={eggRecords.length}
          eggSalesSummary={eggSalesSummary}
          feedTotals={feedTotals}
          mortalityTotals={mortalityTotals}
        />
      )}

      {/* Helpful one-click switch to Cumulative when a narrow date preset has 0 records */}
      {!loading &&
        activeTab === 'eggs' &&
        eggRecords.length === 0 &&
        rangePreset !== 'cumulative' &&
        rangePreset !== 'custom' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-xs">
            <span className="font-medium text-foreground">
              No egg records found in{' '}
              <strong>{RANGE_PRESETS.find((p) => p.id === rangePreset)?.label}</strong>. Historical
              or closed batch data may exist outside this window.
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

      {actionBanner && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-3 text-xs font-medium ${
            actionBanner.type === 'success'
              ? 'border-status-nominal/40 bg-surface text-status-nominal'
              : 'border-status-alert/40 bg-surface text-status-alert'
          }`}
        >
          {actionBanner.text}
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

      {loading && !hasLoadedCurrentTab ? (
        <TableSkeleton rows={6} />
      ) : (
        <>
          {activeTab === 'eggs' && (
            <EggsReportTab
              showKpiStrip={!selectedBatch}
              eggRecords={eggRecords}
              eggTotals={eggTotals}
              eggSales={eggSales}
              eggSalesSummary={eggSalesSummary}
              onEditEgg={(record) => setEditTarget({ kind: 'egg', record })}
              onDeleteEgg={(record) => setDeleteTarget({ kind: 'egg', record })}
              onEditSale={(record) => setEditTarget({ kind: 'sale', record })}
              onDeleteSale={(record) => setDeleteTarget({ kind: 'sale', record })}
            />
          )}

          {activeTab === 'feed' && (
            <FeedReportTab
              feedReportRows={feedReportRows}
              feedConsumption={feedConsumption}
              onEditFeed={(record) => setEditTarget({ kind: 'feed', record })}
              onDeleteFeed={(record) => setDeleteTarget({ kind: 'feed', record })}
            />
          )}

          {activeTab === 'mortality' && (
            <MortalityReportTab
              mortalityRecords={mortalityRecords}
              mortalityTotals={mortalityTotals}
              batchMap={batchMap}
              onEditMortality={(record) => setEditTarget({ kind: 'mortality', record })}
              onDeleteMortality={(record) => setDeleteTarget({ kind: 'mortality', record })}
            />
          )}

          {/* Green 11-KPI Batch Performance Summary Card at the bottom (below KPIs, Charts, Tables) */}
          {showPerformanceCard && (
            <BatchPerformanceCard
              title={
                selectedBatch
                  ? `Batch Performance Summary · ${selectedBatch.batchCode}`
                  : 'Active Batches Performance Summary'
              }
              initialHousedFemales={performanceInitialFemales}
              eggTotals={eggTotals}
              feedTotals={feedTotals}
            />
          )}
        </>
      )}

      <RecordEditModal
        target={editTarget}
        onClose={() => setEditTarget(null)}
        onSaved={(message) => {
          setEditTarget(null);
          setActionBanner({ type: 'success', text: message });
          toast.success(message);
          setReloadNonce((n) => n + 1);
        }}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Record"
        description={
          deleteTarget?.kind === 'egg'
            ? `Delete egg log (${deleteTarget.record.collectionDate})? Remaining HE stock and totals will automatically recalculate.`
            : deleteTarget?.kind === 'sale'
              ? `Delete HE dispatch of ${deleteTarget.record.quantity} HE (${deleteTarget.record.saleDate})? Remaining HE stock will automatically recalculate.`
              : deleteTarget?.kind === 'feed'
                ? `Delete feed log of ${deleteTarget.record.quantityKg} kg (${deleteTarget.record.feedDate})? Remaining feed stock will automatically recalculate.`
                : deleteTarget?.kind === 'mortality'
                  ? `Delete mortality & culls log (${deleteTarget.record.mortalityDate})? Live bird counts will automatically restore.`
                  : ''
        }
        confirmLabel="Delete Record"
        variant="danger"
        showReasonInput
        reasonLabel="Reason"
        reasonPlaceholder="e.g., Duplicate entry"
        busy={deleteBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
