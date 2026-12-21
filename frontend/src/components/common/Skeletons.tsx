export function ShimmerBlock({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`skeleton-shimmer rounded-md ${className}`} />;
}

/**
 * Subtle non-intrusive top progress bar shown while refreshing already-loaded data.
 */
export function RefreshingBar({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <div
      role="status"
      aria-label="Refreshing data"
      className="h-1 w-full overflow-hidden rounded-full bg-border/80"
    >
      <div className="loader-progress-bar h-full w-2/5 rounded-full bg-primary" />
    </div>
  );
}

/**
 * Mimics the 4 Egg KPI cards, 2 Flock/Feed cards, and 2 House batch cards.
 */
export function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard" className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="rounded-xl border border-border bg-surface p-4 shadow-sm space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <ShimmerBlock className="h-3.5 w-24" />
              <ShimmerBlock className="h-5 w-16 rounded-md" />
            </div>
            <ShimmerBlock className="h-7 w-28" />
            <ShimmerBlock className="h-3 w-40" />
            <div className="border-t border-border/70 pt-2.5">
              <ShimmerBlock className="h-3.5 w-full" />
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <div
            key={i}
            className="rounded-xl border border-border bg-surface p-5 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <ShimmerBlock className="h-4 w-44" />
              <ShimmerBlock className="h-4 w-20" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <ShimmerBlock className="h-24 w-full rounded-lg" />
              <ShimmerBlock className="h-24 w-full rounded-lg" />
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <div
            key={i}
            className="rounded-xl border border-border bg-surface p-4 shadow-sm space-y-3"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="space-y-1.5">
                <ShimmerBlock className="h-4 w-40" />
                <ShimmerBlock className="h-3 w-28" />
              </div>
              <ShimmerBlock className="h-6 w-20 rounded-md" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <ShimmerBlock className="h-10 w-full" />
              <ShimmerBlock className="h-10 w-full" />
              <ShimmerBlock className="h-10 w-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Mimics the top house selector + 3-block accordion on /add.
 */
export function AddPageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading add data form" className="mx-auto max-w-2xl space-y-4">
      <div className="rounded-xl border border-border bg-surface p-4 shadow-sm space-y-2.5">
        <ShimmerBlock className="h-3.5 w-28" />
        <ShimmerBlock className="h-12 w-full rounded-lg" />
      </div>

      <div className="rounded-xl border border-border bg-surface p-4 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShimmerBlock className="h-8 w-8 rounded-lg" />
            <div className="space-y-1.5">
              <ShimmerBlock className="h-4 w-36" />
              <ShimmerBlock className="h-3 w-48" />
            </div>
          </div>
          <ShimmerBlock className="h-5 w-5" />
        </div>
        <div className="grid grid-cols-2 gap-3 pt-2">
          <ShimmerBlock className="h-12 w-full rounded-lg" />
          <ShimmerBlock className="h-12 w-full rounded-lg" />
        </div>
        <ShimmerBlock className="h-16 w-full rounded-lg" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <ShimmerBlock key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
        <ShimmerBlock className="h-12 w-full rounded-lg" />
      </div>

      {Array.from({ length: 2 }).map((_, i) => (
        <div
          key={i}
          className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 shadow-sm"
        >
          <div className="flex items-center gap-2.5">
            <ShimmerBlock className="h-8 w-8 rounded-lg" />
            <div className="space-y-1.5">
              <ShimmerBlock className="h-4 w-44" />
              <ShimmerBlock className="h-3 w-52" />
            </div>
          </div>
          <ShimmerBlock className="h-5 w-5" />
        </div>
      ))}
    </div>
  );
}

/**
 * Mimics Reports tables (header + 6 rows).
 */
export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading report table"
      className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm"
    >
      <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
        <ShimmerBlock className="h-4 w-48" />
        <ShimmerBlock className="h-4 w-28" />
      </div>
      <div className="border-b border-border bg-background px-4 py-3">
        <div className="grid grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <ShimmerBlock key={i} className="h-3 w-full" />
          ))}
        </div>
      </div>
      <div className="divide-y divide-border px-4">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="grid grid-cols-6 gap-3 py-3.5">
            <ShimmerBlock className="h-4 w-20" />
            <ShimmerBlock className="h-4 w-28" />
            <ShimmerBlock className="h-4 w-16" />
            <ShimmerBlock className="h-4 w-16" />
            <ShimmerBlock className="h-4 w-16" />
            <ShimmerBlock className="h-4 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Mimics Notifications & Audit Logs feed cards.
 */
export function ListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading activity feed" className="space-y-2.5">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="flex items-start gap-3.5 rounded-xl border border-border bg-surface p-4 shadow-sm"
        >
          <ShimmerBlock className="h-9 w-9 shrink-0 rounded-lg" />
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <ShimmerBlock className="h-4 w-44" />
              <ShimmerBlock className="h-3 w-16" />
            </div>
            <ShimmerBlock className="h-3.5 w-full max-w-lg" />
            <ShimmerBlock className="h-3 w-36" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Mimics Houses & Batches summary cards + table.
 */
export function CardsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading houses and batches" className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: count }).map((_, i) => (
          <div
            key={i}
            className="rounded-lg border border-border bg-surface p-4 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1.5">
                <ShimmerBlock className="h-4 w-28" />
                <ShimmerBlock className="h-3 w-16" />
              </div>
              <ShimmerBlock className="h-5 w-14 rounded" />
            </div>
            <ShimmerBlock className="h-3.5 w-44" />
          </div>
        ))}
      </div>
      <TableSkeleton rows={4} />
    </div>
  );
}

/**
 * Mimics Settings 2-column form + list layout.
 */
export function SettingsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading settings" className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <div className="rounded-lg border border-border bg-surface p-5 space-y-4">
        <ShimmerBlock className="h-5 w-40" />
        <div className="grid grid-cols-2 gap-3">
          <ShimmerBlock className="h-11 w-full" />
          <ShimmerBlock className="h-11 w-full" />
        </div>
        <ShimmerBlock className="h-11 w-full" />
        <ShimmerBlock className="h-11 w-32" />
      </div>
      <div className="rounded-lg border border-border bg-surface p-5 space-y-3">
        <ShimmerBlock className="h-5 w-36" />
        {Array.from({ length: 3 }).map((_, i) => (
          <ShimmerBlock key={i} className="h-16 w-full rounded-md" />
        ))}
      </div>
    </div>
  );
}
