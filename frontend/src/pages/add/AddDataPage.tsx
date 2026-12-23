import { ArrowRight, Building2, CheckCircle2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AddPageSkeleton, RefreshingBar } from '../../components/common/Skeletons';
import { useAuth } from '../../contexts/AuthContext';
import { fetchDashboard, fetchEggSalesSummary, fetchHouses } from '../../services/apiClient';
import type { DashboardData, EggSalesSummary, House } from '../../types';
import { getTodayIsoDate } from '../../utils/flockMath';
import { DailyProductionBlock } from './DailyProductionBlock';
import { EggDispatchBlock } from './EggDispatchBlock';
import { FeedReceivedBlock } from './FeedReceivedBlock';

export function AddDataPage() {
  const { user } = useAuth();
  const today = useMemo(() => getTodayIsoDate(), []);

  const [houses, setHouses] = useState<House[]>([]);
  const [selectedHouseId, setSelectedHouseId] = useState<string>('');
  const [dailyDate, setDailyDate] = useState(today);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [heSummary, setHeSummary] = useState<EggSalesSummary | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Accordion state: Block 1 open by default, Blocks 2 & 3 collapsed
  const [openDaily, setOpenDaily] = useState(true);
  const [openFeedStock, setOpenFeedStock] = useState(false);
  const [openEggSell, setOpenEggSell] = useState(false);

  const [savedToast, setSavedToast] = useState<{
    headline: string;
    details: string[];
  } | null>(null);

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
          if (user?.defaultHouseId && activeHouses.some((h) => h.id === user.defaultHouseId)) {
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

  const selectedHouseNum = selectedHouseId ? Number(selectedHouseId) : null;
  const activeBatch = useMemo(() => {
    if (!dashboard || !selectedHouseNum) return null;
    return dashboard.batches.find((b) => b.houseId === selectedHouseNum) ?? null;
  }, [dashboard, selectedHouseNum]);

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
          onChange={(e) => setSelectedHouseId(e.target.value)}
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
      <DailyProductionBlock
        open={openDaily}
        onToggle={() => setOpenDaily((v) => !v)}
        dailyDate={dailyDate}
        onDailyDateChange={setDailyDate}
        activeBatch={activeBatch}
        initialLoading={initialLoading}
        onSaved={(toast) => setSavedToast(toast)}
        onRefreshContext={loadContext}
      />

      {/* BLOCK 2: FEED TRUCK RECEIVED (Collapsed by Default) */}
      <FeedReceivedBlock
        open={openFeedStock}
        onToggle={() => setOpenFeedStock((v) => !v)}
        today={today}
        defaultHouseId={selectedHouseId}
        houses={houses}
        dashboard={dashboard}
        onRefreshContext={() => loadContext(dailyDate)}
      />

      {/* BLOCK 3: HATCHING EGGS SENT OUT (Collapsed by Default) */}
      <EggDispatchBlock
        open={openEggSell}
        onToggle={() => setOpenEggSell((v) => !v)}
        today={today}
        defaultHouseId={selectedHouseId}
        houses={houses}
        dashboard={dashboard}
        remainingHeStock={remainingHeStock}
        onRefreshContext={() => loadContext(dailyDate)}
      />
    </div>
  );
}
