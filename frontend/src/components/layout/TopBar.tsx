import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { BrandLogo } from '../common/BrandLogo';
import { NAV_ITEMS } from '../../config/navigation';
import { useAuth } from '../../contexts/AuthContext';

export function TopBar() {
  const { pathname } = useLocation();
  const { user, logout } = useAuth();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const currentItem =
    NAV_ITEMS.find((item) => (item.path === '/' ? pathname === '/' : pathname.startsWith(item.path))) ??
    NAV_ITEMS[0];

  const roleLabel = user?.role === 'owner' ? 'Business Owner' : 'Manager / Supervisor';

  return (
    <>
      <header className="sticky top-0 z-20 flex h-[52px] items-center justify-between gap-3 border-b border-border bg-surface px-4 lg:h-14 lg:px-8">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="lg:hidden">
            <BrandLogo size="sm" />
          </span>
          <p className="truncate font-display text-sm font-bold text-foreground lg:text-base">
            {currentItem.label}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-xs font-semibold text-foreground">{user?.fullName}</p>
            <p className="text-[11px] text-muted">{roleLabel}</p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors duration-200 hover:border-primary/40 hover:bg-surface sm:min-h-[36px]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 px-4"
          onClick={() => setConfirmOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            className="w-full max-w-sm rounded-lg border border-border bg-surface p-6 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="logout-confirm-title" className="font-display text-base font-bold text-foreground">
              Sign Out
            </h2>
            <p className="mt-2 text-sm text-muted">
              Are you sure you want to sign out of <strong>{user?.fullName}</strong>?
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="min-h-[44px] rounded-md border border-border bg-background px-4 py-2 text-xs font-medium text-foreground hover:bg-surface"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmOpen(false);
                  logout();
                }}
                className="min-h-[44px] rounded-md bg-status-alert px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                Yes, Sign Out
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
