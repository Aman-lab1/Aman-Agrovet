import { AlertTriangle, ChevronDown, ChevronUp, Truck } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { createEggSale, fetchBatches } from '../../services/apiClient';
import type { DashboardData, FlockBatch, House } from '../../types';
import { formatFlockAgeCompact, formatNumber } from '../../utils/flockMath';
import { BlockInlineFeedback } from './DailyProductionBlock';
import {
  EntryReceiptModal,
  formatReceiptDate,
  formatReceiptDatePill,
  type ReceiptHeroStat,
  type ReceiptSection,
} from './EntryReceiptModal';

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
  onDoneRedirect: () => void;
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
  onDoneRedirect,
  onRefreshContext,
}: EggDispatchBlockProps) {
  const { user, isOwner } = useAuth();
  const { toast } = useToast();
  const [saleDate, setSaleDate] = useState(today);
  const [saleHouseId, setSaleHouseId] = useState<string>(defaultHouseId);
  const [closedBatchId, setClosedBatchId] = useState<string>('');
  const [allBatches, setAllBatches] = useState<FlockBatch[]>([]);
  const [saleQuantity, setSaleQuantity] = useState('');
  const [saleVehicle, setSaleVehicle] = useState('');
  const [saleBuyer, setSaleBuyer] = useState('');
  const [saleNotes, setSaleNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [reviewOpen, setReviewOpen] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [savedSummary, setSavedSummary] = useState<string | null>(null);

  useEffect(() => {
    if (defaultHouseId) {
      setSaleHouseId(defaultHouseId);
    }
  }, [defaultHouseId]);

  // Lazily fetch batch list when Block 3 opens so late cold-room dispatches can link to a closed batch
  useEffect(() => {
    if (!open || allBatches.length > 0) return;
    let active = true;
    fetchBatches()
      .then((list) => {
        if (active) setAllBatches(list);
      })
      .catch(() => {
        // Non-blocking: active-batch dispatch still works without closed batch list
      });
    return () => {
      active = false;
    };
  }, [open, allBatches.length]);

  const houseIdNum = !isOwner
    ? (user?.defaultHouseId ?? (saleHouseId ? Number(saleHouseId) : null))
    : saleHouseId
      ? Number(saleHouseId)
      : null;

  // Scoped Remaining HE Stock: for managers, always their assigned house; for owners,
  // dynamically reflect the selected house's HE stock (or farm-wide total when "Farm-Wide").
  const scopedRemainingHeStock = useMemo(() => {
    if (houseIdNum && dashboard?.heStock.byHouse) {
      const match = dashboard.heStock.byHouse.find((h) => h.houseId === houseIdNum);
      if (match) return match.remainingHeStock;
    }
    return remainingHeStock;
  }, [dashboard?.heStock.byHouse, houseIdNum, remainingHeStock]);
  const activeBatchForHouse = useMemo(
    () => (houseIdNum ? dashboard?.batches.find((b) => b.houseId === houseIdNum) ?? null : null),
    [dashboard, houseIdNum],
  );

  const closedBatchesForSelection = useMemo(() => {
    const closed = allBatches.filter((b) => b.status === 'closed');
    return houseIdNum ? closed.filter((b) => b.houseId === houseIdNum) : closed;
  }, [allBatches, houseIdNum]);

  useEffect(() => {
    if (
      closedBatchId &&
      !closedBatchesForSelection.some((b) => String(b.id) === closedBatchId)
    ) {
      setClosedBatchId('');
    }
  }, [closedBatchId, closedBatchesForSelection]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setReceiptError(null);
    setSavedSummary(null);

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

    setReviewOpen(true);
  };

  const selectedClosedBatch = closedBatchId
    ? closedBatchesForSelection.find((b) => String(b.id) === closedBatchId) ?? null
    : null;

  const handleConfirmSave = async () => {
    const qty = parseNonNegInt(saleQuantity);
    const effectiveHouseId = selectedClosedBatch ? selectedClosedBatch.houseId : houseIdNum;
    const effectiveBatchId = selectedClosedBatch
      ? selectedClosedBatch.id
      : (activeBatchForHouse?.id ?? null);

    setReceiptError(null);
    setSaving(true);
    try {
      await createEggSale({
        saleDate,
        houseId: effectiveHouseId,
        batchId: effectiveBatchId,
        quantity: qty,
        vehicleNumber: saleVehicle.trim() || undefined,
        buyerParty: saleBuyer.trim() || undefined,
        notes: saleNotes.trim() || undefined,
      });
      const houseLabel = selectedClosedBatch
        ? selectedClosedBatch.houseName
        : houseIdNum
          ? (houses.find((h) => h.id === houseIdNum)?.houseName ?? 'House')
          : 'Farm-Wide';
      const batchLabel = selectedClosedBatch?.batchCode ?? activeBatchForHouse?.batchCode ?? null;
      setSaleQuantity('');
      setSaleVehicle('');
      setSaleBuyer('');
      setSaleNotes('');
      setClosedBatchId('');
      setSavedSummary(
        `${houseLabel}${batchLabel ? ` · ${batchLabel}` : ''} · ${formatReceiptDate(saleDate)}`,
      );
      void onRefreshContext();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save HE dispatch.';
      setReceiptError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const dispatchQtyNum = Math.max(0, parseNonNegInt(saleQuantity));
  const resultingHeStock = selectedClosedBatch
    ? scopedRemainingHeStock
    : scopedRemainingHeStock - dispatchQtyNum;

  const targetHouseLabel = selectedClosedBatch
    ? selectedClosedBatch.houseName
    : houseIdNum
      ? (houses.find((h) => h.id === houseIdNum)?.houseName ?? 'House')
      : 'Farm-Wide';
  const targetBatchLabel = selectedClosedBatch?.batchCode ?? activeBatchForHouse?.batchCode ?? null;
  const targetWeekDay = activeBatchForHouse
    ? formatFlockAgeCompact(
        activeBatchForHouse.placementDate,
        activeBatchForHouse.startingAgeWeeks,
        saleDate,
      )
    : null;

  const receiptHeroStats = useMemo<ReceiptHeroStat[]>(
    () => [
      {
        label: 'Outgoing',
        value: `−${formatNumber(dispatchQtyNum)} HE`,
        subtext: targetHouseLabel,
        tone: 'blue',
      },
      {
        label: selectedClosedBatch ? 'Live Cold-Room Stock' : 'New Cold-Room Stock',
        value: `${formatNumber(resultingHeStock)} HE`,
        subtext: selectedClosedBatch
          ? 'Unchanged (closed-batch clearance)'
          : `Previous: ${formatNumber(scopedRemainingHeStock)} HE`,
        tone: resultingHeStock < 0 ? 'red' : 'green',
      },
    ],
    [
      dispatchQtyNum,
      targetHouseLabel,
      selectedClosedBatch,
      resultingHeStock,
      scopedRemainingHeStock,
    ],
  );

  const receiptSections = useMemo<ReceiptSection[]>(() => {
    const rows: ReceiptSection['rows'] = [
      { label: 'Vehicle No.', value: saleVehicle.trim() || '—', accent: saleVehicle.trim() ? undefined : 'muted' },
      { label: 'Buyer / Hatchery Party', value: saleBuyer.trim() || '—', accent: saleBuyer.trim() ? undefined : 'muted' },
    ];
    if (saleNotes.trim()) {
      rows.push({ label: 'Notes', value: saleNotes.trim(), accent: 'muted' });
    }
    return [{ heading: 'DISPATCH DETAILS', rows }];
  }, [saleVehicle, saleBuyer, saleNotes]);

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
            HE Stock: {formatNumber(scopedRemainingHeStock)}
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
              {isOwner ? (
                <>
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
                </>
              ) : (
                <>
                  <span className="block text-xs font-semibold text-foreground">House</span>
                  <div className="mt-1 flex min-h-[46px] items-center rounded-lg border border-border bg-background px-3 text-sm font-semibold text-foreground">
                    {targetHouseLabel}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Optional Closed Batch selector for late cold-room clearance */}
          {closedBatchesForSelection.length > 0 &&
            (!activeBatchForHouse || scopedRemainingHeStock <= 0) && (
            <div>
              <label
                htmlFor="sale-closed-batch"
                className="block text-xs font-medium text-foreground"
              >
                Closed Batch — Late Cold-Room Clearance (Optional)
              </label>
              <select
                id="sale-closed-batch"
                value={closedBatchId}
                onChange={(e) => setClosedBatchId(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">None (Use Active / Live Cold Room)</option>
                {closedBatchesForSelection.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchCode} — {b.houseName} (Closed {b.closedDate || ''})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Subtle warning if dispatching against 0 live active HE Stock */}
          {!closedBatchId && scopedRemainingHeStock <= 0 && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>
                Live active HE Stock is currently{' '}
                <strong>{formatNumber(scopedRemainingHeStock)}</strong>.
                If clearing leftover eggs from a closed batch, select that closed batch above so
                live stock does not go negative.
              </span>
            </div>
          )}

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
            <span>Review &amp; Save HE Dispatch</span>
          </button>
        </form>
      )}

      <EntryReceiptModal
        open={reviewOpen}
        accent="dispatch"
        title="HE Dispatch Review"
        metadataLine={`${targetHouseLabel}${targetBatchLabel ? ` · ${targetBatchLabel}` : ''} · ${user?.fullName ?? 'Supervisor'}`}
        dateBadge={formatReceiptDatePill(saleDate, targetWeekDay)}
        heroStats={receiptHeroStats}
        sections={receiptSections}
        error={receiptError}
        submitting={saving}
        savedSummary={savedSummary}
        onConfirm={() => void handleConfirmSave()}
        onCancel={() => {
          setReviewOpen(false);
          setReceiptError(null);
        }}
        onDone={() => {
          setReviewOpen(false);
          setSavedSummary(null);
          onDoneRedirect();
        }}
      />
    </section>
  );
}
