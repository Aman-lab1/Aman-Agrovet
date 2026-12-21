import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createFeedConsumption,
  createMortality,
  fetchBatches,
  fetchFeedConsumption,
  fetchMortality,
  updateFeedConsumption,
  updateMortality,
} from '../../services/apiClient';
import type { FeedConsumptionRecord, FlockBatch, MortalityRecord } from '../../types';
import { formatNumber, formatPercent, getTodayIsoDate } from '../../utils/flockMath';

export function FeedMortalityPage() {
  const [batches, setBatches] = useState<FlockBatch[]>([]);
  const [feedRecords, setFeedRecords] = useState<FeedConsumptionRecord[]>([]);
  const [feedTotals, setFeedTotals] = useState<{ bags: string; kg: string }>({
    bags: '0.00',
    kg: '0.00',
  });
  const [mortalityRecords, setMortalityRecords] = useState<MortalityRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [activeTab, setActiveTab] = useState<'feed' | 'mortality'>('feed');
  const [entryDate, setEntryDate] = useState<string>(getTodayIsoDate);
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');

  // Feed form state
  const [editingFeed, setEditingFeed] = useState<FeedConsumptionRecord | null>(null);
  const [feedType, setFeedType] = useState<string>('Breeder Female Feed');
  const [feedQty, setFeedQty] = useState<string>('0');
  const [feedUnit, setFeedUnit] = useState<'bags' | 'kg'>('bags');
  const [feedNotes, setFeedNotes] = useState<string>('');
  const [feedReason, setFeedReason] = useState<string>('');

  // Mortality form state
  const [editingMort, setEditingMort] = useState<MortalityRecord | null>(null);
  const [femaleDeathsInput, setFemaleDeathsInput] = useState<string>('0');
  const [maleDeathsInput, setMaleDeathsInput] = useState<string>('0');
  const [reasonCategory, setReasonCategory] = useState<string>('Natural/Unknown');
  const [mortNotes, setMortNotes] = useState<string>('');
  const [mortReason, setMortReason] = useState<string>('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [batchRows, feedRes, mortRows] = await Promise.all([
        fetchBatches(),
        fetchFeedConsumption(),
        fetchMortality(),
      ]);
      const active = batchRows.filter((b) => b.status === 'active');
      setBatches(active);
      setFeedRecords(feedRes.records);
      setFeedTotals(feedRes.totals);
      setMortalityRecords(mortRows);
      if (active.length > 0 && !selectedBatchId) {
        setSelectedBatchId(String(active[0].id));
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load feed & mortality records',
      });
    } finally {
      setLoading(false);
    }
  }, [selectedBatchId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedBatch = batches.find((b) => String(b.id) === selectedBatchId);
  const liveFemales = selectedBatch?.initialFemales ?? 0;
  const liveMales = selectedBatch?.initialMales ?? 0;

  const femaleDeaths = Math.max(0, Number.parseInt(femaleDeathsInput || '0', 10) || 0);
  const maleDeaths = Math.max(0, Number.parseInt(maleDeathsInput || '0', 10) || 0);
  const totalDeaths = femaleDeaths + maleDeaths;

  async function handleFeedSubmit(e: FormEvent) {
    e.preventDefault();
    setBanner(null);
    setSubmitting(true);
    try {
      if (editingFeed) {
        await updateFeedConsumption(editingFeed.id, {
          feedType,
          quantity: Number(feedQty),
          unit: feedUnit,
          notes: feedNotes || undefined,
          version: editingFeed.version,
          reason: feedReason,
        });
        setBanner({ type: 'success', text: `Updated feed log (${editingFeed.feedDate}).` });
        setEditingFeed(null);
      } else {
        await createFeedConsumption({
          batchId: Number(selectedBatchId),
          feedDate: entryDate,
          feedType,
          quantity: Number(feedQty),
          unit: feedUnit,
          notes: feedNotes || undefined,
        });
        setBanner({ type: 'success', text: `Saved feed entry (${feedQty} ${feedUnit}).` });
      }
      setFeedQty('0');
      setFeedNotes('');
      setFeedReason('');
      await loadData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save feed entry',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMortalitySubmit(e: FormEvent) {
    e.preventDefault();
    setBanner(null);
    setSubmitting(true);
    try {
      if (editingMort) {
        await updateMortality(editingMort.id, {
          femalesCount: femaleDeaths,
          malesCount: maleDeaths,
          reasonCategory,
          notes: mortNotes || undefined,
          version: editingMort.version,
          reason: mortReason,
        });
        setBanner({ type: 'success', text: `Updated mortality log (${editingMort.mortalityDate}).` });
        setEditingMort(null);
      } else {
        await createMortality({
          batchId: Number(selectedBatchId),
          mortalityDate: entryDate,
          femalesCount: femaleDeaths,
          malesCount: maleDeaths,
          reasonCategory,
          notes: mortNotes || undefined,
        });
        setBanner({
          type: 'success',
          text: `Saved mortality log (${femaleDeaths} Female, ${maleDeaths} Male).`,
        });
      }
      setFemaleDeathsInput('0');
      setMaleDeathsInput('0');
      setMortNotes('');
      setMortReason('');
      await loadData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save mortality entry',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
          Feed &amp; Mortality
        </h1>
        <p className="mt-1 text-sm text-muted">
          Daily feed consumption (bags / kg strictly isolated) and Female / Male mortality tracking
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

      <div className="flex flex-wrap gap-1 border-b border-border">
        <button
          type="button"
          onClick={() => setActiveTab('feed')}
          className={`min-h-[44px] border-b-2 px-4 py-2 text-sm font-medium transition-all duration-200 ${
            activeTab === 'feed'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted hover:text-foreground'
          }`}
        >
          Feed Consumption (Bags / kg)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('mortality')}
          className={`min-h-[44px] border-b-2 px-4 py-2 text-sm font-medium transition-all duration-200 ${
            activeTab === 'mortality'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted hover:text-foreground'
          }`}
        >
          Mortality (Female &amp; Male)
        </button>
      </div>

      {activeTab === 'feed' ? (
        <>
          <section className="rounded-lg border border-border bg-surface p-5">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="font-display text-base font-bold text-foreground">
                {editingFeed ? `Edit Feed Log (${editingFeed.feedDate})` : 'Daily Feed Entry'}
              </h2>
              {editingFeed && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingFeed(null);
                    setFeedQty('0');
                    setFeedNotes('');
                    setFeedReason('');
                  }}
                  className="text-xs font-medium text-muted hover:text-foreground"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <form onSubmit={handleFeedSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="feed-date" className="block text-xs font-medium text-foreground">
                    Feed Date
                  </label>
                  <input
                    id="feed-date"
                    type="date"
                    required
                    disabled={Boolean(editingFeed)}
                    value={editingFeed ? editingFeed.feedDate : entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="mt-1 min-h-[48px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm text-foreground"
                  />
                </div>
                <div>
                  <label htmlFor="feed-batch" className="block text-xs font-medium text-foreground">
                    House / Active Batch (Any House)
                  </label>
                  <select
                    id="feed-batch"
                    required
                    disabled={Boolean(editingFeed) || batches.length === 0}
                    value={editingFeed ? String(editingFeed.batchId) : selectedBatchId}
                    onChange={(e) => setSelectedBatchId(e.target.value)}
                    className="mt-1 min-h-[48px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm font-medium text-foreground"
                  >
                    {batches.length === 0 ? (
                      <option value="">No active batches configured</option>
                    ) : (
                      batches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.houseName} — {b.batchCode}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="feed-type" className="block text-xs font-medium text-foreground">
                    Feed Type
                  </label>
                  <select
                    id="feed-type"
                    value={feedType}
                    onChange={(e) => setFeedType(e.target.value)}
                    className="mt-1 min-h-[48px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                  >
                    <option>Breeder Female Feed</option>
                    <option>Breeder Male Feed</option>
                    <option>Pre-Lay</option>
                    <option>Supplement</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="feed-qty" className="block text-xs font-medium text-foreground">
                    Quantity
                  </label>
                  <input
                    id="feed-qty"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0.01"
                    required
                    value={feedQty}
                    onChange={(e) => setFeedQty(e.target.value)}
                    className="mt-1 min-h-[48px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-base font-semibold text-foreground"
                  />
                </div>
                <div>
                  <span className="block text-xs font-medium text-foreground">
                    Unit (Strictly Isolated)
                  </span>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFeedUnit('bags')}
                      className={`min-h-[48px] rounded-md border text-sm font-medium ${
                        feedUnit === 'bags'
                          ? 'border-primary bg-primary text-white'
                          : 'border-border bg-background text-foreground'
                      }`}
                    >
                      Bags
                    </button>
                    <button
                      type="button"
                      onClick={() => setFeedUnit('kg')}
                      className={`min-h-[48px] rounded-md border text-sm font-medium ${
                        feedUnit === 'kg'
                          ? 'border-primary bg-primary text-white'
                          : 'border-border bg-background text-foreground'
                      }`}
                    >
                      Kilograms (kg)
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-foreground">Notes</label>
                  <input
                    type="text"
                    value={feedNotes}
                    onChange={(e) => setFeedNotes(e.target.value)}
                    placeholder="Optional"
                    className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                  />
                </div>
                {editingFeed && (
                  <div>
                    <label className="block text-xs font-medium text-foreground">
                      Correction Reason (Required)
                    </label>
                    <input
                      type="text"
                      required
                      value={feedReason}
                      onChange={(e) => setFeedReason(e.target.value)}
                      placeholder="Why is this feed entry being corrected?"
                      className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || (!editingFeed && batches.length === 0)}
                className="min-h-[48px] w-full rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60 sm:w-auto"
              >
                {submitting ? 'Saving...' : editingFeed ? 'Update Feed Log' : 'Save Feed Log'}
              </button>
            </form>
          </section>

          <div className="grid grid-cols-2 gap-4 rounded-lg border border-border bg-surface p-4">
            <div>
              <p className="text-xs text-muted">Total Bags (Isolated)</p>
              <p className="mt-0.5 font-mono text-lg font-semibold text-foreground">
                {feedTotals.bags} bags
              </p>
            </div>
            <div>
              <p className="text-xs text-muted">Total Kilograms (Isolated)</p>
              <p className="mt-0.5 font-mono text-lg font-semibold text-foreground">
                {feedTotals.kg} kg
              </p>
            </div>
          </div>

          <section className="overflow-hidden rounded-lg border border-border bg-surface">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-border bg-background text-xs font-semibold uppercase tracking-wide text-muted">
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">House / Batch</th>
                    <th className="px-4 py-3">Feed Type</th>
                    <th className="px-4 py-3">Quantity</th>
                    <th className="px-4 py-3">Unit</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-xs text-muted">
                        Loading feed records...
                      </td>
                    </tr>
                  ) : feedRecords.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-xs text-muted">
                        No feed entries logged yet.
                      </td>
                    </tr>
                  ) : (
                    feedRecords.map((rec) => (
                      <tr key={rec.id} className="hover:bg-background/60">
                        <td className="px-4 py-3 font-mono text-xs">{rec.feedDate}</td>
                        <td className="px-4 py-3 text-xs">
                          <span className="font-semibold">{rec.houseName}</span> ·{' '}
                          <span className="font-mono text-muted">{rec.batchCode}</span>
                        </td>
                        <td className="px-4 py-3 text-xs">{rec.feedType}</td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold">{rec.quantity}</td>
                        <td className="px-4 py-3 font-mono text-xs">{rec.unit}</td>
                        <td className="px-4 py-3 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFeed(rec);
                              setFeedType(rec.feedType);
                              setFeedQty(rec.quantity);
                              setFeedUnit(rec.unit);
                              setFeedNotes(rec.notes || '');
                              setFeedReason('');
                            }}
                            className="rounded border border-border bg-background px-2.5 py-1 font-medium text-foreground"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <>
          <section className="rounded-lg border border-border bg-surface p-5">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="font-display text-base font-bold text-foreground">
                {editingMort
                  ? `Edit Mortality Log (${editingMort.mortalityDate})`
                  : 'Daily Mortality Entry'}
              </h2>
              {editingMort && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingMort(null);
                    setFemaleDeathsInput('0');
                    setMaleDeathsInput('0');
                    setMortNotes('');
                    setMortReason('');
                  }}
                  className="text-xs font-medium text-muted hover:text-foreground"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <form onSubmit={handleMortalitySubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="mort-date" className="block text-xs font-medium text-foreground">
                    Mortality Date
                  </label>
                  <input
                    id="mort-date"
                    type="date"
                    required
                    disabled={Boolean(editingMort)}
                    value={editingMort ? editingMort.mortalityDate : entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="mt-1 min-h-[48px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm text-foreground"
                  />
                </div>
                <div>
                  <label htmlFor="mort-batch" className="block text-xs font-medium text-foreground">
                    House / Active Batch (Any House)
                  </label>
                  <select
                    id="mort-batch"
                    required
                    disabled={Boolean(editingMort) || batches.length === 0}
                    value={editingMort ? String(editingMort.batchId) : selectedBatchId}
                    onChange={(e) => setSelectedBatchId(e.target.value)}
                    className="mt-1 min-h-[48px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm font-medium text-foreground"
                  >
                    {batches.length === 0 ? (
                      <option value="">No active batches configured</option>
                    ) : (
                      batches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.houseName} — {b.batchCode}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="mort-female" className="block text-xs font-medium text-foreground">
                    Female Mortality (Initial: {formatNumber(liveFemales)})
                  </label>
                  <input
                    id="mort-female"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    required
                    value={femaleDeathsInput}
                    onChange={(e) => setFemaleDeathsInput(e.target.value)}
                    className="mt-1 min-h-[48px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-base font-semibold text-foreground"
                  />
                </div>

                <div>
                  <label htmlFor="mort-male" className="block text-xs font-medium text-foreground">
                    Male Mortality (Initial: {formatNumber(liveMales)})
                  </label>
                  <input
                    id="mort-male"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    required
                    value={maleDeathsInput}
                    onChange={(e) => setMaleDeathsInput(e.target.value)}
                    className="mt-1 min-h-[48px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-base font-semibold text-foreground"
                  />
                </div>

                <div>
                  <label htmlFor="mort-reason" className="block text-xs font-medium text-foreground">
                    Reason Category
                  </label>
                  <select
                    id="mort-reason"
                    value={reasonCategory}
                    onChange={(e) => setReasonCategory(e.target.value)}
                    className="mt-1 min-h-[48px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                  >
                    <option>Natural/Unknown</option>
                    <option>Heat Stress</option>
                    <option>Disease/Respiratory</option>
                    <option>Prolapse/Laying</option>
                    <option>Culling</option>
                    <option>Injury</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-foreground">Notes</label>
                  <input
                    type="text"
                    value={mortNotes}
                    onChange={(e) => setMortNotes(e.target.value)}
                    placeholder="Optional"
                    className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                  />
                </div>
                {editingMort && (
                  <div>
                    <label className="block text-xs font-medium text-foreground">
                      Correction Reason (Required)
                    </label>
                    <input
                      type="text"
                      required
                      value={mortReason}
                      onChange={(e) => setMortReason(e.target.value)}
                      placeholder="Why is this mortality entry being corrected?"
                      className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3 rounded-lg border border-border bg-background p-4">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
                    Female %
                  </p>
                  <p className="mt-1 font-mono text-base font-semibold text-foreground">
                    {formatPercent(femaleDeaths, liveFemales)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
                    Male %
                  </p>
                  <p className="mt-1 font-mono text-base font-semibold text-foreground">
                    {formatPercent(maleDeaths, liveMales)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
                    Total Daily %
                  </p>
                  <p className="mt-1 font-mono text-base font-semibold text-status-alert">
                    {formatPercent(totalDeaths, liveFemales + liveMales)}
                  </p>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || (!editingMort && batches.length === 0)}
                className="min-h-[48px] w-full rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60 sm:w-auto"
              >
                {submitting ? 'Saving...' : editingMort ? 'Update Mortality Log' : 'Save Mortality Log'}
              </button>
            </form>
          </section>

          <section className="overflow-hidden rounded-lg border border-border bg-surface">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-border bg-background text-xs font-semibold uppercase tracking-wide text-muted">
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">House / Batch</th>
                    <th className="px-4 py-3">Female Deaths</th>
                    <th className="px-4 py-3">Male Deaths</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-xs text-muted">
                        Loading mortality records...
                      </td>
                    </tr>
                  ) : mortalityRecords.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-xs text-muted">
                        No mortality records logged yet.
                      </td>
                    </tr>
                  ) : (
                    mortalityRecords.map((rec) => (
                      <tr key={rec.id} className="hover:bg-background/60">
                        <td className="px-4 py-3 font-mono text-xs">{rec.mortalityDate}</td>
                        <td className="px-4 py-3 text-xs">
                          <span className="font-semibold">{rec.houseName}</span> ·{' '}
                          <span className="font-mono text-muted">{rec.batchCode}</span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold">
                          {rec.femalesCount}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold">
                          {rec.malesCount}
                        </td>
                        <td className="px-4 py-3 text-xs">{rec.reasonCategory}</td>
                        <td className="px-4 py-3 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMort(rec);
                              setFemaleDeathsInput(String(rec.femalesCount));
                              setMaleDeathsInput(String(rec.malesCount));
                              setReasonCategory(rec.reasonCategory);
                              setMortNotes(rec.notes || '');
                              setMortReason('');
                            }}
                            className="rounded border border-border bg-background px-2.5 py-1 font-medium text-foreground"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
