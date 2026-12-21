import { Building2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { fetchDashboard, fetchHouses } from '../../services/apiClient';
import type { DashboardData, DashboardRange, House } from '../../types';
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

export function DashboardPage() {
  const { isOwner } = useAuth();
  const [range, setRange] = useState<DashboardRange>('today');
  const [selectedHouseId, setSelectedHouseId] = useState<string>('all');
  const [houses, setHouses] = useState<House[]>([]);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  const batches = data?.batches ?? [];

  const totalInitialFemales = batches.reduce((acc, b) => acc + b.initialFemales, 0);
  const totalInitialMales = batches.reduce((acc, b) => acc + b.initialMales, 0);
  const totalLiveFemales = batches.reduce((acc, b) => acc + b.currentLiveFemales, 0);
  const totalLiveMales = batches.reduce((acc, b) => acc + b.currentLiveMales, 0);
  const totalOpeningLiveFemales = batches.reduce((acc, b) => acc + b.openingLiveFemales, 0);
  const totalOpeningLiveMales = batches.reduce((acc, b) => acc + b.openingLiveMales, 0);

  const periodFemaleDeaths = batches.reduce((acc, b) => acc + b.periodFemaleDeaths, 0);
  const periodMaleDeaths = batches.reduce((acc, b) => acc + b.periodMaleDeaths, 0);
  const cumulativeFemaleDeaths = batches.reduce((acc, b) => acc + b.cumulativeFemaleDeaths, 0);
  const cumulativeMaleDeaths = batches.reduce((acc, b) => acc + b.cumulativeMaleDeaths, 0);

  const hatchingEggs = batches.reduce((acc, b) => acc + b.hatchingEggs, 0);
  const commercialEggs = batches.reduce((acc, b) => acc + b.commercialEggs, 0);
  const rejectEggs = batches.reduce((acc, b) => acc + b.rejectEggs, 0);
  const totalEggs = hatchingEggs + commercialEggs + rejectEggs;

  const totalFeedBags = batches.reduce((acc, b) => acc + b.feedBags, 0);
  const totalFeedKg = batches.reduce((acc, b) => acc + b.feedKg, 0);

  const activeRangeLabel = PRESETS.find((p) => p.id === range)?.label ?? 'Today';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Operations Overview
          </h1>
          <p className="mt-1 text-sm text-muted">
            Live PostgreSQL summary across active houses, breeder batches, and daily logs
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <label htmlFor="dashboard-house-filter" className="text-xs font-medium text-muted">
              House:
            </label>
            <select
              id="dashboard-house-filter"
              value={selectedHouseId}
              onChange={(e) => setSelectedHouseId(e.target.value)}
              className="min-h-[44px] rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground transition-all duration-200 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 sm:min-h-[38px]"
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

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Date range filter">
            {PRESETS.map((preset) => {
              const active = range === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setRange(preset.id)}
                  className={`min-h-[44px] rounded-md border px-3 py-1.5 text-xs font-medium transition-all duration-200 sm:min-h-[38px] ${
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
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-status-alert/40 bg-surface px-4 py-3 text-xs font-medium text-status-alert"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-32 animate-pulse rounded-lg border border-border bg-surface p-5" />
          ))}
        </div>
      ) : (
        <>
          {/* Overall Summary KPIs */}
          <section
            aria-label="Overall summary KPIs"
            className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3"
          >
            <article className="rounded-lg border border-border bg-surface p-5 transition-all duration-200 hover:shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                Houses &amp; Active Batches
              </p>
              <div className="mt-3 flex items-baseline gap-3">
                <div>
                  <span className="font-mono text-2xl font-semibold text-foreground">
                    {data?.totalHouses ?? 0}
                  </span>
                  <span className="ml-1 text-xs text-muted">
                    {data?.totalHouses === 1 ? 'House' : 'Houses'}
                  </span>
                </div>
                <span className="text-border">/</span>
                <div>
                  <span className="font-mono text-2xl font-semibold text-foreground">
                    {data?.activeBatchesCount ?? 0}
                  </span>
                  <span className="ml-1 text-xs text-muted">
                    {data?.activeBatchesCount === 1 ? 'Active Batch' : 'Active Batches'}
                  </span>
                </div>
              </div>
              <p className="mt-3 text-xs text-muted">
                Reference Date: <span className="font-mono">{data?.referenceDate}</span>
              </p>
            </article>

            <article className="rounded-lg border border-border bg-surface p-5 transition-all duration-200 hover:shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Sex-Wise Live Birds
                </p>
                <span className="font-mono text-xs font-medium text-foreground">
                  Male : Female {formatMaleFemaleRatio(totalLiveFemales, totalLiveMales)}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted">Live Female Birds</p>
                  <p className="mt-0.5 font-mono text-xl font-semibold text-foreground">
                    {formatNumber(totalLiveFemales)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted">Live Male Birds</p>
                  <p className="mt-0.5 font-mono text-xl font-semibold text-foreground">
                    {formatNumber(totalLiveMales)}
                  </p>
                </div>
              </div>
              <p className="mt-3 font-mono text-[11px] text-muted">
                Initial: {formatNumber(totalInitialFemales)} Female · {formatNumber(totalInitialMales)} Male
              </p>
            </article>

            <article className="rounded-lg border border-border bg-surface p-5 transition-all duration-200 hover:shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Egg Production ({activeRangeLabel})
                </p>
                <span className="font-mono text-xs font-semibold text-primary">
                  Total {formatNumber(totalEggs)}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <div>
                  <p className="text-[11px] text-muted">Hatching</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-foreground">
                    {formatNumber(hatchingEggs)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-muted">Commercial</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-foreground">
                    {formatNumber(commercialEggs)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-muted">Reject</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-status-alert">
                    {formatNumber(rejectEggs)}
                  </p>
                </div>
              </div>
              <p className="mt-3 font-mono text-[11px] text-muted">
                HEP: {formatPercent(hatchingEggs, totalEggs)} · HDEP:{' '}
                {formatPercent(totalEggs, totalOpeningLiveFemales)}
              </p>
            </article>

            <article className="rounded-lg border border-border bg-surface p-5 transition-all duration-200 hover:shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                Feed Consumption (Units Isolated)
              </p>
              <div className="mt-3 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted">Total Bags</p>
                  <p className="mt-0.5 font-mono text-xl font-semibold text-foreground">
                    {totalFeedBags.toFixed(2)}{' '}
                    <span className="text-xs font-normal text-muted">bags</span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted">Total Kilograms</p>
                  <p className="mt-0.5 font-mono text-xl font-semibold text-foreground">
                    {totalFeedKg.toFixed(2)}{' '}
                    <span className="text-xs font-normal text-muted">kg</span>
                  </p>
                </div>
              </div>
              <p className="mt-3 text-[11px] text-muted">
                Bags and kg are never auto-converted or combined
              </p>
            </article>

            <article className="rounded-lg border border-border bg-surface p-5 transition-all duration-200 hover:shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Mortality (Female &amp; Male)
                </p>
                <span className="rounded border border-status-alert/30 bg-background px-2 py-0.5 text-[11px] font-medium text-status-alert">
                  Alert Tracked
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted">Period ({activeRangeLabel})</p>
                  <p className="mt-0.5 font-mono text-xs font-semibold text-foreground">
                    Female: {periodFemaleDeaths} ({formatPercent(periodFemaleDeaths, totalOpeningLiveFemales)})
                  </p>
                  <p className="mt-0.5 font-mono text-xs font-semibold text-foreground">
                    Male: {periodMaleDeaths} ({formatPercent(periodMaleDeaths, totalOpeningLiveMales)})
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted">Cumulative</p>
                  <p className="mt-0.5 font-mono text-xs font-semibold text-foreground">
                    Female: {cumulativeFemaleDeaths} ({formatPercent(cumulativeFemaleDeaths, totalInitialFemales)})
                  </p>
                  <p className="mt-0.5 font-mono text-xs font-semibold text-foreground">
                    Male: {cumulativeMaleDeaths} ({formatPercent(cumulativeMaleDeaths, totalInitialMales)})
                  </p>
                </div>
              </div>
            </article>

            <article className="rounded-lg border border-border bg-surface p-5 transition-all duration-200 hover:shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Attendance ({activeRangeLabel})
                </p>
                <span className="font-mono text-xs text-muted">
                  {data?.attendance.totalActiveStaff ?? 0} Active Staff
                </span>
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2">
                <div>
                  <p className="text-[11px] font-medium text-status-nominal">Present</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-foreground">
                    {formatNumber(data?.attendance.present ?? 0)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-status-warning">Half-Day</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-foreground">
                    {formatNumber(data?.attendance.halfDay ?? 0)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-status-alert">Absent</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-foreground">
                    {formatNumber(data?.attendance.absent ?? 0)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-muted">Leave</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-foreground">
                    {formatNumber(data?.attendance.leave ?? 0)}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-[11px] text-muted">
                One record per employee per date
              </p>
            </article>
          </section>

          {/* House-Wise Operations Breakdown */}
          <section aria-label="House-Wise Operations Breakdown" className="space-y-4">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-foreground">
                  House-Wise Operations Breakdown
                </h2>
                <p className="text-xs text-muted">
                  Live metrics per house, active batch, and primary assigned supervisor ({activeRangeLabel})
                </p>
              </div>
              <span className="font-mono text-xs text-muted">
                Showing {batches.length} {batches.length === 1 ? 'batch' : 'batches'}
              </span>
            </div>

            {batches.length === 0 ? (
              <div className="rounded-lg border border-border bg-surface p-8 text-center">
                <p className="font-display text-sm font-semibold text-foreground">
                  No Active Breeder Batches Found
                </p>
                <p className="mt-1 text-xs text-muted">
                  {isOwner
                    ? 'Create Houses and start a Breeder Batch in Settings & Setup to begin tracking.'
                    : 'Ask the Business Owner to configure Houses and start a Breeder Batch.'}
                </p>
                {isOwner && (
                  <Link
                    to="/settings"
                    className="mt-4 inline-flex min-h-[40px] items-center rounded-md bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
                  >
                    Go to Settings &amp; Setup
                  </Link>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {batches.map((batch) => {
                  const totalOpeningBirds = batch.openingLiveFemales + batch.openingLiveMales;
                  const totalPeriodDeaths = batch.periodFemaleDeaths + batch.periodMaleDeaths;
                  const batchTotalEggs =
                    batch.hatchingEggs + batch.commercialEggs + batch.rejectEggs;

                  return (
                    <article
                      key={batch.id}
                      className="rounded-lg border border-border bg-surface p-5 transition-all duration-200 hover:shadow-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3.5">
                        <div className="flex items-start gap-2.5">
                          <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                          <div>
                            <h3 className="font-display text-sm font-bold text-foreground">
                              {batch.houseName} · <span className="font-mono">{batch.batchCode}</span>
                            </h3>
                            <p className="text-xs text-muted">
                              Primary Assigned:{' '}
                              <span className="font-medium text-primary">
                                {batch.primarySupervisorName || 'Unassigned'}
                              </span>
                            </p>
                          </div>
                        </div>
                        <span className="inline-block rounded border border-border bg-background px-2.5 py-0.5 font-mono text-xs font-semibold text-foreground">
                          {batch.flockAgeLabel}
                        </span>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
                        <div>
                          <p className="text-[11px] text-muted">Live Female Birds</p>
                          <p className="mt-0.5 font-mono text-sm font-semibold text-foreground">
                            {formatNumber(batch.currentLiveFemales)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-muted">Live Male Birds</p>
                          <p className="mt-0.5 font-mono text-sm font-semibold text-foreground">
                            {formatNumber(batch.currentLiveMales)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-muted">Male : Female Ratio</p>
                          <p className="mt-0.5 font-mono text-sm font-semibold text-foreground">
                            {formatMaleFemaleRatio(batch.currentLiveFemales, batch.currentLiveMales)}
                          </p>
                        </div>

                        <div>
                          <p className="text-[11px] text-muted">Hatching / Comm. / Reject</p>
                          <p className="mt-0.5 font-mono text-xs font-semibold text-foreground">
                            {formatNumber(batch.hatchingEggs)} / {formatNumber(batch.commercialEggs)} /{' '}
                            <span className="text-status-alert">{formatNumber(batch.rejectEggs)}</span>
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-muted">HEP % · HDEP %</p>
                          <p className="mt-0.5 font-mono text-xs font-semibold text-foreground">
                            {formatPercent(batch.hatchingEggs, batchTotalEggs)} ·{' '}
                            {formatPercent(batchTotalEggs, batch.openingLiveFemales)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-muted">Daily / Period Mortality %</p>
                          <p className="mt-0.5 font-mono text-xs font-semibold text-foreground">
                            {totalPeriodDeaths} ({formatPercent(totalPeriodDeaths, totalOpeningBirds)})
                          </p>
                        </div>

                        <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs sm:col-span-3">
                          <span className="text-muted">Feed (Isolated Units):</span>
                          <span className="font-mono font-semibold text-foreground">
                            {batch.feedBags.toFixed(2)} bags · {batch.feedKg.toFixed(2)} kg
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* Owner-Only Finance Placeholder (Phase 6 Pending — Salaries & Salary Payments Only) */}
      {isOwner && (
        <section
          aria-label="Owner salary finance status"
          className="rounded-lg border border-border bg-surface p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-foreground">
                Monthly Salaries &amp; Salary Payments — INR (₹) · Owner-Only
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Attendance-assisted monthly salary runs and salary settlement tracking will be connected in Phase 6.
              </p>
            </div>
            <span className="rounded border border-status-warning/40 bg-background px-2.5 py-1 font-mono text-[11px] font-medium text-status-warning">
              Phase 6 Pending
            </span>
          </div>
        </section>
      )}
    </div>
  );
}
