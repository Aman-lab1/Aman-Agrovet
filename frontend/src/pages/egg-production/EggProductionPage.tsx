import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import {
  createEggProduction,
  fetchBatches,
  fetchEggProduction,
  updateEggProduction,
  voidEggProduction,
} from '../../services/apiClient';
import type { EggProductionRecord, FlockBatch } from '../../types';
import { formatNumber, formatPercent, getTodayIsoDate } from '../../utils/flockMath';

export function EggProductionPage() {
  const [batches, setBatches] = useState<FlockBatch[]>([]);
  const [records, setRecords] = useState<EggProductionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [editing, setEditing] = useState<EggProductionRecord | null>(null);
  const [voidTarget, setVoidTarget] = useState<EggProductionRecord | null>(null);
  const [voidBusy, setVoidBusy] = useState(false);

  const [collectionDate, setCollectionDate] = useState<string>(getTodayIsoDate);
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [hatchingInput, setHatchingInput] = useState<string>('0');
  const [commercialInput, setCommercialInput] = useState<string>('0');
  const [rejectInput, setRejectInput] = useState<string>('0');
  const [notes, setNotes] = useState<string>('');
  const [reason, setReason] = useState<string>('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [batchRows, eggRows] = await Promise.all([fetchBatches(), fetchEggProduction()]);
      const active = batchRows.filter((b) => b.status === 'active');
      setBatches(active);
      setRecords(eggRows);
      if (active.length > 0 && !selectedBatchId) {
        setSelectedBatchId(String(active[0].id));
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load egg production data',
      });
    } finally {
      setLoading(false);
    }
  }, [selectedBatchId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedBatch = batches.find((b) => String(b.id) === selectedBatchId);
  const liveFemales = editing
    ? editing.openingLiveFemales
    : selectedBatch?.initialFemales ?? 0;

  const hatching = Math.max(0, Number.parseInt(hatchingInput || '0', 10) || 0);
  const commercial = Math.max(0, Number.parseInt(commercialInput || '0', 10) || 0);
  const reject = Math.max(0, Number.parseInt(rejectInput || '0', 10) || 0);
  const totalEggs = hatching + commercial + reject;

  function resetForm() {
    setEditing(null);
    setHatchingInput('0');
    setCommercialInput('0');
    setRejectInput('0');
    setNotes('');
    setReason('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBanner(null);
    setSubmitting(true);

    try {
      if (editing) {
        await updateEggProduction(editing.id, {
          hatchingEggs: hatching,
          commercialEggs: commercial,
          rejectEggs: reject,
          notes: notes || undefined,
          version: editing.version,
          reason,
        });
        setBanner({ type: 'success', text: `Updated egg log for ${editing.collectionDate}.` });
      } else {
        await createEggProduction({
          batchId: Number(selectedBatchId),
          collectionDate,
          hatchingEggs: hatching,
          commercialEggs: commercial,
          rejectEggs: reject,
          notes: notes || undefined,
        });
        setBanner({ type: 'success', text: `Saved egg production log (${totalEggs} total eggs).` });
      }
      resetForm();
      await loadData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save egg production log',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmVoid(voidReason: string) {
    if (!voidTarget) return;
    setVoidBusy(true);
    setBanner(null);
    try {
      await voidEggProduction(voidTarget.id, {
        version: voidTarget.version,
        reason: voidReason,
      });
      setBanner({ type: 'success', text: `Voided egg log (${voidTarget.collectionDate}).` });
      setVoidTarget(null);
      await loadData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to void egg log',
      });
    } finally {
      setVoidBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
          Egg Production
        </h1>
        <p className="mt-1 text-sm text-muted">
          Daily egg collection split strictly into Hatching / Fertile, Commercial, and Reject eggs
        </p>
      </div>

      {banner && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-3 text-xs font-medium ${
            banner.type === 'success'
              ? 'border-status-nominal/40 bg-surface text-status-nominal'
              : 'border-status-alert/40 bg-surface text-status-alert'
          }`}
        >
          {banner.text}
        </div>
      )}

      <section className="rounded-lg border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <h2 className="font-display text-base font-bold text-foreground">
            {editing
              ? `Edit Egg Log (${editing.collectionDate} · ${editing.houseName})`
              : 'Daily Egg Log Entry'}
          </h2>
          {editing ? (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-muted hover:text-foreground"
            >
              Cancel Edit
            </button>
          ) : (
            <span className="font-mono text-xs text-muted">
              Female Population: {formatNumber(liveFemales)}
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="egg-date" className="block text-xs font-medium text-foreground">
                Collection Date
              </label>
              <input
                id="egg-date"
                type="date"
                required
                disabled={Boolean(editing)}
                value={editing ? editing.collectionDate : collectionDate}
                onChange={(e) => setCollectionDate(e.target.value)}
                className="mt-1 min-h-[48px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm text-foreground"
              />
            </div>

            <div>
              <label htmlFor="egg-house-batch" className="block text-xs font-medium text-foreground">
                House / Active Batch (Any House)
              </label>
              <select
                id="egg-house-batch"
                required
                disabled={Boolean(editing) || batches.length === 0}
                value={editing ? String(editing.batchId) : selectedBatchId}
                onChange={(e) => setSelectedBatchId(e.target.value)}
                className="mt-1 min-h-[48px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm font-medium text-foreground"
              >
                {batches.length === 0 ? (
                  <option value="">No active batches configured</option>
                ) : (
                  batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.houseName} — {b.batchCode} ({b.primarySupervisorName || 'Unassigned'})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="egg-hatching" className="block text-xs font-medium text-foreground">
                Hatching / Fertile Eggs
              </label>
              <input
                id="egg-hatching"
                type="number"
                inputMode="numeric"
                required
                min={0}
                value={hatchingInput}
                onChange={(e) => setHatchingInput(e.target.value)}
                className="mt-1 min-h-[48px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-base font-semibold text-foreground"
              />
            </div>

            <div>
              <label htmlFor="egg-commercial" className="block text-xs font-medium text-foreground">
                Commercial Eggs
              </label>
              <input
                id="egg-commercial"
                type="number"
                inputMode="numeric"
                required
                min={0}
                value={commercialInput}
                onChange={(e) => setCommercialInput(e.target.value)}
                className="mt-1 min-h-[48px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-base font-semibold text-foreground"
              />
            </div>

            <div>
              <label htmlFor="egg-reject" className="block text-xs font-medium text-foreground">
                Reject Eggs
              </label>
              <input
                id="egg-reject"
                type="number"
                inputMode="numeric"
                required
                min={0}
                value={rejectInput}
                onChange={(e) => setRejectInput(e.target.value)}
                className="mt-1 min-h-[48px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-base font-semibold text-status-alert"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-foreground">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional"
                className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
            {editing && (
              <div>
                <label className="block text-xs font-medium text-foreground">
                  Correction Reason (Required)
                </label>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Why is this egg log being corrected?"
                  className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 rounded-lg border border-border bg-background p-4">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Total Eggs</p>
              <p className="mt-1 font-mono text-lg font-semibold text-foreground">
                {formatNumber(totalEggs)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">HEP %</p>
              <p className="mt-1 font-mono text-lg font-semibold text-primary">
                {formatPercent(hatching, totalEggs)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">HDEP %</p>
              <p className="mt-1 font-mono text-lg font-semibold text-foreground">
                {formatPercent(totalEggs, liveFemales)}
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || (!editing && batches.length === 0)}
            className="min-h-[48px] w-full rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60 sm:w-auto"
          >
            {submitting ? 'Saving...' : editing ? 'Update Egg Log' : 'Save Egg Log'}
          </button>
        </form>
      </section>

      <section className="overflow-hidden rounded-lg border border-border bg-surface">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="font-display text-sm font-bold text-foreground">
            Egg Production Ledger
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-border bg-background text-xs font-semibold uppercase tracking-wide text-muted">
                <th className="whitespace-nowrap px-4 py-3">Date</th>
                <th className="whitespace-nowrap px-4 py-3">House / Batch</th>
                <th className="whitespace-nowrap px-4 py-3">Hatching</th>
                <th className="whitespace-nowrap px-4 py-3">Commercial</th>
                <th className="whitespace-nowrap px-4 py-3">Reject</th>
                <th className="whitespace-nowrap px-4 py-3">Total</th>
                <th className="whitespace-nowrap px-4 py-3">HEP % · HDEP %</th>
                <th className="whitespace-nowrap px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-xs text-muted">
                    Loading egg production records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-xs text-muted">
                    No egg production records logged yet.
                  </td>
                </tr>
              ) : (
                records.map((rec) => {
                  const rowTotal = rec.hatchingEggs + rec.commercialEggs + rec.rejectEggs;
                  return (
                    <tr key={rec.id} className="hover:bg-background/60">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-foreground">
                        {rec.collectionDate}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs">
                        <span className="font-semibold text-foreground">{rec.houseName}</span> ·{' '}
                        <span className="font-mono text-muted">{rec.batchCode}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-foreground">
                        {formatNumber(rec.hatchingEggs)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-foreground">
                        {formatNumber(rec.commercialEggs)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-status-alert">
                        {formatNumber(rec.rejectEggs)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-foreground">
                        {formatNumber(rowTotal)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-foreground">
                        {formatPercent(rec.hatchingEggs, rowTotal)} ·{' '}
                        {formatPercent(rowTotal, rec.openingLiveFemales)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(rec);
                              setHatchingInput(String(rec.hatchingEggs));
                              setCommercialInput(String(rec.commercialEggs));
                              setRejectInput(String(rec.rejectEggs));
                              setNotes(rec.notes || '');
                              setReason('');
                            }}
                            className="rounded border border-border bg-background px-2.5 py-1 font-medium text-foreground"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setVoidTarget(rec)}
                            className="rounded border border-status-alert/30 bg-background px-2.5 py-1 font-medium text-status-alert"
                          >
                            Void
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmModal
        open={Boolean(voidTarget)}
        title="Void Egg Production Log"
        description={
          voidTarget
            ? `Void Egg Log (${voidTarget.collectionDate} · ${voidTarget.houseName})? The entry will be excluded from totals while preserving its audit snapshot.`
            : ''
        }
        confirmLabel="Void Egg Log"
        variant="danger"
        showReasonInput
        reasonRequired
        reasonLabel="Void Reason"
        reasonPlaceholder="e.g., Duplicate entry for same date"
        busy={voidBusy}
        onConfirm={handleConfirmVoid}
        onCancel={() => setVoidTarget(null)}
      />
    </div>
  );
}
