import {
  Building2,
  ChevronDown,
  ChevronUp,
  Plus,
  Wheat,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { DashboardSkeleton, RefreshingBar } from '../../components/common/Skeletons';
import { useAuth } from '../../contexts/AuthContext';
import { fetchDashboard, fetchHouses } from '../../services/apiClient';
import type { DashboardData, DashboardHouseEggBreakdown, DashboardRange, House } from '../../types';
import {
  formatMaleFemaleRatio,
  formatNumber,
  formatPercent,
  getTodayIsoDate,
} from '../../utils/flockMath';

const PRESETS: { id: DashboardRange; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'last_7_days', label: 'Last 7 Days' },
  { id: 'this_month', label: 'This Month' },
  { id: 'cumulative', label: 'Cumulative' },
];

type EggCardKey = 'total' | 'hatching' | 'commercial' | 'reject';

export function DashboardPage() {
  const { user, isOwner } = useAuth();
  const [range, setRange] = useState<DashboardRange>('today');
  const [selectedHouseId, setSelectedHouseId] = useState<string>(() =>
    !isOwner && user?.defaultHouseId ? String(user.defaultHouseId) : 'all',
  );
  const [houses, setHouses] = useState<House[]>([]);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [expandedCards, setExpandedCards] = useState<Record<EggCardKey, boolean>>({
    total: false,
    hatching: false,
    commercial: false,
    reject: false,
  });

  const toggleCard = (key: EggCardKey) => {
    setExpandedCards((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const houseIdNum = selectedHouseId === 'all' ? undefined : Number(selectedHouseId);
      const [dashboardData, housesList] = await Promise.all([
        fetchDashboard({
          range,
          houseId: houseIdNum,
          date: getTodayIsoDate(),
        }),
        fetchHouses(),
      ]);
      setData(dashboardData);
      setHouses(housesList.filter((h) => h.isActive));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, [range, selectedHouseId]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const activeRangeLabel = PRESETS.find((p) => p.id === range)?.label ?? 'Today';
  const batches = data?.batches ?? [];
  const eggs = data?.eggs;
  const heStock = data?.heStock;
  const flock = data?.flock;

  // Group feed stock by house for clean display
  const feedStockByHouse = useMemo(() => {
    const rows = data?.feedStockByHouseSex ?? [];
    const map = new Map<
      number,
      {
        houseId: number;
        houseCode: string;
        houseName: string;
        femaleRemainingKg: number;
        maleRemainingKg: number;
      }
    >();
    for (const r of rows) {
      const entry = map.get(r.houseId) ?? {
        houseId: r.houseId,
        houseCode: r.houseCode,
        houseName: r.houseName,
        femaleRemainingKg: 0,
        maleRemainingKg: 0,
      };
      if (r.birdSex === 'female') entry.femaleRemainingKg = r.remainingKg;
      else entry.maleRemainingKg = r.remainingKg;
      map.set(r.houseId, entry);
    }
    return Array.from(map.values());
  }, [data?.feedStockByHouseSex]);

  const totalFemaleFeedRemaining = feedStockByHouse.reduce(
    (acc, h) => acc + h.femaleRemainingKg,
    0,
  );
  const totalMaleFeedRemaining = feedStockByHouse.reduce((acc, h) => acc + h.maleRemainingKg, 0);

  return (
    <div className="space-y-6">
      {/* Header + Primary + Add Data CTA */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Live Farm Dashboard
          </h1>
          <p className="mt-1 text-sm text-muted">
            Egg production, HE stock, feed balance (kg), and live flock status ·{' '}
            <span className="font-mono">{data?.referenceDate ?? getTodayIsoDate()}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/add"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:bg-primary-hover"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Data
          </Link>

          <select
            aria-label="Filter by House"
            value={selectedHouseId}
            onChange={(e) => setSelectedHouseId(e.target.value)}
            className="min-h-[44px] rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="all">All Houses ({houses.length})</option>
            {houses.map((house) => (
              <option key={house.id} value={house.id}>
                {house.houseName}
                {house.primarySupervisorName ? ` (${house.primarySupervisorName})` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Date Range Filter Pills */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Date range filter">
        {PRESETS.map((preset) => {
          const active = range === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => setRange(preset.id)}
              className={`min-h-[40px] rounded-full border px-4 py-1.5 text-xs font-semibold transition-all ${
                active
                  ? 'border-primary bg-primary text-white shadow-sm'
                  : 'border-border bg-surface text-foreground hover:border-primary/40 hover:bg-background'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <RefreshingBar active={loading && Boolean(data)} />

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-status-alert/40 bg-surface px-4 py-3 text-xs font-medium text-status-alert"
        >
          {error}
        </div>
      )}

      {loading && !data ? (
        <DashboardSkeleton />
      ) : (
        <>
          {/* Clear Top Banner When Zero Active Batches Exist */}
          {batches.length === 0 && (
            <div
              role="status"
              className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="font-display text-sm font-bold text-foreground">
                  No active batch running right now — showing live active flock totals.
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {isOwner
                    ? 'Historical closed batches are preserved in Reports & Analytics, or start a new batch in Settings.'
                    : 'Ask the Business Owner to start a new breeder batch in Settings when birds are housed.'}
                </p>
              </div>
              {isOwner && (
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Link
                    to="/reports"
                    className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-primary/40 bg-surface px-3.5 py-1.5 text-xs font-bold text-primary transition-colors hover:bg-primary/5"
                  >
                    View Closed Batches in Reports
                  </Link>
                  <Link
                    to="/settings"
                    className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-primary px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-primary-hover"
                  >
                    Start New Batch
                  </Link>
                </div>
              )}
            </div>
          )}

          {/* 4 Egg Production Cards — Leading with Hatching Eggs (HE) */}
          <section
            aria-label="Egg production summary"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            {/* Card 1: Hatching Eggs (HE) — Primary Focus */}
            <EggBreakdownCard
              title={`Hatching Eggs (HE) · ${activeRangeLabel}`}
              value={eggs?.hatching ?? 0}
              accentClass="text-primary"
              highlightPrimary
              badge={`HE Stock: ${formatNumber(heStock?.remainingHeStock ?? 0)}`}
              subRows={[
                { label: 'HE % of Total', value: formatPercent(eggs?.hatching ?? 0, eggs?.total ?? 0) },
                { label: 'HE Dispatched', value: formatNumber(heStock?.totalDispatched ?? 0) },
              ]}
              expanded={expandedCards.hatching}
              onToggle={() => toggleCard('hatching')}
              byHouse={eggs?.byHouse ?? []}
              renderHouseRow={(h) => ({ primary: formatNumber(h.hatching) })}
            />

            {/* Card 2: Total Eggs */}
            <EggBreakdownCard
              title={`Total Eggs · ${activeRangeLabel}`}
              value={eggs?.total ?? 0}
              accentClass="text-foreground"
              subRows={[
                {
                  label: 'Hen-Day (HD %)',
                  value: formatPercent(
                    eggs?.total ?? 0,
                    flock?.periodHenDays && flock.periodHenDays > 0
                      ? flock.periodHenDays
                      : (flock?.openingLiveFemales ?? 0),
                  ),
                },
                { label: 'Opening Females', value: formatNumber(flock?.openingLiveFemales ?? 0) },
              ]}
              expanded={expandedCards.total}
              onToggle={() => toggleCard('total')}
              byHouse={eggs?.byHouse ?? []}
              renderHouseRow={(h) => ({ primary: formatNumber(h.total) })}
            />

            {/* Card 3: Commercial (Commercial + Jumbo) */}
            <EggBreakdownCard
              title="Commercial"
              value={eggs?.commercialDisplay ?? 0}
              accentClass="text-foreground"
              subRows={[
                { label: 'Commercial', value: formatNumber(eggs?.commercial ?? 0) },
                { label: 'Jumbo', value: formatNumber(eggs?.jumbo ?? 0) },
              ]}
              expanded={expandedCards.commercial}
              onToggle={() => toggleCard('commercial')}
              byHouse={eggs?.byHouse ?? []}
              renderHouseRow={(h) => ({
                primary: formatNumber(h.commercialDisplay),
                detail: `Commercial: ${formatNumber(h.commercial)} · Jumbo: ${formatNumber(h.jumbo)}`,
              })}
            />

            {/* Card 4: Reject (Crack + Kacha) */}
            <EggBreakdownCard
              title="Reject"
              value={eggs?.rejectTotal ?? 0}
              accentClass="text-status-alert"
              subRows={[
                { label: 'Crack', value: formatNumber(eggs?.crack ?? 0) },
                { label: 'Kacha', value: formatNumber(eggs?.kacha ?? 0) },
              ]}
              expanded={expandedCards.reject}
              onToggle={() => toggleCard('reject')}
              byHouse={eggs?.byHouse ?? []}
              renderHouseRow={(h) => ({
                primary: formatNumber(h.rejectTotal),
                detail: `Crack: ${formatNumber(h.crack)} · Kacha: ${formatNumber(h.kacha)}`,
              })}
            />
          </section>

          {/* Live Flock & Remaining Feed Stock Section */}
          <section
            aria-label="Live flock and feed stock"
            className="grid grid-cols-1 gap-5 lg:grid-cols-2"
          >
            {/* Opening / Current Live Birds & Mortality + Culls */}
            <article className="rounded-xl border border-border bg-surface p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                <h2 className="font-display text-sm font-bold text-foreground">
                  Live Flock &amp; Depletion ({activeRangeLabel})
                </h2>
                <span className="font-mono text-xs font-semibold text-primary">
                  M : F {formatMaleFemaleRatio(flock?.currentLiveFemales ?? 0, flock?.currentLiveMales ?? 0)}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-4">
                <div className="rounded-lg border border-border bg-background p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Female Birds
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold text-foreground">
                    {formatNumber(flock?.currentLiveFemales ?? 0)}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-muted">
                    Opening: {formatNumber(flock?.openingLiveFemales ?? 0)}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-status-alert">
                    Mort: {formatNumber(flock?.periodFemaleMortality ?? 0)} · Culls:{' '}
                    {formatNumber(flock?.periodFemaleCulls ?? 0)}
                  </p>
                </div>

                <div className="rounded-lg border border-border bg-background p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Male Birds
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold text-foreground">
                    {formatNumber(flock?.currentLiveMales ?? 0)}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-muted">
                    Opening: {formatNumber(flock?.openingLiveMales ?? 0)}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-status-alert">
                    Mort: {formatNumber(flock?.periodMaleMortality ?? 0)} · Culls:{' '}
                    {formatNumber(flock?.periodMaleCulls ?? 0)}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                <span className="font-mono">
                  Cumulative Female Depletion:{' '}
                  {formatNumber(
                    (flock?.cumulativeFemaleMortality ?? 0) +
                      (flock?.cumulativeFemaleCulls ?? 0),
                  )}{' '}
                  ({flock?.cumulativeFemaleMortality ?? 0} mort + {flock?.cumulativeFemaleCulls ?? 0}{' '}
                  culls)
                </span>
                <span className="font-mono">
                  Male:{' '}
                  {formatNumber(
                    (flock?.cumulativeMaleMortality ?? 0) + (flock?.cumulativeMaleCulls ?? 0),
                  )}
                </span>
              </div>
            </article>

            {/* Remaining Feed Stock (kg) by House & Bird Sex */}
            <article className="rounded-xl border border-border bg-surface p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <Wheat className="h-4 w-4 text-primary" aria-hidden="true" />
                  <h2 className="font-display text-sm font-bold text-foreground">
                    Remaining Feed Stock (kg)
                  </h2>
                </div>
                <span className="font-mono text-xs font-semibold text-foreground">
                  Total:{' '}
                  {(totalFemaleFeedRemaining + totalMaleFeedRemaining).toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{' '}
                  kg
                </span>
              </div>

              {feedStockByHouse.length === 0 ? (
                <p className="mt-4 text-xs text-muted">No active houses found.</p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border text-[11px] uppercase tracking-wide text-muted">
                        <th className="py-2 pr-3 font-semibold">House</th>
                        <th className="py-2 px-3 text-right font-semibold">Female (kg)</th>
                        <th className="py-2 pl-3 text-right font-semibold">Male (kg)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70 font-mono">
                      {feedStockByHouse.map((row) => (
                        <tr key={row.houseId}>
                          <td className="py-2.5 pr-3 font-sans font-semibold text-foreground">
                            {row.houseName}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-semibold ${
                              row.femaleRemainingKg < 0 ? 'text-status-alert' : 'text-foreground'
                            }`}
                          >
                            {row.femaleRemainingKg.toFixed(2)}
                          </td>
                          <td
                            className={`py-2.5 pl-3 text-right font-semibold ${
                              row.maleRemainingKg < 0 ? 'text-status-alert' : 'text-foreground'
                            }`}
                          >
                            {row.maleRemainingKg.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>
          </section>

          {/* House-Wise Active Batches Detail */}
          <section aria-label="House-wise batch breakdown" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-foreground">
                House-Wise Active Batches
              </h2>
              <span className="font-mono text-xs text-muted">
                {batches.length} {batches.length === 1 ? 'batch' : 'batches'}
              </span>
            </div>

            {batches.length === 0 ? (
              <div className="rounded-xl border border-border bg-surface p-8 text-center">
                <p className="font-display text-sm font-semibold text-foreground">
                  No Active Breeder Batches Found
                </p>
                <p className="mt-1 text-xs text-muted">
                  {isOwner
                    ? 'Create Houses and start a Breeder Batch in Settings to begin tracking.'
                    : 'Ask the Business Owner to configure Houses and start a Breeder Batch.'}
                </p>
                {isOwner && (
                  <Link
                    to="/settings"
                    className="mt-4 inline-flex min-h-[44px] items-center rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
                  >
                    Go to Settings
                  </Link>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {batches.map((batch) => (
                  <article
                    key={batch.id}
                    className="rounded-xl border border-border bg-surface p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
                      <div className="flex items-start gap-2">
                        <Building2
                          className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <div>
                          <h3 className="font-display text-sm font-bold text-foreground">
                            {batch.houseName} ·{' '}
                            <span className="font-mono">{batch.batchCode}</span>
                          </h3>
                          <p className="text-xs text-muted">
                            Supervisor:{' '}
                            <span className="font-medium text-foreground">
                              {batch.primarySupervisorName || 'Unassigned'}
                            </span>
                          </p>
                        </div>
                      </div>
                      <span className="rounded-md border border-border bg-background px-2.5 py-0.5 font-mono text-xs font-semibold text-primary">
                        {batch.flockAgeLabel}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                      <div>
                        <p className="text-[11px] text-muted">Live Birds (F / M)</p>
                        <p className="mt-0.5 font-mono font-semibold text-foreground">
                          {formatNumber(batch.currentLiveFemales)} /{' '}
                          {formatNumber(batch.currentLiveMales)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-muted">Eggs ({activeRangeLabel})</p>
                        <p className="mt-0.5 font-mono font-semibold text-foreground">
                          {formatNumber(batch.totalEggs)}{' '}
                          <span className="text-[11px] font-normal text-muted">
                            ({formatNumber(batch.hatchingEggs)} HE)
                          </span>
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-muted">HD% · HE%</p>
                        <p className="mt-0.5 font-mono font-semibold text-foreground">
                          {formatPercent(
                            batch.totalEggs,
                            batch.periodHenDays && batch.periodHenDays > 0
                              ? batch.periodHenDays
                              : batch.openingLiveFemales,
                          )}{' '}
                          · {formatPercent(batch.hatchingEggs, batch.totalEggs)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-muted">Mort / Culls (F)</p>
                        <p className="mt-0.5 font-mono font-semibold text-foreground">
                          {batch.periodFemaleDeaths} / {batch.periodFemaleCulls}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-muted">Mort / Culls (M)</p>
                        <p className="mt-0.5 font-mono font-semibold text-foreground">
                          {batch.periodMaleDeaths} / {batch.periodMaleCulls}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-muted">Feed Used</p>
                        <p className="mt-0.5 font-mono font-semibold text-foreground">
                          {batch.feedKg.toFixed(2)} kg
                        </p>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

interface EggBreakdownCardProps {
  title: string;
  value: number;
  accentClass: string;
  highlightPrimary?: boolean;
  badge?: string;
  subRows: Array<{ label: string; value: string }>;
  expanded: boolean;
  onToggle: () => void;
  byHouse: DashboardHouseEggBreakdown[];
  renderHouseRow: (house: DashboardHouseEggBreakdown) => { primary: string; detail?: string };
}

function EggBreakdownCard({
  title,
  value,
  accentClass,
  highlightPrimary = false,
  badge,
  subRows,
  expanded,
  onToggle,
  byHouse,
  renderHouseRow,
}: EggBreakdownCardProps) {
  return (
    <article
      className={`flex flex-col justify-between rounded-xl border p-4 shadow-sm transition-all hover:shadow ${
        highlightPrimary
          ? 'border-primary/35 bg-primary/[0.03]'
          : 'border-border bg-surface'
      }`}
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</p>
          {badge && (
            <span className="rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-bold text-primary">
              {badge}
            </span>
          )}
        </div>

        <p className={`mt-2 font-mono text-2xl font-bold ${accentClass}`}>
          {formatNumber(value)}
        </p>

        <dl className="mt-2.5 grid grid-cols-2 gap-2 border-t border-border/70 pt-2 text-xs">
          {subRows.map((row) => (
            <div key={row.label} className="min-w-0">
              <dt className="truncate text-[11px] text-muted">{row.label}</dt>
              <dd className="font-mono text-xs font-semibold text-foreground">{row.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {byHouse.length > 0 && (
        <div className="mt-3 border-t border-border/80 pt-2">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            className="flex min-h-[36px] w-full items-center justify-between text-xs font-semibold text-muted hover:text-foreground"
          >
            <span>House-wise breakdown ({byHouse.length})</span>
            {expanded ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {expanded && (
            <ul className="mt-1.5 space-y-2 border-t border-border/60 pt-2 text-xs">
              {byHouse.map((h) => {
                const formatted = renderHouseRow(h);
                return (
                  <li key={h.houseId} className="space-y-0.5">
                    <div className="flex items-center justify-between gap-2 text-foreground">
                      <span className="font-medium">{h.houseName}</span>
                      <span className="font-mono text-xs font-bold">{formatted.primary}</span>
                    </div>
                    {formatted.detail && (
                      <p className="font-mono text-[11px] text-muted">{formatted.detail}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}
