import { Building2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AddPageSkeleton, RefreshingBar } from '../../components/common/Skeletons';
import { useAuth } from '../../contexts/AuthContext';
import { fetchDashboard, fetchEggSalesSummary, fetchHouses } from '../../services/apiClient';
import type { DashboardData, EggSalesSummary, House } from '../../types';
import { getTodayIsoDate } from '../../utils/flockMath';
import { DailyProductionBlock } from './DailyProductionBlock';
import { EggDispatchBlock } from './EggDispatchBlock';
import { FeedReceivedBlock } from './FeedReceivedBlock';

export function AddDataPage() {
  const { user, isOwner } = useAuth();
  const isUnassignedManager = !isOwner && !user?.defaultHouseId;
  const navigate = useNavigate();
  const today = useMemo(() => getTodayIsoDate(), []);

  const [houses, setHouses] = useState<House[]>([]);
  const [selectedHouseId, setSelectedHouseId] = useState<string>(() =>
    !isOwner && user?.defaultHouseId ? String(user.defaultHouseId) : '',
  );
  const [dailyDate, setDailyDate] = useState(today);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [heSummary, setHeSummary] = useState<EggSalesSummary | null>(null);
  const [initialLoading, setInitialLoading] = useState(!isUnassignedManager);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Accordion state: Block 1 open by default, Blocks 2 & 3 collapsed
  const [openDaily, setOpenDaily] = useState(true);
  const [openFeedStock, setOpenFeedStock] = useState(false);
  const [openEggSell, setOpenEggSell] = useState(false);

  const handleSavedRedirect = useCallback(() => {
    navigate('/', { replace: true });
  }, [navigate]);

  const loadContext = useCallback(
    async (targetDate: string) => {
      if (isUnassignedManager) {
        setInitialLoading(false);
        return;
      }
      setLoadError(null);
      setRefreshing(true);
      try {
        const managerHouseId = !isOwner ? (user?.defaultHouseId ?? undefined) : undefined;
        const [housesList, dashData, salesSummary] = await Promise.all([
          fetchHouses(),
          fetchDashboard({ range: 'today', date: targetDate, houseId: managerHouseId }),
          fetchEggSalesSummary(managerHouseId ? { houseId: managerHouseId } : undefined),
        ]);
        const activeHouses = housesList.filter((h) => h.isActive);
        setHouses(activeHouses);
        setDashboard(dashData);
        setHeSummary(salesSummary);

        setSelectedHouseId((prev) => {
          if (!isOwner && user?.defaultHouseId) {
            return String(user.defaultHouseId);
          }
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
    [isOwner, isUnassignedManager, user?.defaultHouseId],
  );

  useEffect(() => {
    void loadContext(dailyDate);
  }, [dailyDate, loadContext]);

  const selectedHouseNum = selectedHouseId ? Number(selectedHouseId) : null;
  const assignedHouse = useMemo(
    () => (selectedHouseNum ? houses.find((h) => h.id === selectedHouseNum) ?? null : null),
    [houses, selectedHouseNum],
  );
  const activeBatch = useMemo(() => {
    if (!dashboard || !selectedHouseNum) return null;
    return dashboard.batches.find((b) => b.houseId === selectedHouseNum) ?? null;
  }, [dashboard, selectedHouseNum]);

  const remainingHeStock = heSummary?.remainingHeStock ?? dashboard?.heStock.remainingHeStock ?? 0;

  if (isUnassignedManager) {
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
        <div
          role="status"
          className="rounded-xl border border-border bg-surface p-6 text-center shadow-sm"
        >
          <Building2 className="mx-auto h-8 w-8 text-muted" aria-hidden="true" />
          <h2 className="mt-3 font-display text-base font-bold text-foreground">
            No House Assigned Yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted">
            Your supervisor account does not have an assigned house yet. Please ask the Business
            Owner to assign your house in Settings before logging entries.
          </p>
        </div>
      </div>
    );
  }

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

      {/* Top Sticky-Friendly House Selector (Read-Only for Managers, Selectable for Owners) */}
      <section className="rounded-xl border border-border bg-surface p-4 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
          <Building2 className="h-4 w-4 text-primary" aria-hidden="true" />
          {isOwner ? (
            <label htmlFor="add-top-house">Active House</label>
          ) : (
            <span>Assigned House</span>
          )}
        </div>
        {isOwner ? (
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
        ) : (
          <div className="mt-2 flex min-h-[48px] items-center justify-between rounded-lg border border-border bg-background px-3.5 text-sm font-semibold text-foreground">
            <span>
              {assignedHouse
                ? `${assignedHouse.houseName} · ${assignedHouse.houseCode}`
                : 'Assigned House'}
            </span>
            <span className="text-[11px] font-medium text-muted">Locked to your house</span>
          </div>
        )}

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
        onDoneRedirect={handleSavedRedirect}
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
        onDoneRedirect={handleSavedRedirect}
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
        onDoneRedirect={handleSavedRedirect}
        onRefreshContext={() => loadContext(dailyDate)}
      />
    </div>
  );
}
