const PAGE_SIZE_OPTIONS = [15, 20, 50] as const;

interface PaginationBarProps {
  totalItems: number;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

export function PaginationBar({
  totalItems,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: PaginationBarProps) {
  if (totalItems === 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background/60 px-4 py-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-muted">
          Showing <strong className="font-mono text-foreground">{startIdx}–{endIdx}</strong> of{' '}
          <strong className="font-mono text-foreground">{totalItems}</strong>
        </span>

        <div className="flex items-center gap-1" role="group" aria-label="Rows per page">
          <span className="text-muted">Show:</span>
          {PAGE_SIZE_OPTIONS.map((size) => {
            const active = pageSize === size;
            return (
              <button
                key={size}
                type="button"
                onClick={() => onPageSizeChange(size)}
                className={`min-h-[32px] min-w-[34px] rounded border px-2 font-mono text-xs font-semibold transition-colors ${
                  active
                    ? 'border-primary bg-primary text-white'
                    : 'border-border bg-surface text-foreground hover:border-primary/40'
                }`}
              >
                {size}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="min-h-[36px] rounded-md border border-border bg-surface px-3 font-semibold text-foreground transition-colors hover:border-primary/40 disabled:cursor-not-allowed disabled:opacity-45"
        >
          Prev
        </button>
        <span className="font-mono text-xs text-muted">
          {safePage} / {totalPages}
        </span>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="min-h-[36px] rounded-md border border-border bg-surface px-3 font-semibold text-foreground transition-colors hover:border-primary/40 disabled:cursor-not-allowed disabled:opacity-45"
        >
          Next
        </button>
      </div>
    </div>
  );
}
