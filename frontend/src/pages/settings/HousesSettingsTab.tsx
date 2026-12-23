import { Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { createHouse, updateHouse } from '../../services/apiClient';
import type { House } from '../../types';

interface HousesSettingsTabProps {
  houses: House[];
  onNotify: (banner: { type: 'success' | 'error'; text: string } | null) => void;
  onReload: () => Promise<void>;
  onRequestDeactivate: (house: House) => void;
  onRequestReactivate: (house: House) => void;
}

export function HousesSettingsTab({
  houses,
  onNotify,
  onReload,
  onRequestDeactivate,
  onRequestReactivate,
}: HousesSettingsTabProps) {
  const [editingHouse, setEditingHouse] = useState<House | null>(null);
  const [houseCode, setHouseCode] = useState('');
  const [houseName, setHouseName] = useState('');
  const [primarySupervisorName, setPrimarySupervisorName] = useState('');
  const [houseNotes, setHouseNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const resetForm = () => {
    setEditingHouse(null);
    setHouseCode('');
    setHouseName('');
    setPrimarySupervisorName('');
    setHouseNotes('');
  };

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onNotify(null);
    setSubmitting(true);
    try {
      if (editingHouse) {
        await updateHouse(editingHouse.id, {
          houseCode,
          houseName,
          primarySupervisorName: primarySupervisorName || undefined,
          notes: houseNotes || undefined,
          version: editingHouse.version,
        });
        onNotify({ type: 'success', text: `Updated house ${houseName}.` });
      } else {
        await createHouse({
          houseCode,
          houseName,
          primarySupervisorName: primarySupervisorName || undefined,
          notes: houseNotes || undefined,
        });
        onNotify({ type: 'success', text: `Created house ${houseName} (${houseCode}).` });
      }
      resetForm();
      await onReload();
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save house',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <section className="rounded-lg border border-border bg-surface p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-foreground">
            {editingHouse ? `Edit House: ${editingHouse.houseName}` : 'Add House'}
          </h2>
          {editingHouse && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-muted hover:text-foreground"
            >
              Cancel
            </button>
          )}
        </div>
        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-foreground">House Name</label>
              <input
                type="text"
                required
                value={houseName}
                onChange={(e) => setHouseName(e.target.value)}
                placeholder="e.g., House 1"
                className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-foreground">House Code</label>
              <input
                type="text"
                required
                value={houseCode}
                onChange={(e) => setHouseCode(e.target.value)}
                placeholder="e.g., H-01"
                className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm text-foreground"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-foreground">
              Primary Assigned Supervisor
            </label>
            <input
              type="text"
              value={primarySupervisorName}
              onChange={(e) => setPrimarySupervisorName(e.target.value)}
              placeholder="e.g., Supervisor 1"
              className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-foreground">Notes</label>
            <input
              type="text"
              value={houseNotes}
              onChange={(e) => setHouseNotes(e.target.value)}
              placeholder="Optional"
              className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-primary px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>{submitting ? 'Saving...' : editingHouse ? 'Update House' : 'Add House'}</span>
          </button>
        </form>
      </section>

      <section className="rounded-lg border border-border bg-surface p-5">
        <h2 className="font-display text-base font-bold text-foreground">Configured Houses</h2>
        <div className="mt-3 divide-y divide-border rounded-md border border-border">
          {houses.length === 0 ? (
            <div className="p-4 text-xs text-muted">No houses created yet.</div>
          ) : (
            houses.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-semibold text-foreground">
                    {item.houseName}{' '}
                    {!item.isActive && <span className="text-xs text-status-alert">(Inactive)</span>}
                  </p>
                  <p className="font-mono text-xs text-muted">
                    {item.houseCode} · Primary: {item.primarySupervisorName || 'Unassigned'}
                  </p>
                </div>
                <div className="flex gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingHouse(item);
                      setHouseCode(item.houseCode);
                      setHouseName(item.houseName);
                      setPrimarySupervisorName(item.primarySupervisorName || '');
                      setHouseNotes(item.notes || '');
                    }}
                    className="rounded border border-border bg-background px-2.5 py-1 font-medium text-foreground"
                  >
                    Edit
                  </button>
                  {item.isActive ? (
                    <button
                      type="button"
                      onClick={() => onRequestDeactivate(item)}
                      className="rounded border border-status-alert/30 bg-background px-2.5 py-1 font-medium text-status-alert"
                    >
                      Deactivate
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRequestReactivate(item)}
                      className="rounded border border-status-nominal/40 bg-background px-2.5 py-1 font-medium text-status-nominal"
                    >
                      Reactivate
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
