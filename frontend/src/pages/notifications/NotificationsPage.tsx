import { Bell, Egg, PackagePlus, RefreshCw, Truck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { OwnerOnlyNotice } from '../../components/common/OwnerOnlyNotice';
import { PaginationBar } from '../../components/common/PaginationBar';
import { ListSkeleton, RefreshingBar } from '../../components/common/Skeletons';
import { useAuth } from '../../contexts/AuthContext';
import { fetchHouses, fetchNotifications } from '../../services/apiClient';
import type { House, NotificationFeedItem, NotificationType } from '../../types';

type FilterChip = 'all' | NotificationType;

const CHIPS: { id: FilterChip; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'daily_production', label: 'Production' },
  { id: 'feed_received', label: 'Feed Received' },
  { id: 'he_dispatch', label: 'Egg Sell' },
];

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function NotificationsPage() {
  const { isOwner } = useAuth();
  const [items, setItems] = useState<NotificationFeedItem[]>([]);
  const [houses, setHouses] = useState<House[]>([]);
  const [activeChip, setActiveChip] = useState<FilterChip>('all');
  const [houseFilter, setHouseFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadFeed = useCallback(async () => {
    if (!isOwner) return;
    setLoading(true);
    setError(null);
    try {
      const [feed, housesList] = await Promise.all([
        fetchNotifications({ limit: 100 }),
        fetchHouses(),
      ]);
      setItems(feed);
      setHouses(housesList.filter((h) => h.isActive));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, [isOwner]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (activeChip !== 'all' && item.type !== activeChip) return false;
      if (houseFilter !== 'all' && String(item.houseId ?? '') !== houseFilter) return false;
      return true;
    });
  }, [items, activeChip, houseFilter]);

  useEffect(() => {
    setPage(1);
  }, [activeChip, houseFilter, pageSize, filtered.length]);

  const pagedItems = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  if (!isOwner) {
    return <OwnerOnlyNotice moduleName="Notifications" />;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-foreground">
            Notifications &amp; Daily Feed
          </h1>
          <p className="mt-0.5 text-xs text-muted">
            Recent Daily Production logs, Feed Received restocks, and HE Dispatches
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadFeed()}
          disabled={loading}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 text-xs font-semibold text-foreground hover:bg-background disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {/* Filter Chips + House Filter */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-3.5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter notifications">
          {CHIPS.map((chip) => {
            const active = activeChip === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setActiveChip(chip.id)}
                className={`min-h-[38px] rounded-full border px-3.5 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-primary bg-primary text-white'
                    : 'border-border bg-background text-foreground hover:border-primary/40'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <select
          aria-label="Filter by House"
          value={houseFilter}
          onChange={(e) => setHouseFilter(e.target.value)}
          className="min-h-[40px] rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground focus:border-primary focus:outline-none"
        >
          <option value="all">All Houses</option>
          {houses.map((h) => (
            <option key={h.id} value={h.id}>
              {h.houseName}
            </option>
          ))}
        </select>
      </div>

      <RefreshingBar active={loading && items.length > 0} />

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-status-alert/40 bg-surface px-4 py-3 text-xs font-medium text-status-alert"
        >
          {error}
        </div>
      )}

      {loading && items.length === 0 ? (
        <ListSkeleton count={5} />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-center">
          <Bell className="mx-auto h-7 w-7 text-muted" aria-hidden="true" />
          <p className="mt-2 font-display text-sm font-semibold text-foreground">
            No Matching Updates
          </p>
          <p className="mt-1 text-xs text-muted">
            New daily production logs, feed restocks, and HE dispatches will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="space-y-2.5">
            {pagedItems.map((item) => {
              const Icon =
                item.type === 'daily_production'
                  ? Egg
                  : item.type === 'feed_received'
                    ? PackagePlus
                    : Truck;
              const badgeLabel =
                item.type === 'daily_production'
                  ? 'Production'
                  : item.type === 'feed_received'
                    ? 'Feed Received'
                    : 'Egg Sell';

              return (
                <article
                  key={item.id}
                  className="flex items-start gap-3.5 rounded-xl border border-border bg-surface p-4 shadow-sm"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-sm font-bold text-foreground">
                          {item.title}
                        </h2>
                        <span className="rounded-full border border-border bg-background px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                          {badgeLabel}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-muted">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-foreground">{item.summary}</p>
                    <p className="mt-1.5 font-mono text-[11px] text-muted">
                      Date: {item.eventDate} · By {item.actorName}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
            <PaginationBar
              totalItems={filtered.length}
              currentPage={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </div>
        </div>
      )}
    </div>
  );
}
