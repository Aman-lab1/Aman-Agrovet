import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Egg,
  HeartPulse,
  Loader2,
  Wheat,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ApiError, createDailyProduction } from '../../services/apiClient';
import type { DashboardBatchMetric } from '../../types';
import { formatFlockAge, formatNumber, formatPercent } from '../../utils/flockMath';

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

interface DailyProductionBlockProps {
  open: boolean;
  onToggle: () => void;
  dailyDate: string;
  onDailyDateChange: (date: string) => void;
  activeBatch: DashboardBatchMetric | null;
  initialLoading: boolean;
  onSaved: (toast: { headline: string; details: string[] }) => void;
  onRefreshContext: (date: string) => Promise<void>;
}

export function DailyProductionBlock({
  open,
  onToggle,
  dailyDate,
  onDailyDateChange,
  activeBatch,
  initialLoading,
  onSaved,
  onRefreshContext,
}: DailyProductionBlockProps) {
  const [femaleMortality, setFemaleMortality] = useState('');
  const [femaleCulls, setFemaleCulls] = useState('');
  const [maleMortality, setMaleMortality] = useState('');
  const [maleCulls, setMaleCulls] = useState('');
  const [hatchingEggs, setHatchingEggs] = useState('');
  const [commercialEggs, setCommercialEggs] = useState('');
  const [jumboEggs, setJumboEggs] = useState('');
  const [crackEggs, setCrackEggs] = useState('');
  const [kachaEggs, setKachaEggs] = useState('');
  const [femaleFeedInput, setFemaleFeedInput] = useState('');
  const [maleFeedInput, setMaleFeedInput] = useState('');
  const [feedInputMode, setFeedInputMode] = useState<'g_per_bird' | 'kg'>('g_per_bird');
  const [dailyNotes, setDailyNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [duplicateConflictMsg, setDuplicateConflictMsg] = useState<string | null>(null);
  const [sanityWarnings, setSanityWarnings] = useState<string[] | null>(null);

  // Clear stale feedback when active house/batch or entry date changes
  useEffect(() => {
    setErrorMsg(null);
    setDuplicateConflictMsg(null);
  }, [activeBatch?.id, dailyDate]);

  const flockAgeLabel = useMemo(() => {
    if (!activeBatch) return 'No active batch';
    return formatFlockAge(activeBatch.placementDate, activeBatch.startingAgeWeeks, dailyDate);
  }, [activeBatch, dailyDate]);

  const openingLiveFemales = activeBatch?.openingLiveFemales ?? 0;
  const openingLiveMales = activeBatch?.openingLiveMales ?? 0;

  const heVal = Math.max(0, parseNonNegInt(hatchingEggs));
  const comVal = Math.max(0, parseNonNegInt(commercialEggs));
  const jumboVal = Math.max(0, parseNonNegInt(jumboEggs));
  const crackVal = Math.max(0, parseNonNegInt(crackEggs));
  const kachaVal = Math.max(0, parseNonNegInt(kachaEggs));
  const comPlusJumbo = comVal + jumboVal;
  const crackPlusKacha = crackVal + kachaVal;
  const totalEggsLive = heVal + comPlusJumbo + crackPlusKacha;

  const rawFemaleFeedNum = parseNonNegFloat(femaleFeedInput);
  const rawMaleFeedNum = parseNonNegFloat(maleFeedInput);

  // Compute effective feed kg & g/bird regardless of input mode
  const femaleKgNum =
    rawFemaleFeedNum < 0
      ? -1
      : feedInputMode === 'g_per_bird'
        ? openingLiveFemales > 0
          ? Number(((rawFemaleFeedNum * openingLiveFemales) / 1000).toFixed(2))
          : 0
        : rawFemaleFeedNum;
  const maleKgNum =
    rawMaleFeedNum < 0
      ? -1
      : feedInputMode === 'g_per_bird'
        ? openingLiveMales > 0
          ? Number(((rawMaleFeedNum * openingLiveMales) / 1000).toFixed(2))
          : 0
        : rawMaleFeedNum;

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

  const handleToggleFeedMode = (nextMode: 'g_per_bird' | 'kg') => {
    if (nextMode === feedInputMode) return;
    if (nextMode === 'kg') {
      setFemaleFeedInput(femaleKgNum > 0 ? femaleKgNum.toFixed(2) : '');
      setMaleFeedInput(maleKgNum > 0 ? maleKgNum.toFixed(2) : '');
    } else {
      setFemaleFeedInput(femaleGramsPerBird ?? '');
      setMaleFeedInput(maleGramsPerBird ?? '');
    }
    setFeedInputMode(nextMode);
  };

  const submitDailyProduction = async (allowDuplicate: boolean, skipSanityCheck = false) => {
    setErrorMsg(null);
    setDuplicateConflictMsg(null);
    setSanityWarnings(null);

    if (!activeBatch) {
      setErrorMsg('No active flock batch found for the selected house.');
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
    const fFeed = femaleKgNum;
    const mFeed = maleKgNum;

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
      setErrorMsg('Mortality, cull, and egg counts must be whole numbers ≥ 0.');
      return;
    }
    if (fFeed < 0 || mFeed < 0) {
      setErrorMsg('Feed given (kg) must be a valid number ≥ 0.');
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
      setErrorMsg('Enter at least one Mortality/Cull, Egg, or Feed value before saving.');
      return;
    }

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

    setSaving(true);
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
      if (hasDepletion) details.push(`Mortality/Culls: F ${fMort}/${fCull} · M ${mMort}/${mCull}`);
      if (hasEggs) {
        const total = he + com + jumbo + crack + kacha;
        details.push(`Eggs: ${formatNumber(total)} total (${formatNumber(he)} HE)`);
      }
      if (hasFemaleFeed) details.push(`Female Feed: ${fFeed.toFixed(1)} kg`);
      if (hasMaleFeed) details.push(`Male Feed: ${mFeed.toFixed(1)} kg`);

      const summaryParts: string[] = [];
      if (hasEggs) summaryParts.push(`${formatNumber(he)} HE`);
      if (hasFemaleFeed || hasMaleFeed) summaryParts.push(`${(fFeed + mFeed).toFixed(0)} kg feed`);
      if (hasDepletion) summaryParts.push(`${fMort + fCull + mMort + mCull} mort/cull`);

      setFemaleMortality('');
      setFemaleCulls('');
      setMaleMortality('');
      setMaleCulls('');
      setHatchingEggs('');
      setCommercialEggs('');
      setJumboEggs('');
      setCrackEggs('');
      setKachaEggs('');
      setFemaleFeedInput('');
      setMaleFeedInput('');
      setDailyNotes('');

      onSaved({
        headline: `Saved for ${activeBatch.houseName}${summaryParts.length > 0 ? ` · ${summaryParts.join(' · ')}` : ''}`,
        details,
      });

      await onRefreshContext(dailyDate);
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 409) {
        setDuplicateConflictMsg(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Could not save daily production.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await submitDailyProduction(false, false);
  };

  return (
    <>
      <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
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
                Mortality &amp; Culls · 5 Egg Types · Feed Given (kg)
              </p>
            </div>
          </div>
          {open ? (
            <ChevronUp className="h-5 w-5 text-muted" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-5 w-5 text-muted" aria-hidden="true" />
          )}
        </button>

        {open && (
          <form onSubmit={handleSubmit} className="space-y-4 border-t border-border p-4">
            {/* Date + Read-Only Flock Age & Live Birds Today */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="daily-date" className="block text-xs font-semibold text-foreground">
                  Entry Date
                </label>
                <input
                  id="daily-date"
                  type="date"
                  value={dailyDate}
                  onChange={(e) => onDailyDateChange(e.target.value)}
                  required
                  className="mt-1 min-h-[46px] w-full rounded-lg border border-border bg-background px-3 font-mono text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="rounded-lg border border-border bg-background px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-muted">Flock Age</span>
                  <span className="font-mono text-xs font-bold text-primary">{flockAgeLabel}</span>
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

            {/* Mini-Card 1: Mortality & Culls (Red-Tinted) */}
            <div className="space-y-3 rounded-xl border border-red-200 bg-red-50/45 p-3.5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-100 text-status-alert">
                  <HeartPulse className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-status-alert">
                    Mortality &amp; Culls
                  </h3>
                  <p className="text-[11px] text-muted">Leave blank or 0 if none today</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="f-mort" className="block text-xs font-semibold text-foreground">
                    Female Mortality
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
                    Female Culls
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
                    Male Mortality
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
                    Male Culls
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
                  <label
                    htmlFor="egg-jumbo"
                    className="block text-xs font-semibold text-foreground"
                  >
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
                  <label
                    htmlFor="egg-crack"
                    className="block text-xs font-semibold text-foreground"
                  >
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
                  <label
                    htmlFor="egg-kacha"
                    className="block text-xs font-semibold text-foreground"
                  >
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
                  <p className="text-[10px] text-muted">Reject: {formatNumber(crackPlusKacha)}</p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-muted">HD %</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-foreground">
                    {formatPercent(totalEggsLive, openingLiveFemales)}
                  </p>
                  <p className="text-[10px] font-medium text-primary">
                    HE%: {formatPercent(heVal, totalEggsLive)}
                  </p>
                </div>
              </div>
            </div>

            {/* Mini-Card 3: Feed Given (Amber-Tinted, default g/bird with auto kg) */}
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/55 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                    <Wheat className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-amber-900">
                      Feed Given ({feedInputMode === 'g_per_bird' ? 'g/bird → kg' : 'kg'})
                    </h3>
                    <p className="text-[11px] text-muted">
                      {feedInputMode === 'g_per_bird'
                        ? 'Enter grams per bird; total kg is calculated automatically'
                        : 'Enter total daily feed weight directly in kilograms'}
                    </p>
                  </div>
                </div>

                <div
                  className="inline-flex rounded-lg border border-amber-300/80 bg-surface p-0.5 text-[11px] font-semibold"
                  role="group"
                  aria-label="Feed entry unit"
                >
                  <button
                    type="button"
                    onClick={() => handleToggleFeedMode('g_per_bird')}
                    className={`rounded-md px-2.5 py-1 transition-colors ${
                      feedInputMode === 'g_per_bird'
                        ? 'bg-amber-700 text-white'
                        : 'text-amber-900 hover:bg-amber-50'
                    }`}
                  >
                    Enter g/bird
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleFeedMode('kg')}
                    className={`rounded-md px-2.5 py-1 transition-colors ${
                      feedInputMode === 'kg'
                        ? 'bg-amber-700 text-white'
                        : 'text-amber-900 hover:bg-amber-50'
                    }`}
                  >
                    Enter kg directly
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="feed-female-input"
                      className="block text-xs font-semibold text-foreground"
                    >
                      {feedInputMode === 'g_per_bird'
                        ? 'Female Feed (g/bird)'
                        : 'Female Feed (kg)'}
                    </label>
                    {feedInputMode === 'g_per_bird' ? (
                      femaleKgNum > 0 ? (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-900">
                          = {femaleKgNum.toFixed(2)} kg
                        </span>
                      ) : openingLiveFemales === 0 ? (
                        <span className="text-[10px] text-muted">0 live females</span>
                      ) : null
                    ) : (
                      femaleGramsPerBird && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-900">
                          {femaleGramsPerBird} g/bird
                        </span>
                      )
                    )}
                  </div>
                  <input
                    id="feed-female-input"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step={feedInputMode === 'g_per_bird' ? '0.1' : '0.01'}
                    placeholder={feedInputMode === 'g_per_bird' ? 'e.g. 155' : '0.00'}
                    value={femaleFeedInput}
                    onChange={(e) => setFemaleFeedInput(e.target.value)}
                    className="mt-1 min-h-[46px] w-full rounded-lg border border-amber-200/90 bg-surface px-3 font-mono text-base text-foreground focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="feed-male-input"
                      className="block text-xs font-semibold text-foreground"
                    >
                      {feedInputMode === 'g_per_bird' ? 'Male Feed (g/bird)' : 'Male Feed (kg)'}
                    </label>
                    {feedInputMode === 'g_per_bird' ? (
                      maleKgNum > 0 ? (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-900">
                          = {maleKgNum.toFixed(2)} kg
                        </span>
                      ) : openingLiveMales === 0 ? (
                        <span className="text-[10px] text-muted">0 live males</span>
                      ) : null
                    ) : (
                      maleGramsPerBird && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-900">
                          {maleGramsPerBird} g/bird
                        </span>
                      )
                    )}
                  </div>
                  <input
                    id="feed-male-input"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step={feedInputMode === 'g_per_bird' ? '0.1' : '0.01'}
                    placeholder={feedInputMode === 'g_per_bird' ? 'e.g. 130' : '0.00'}
                    value={maleFeedInput}
                    onChange={(e) => setMaleFeedInput(e.target.value)}
                    className="mt-1 min-h-[46px] w-full rounded-lg border border-amber-200/90 bg-surface px-3 font-mono text-base text-foreground focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
              </div>
            </div>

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
                    disabled={saving}
                    onClick={() => void submitDailyProduction(true, true)}
                    className="inline-flex min-h-[40px] items-center justify-center rounded-md bg-status-warning px-3.5 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    Save Anyway (Add Extra Entry)
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setDuplicateConflictMsg(null)}
                    className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-background"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-status-alert/40 bg-status-alert/5 px-3.5 py-2.5 text-xs font-semibold text-status-alert"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={saving || !activeBatch}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{saving ? 'Saving Daily Production...' : 'Save Daily Production'}</span>
            </button>
          </form>
        )}
      </section>

      {/* Mobile Sticky Bottom Save Bar */}
      {open && activeBatch && (
        <div className="fixed inset-x-0 bottom-[64px] z-20 flex items-center justify-between gap-3 border-t border-border bg-surface/95 px-4 py-2.5 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] backdrop-blur lg:hidden">
          <div className="min-w-0">
            <p className="truncate font-mono text-xs font-bold text-foreground">
              HE: {formatNumber(heVal)} · Feed: {totalFeedLiveKg.toFixed(0)} kg · Mort:{' '}
              {formatNumber(totalDeadLive)}
            </p>
            <p className="truncate text-[11px] text-muted">{activeBatch.houseName}</p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitDailyProduction(false, false)}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-primary-hover disabled:opacity-50"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            <span>{saving ? 'Saving...' : 'Save'}</span>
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
                disabled={saving}
                onClick={() => void submitDailyProduction(false, true)}
                className="min-h-[44px] rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white hover:bg-primary-hover disabled:opacity-50"
              >
                Yes, Numbers Are Correct — Save
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function BlockInlineFeedback({
  type,
  message,
}: {
  type: 'success' | 'error';
  message: string;
}) {
  const styles =
    type === 'success'
      ? 'border-status-nominal/40 bg-status-nominal/5 text-status-nominal'
      : 'border-status-alert/40 bg-status-alert/5 text-status-alert';

  return (
    <div role="status" className={`rounded-lg border px-3.5 py-2.5 text-xs ${styles}`}>
      <div className="flex items-start gap-2 font-semibold">
        {type === 'success' ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span>{message}</span>
      </div>
    </div>
  );
}
