import { ChevronDown, ChevronUp, Loader2, Truck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { createEggSale } from '../../services/apiClient';
import type { DashboardData, House } from '../../types';
import { formatNumber } from '../../utils/flockMath';
import { BlockInlineFeedback } from './DailyProductionBlock';

function parseNonNegInt(raw: string): number {
  if (!raw.trim()) return 0;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : -1;
}

interface EggDispatchBlockProps {
  open: boolean;
  onToggle: () => void;
  today: string;
  defaultHouseId: string;
  houses: House[];
  dashboard: DashboardData | null;
  remainingHeStock: number;
  onRefreshContext: () => Promise<void>;
}

export function EggDispatchBlock({
  open,
  onToggle,
  today,
  defaultHouseId,
  houses,
  dashboard,
  remainingHeStock,
  onRefreshContext,
}: EggDispatchBlockProps) {
  const [saleDate, setSaleDate] = useState(today);
  const [saleHouseId, setSaleHouseId] = useState<string>(defaultHouseId);
  const [saleQuantity, setSaleQuantity] = useState('');
  const [saleVehicle, setSaleVehicle] = useState('');
  const [saleBuyer, setSaleBuyer] = useState('');
  const [saleNotes, setSaleNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  useEffect(() => {
    if (defaultHouseId) {
      setSaleHouseId(defaultHouseId);
    }
  }, [defaultHouseId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const qty = parseNonNegInt(saleQuantity);
    if (!saleDate) {
      setFeedback({ type: 'error', message: 'Select a dispatch date.' });
      return;
    }
    if (qty <= 0) {
      setFeedback({
        type: 'error',
        message: 'Enter Hatching Eggs Sent Out (whole number > 0).',
      });
      return;
    }

    const houseIdOrNull = saleHouseId ? Number(saleHouseId) : null;
    const matchedBatch = houseIdOrNull
      ? dashboard?.batches.find((b) => b.houseId === houseIdOrNull) ?? null
      : null;

    setSaving(true);
    try {
      await createEggSale({
        saleDate,
        houseId: houseIdOrNull,
        batchId: matchedBatch?.id ?? null,
        quantity: qty,
        vehicleNumber: saleVehicle.trim() || undefined,
        buyerParty: saleBuyer.trim() || undefined,
        notes: saleNotes.trim() || undefined,
      });
      setSaleQuantity('');
      setSaleVehicle('');
      setSaleBuyer('');
      setSaleNotes('');
      setFeedback({
        type: 'success',
        message: `Dispatched ${formatNumber(qty)} Hatching Eggs (${saleDate}).`,
      });
      await onRefreshContext();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to save HE dispatch.',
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
            <Truck className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-sm font-bold text-foreground">
              3. Hatching Eggs Sent Out (HE)
            </h2>
            <p className="text-[11px] text-muted">
              Record Hatching Eggs dispatched to hatchery / buyer
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-md border border-primary/30 bg-primary/5 px-2.5 py-1 font-mono text-xs font-bold text-primary">
            HE Stock: {formatNumber(remainingHeStock)}
          </span>
          {open ? (
            <ChevronUp className="h-5 w-5 text-muted" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-5 w-5 text-muted" aria-hidden="true" />
          )}
        </div>
      </button>

      {open && (
        <form onSubmit={handleSubmit} className="space-y-4 border-t border-border p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="sale-date" className="block text-xs font-semibold text-foreground">
                Dispatch Date
              </label>
              <input
                id="sale-date"
                type="date"
                value={saleDate}
                onChange={(e) => setSaleDate(e.target.value)}
                required
                className="mt-1 min-h-[46px] w-full rounded-lg border border-border bg-background px-3 font-mono text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label htmlFor="sale-house" className="block text-xs font-medium text-foreground">
                House (Optional)
              </label>
              <select
                id="sale-house"
                value={saleHouseId}
                onChange={(e) => setSaleHouseId(e.target.value)}
                className="mt-1 min-h-[46px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">Farm-Wide (All Houses)</option>
                {houses.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.houseName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="sale-qty" className="block text-xs font-semibold text-foreground">
              Hatching Eggs Sent Out (HE)
            </label>
            <input
              id="sale-qty"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              placeholder="e.g. 4200"
              value={saleQuantity}
              onChange={(e) => setSaleQuantity(e.target.value)}
              required
              className="mt-1 min-h-[48px] w-full rounded-lg border border-border bg-background px-3 font-mono text-base font-semibold text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="sale-vehicle" className="block text-xs font-medium text-foreground">
                Vehicle / Car Number (Optional)
              </label>
              <input
                id="sale-vehicle"
                type="text"
                placeholder="e.g. WB-02-AB-1234"
                value={saleVehicle}
                onChange={(e) => setSaleVehicle(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label htmlFor="sale-buyer" className="block text-xs font-medium text-foreground">
                Buyer / Hatchery Party (Optional)
              </label>
              <input
                id="sale-buyer"
                type="text"
                placeholder="Hatchery or buyer name"
                value={saleBuyer}
                onChange={(e) => setSaleBuyer(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="sale-notes" className="block text-xs font-medium text-foreground">
              Notes (Optional)
            </label>
            <input
              id="sale-notes"
              type="text"
              placeholder="Tray count, gate pass, remarks..."
              value={saleNotes}
              onChange={(e) => setSaleNotes(e.target.value)}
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
            <span>{saving ? 'Saving...' : 'Save Hatching Eggs Sent Out'}</span>
          </button>
        </form>
      )}
    </section>
  );
}
