import { Loader2, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useToast } from '../../contexts/ToastContext';
import {
  ApiError,
  updateEggProduction,
  updateEggSale,
  updateFeedConsumption,
  updateMortality,
} from '../../services/apiClient';
import type {
  BirdSex,
  EggProductionRecord,
  EggSaleRecord,
  FeedConsumptionRecord,
  MortalityRecord,
} from '../../types';

export type EditableReportRecord =
  | { kind: 'egg'; record: EggProductionRecord }
  | { kind: 'sale'; record: EggSaleRecord }
  | { kind: 'feed'; record: FeedConsumptionRecord }
  | { kind: 'mortality'; record: MortalityRecord };

interface RecordEditModalProps {
  target: EditableReportRecord | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function RecordEditModal({ target, onClose, onSaved }: RecordEditModalProps) {
  const { toast } = useToast();
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Egg fields
  const [he, setHe] = useState('0');
  const [com, setCom] = useState('0');
  const [jumbo, setJumbo] = useState('0');
  const [crack, setCrack] = useState('0');
  const [kacha, setKacha] = useState('0');

  // Sale fields
  const [saleQty, setSaleQty] = useState('0');
  const [saleVehicle, setSaleVehicle] = useState('');
  const [saleBuyer, setSaleBuyer] = useState('');

  // Feed fields
  const [feedSex, setFeedSex] = useState<BirdSex>('female');
  const [feedKg, setFeedKg] = useState('0');

  // Mortality fields
  const [fMort, setFMort] = useState('0');
  const [fCull, setFCull] = useState('0');
  const [mMort, setMMort] = useState('0');
  const [mCull, setMCull] = useState('0');

  useEffect(() => {
    if (!target) return;
    setReason('');
    setError(null);
    setSaving(false);

    if (target.kind === 'egg') {
      const r = target.record;
      setHe(String(r.hatchingEggs));
      setCom(String(r.commercialEggs));
      setJumbo(String(r.jumboEggs));
      setCrack(String(r.crackEggs));
      setKacha(String(r.kachaEggs));
      setNotes(r.notes ?? '');
    } else if (target.kind === 'sale') {
      const s = target.record;
      setSaleQty(String(s.quantity));
      setSaleVehicle(s.vehicleNumber ?? '');
      setSaleBuyer(s.buyerParty ?? '');
      setNotes(s.notes ?? '');
    } else if (target.kind === 'feed') {
      const c = target.record;
      setFeedSex(c.birdSex);
      setFeedKg(String(Number(c.quantityKg)));
      setNotes(c.notes ?? '');
    } else {
      const m = target.record;
      setFMort(String(m.femaleMortality));
      setFCull(String(m.femaleCulls));
      setMMort(String(m.maleMortality));
      setMCull(String(m.maleCulls));
      setNotes(m.notes ?? '');
    }
  }, [target]);

  if (!target) return null;

  const titleMap: Record<EditableReportRecord['kind'], string> = {
    egg: `Edit Egg Log (${target.kind === 'egg' ? target.record.collectionDate : ''})`,
    sale: `Edit HE Dispatch (${target.kind === 'sale' ? target.record.saleDate : ''})`,
    feed: `Edit Feed Log (${target.kind === 'feed' ? target.record.feedDate : ''})`,
    mortality: `Edit Mortality & Culls (${target.kind === 'mortality' ? target.record.mortalityDate : ''})`,
  };

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!target) return;
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      setError('Please enter a correction reason for the audit log.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (target.kind === 'egg') {
        await updateEggProduction(target.record.id, {
          hatchingEggs: Number(he),
          commercialEggs: Number(com),
          jumboEggs: Number(jumbo),
          crackEggs: Number(crack),
          kachaEggs: Number(kacha),
          notes: notes.trim() || undefined,
          version: target.record.version,
          reason: trimmedReason,
        });
        onSaved(`Updated egg log (${target.record.collectionDate}).`);
      } else if (target.kind === 'sale') {
        await updateEggSale(target.record.id, {
          quantity: Number(saleQty),
          vehicleNumber: saleVehicle.trim(),
          buyerParty: saleBuyer.trim(),
          notes: notes.trim(),
          version: target.record.version,
          reason: trimmedReason,
        });
        onSaved(`Updated HE dispatch (${target.record.saleDate}).`);
      } else if (target.kind === 'feed') {
        await updateFeedConsumption(target.record.id, {
          birdSex: feedSex,
          feedType: feedSex === 'female' ? 'Female Breeder Feed' : 'Male Breeder Feed',
          quantityKg: Number(feedKg),
          notes: notes.trim() || undefined,
          version: target.record.version,
          reason: trimmedReason,
        });
        onSaved(`Updated feed log (${target.record.feedDate}).`);
      } else {
        await updateMortality(target.record.id, {
          femaleMortality: Number(fMort),
          femaleCulls: Number(fCull),
          maleMortality: Number(mMort),
          maleCulls: Number(mCull),
          reasonCategory: target.record.reasonCategory,
          notes: notes.trim() || undefined,
          version: target.record.version,
          reason: trimmedReason,
        });
        onSaved(`Updated mortality & culls (${target.record.mortalityDate}).`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update record.';
      setError(msg);
      if (err instanceof ApiError && err.statusCode === 409) {
        toast.warning(msg);
      } else {
        toast.error(msg);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 px-4 py-6"
      onClick={() => !saving && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="record-edit-title"
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-border bg-surface p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
          <h2 id="record-edit-title" className="font-display text-base font-bold text-foreground">
            {titleMap[target.kind]}
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close"
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-muted hover:bg-background hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {target.kind === 'egg' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-primary">
                  Hatching Eggs (HE)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={he}
                  onChange={(e) => setHe(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-md border border-primary/40 bg-background px-3 font-mono text-sm font-bold text-foreground"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground">Commercial</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={com}
                  onChange={(e) => setCom(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-md border border-border bg-background px-3 font-mono text-sm text-foreground"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground">Jumbo</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={jumbo}
                  onChange={(e) => setJumbo(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-md border border-border bg-background px-3 font-mono text-sm text-foreground"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground">Crack</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={crack}
                  onChange={(e) => setCrack(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-md border border-border bg-background px-3 font-mono text-sm text-foreground"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground">Kacha</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={kacha}
                  onChange={(e) => setKacha(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-md border border-border bg-background px-3 font-mono text-sm text-foreground"
                />
              </div>
            </div>
          )}

          {target.kind === 'sale' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-primary">Quantity (HE)</label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={saleQty}
                  onChange={(e) => setSaleQty(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-md border border-primary/40 bg-background px-3 font-mono text-sm font-bold text-foreground"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-foreground">Vehicle</label>
                  <input
                    type="text"
                    value={saleVehicle}
                    onChange={(e) => setSaleVehicle(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-md border border-border bg-background px-3 text-sm text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-foreground">Buyer / Party</label>
                  <input
                    type="text"
                    value={saleBuyer}
                    onChange={(e) => setSaleBuyer(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-md border border-border bg-background px-3 text-sm text-foreground"
                  />
                </div>
              </div>
            </div>
          )}

          {target.kind === 'feed' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-foreground">Bird Sex</label>
                <select
                  value={feedSex}
                  onChange={(e) => setFeedSex(e.target.value as BirdSex)}
                  className="mt-1 min-h-[42px] w-full rounded-md border border-border bg-background px-3 text-sm text-foreground"
                >
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground">
                  Feed Given (kg)
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={feedKg}
                  onChange={(e) => setFeedKg(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-md border border-border bg-background px-3 font-mono text-sm font-bold text-foreground"
                />
              </div>
            </div>
          )}

          {target.kind === 'mortality' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-foreground">
                  Female Mortality
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={fMort}
                  onChange={(e) => setFMort(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-md border border-border bg-background px-3 font-mono text-sm text-foreground"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground">Female Culls</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={fCull}
                  onChange={(e) => setFCull(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-md border border-border bg-background px-3 font-mono text-sm text-foreground"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground">Male Mortality</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={mMort}
                  onChange={(e) => setMMort(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-md border border-border bg-background px-3 font-mono text-sm text-foreground"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-foreground">Male Culls</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={mCull}
                  onChange={(e) => setMCull(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-md border border-border bg-background px-3 font-mono text-sm text-foreground"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-foreground">Notes (Optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-md border border-border bg-background px-3 text-sm text-foreground"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground">
              Correction Reason <span className="text-status-alert">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g., Typo in morning tally"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1 min-h-[42px] w-full rounded-md border border-border bg-background px-3 text-sm text-foreground"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-semibold text-status-alert">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-[42px] rounded-md border border-border bg-background px-4 text-xs font-semibold text-foreground hover:bg-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md bg-primary px-4 text-xs font-bold text-white hover:bg-primary-hover disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
