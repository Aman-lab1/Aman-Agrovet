import { Loader2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { createBatch } from '../../services/apiClient';
import type { FlockBatch, House } from '../../types';
import { formatNumber, getTodayIsoDate } from '../../utils/flockMath';

interface BatchesSettingsTabProps {
  houses: House[];
  batches: FlockBatch[];
  onNotify: (banner: { type: 'success' | 'error'; text: string } | null) => void;
  onReload: () => Promise<void>;
  onRequestCloseBatch: (batch: FlockBatch) => void;
}

export function BatchesSettingsTab({
  houses,
  batches,
  onNotify,
  onReload,
  onRequestCloseBatch,
}: BatchesSettingsTabProps) {
  const [batchHouseId, setBatchHouseId] = useState<string>(() =>
    houses[0] ? String(houses[0].id) : '',
  );
  const [batchCode, setBatchCode] = useState('');
  const [placementDate, setPlacementDate] = useState<string>(getTodayIsoDate);
  const [startingAgeWeeks, setStartingAgeWeeks] = useState('');
  const [initialFemales, setInitialFemales] = useState('');
  const [initialMales, setInitialMales] = useState('');
  const [batchNotes, setBatchNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (houses.length > 0 && !batchHouseId) {
      setBatchHouseId(String(houses[0].id));
    }
  }, [houses, batchHouseId]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onNotify(null);
    setSubmitting(true);
    try {
      await createBatch({
        houseId: Number(batchHouseId),
        batchCode,
        placementDate,
        startingAgeWeeks: Number(startingAgeWeeks),
        initialFemales: Number(initialFemales),
        initialMales: Number(initialMales),
        notes: batchNotes || undefined,
      });
      onNotify({ type: 'success', text: `Started breeder batch ${batchCode}.` });
      setBatchCode('');
      setStartingAgeWeeks('');
      setInitialFemales('');
      setInitialMales('');
      setBatchNotes('');
      await onReload();
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to start breeder batch',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-lg border border-border bg-surface p-5">
        <h2 className="font-display text-base font-bold text-foreground">
          Start New Breeder Batch
        </h2>
        <p className="mt-1 text-xs text-muted">
          Starting Bird Age (Weeks) is required and drives automatic Week X + Yd flock age tracking.
        </p>

        <form
          onSubmit={handleSubmit}
          className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div>
            <label className="block text-xs font-medium text-foreground">House</label>
            <select
              required
              value={batchHouseId}
              onChange={(e) => setBatchHouseId(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
            >
              {houses.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.houseName} ({h.houseCode})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-foreground">Batch Code</label>
            <input
              type="text"
              required
              value={batchCode}
              onChange={(e) => setBatchCode(e.target.value)}
              placeholder="e.g., B-2026-H1"
              className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm text-foreground"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-foreground">Housing Date</label>
            <input
              type="date"
              required
              value={placementDate}
              onChange={(e) => setPlacementDate(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm text-foreground"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-foreground">
              Starting Bird Age (Weeks)
            </label>
            <input
              type="number"
              required
              min={0}
              value={startingAgeWeeks}
              onChange={(e) => setStartingAgeWeeks(e.target.value)}
              placeholder="Required (e.g., 20)"
              className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm text-foreground"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-foreground">
              Initial Female Birds
            </label>
            <input
              type="number"
              required
              min={0}
              value={initialFemales}
              onChange={(e) => setInitialFemales(e.target.value)}
              placeholder="e.g., 4200"
              className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm text-foreground"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-foreground">Initial Male Birds</label>
            <input
              type="number"
              required
              min={0}
              value={initialMales}
              onChange={(e) => setInitialMales(e.target.value)}
              placeholder="e.g., 430"
              className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm text-foreground"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <button
              type="submit"
              disabled={submitting || houses.length === 0}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-primary px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{submitting ? 'Starting...' : 'Start Breeder Batch'}</span>
            </button>
          </div>
        </form>
      </section>

      <section className="overflow-hidden rounded-lg border border-border bg-surface">
        <div className="border-b border-border px-5 py-3">
          <h3 className="font-display text-sm font-bold text-foreground">Existing Batches</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-border bg-background text-xs font-semibold uppercase tracking-wide text-muted">
                <th className="px-4 py-2.5">House</th>
                <th className="px-4 py-2.5">Batch</th>
                <th className="px-4 py-2.5">Housing Date</th>
                <th className="px-4 py-2.5">Start Age</th>
                <th className="px-4 py-2.5">Initial Female / Male</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {batches.map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-3 font-semibold text-foreground">{b.houseName}</td>
                  <td className="px-4 py-3 font-mono text-xs">{b.batchCode}</td>
                  <td className="px-4 py-3 font-mono text-xs">{b.placementDate}</td>
                  <td className="px-4 py-3 font-mono text-xs">Week {b.startingAgeWeeks}</td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {formatNumber(b.initialFemales)} F · {formatNumber(b.initialMales)} M
                  </td>
                  <td className="px-4 py-3 text-xs font-medium">{b.status}</td>
                  <td className="px-4 py-3 text-xs">
                    {b.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => onRequestCloseBatch(b)}
                        className="rounded border border-status-alert/30 bg-background px-2.5 py-1 font-medium text-status-alert"
                      >
                        Close Batch
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
