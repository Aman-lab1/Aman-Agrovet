import { ChevronDown, ChevronUp, Loader2, PackagePlus } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createFeedStock } from '../../services/apiClient';
import type { BirdSex, DashboardData, House } from '../../types';
import { BlockInlineFeedback } from './DailyProductionBlock';

function parseNonNegFloat(raw: string): number {
  if (!raw.trim()) return 0;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : -1;
}

interface FeedReceivedBlockProps {
  open: boolean;
  onToggle: () => void;
  today: string;
  defaultHouseId: string;
  houses: House[];
  dashboard: DashboardData | null;
  onRefreshContext: () => Promise<void>;
}

export function FeedReceivedBlock({
  open,
  onToggle,
  today,
  defaultHouseId,
  houses,
  dashboard,
  onRefreshContext,
}: FeedReceivedBlockProps) {
  const [stockHouseId, setStockHouseId] = useState<string>(defaultHouseId);
  const [stockDate, setStockDate] = useState(today);
  const [stockBirdSex, setStockBirdSex] = useState<BirdSex>('female');
  const [stockQuantityKg, setStockQuantityKg] = useState('');
  const [stockNotes, setStockNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  useEffect(() => {
    if (defaultHouseId) {
      setStockHouseId(defaultHouseId);
    }
  }, [defaultHouseId]);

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
      dashboard.feedStockByHouseSex.find((r) => r.houseId === stockHouseNum && r.birdSex === 'male')
        ?.remainingKg ?? null
    );
  }, [dashboard, stockHouseNum]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const hId = Number(stockHouseId);
    const kg = parseNonNegFloat(stockQuantityKg);

    if (!Number.isInteger(hId) || hId <= 0) {
      setFeedback({ type: 'error', message: 'Select a valid house.' });
      return;
    }
    if (!stockDate) {
      setFeedback({ type: 'error', message: 'Select a date.' });
      return;
    }
    if (kg <= 0) {
      setFeedback({ type: 'error', message: 'Enter feed weight greater than 0 kg.' });
      return;
    }

    setSaving(true);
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
      setFeedback({
        type: 'success',
        message: `Added ${kg.toFixed(2)} kg (${stockBirdSex === 'female' ? 'Female' : 'Male'}) to ${houseName}.`,
      });
      await onRefreshContext();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to save feed received entry.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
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
          {open ? (
            <ChevronUp className="h-5 w-5 text-muted" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-5 w-5 text-muted" aria-hidden="true" />
          )}
        </div>
      </button>

      {open && (
        <form onSubmit={handleSubmit} className="space-y-4 border-t border-border p-4">
          {stockHouseNum &&
            !dashboard?.batches.some((b) => b.houseId === stockHouseNum) && (
              <div className="rounded-lg border border-primary/25 bg-primary/[0.04] px-3.5 py-2 text-xs text-foreground">
                No active batch in this house — delivery will be added directly to house feed
                inventory for the upcoming batch.
              </div>
            )}

          {stockHouseFemaleRem !== null && stockHouseMaleRem !== null && (
            <div className="flex items-center justify-between rounded-lg border border-border bg-background px-3.5 py-2 text-xs">
              <span className="text-muted">Current Remaining Stock</span>
              <span className="font-mono font-semibold text-foreground">
                Female: {stockHouseFemaleRem.toFixed(2)} kg · Male: {stockHouseMaleRem.toFixed(2)}{' '}
                kg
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

          {feedback && <BlockInlineFeedback type={feedback.type} message={feedback.message} />}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{saving ? 'Saving Feed Restock...' : 'Save Feed Received'}</span>
          </button>
        </form>
      )}
    </section>
  );
}
