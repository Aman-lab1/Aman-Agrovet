import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Egg,
  HeartPulse,
  Loader2,
  PackagePlus,
  Truck,
  Wheat,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AddPageSkeleton, RefreshingBar } from '../../components/common/Skeletons';
import { useAuth } from '../../contexts/AuthContext';
import {
  ApiError,
  createDailyProduction,
  createEggSale,
  createFeedStock,
  fetchDashboard,
  fetchEggSalesSummary,
  fetchHouses,
} from '../../services/apiClient';
import type {
  BirdSex,
  DashboardData,
  EggSalesSummary,
  House,
} from '../../types';
import {
  formatFlockAge,
  formatNumber,
  formatPercent,
  getTodayIsoDate,
} from '../../utils/flockMath';

function parseNonNegInt(raw: string): number {
  if (!raw.trim()) return 0;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : -1;
}

function parseNonNegFloat(raw: string): number {
  if (!raw.trim()) return 0;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : -1;
}

interface FeedbackBanner {
  type: 'success' | 'error' | 'partial';
  message: string;
  details?: string[];
}

export function AddDataPage() {
  const { user } = useAuth();
  const today = useMemo(() => getTodayIsoDate(), []);

  // Core reference state
  const [houses, setHouses] = useState<House[]>([]);
  const [selectedHouseId, setSelectedHouseId] = useState<string>('');
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [heSummary, setHeSummary] = useState<EggSalesSummary | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Accordion state: Block 1 open by default, Blocks 2 & 3 collapsed
  const [openDaily, setOpenDaily] = useState(true);
  const [openFeedStock, setOpenFeedStock] = useState(false);
  const [openEggSell, setOpenEggSell] = useState(false);

  // Block 1: Daily Production state
  const [dailyDate, setDailyDate] = useState(today);
  const [femaleMortality, setFemaleMortality] = useState('');
  const [femaleCulls, setFemaleCulls] = useState('');
  const [maleMortality, setMaleMortality] = useState('');
  const [maleCulls, setMaleCulls] = useState('');
  const [hatchingEggs, setHatchingEggs] = useState('');
  const [commercialEggs, setCommercialEggs] = useState('');
  const [jumboEggs, setJumboEggs] = useState('');
  const [crackEggs, setCrackEggs] = useState('');
  const [kachaEggs, setKachaEggs] = useState('');
  const [femaleFeedKg, setFemaleFeedKg] = useState('');
  const [maleFeedKg, setMaleFeedKg] = useState('');
  const [dailyNotes, setDailyNotes] = useState('');
  const [savingDaily, setSavingDaily] = useState(false);
  const [dailyFeedback, setDailyFeedback] = useState<FeedbackBanner | null>(null);
  const [duplicateConflictMsg, setDuplicateConflictMsg] = useState<string | null>(null);
  const [sanityWarnings, setSanityWarnings] = useState<string[] | null>(null);
  const [savedToast, setSavedToast] = useState<{
    headline: string;
    details: string[];
  } | null>(null);

  // Block 2: Feed Received / Restock state
  const [stockHouseId, setStockHouseId] = useState<string>('');
  const [stockDate, setStockDate] = useState(today);
  const [stockBirdSex, setStockBirdSex] = useState<BirdSex>('female');
  const [stockQuantityKg, setStockQuantityKg] = useState('');
  const [stockNotes, setStockNotes] = useState('');
  const [savingStock, setSavingStock] = useState(false);
  const [stockFeedback, setStockFeedback] = useState<FeedbackBanner | null>(null);

  // Block 3: Egg Sell / HE Dispatch state
  const [saleDate, setSaleDate] = useState(today);
  const [saleHouseId, setSaleHouseId] = useState<string>(''); // '' = All / Farm-wide
  const [saleQuantity, setSaleQuantity] = useState('');
  const [saleVehicle, setSaleVehicle] = useState('');
  const [saleBuyer, setSaleBuyer] = useState('');
  const [saleNotes, setSaleNotes] = useState('');
  const [savingSale, setSavingSale] = useState(false);
  const [saleFeedback, setSaleFeedback] = useState<FeedbackBanner | null>(null);

  const loadContext = useCallback(
    async (targetDate: string) => {
      setLoadError(null);
      setRefreshing(true);
      try {
        const [housesList, dashData, salesSummary] = await Promise.all([
          fetchHouses(),
          fetchDashboard({ range: 'today', date: targetDate }),
          fetchEggSalesSummary(),
        ]);
        const activeHouses = housesList.filter((h) => h.isActive);
        setHouses(activeHouses);
        setDashboard(dashData);
        setHeSummary(salesSummary);

        setSelectedHouseId((prev) => {
          if (prev && activeHouses.some((h) => String(h.id) === prev)) return prev;
          if (
            user?.defaultHouseId &&
            activeHouses.some((h) => h.id === user.defaultHouseId)
          ) {
            return String(user.defaultHouseId);
          }
          return activeHouses[0] ? String(activeHouses[0].id) : '';
        });
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Failed to load farm data');
      } finally {
        setInitialLoading(false);
        setRefreshing(false);
      }
    },
    [user?.defaultHouseId],
  );

  useEffect(() => {
    void loadContext(dailyDate);
  }, [dailyDate, loadContext]);

  // Keep Block 2 & Block 3 default house aligned with top house selector
  useEffect(() => {
    if (selectedHouseId) {
      setStockHouseId(selectedHouseId);
      setSaleHouseId(selectedHouseId);
    }
  }, [selectedHouseId]);

  const selectedHouseNum = selectedHouseId ? Number(selectedHouseId) : null;
  const activeBatch = useMemo(() => {
    if (!dashboard || !selectedHouseNum) return null;
    return dashboard.batches.find((b) => b.houseId === selectedHouseNum) ?? null;
  }, [dashboard, selectedHouseNum]);

  const flockAgeLabel = useMemo(() => {
    if (!activeBatch) return 'No active batch';
    return formatFlockAge(activeBatch.placementDate, activeBatch.startingAgeWeeks, dailyDate);
  }, [activeBatch, dailyDate]);

  const openingLiveFemales = activeBatch?.openingLiveFemales ?? 0;
  const openingLiveMales = activeBatch?.openingLiveMales ?? 0;

  // Live Egg Production calculations
  const heVal = Math.max(0, parseNonNegInt(hatchingEggs));
  const comVal = Math.max(0, parseNonNegInt(commercialEggs));
  const jumboVal = Math.max(0, parseNonNegInt(jumboEggs));
  const crackVal = Math.max(0, parseNonNegInt(crackEggs));
  const kachaVal = Math.max(0, parseNonNegInt(kachaEggs));
  const comPlusJumbo = comVal + jumboVal;
  const crackPlusKacha = crackVal + kachaVal;
  const totalEggsLive = heVal + comPlusJumbo + crackPlusKacha;

  // Live Feed g/bird previews & 1-line sticky summary numbers
  const femaleKgNum = parseNonNegFloat(femaleFeedKg);
  const maleKgNum = parseNonNegFloat(maleFeedKg);
  const totalFeedLiveKg = Math.max(0, femaleKgNum) + Math.max(0, maleKgNum);
  const totalDeadLive =
    Math.max(0, parseNonNegInt(femaleMortality)) +
    Math.max(0, parseNonNegInt(femaleCulls)) +
    Math.max(0, parseNonNegInt(maleMortality)) +
    Math.max(0, parseNonNegInt(maleCulls));
  const femaleGramsPerBird =
    femaleKgNum > 0 && openingLiveFemales > 0
      ? ((femaleKgNum * 1000) / openingLiveFemales).toFixed(1)
      : null;
  const maleGramsPerBird =
    maleKgNum > 0 && openingLiveMales > 0
      ? ((maleKgNum * 1000) / openingLiveMales).toFixed(1)
      : null;

  // Remaining feed stock for selected house in Block 2
  const stockHouseNum = stockHouseId ? Number(stockHouseId) : null;
  const stockHouseFemaleRem = useMemo(() => {
    if (!dashboard || !stockHouseNum) return null;
    return (
      dashboard.feedStockByHouseSex.find(
        (r) => r.houseId === stockHouseNum && r.birdSex === 'female',
      )?.remainingKg ?? null
    );
  }, [dashboard, stockHouseNum]);

  const stockHouseMaleRem = useMemo(() => {
    if (!dashboard || !stockHouseNum) return null;
    return (
      dashboard.feedStockByHouseSex.find(
        (r) => r.houseId === stockHouseNum && r.birdSex === 'male',
      )?.remainingKg ?? null
    );
  }, [dashboard, stockHouseNum]);

  // Block 1 Submit (Atomic single transaction with pre-save sanity check & duplicate-entry guard)
  const submitDailyProduction = async (allowDuplicate: boolean, skipSanityCheck = false) => {
    setDailyFeedback(null);
    setDuplicateConflictMsg(null);
    setSanityWarnings(null);
    setSavedToast(null);

    if (!activeBatch) {
      setDailyFeedback({
        type: 'error',
        message: 'No active flock batch found for the selected house.',
      });
      return;
    }

    const fMort = parseNonNegInt(femaleMortality);
    const fCull = parseNonNegInt(femaleCulls);
    const mMort = parseNonNegInt(maleMortality);
    const mCull = parseNonNegInt(maleCulls);
    const he = parseNonNegInt(hatchingEggs);
    const com = parseNonNegInt(commercialEggs);
    const jumbo = parseNonNegInt(jumboEggs);
    const crack = parseNonNegInt(crackEggs);
    const kacha = parseNonNegInt(kachaEggs);
    const fFeed = parseNonNegFloat(femaleFeedKg);
    const mFeed = parseNonNegFloat(maleFeedKg);

    if (
      fMort < 0 ||
      fCull < 0 ||
      mMort < 0 ||
      mCull < 0 ||
      he < 0 ||
      com < 0 ||
      jumbo < 0 ||
      crack < 0 ||
      kacha < 0
    ) {
      setDailyFeedback({
        type: 'error',
        message: 'Dead/cull and egg counts must be whole numbers ≥ 0.',
      });
      return;
    }
    if (fFeed < 0 || mFeed < 0) {
      setDailyFeedback({
        type: 'error',
        message: 'Feed given (kg) must be a valid number ≥ 0.',
      });
      return;
    }

    const hasDepletion = fMort + fCull + mMort + mCull > 0;
    const hasEggs =
      hatchingEggs.trim() !== '' ||
      commercialEggs.trim() !== '' ||
      jumboEggs.trim() !== '' ||
      crackEggs.trim() !== '' ||
      kachaEggs.trim() !== '';
    const hasFemaleFeed = fFeed > 0;
    const hasMaleFeed = mFeed > 0;

    if (!hasDepletion && !hasEggs && !hasFemaleFeed && !hasMaleFeed) {
      setDailyFeedback({
        type: 'error',
        message: 'Enter at least one Dead/Cull, Egg, or Feed value before saving.',
      });
      return;
    }

    // Pre-save sanity check for extreme outlier typos
    if (!skipSanityCheck) {
      const warnings: string[] = [];
      if (hasEggs && openingLiveFemales > 0 && he > openingLiveFemales * 1.1) {
        warnings.push(
          `Hatching Eggs (${formatNumber(he)}) is more than 110% of today's live females (${formatNumber(openingLiveFemales)}).`,
        );
      }
      if (hasFemaleFeed && openingLiveFemales > 0 && fFeed > openingLiveFemales * 0.35) {
        warnings.push(
          `Female Feed (${fFeed.toFixed(1)} kg) is over 350 g/bird for ${formatNumber(openingLiveFemales)} live females.`,
        );
      }
      if (hasMaleFeed && openingLiveMales > 0 && mFeed > openingLiveMales * 0.35) {
        warnings.push(
          `Male Feed (${mFeed.toFixed(1)} kg) is over 350 g/bird for ${formatNumber(openingLiveMales)} live males.`,
        );
      }
      if (warnings.length > 0) {
        setSanityWarnings(warnings);
        return;
      }
    }

    setSavingDaily(true);
    try {
      await createDailyProduction({
        batchId: activeBatch.id,
        entryDate: dailyDate,
        allowDuplicate,
        notes: dailyNotes.trim() || undefined,
        ...(hasDepletion
          ? {
              depletion: {
                femaleMortality: fMort,
                femaleCulls: fCull,
                maleMortality: mMort,
                maleCulls: mCull,
                reasonCategory: 'Daily Log',
              },
            }
          : {}),
        ...(hasEggs
          ? {
              eggs: {
                hatchingEggs: he,
                commercialEggs: com,
                jumboEggs: jumbo,
                crackEggs: crack,
                kachaEggs: kacha,
              },
            }
          : {}),
        ...(hasFemaleFeed || hasMaleFeed
          ? {
              feed: {
                ...(hasFemaleFeed ? { femaleKg: fFeed } : {}),
                ...(hasMaleFeed ? { maleKg: mFeed } : {}),
              },
            }
          : {}),
      });

      const details: string[] = [];
      if (hasDepletion) {
        details.push(
          `Dead/Culls: F ${fMort}/${fCull} · M ${mMort}/${mCull}`,
        );
      }
      if (hasEggs) {
        const total = he + com + jumbo + crack + kacha;
        details.push(`Eggs: ${formatNumber(total)} total (${formatNumber(he)} HE)`);
      }
      if (hasFemaleFeed) details.push(`Female Feed: ${fFeed.toFixed(1)} kg`);
      if (hasMaleFeed) details.push(`Male Feed: ${mFeed.toFixed(1)} kg`);

      const summaryParts: string[] = [];
      if (hasEggs) summaryParts.push(`${formatNumber(he)} HE`);
      if (hasFemaleFeed || hasMaleFeed) summaryParts.push(`${(fFeed + mFeed).toFixed(0)} kg feed`);
      if (hasDepletion) summaryParts.push(`${fMort + fCull + mMort + mCull} dead/cull`);

      setFemaleMortality('');
      setFemaleCulls('');
      setMaleMortality('');
      setMaleCulls('');
      setHatchingEggs('');
      setCommercialEggs('');
      setJumboEggs('');
      setCrackEggs('');
      setKachaEggs('');
      setFemaleFeedKg('');
      setMaleFeedKg('');
      setDailyNotes('');
      setSavedToast({
        headline: `Saved for ${activeBatch.houseName}${summaryParts.length > 0 ? ` · ${summaryParts.join(' · ')}` : ''}`,
        details,
      });

      await loadContext(dailyDate);
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 409) {
        setDuplicateConflictMsg(err.message);
      } else {
        setDailyFeedback({
          type: 'error',
          message: err instanceof Error ? err.message : 'Could not save daily production.',
        });
      }
    } finally {
      setSavingDaily(false);
    }
  };

  const handleSaveDailyProduction = async (e: FormEvent) => {
    e.preventDefault();
    await submitDailyProduction(false, false);
  };

  // Block 2 Submit: Feed Received / Restock
  const handleSaveFeedStock = async (e: FormEvent) => {
    e.preventDefault();
    setStockFeedback(null);

    const hId = Number(stockHouseId);
    const kg = parseNonNegFloat(stockQuantityKg);

    if (!Number.isInteger(hId) || hId <= 0) {
      setStockFeedback({ type: 'error', message: 'Select a valid house.' });
      return;
    }
    if (!stockDate) {
      setStockFeedback({ type: 'error', message: 'Select a date.' });
      return;
    }
    if (kg <= 0) {
      setStockFeedback({ type: 'error', message: 'Enter feed weight greater than 0 kg.' });
      return;
    }

    setSavingStock(true);
    try {
      await createFeedStock({
        houseId: hId,
        entryDate: stockDate,
        birdSex: stockBirdSex,
        feedType: stockBirdSex === 'female' ? 'Female Breeder Feed' : 'Male Breeder Feed',
        quantityKg: kg,
        notes: stockNotes.trim() || undefined,
      });
      const houseName = houses.find((h) => h.id === hId)?.houseName ?? 'House';
      setStockQuantityKg('');
      setStockNotes('');
      setStockFeedback({
        type: 'success',
        message: `Added ${kg.toFixed(2)} kg (${stockBirdSex === 'female' ? 'Female' : 'Male'}) to ${houseName}.`,
      });
      await loadContext(dailyDate);
    } catch (err) {
      setStockFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to save feed received entry.',
      });
    } finally {
      setSavingStock(false);
    }
  };

  // Block 3 Submit: Egg Sell / Hatching Egg Dispatch
  const handleSaveEggSale = async (e: FormEvent) => {
    e.preventDefault();
    setSaleFeedback(null);

    const qty = parseNonNegInt(saleQuantity);
    if (!saleDate) {
      setSaleFeedback({ type: 'error', message: 'Select a dispatch date.' });
      return;
    }
    if (qty <= 0) {
      setSaleFeedback({
        type: 'error',
        message: 'Enter Hatching Eggs Taken (whole number > 0).',
      });
      return;
    }

    const houseIdOrNull = saleHouseId ? Number(saleHouseId) : null;
    const matchedBatch = houseIdOrNull
      ? dashboard?.batches.find((b) => b.houseId === houseIdOrNull) ?? null
      : null;

    setSavingSale(true);
    try {
      await createEggSale({
        saleDate,
        houseId: houseIdOrNull,
        batchId: matchedBatch?.id ?? null,
        quantity: qty,
        vehicleNumber: saleVehicle.trim() || undefined,
        buyerParty: saleBuyer.trim() || undefined,
        notes: saleNotes.trim() || undefined,
      });
      setSaleQuantity('');
      setSaleVehicle('');
      setSaleBuyer('');
      setSaleNotes('');
      setSaleFeedback({
        type: 'success',
        message: `Dispatched ${formatNumber(qty)} Hatching Eggs (${saleDate}).`,
      });
      await loadContext(dailyDate);
    } catch (err) {
      setSaleFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to save HE dispatch.',
      });
    } finally {
      setSavingSale(false);
    }
  };

  const remainingHeStock = heSummary?.remainingHeStock ?? dashboard?.heStock.remainingHeStock ?? 0;

  if (initialLoading) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 pb-8">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-foreground">
              + Add Daily Data
            </h1>
            <p className="mt-0.5 text-xs text-muted">
              Fast mobile entry for daily production, feed restock, and HE dispatches
            </p>
          </div>
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center rounded-md border border-border bg-surface px-3.5 text-xs font-semibold text-foreground hover:bg-background"
          >
            Dashboard
          </Link>
        </div>
        <AddPageSkeleton />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-24 lg:pb-8">
      {/* Page Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-foreground">
            + Add Daily Data
          </h1>
          <p className="mt-0.5 text-xs text-muted">
            Fast mobile entry for daily production, feed restock, and HE dispatches
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex min-h-[44px] items-center rounded-md border border-border bg-surface px-3.5 text-xs font-semibold text-foreground hover:bg-background"
        >
          Dashboard
        </Link>
      </div>

      <RefreshingBar active={refreshing} />

      {/* Bold Full-Width Post-Save Confirmation Card */}
      {savedToast && (
        <div
          role="status"
          className="rounded-xl border border-primary bg-primary p-4 text-white shadow-md"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-white" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-display text-base font-bold leading-snug">{savedToast.headline}</p>
              {savedToast.details.length > 0 && (
                <p className="mt-1 font-mono text-xs text-white/90">
                  {savedToast.details.join(' · ')}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  to="/"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-bold text-primary shadow-sm transition-opacity hover:opacity-95"
                >
                  <span>View on Dashboard</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={() => setSavedToast(null)}
                  className="inline-flex min-h-[40px] items-center rounded-lg border border-white/30 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Top Sticky-Friendly House Selector */}
      <section className="rounded-xl border border-border bg-surface p-4 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
          <Building2 className="h-4 w-4 text-primary" aria-hidden="true" />
          <label htmlFor="add-top-house">Active House</label>
        </div>
        <select
          id="add-top-house"
          value={selectedHouseId}
          onChange={(e) => {
            setSelectedHouseId(e.target.value);
            setDailyFeedback(null);
            setDuplicateConflictMsg(null);
          }}
          disabled={initialLoading || houses.length === 0}
          className="mt-2 min-h-[48px] w-full rounded-lg border border-border bg-background px-3.5 text-sm font-semibold text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
        >
          {houses.length === 0 ? (
            <option value="">No active houses available</option>
          ) : (
            houses.map((h) => (
              <option key={h.id} value={h.id}>
                {h.houseName}
                {h.primarySupervisorName ? ` — ${h.primarySupervisorName}` : ''}
                {user?.defaultHouseId === h.id ? ' (Default)' : ''}
              </option>
            ))
          )}
        </select>

        {loadError && (
          <p role="alert" className="mt-2 text-xs font-medium text-status-alert">
            {loadError}
          </p>
        )}
      </section>

      {/* BLOCK 1: DAILY PRODUCTION (Default Open) */}
      <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
        <button
          type="button"
          onClick={() => setOpenDaily((v) => !v)}
          aria-expanded={openDaily}
          className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-background/60"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Egg className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold text-foreground">
                1. Daily Production
              </h2>
              <p className="text-[11px] text-muted">
                Dead &amp; Weak Birds · 5 Egg Types · Feed Given (kg)
              </p>
            </div>
          </div>
          {openDaily ? (
            <ChevronUp className="h-5 w-5 text-muted" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-5 w-5 text-muted" aria-hidden="true" />
          )}
        </button>

        {openDaily && (
          <form onSubmit={handleSaveDailyProduction} className="space-y-4 border-t border-border p-4">
            {/* Date + Read-Only Flock Age & Live Birds Today */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="daily-date"
                  className="block text-xs font-semibold text-foreground"
                >
                  Entry Date
                </label>
                <input
                  id="daily-date"
                  type="date"
                  value={dailyDate}
                  onChange={(e) => {
                    setDailyDate(e.target.value);
                    setDuplicateConflictMsg(null);
                  }}
                  required
                  className="mt-1 min-h-[46px] w-full rounded-lg border border-border bg-background px-3 text-sm font-mono text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="rounded-lg border border-border bg-background px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-muted">Flock Age</span>
                  <span className="font-mono text-xs font-bold text-primary">
                    {flockAgeLabel}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-border/70 pt-1.5">
                  <span className="text-[11px] font-medium text-muted">Live Birds Today</span>
                  <span className="font-mono text-xs font-semibold text-foreground">
                    F: {formatNumber(openingLiveFemales)} · M: {formatNumber(openingLiveMales)}
                  </span>
                </div>
              </div>
            </div>

            {!activeBatch && !initialLoading && (
              <div className="rounded-lg border border-status-warning/40 bg-background px-3.5 py-2.5 text-xs text-status-warning">
                No active batch in this house. Select another house or start a batch in Settings.
              </div>
            )}

            {/* Mini-Card 1: Dead & Weak Birds (Red-Tinted) */}
            <div className="space-y-3 rounded-xl border border-red-200 bg-red-50/45 p-3.5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-100 text-status-alert">
                  <HeartPulse className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-status-alert">
                    Dead &amp; Weak Birds
                  </h3>
                  <p className="text-[11px] text-muted">Leave blank or 0 if none today</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="f-mort" className="block text-xs font-semibold text-foreground">
                    Female Dead
                  </label>
                  <input
                    id="f-mort"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    placeholder="0"
                    value={femaleMortality}
                    onChange={(e) => setFemaleMortality(e.target.value)}
                    className="mt-1 min-h-[46px] w-full rounded-lg border border-red-200/80 bg-surface px-3 font-mono text-base text-foreground focus:border-status-alert focus:outline-none focus:ring-2 focus:ring-status-alert/20"
                  />
                </div>
                <div>
                  <label htmlFor="f-cull" className="block text-xs font-semibold text-foreground">
                    Female Cull
                  </label>
                  <input
                    id="f-cull"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    placeholder="0"
                    value={femaleCulls}
                    onChange={(e) => setFemaleCulls(e.target.value)}
                    className="mt-1 min-h-[46px] w-full rounded-lg border border-red-200/80 bg-surface px-3 font-mono text-base text-foreground focus:border-status-alert focus:outline-none focus:ring-2 focus:ring-status-alert/20"
                  />
                </div>
                <div>
                  <label htmlFor="m-mort" className="block text-xs font-semibold text-foreground">
                    Male Dead
                  </label>
                  <input
                    id="m-mort"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    placeholder="0"
                    value={maleMortality}
                    onChange={(e) => setMaleMortality(e.target.value)}
                    className="mt-1 min-h-[46px] w-full rounded-lg border border-red-200/80 bg-surface px-3 font-mono text-base text-foreground focus:border-status-alert focus:outline-none focus:ring-2 focus:ring-status-alert/20"
                  />
                </div>
                <div>
                  <label htmlFor="m-cull" className="block text-xs font-semibold text-foreground">
                    Male Cull
                  </label>
                  <input
                    id="m-cull"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    placeholder="0"
                    value={maleCulls}
                    onChange={(e) => setMaleCulls(e.target.value)}
                    className="mt-1 min-h-[46px] w-full rounded-lg border border-red-200/80 bg-surface px-3 font-mono text-base text-foreground focus:border-status-alert focus:outline-none focus:ring-2 focus:ring-status-alert/20"
                  />
                </div>
              </div>
            </div>

            {/* Mini-Card 2: Eggs Collected (Green-Tinted, HE Prominent) */}
            <div className="space-y-3 rounded-xl border border-primary/25 bg-primary/[0.04] p-3.5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/15 text-primary">
                  <Egg className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-primary">
                    Eggs Collected
                  </h3>
                  <p className="text-[11px] text-muted">Enter Hatching Eggs (HE) first</p>
                </div>
              </div>

              {/* Prominent Hatching Eggs (HE) Input First */}
              <div className="rounded-lg border-2 border-primary/40 bg-surface p-3">
                <label
                  htmlFor="egg-he"
                  className="flex items-center justify-between text-xs font-bold text-primary"
                >
                  <span>Hatching Eggs (HE)</span>
                  <span className="font-mono text-[11px] font-semibold">
                    HE%: {formatPercent(heVal, totalEggsLive)}
                  </span>
                </label>
                <input
                  id="egg-he"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  placeholder="0"
                  value={hatchingEggs}
                  onChange={(e) => setHatchingEggs(e.target.value)}
                  className="mt-1.5 min-h-[48px] w-full rounded-lg border border-primary/35 bg-background px-3 font-mono text-lg font-bold text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
                />
              </div>

              {/* Other 4 Egg Types */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="egg-com" className="block text-xs font-semibold text-foreground">
                    Commercial
                  </label>
                  <input
                    id="egg-com"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    placeholder="0"
                    value={commercialEggs}
                    onChange={(e) => setCommercialEggs(e.target.value)}
                    className="mt-1 min-h-[46px] w-full rounded-lg border border-border bg-surface px-3 font-mono text-base text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div>
                  <label htmlFor="egg-jumbo" className="block text-xs font-semibold text-foreground">
                    Jumbo
                  </label>
                  <input
                    id="egg-jumbo"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    placeholder="0"
                    value={jumboEggs}
                    onChange={(e) => setJumboEggs(e.target.value)}
                    className="mt-1 min-h-[46px] w-full rounded-lg border border-border bg-surface px-3 font-mono text-base text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div>
                  <label htmlFor="egg-crack" className="block text-xs font-semibold text-foreground">
                    Crack
                  </label>
                  <input
                    id="egg-crack"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    placeholder="0"
                    value={crackEggs}
                    onChange={(e) => setCrackEggs(e.target.value)}
                    className="mt-1 min-h-[46px] w-full rounded-lg border border-border bg-surface px-3 font-mono text-base text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div>
                  <label htmlFor="egg-kacha" className="block text-xs font-semibold text-foreground">
                    Kacha
                  </label>
                  <input
                    id="egg-kacha"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    placeholder="0"
                    value={kachaEggs}
                    onChange={(e) => setKachaEggs(e.target.value)}
                    className="mt-1 min-h-[46px] w-full rounded-lg border border-border bg-surface px-3 font-mono text-base text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </div>

              {/* Clean Stacked Live Egg Summary */}
              <div className="grid grid-cols-3 gap-2 rounded-lg border border-primary/20 bg-surface p-2.5 text-center">
                <div>
                  <p className="text-[11px] font-medium text-muted">Total Eggs</p>
                  <p className="mt-0.5 font-mono text-base font-bold text-primary">
                    {formatNumber(totalEggsLive)}
                  </p>
                </div>
                <div className="border-x border-border/70 px-1">
                  <p className="text-[11px] font-medium text-muted">Com + Jumbo</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-foreground">
                    {formatNumber(comPlusJumbo)}
                  </p>
                  <p className="text-[10px] text-muted">
                    Reject: {formatNumber(crackPlusKacha)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-muted">HD %</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-foreground">
                    {formatPercent(totalEggsLive, openingLiveFemales)}
                  </p>
                  <p className="text-[10px] text-primary font-medium">
                    HE%: {formatPercent(heVal, totalEggsLive)}
                  </p>
                </div>
              </div>
            </div>

            {/* Mini-Card 3: Feed Given (Amber-Tinted) */}
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/55 p-3.5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                  <Wheat className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-amber-900">
                    Feed Given (kg)
                  </h3>
                  <p className="text-[11px] text-muted">Daily feed weight in kilograms</p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="feed-female-kg"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Female Feed (kg)
                    </label>
                    {femaleGramsPerBird && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-900">
                        {femaleGramsPerBird} g/bird
                      </span>
                    )}
                  </div>
                  <input
                    id="feed-female-kg"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    placeholder="0.00"
                    value={femaleFeedKg}
                    onChange={(e) => setFemaleFeedKg(e.target.value)}
                    className="mt-1 min-h-[46px] w-full rounded-lg border border-amber-200/90 bg-surface px-3 font-mono text-base text-foreground focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="feed-male-kg"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Male Feed (kg)
                    </label>
                    {maleGramsPerBird && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-900">
                        {maleGramsPerBird} g/bird
                      </span>
                    )}
                  </div>
                  <input
                    id="feed-male-kg"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    placeholder="0.00"
                    value={maleFeedKg}
                    onChange={(e) => setMaleFeedKg(e.target.value)}
                    className="mt-1 min-h-[46px] w-full rounded-lg border border-amber-200/90 bg-surface px-3 font-mono text-base text-foreground focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
              </div>
            </div>

            {/* Optional Notes */}
            <div>
              <label htmlFor="daily-notes" className="block text-xs font-medium text-foreground">
                Notes (Optional)
              </label>
              <input
                id="daily-notes"
                type="text"
                placeholder="Any remarks for today's entry..."
                value={dailyNotes}
                onChange={(e) => setDailyNotes(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            {duplicateConflictMsg && (
              <div
                role="alert"
                className="space-y-3 rounded-lg border border-status-warning/50 bg-status-warning/10 p-3.5 text-xs text-foreground"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-status-warning"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold text-foreground">{duplicateConflictMsg}</p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      If this is an additional entry for the same day, confirm below.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={savingDaily}
                    onClick={() => void submitDailyProduction(true, true)}
                    className="inline-flex min-h-[40px] items-center justify-center rounded-md bg-status-warning px-3.5 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    Save Anyway (Add Extra Entry)
                  </button>
                  <button
                    type="button"
                    disabled={savingDaily}
                    onClick={() => setDuplicateConflictMsg(null)}
                    className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-background"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {dailyFeedback && <InlineFeedback banner={dailyFeedback} />}

            <button
              type="submit"
              disabled={savingDaily || !activeBatch}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingDaily && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{savingDaily ? 'Saving Daily Production...' : 'Save Daily Production'}</span>
            </button>
          </form>
        )}
      </section>

      {/* BLOCK 2: FEED RECEIVED / RESTOCK (Collapsed by Default) */}
      <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
        <button
          type="button"
          onClick={() => setOpenFeedStock((v) => !v)}
          aria-expanded={openFeedStock}
          className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-background/60"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <PackagePlus className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold text-foreground">
                2. Feed Truck Received (kg)
              </h2>
              <p className="text-[11px] text-muted">
                Log incoming feed delivery in kg by House &amp; Bird Sex
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {stockHouseFemaleRem !== null && stockHouseMaleRem !== null && (
              <span className="hidden rounded-md border border-border bg-background px-2 py-0.5 font-mono text-[11px] font-medium text-foreground sm:inline-block">
                F: {stockHouseFemaleRem.toFixed(0)}kg · M: {stockHouseMaleRem.toFixed(0)}kg
              </span>
            )}
            {openFeedStock ? (
              <ChevronUp className="h-5 w-5 text-muted" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-5 w-5 text-muted" aria-hidden="true" />
            )}
          </div>
        </button>

        {openFeedStock && (
          <form onSubmit={handleSaveFeedStock} className="space-y-4 border-t border-border p-4">
            {stockHouseFemaleRem !== null && stockHouseMaleRem !== null && (
              <div className="flex items-center justify-between rounded-lg border border-border bg-background px-3.5 py-2 text-xs">
                <span className="text-muted">Current Remaining Stock</span>
                <span className="font-mono font-semibold text-foreground">
                  Female: {stockHouseFemaleRem.toFixed(2)} kg · Male:{' '}
                  {stockHouseMaleRem.toFixed(2)} kg
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="stock-house" className="block text-xs font-semibold text-foreground">
                  House
                </label>
                <select
                  id="stock-house"
                  value={stockHouseId}
                  onChange={(e) => setStockHouseId(e.target.value)}
                  required
                  className="mt-1 min-h-[46px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  {houses.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.houseName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="stock-date" className="block text-xs font-semibold text-foreground">
                  Date Received
                </label>
                <input
                  id="stock-date"
                  type="date"
                  value={stockDate}
                  onChange={(e) => setStockDate(e.target.value)}
                  required
                  className="mt-1 min-h-[46px] w-full rounded-lg border border-border bg-background px-3 font-mono text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <span className="block text-xs font-semibold text-foreground">Bird Sex</span>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  {(['female', 'male'] as const).map((sex) => {
                    const active = stockBirdSex === sex;
                    return (
                      <button
                        key={sex}
                        type="button"
                        onClick={() => setStockBirdSex(sex)}
                        className={`min-h-[46px] rounded-lg border text-sm font-semibold transition-colors ${
                          active
                            ? 'border-primary bg-primary text-white'
                            : 'border-border bg-background text-foreground hover:border-primary/40'
                        }`}
                      >
                        {sex === 'female' ? 'Female' : 'Male'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="stock-kg" className="block text-xs font-semibold text-foreground">
                  Weight Received (kg)
                </label>
                <input
                  id="stock-kg"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  placeholder="e.g. 2500"
                  value={stockQuantityKg}
                  onChange={(e) => setStockQuantityKg(e.target.value)}
                  required
                  className="mt-1 min-h-[46px] w-full rounded-lg border border-border bg-background px-3 font-mono text-base text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="stock-notes" className="block text-xs font-medium text-foreground">
                Truck / Plant / Notes (Optional)
              </label>
              <input
                id="stock-notes"
                type="text"
                placeholder="Truck number, plant name, challan notes..."
                value={stockNotes}
                onChange={(e) => setStockNotes(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            {stockFeedback && <InlineFeedback banner={stockFeedback} />}

            <button
              type="submit"
              disabled={savingStock}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingStock && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{savingStock ? 'Saving Feed Restock...' : 'Save Feed Received'}</span>
            </button>
          </form>
        )}
      </section>

      {/* BLOCK 3: EGG SELL / HATCHING EGG DISPATCH (Collapsed by Default) */}
      <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
        <button
          type="button"
          onClick={() => setOpenEggSell((v) => !v)}
          aria-expanded={openEggSell}
          className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-background/60"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Truck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold text-foreground">
                3. Hatching Eggs Sent Out (HE)
              </h2>
              <p className="text-[11px] text-muted">
                Record Hatching Eggs dispatched to hatchery / buyer
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-md border border-primary/30 bg-primary/5 px-2.5 py-1 font-mono text-xs font-bold text-primary">
              HE Stock: {formatNumber(remainingHeStock)}
            </span>
            {openEggSell ? (
              <ChevronUp className="h-5 w-5 text-muted" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-5 w-5 text-muted" aria-hidden="true" />
            )}
          </div>
        </button>

        {openEggSell && (
          <form onSubmit={handleSaveEggSale} className="space-y-4 border-t border-border p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="sale-date" className="block text-xs font-semibold text-foreground">
                  Dispatch Date
                </label>
                <input
                  id="sale-date"
                  type="date"
                  value={saleDate}
                  onChange={(e) => setSaleDate(e.target.value)}
                  required
                  className="mt-1 min-h-[46px] w-full rounded-lg border border-border bg-background px-3 font-mono text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label htmlFor="sale-house" className="block text-xs font-medium text-foreground">
                  House (Optional)
                </label>
                <select
                  id="sale-house"
                  value={saleHouseId}
                  onChange={(e) => setSaleHouseId(e.target.value)}
                  className="mt-1 min-h-[46px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">Farm-Wide (All Houses)</option>
                  {houses.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.houseName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="sale-qty" className="block text-xs font-semibold text-foreground">
                Hatching Eggs Sent Out (HE)
              </label>
              <input
                id="sale-qty"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                placeholder="e.g. 4200"
                value={saleQuantity}
                onChange={(e) => setSaleQuantity(e.target.value)}
                required
                className="mt-1 min-h-[48px] w-full rounded-lg border border-border bg-background px-3 font-mono text-base font-semibold text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="sale-vehicle" className="block text-xs font-medium text-foreground">
                  Vehicle / Car Number (Optional)
                </label>
                <input
                  id="sale-vehicle"
                  type="text"
                  placeholder="e.g. WB-02-AB-1234"
                  value={saleVehicle}
                  onChange={(e) => setSaleVehicle(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label htmlFor="sale-buyer" className="block text-xs font-medium text-foreground">
                  Buyer / Hatchery Party (Optional)
                </label>
                <input
                  id="sale-buyer"
                  type="text"
                  placeholder="Hatchery or buyer name"
                  value={saleBuyer}
                  onChange={(e) => setSaleBuyer(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="sale-notes" className="block text-xs font-medium text-foreground">
                Notes (Optional)
              </label>
              <input
                id="sale-notes"
                type="text"
                placeholder="Tray count, gate pass, remarks..."
                value={saleNotes}
                onChange={(e) => setSaleNotes(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            {saleFeedback && <InlineFeedback banner={saleFeedback} />}

            <button
              type="submit"
              disabled={savingSale}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingSale && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{savingSale ? 'Saving...' : 'Save Hatching Eggs Sent Out'}</span>
            </button>
          </form>
        )}
      </section>

      {/* Mobile Sticky Bottom Save Bar for Block 1 (Daily Production) */}
      {openDaily && activeBatch && (
        <div className="fixed inset-x-0 bottom-[64px] z-20 flex items-center justify-between gap-3 border-t border-border bg-surface/95 px-4 py-2.5 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] backdrop-blur lg:hidden">
          <div className="min-w-0">
            <p className="truncate font-mono text-xs font-bold text-foreground">
              HE: {formatNumber(heVal)} · Feed: {totalFeedLiveKg.toFixed(0)} kg · Dead:{' '}
              {formatNumber(totalDeadLive)}
            </p>
            <p className="truncate text-[11px] text-muted">{activeBatch.houseName}</p>
          </div>
          <button
            type="button"
            disabled={savingDaily}
            onClick={() => void submitDailyProduction(false, false)}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-primary-hover disabled:opacity-50"
          >
            {savingDaily && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            <span>{savingDaily ? 'Saving...' : 'Save'}</span>
          </button>
        </div>
      )}

      {/* Pre-Save Sanity Confirmation Modal (Extreme Outlier Guard) */}
      {sanityWarnings && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 px-4"
          onClick={() => setSanityWarnings(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sanity-check-title"
            className="w-full max-w-md rounded-xl border border-border bg-surface p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2
                  id="sanity-check-title"
                  className="font-display text-base font-bold text-foreground"
                >
                  Please Double-Check These Numbers
                </h2>
                <p className="mt-1 text-xs text-muted">
                  One or more values look unusually high for today&apos;s flock size:
                </p>
              </div>
            </div>

            <ul className="mt-3.5 space-y-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs font-medium text-foreground">
              {sanityWarnings.map((warning, idx) => (
                <li key={idx}>• {warning}</li>
              ))}
            </ul>

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setSanityWarnings(null)}
                className="min-h-[44px] rounded-lg border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface"
              >
                Go Back &amp; Check
              </button>
              <button
                type="button"
                disabled={savingDaily}
                onClick={() => void submitDailyProduction(false, true)}
                className="min-h-[44px] rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white hover:bg-primary-hover disabled:opacity-50"
              >
                Yes, Numbers Are Correct — Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function InlineFeedback({ banner }: { banner: FeedbackBanner }) {
  const styles =
    banner.type === 'success'
      ? 'border-status-nominal/40 bg-status-nominal/5 text-status-nominal'
      : banner.type === 'partial'
        ? 'border-status-warning/40 bg-status-warning/5 text-status-warning'
        : 'border-status-alert/40 bg-status-alert/5 text-status-alert';

  return (
    <div role="status" className={`rounded-lg border px-3.5 py-2.5 text-xs ${styles}`}>
      <div className="flex items-start gap-2 font-semibold">
        {banner.type === 'success' ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span>{banner.message}</span>
      </div>
      {banner.details && banner.details.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 pl-6 font-mono text-[11px] text-foreground">
          {banner.details.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
