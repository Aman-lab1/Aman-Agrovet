import { useCallback, useEffect, useState } from 'react';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import {
  createAttendance,
  fetchAttendanceRoster,
  fetchHouses,
  updateAttendance,
} from '../../services/apiClient';
import type { AttendanceRosterItem, AttendanceStatus, House } from '../../types';
import { getTodayIsoDate } from '../../utils/flockMath';

const STATUS_OPTIONS: { value: AttendanceStatus; label: string }[] = [
  { value: 'present', label: 'Present' },
  { value: 'half_day', label: 'Half-Day' },
  { value: 'absent', label: 'Absent' },
  { value: 'leave', label: 'Leave' },
];

export function AttendancePage() {
  const [houses, setHouses] = useState<House[]>([]);
  const [attendanceDate, setAttendanceDate] = useState<string>(getTodayIsoDate);
  const [selectedHouseId, setSelectedHouseId] = useState<string>('all');
  const [roster, setRoster] = useState<AttendanceRosterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [pendingEdit, setPendingEdit] = useState<{
    item: AttendanceRosterItem;
    newStatus: AttendanceStatus;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const houseIdNum = selectedHouseId === 'all' ? undefined : Number(selectedHouseId);
      const [rosterRes, housesRes] = await Promise.all([
        fetchAttendanceRoster({ date: attendanceDate, houseId: houseIdNum }),
        fetchHouses(),
      ]);
      setRoster(rosterRes.roster);
      setHouses(housesRes.filter((h) => h.isActive));
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load attendance roster',
      });
    } finally {
      setLoading(false);
    }
  }, [attendanceDate, selectedHouseId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleMarkStatus(item: AttendanceRosterItem, newStatus: AttendanceStatus) {
    setBanner(null);
    const existing = item.attendance;

    if (existing) {
      if (existing.status === newStatus) return;
      setPendingEdit({ item, newStatus });
      return;
    }

    setSavingId(item.id);
    try {
      await createAttendance({
        employeeId: item.id,
        houseId: item.assignedHouseId,
        recordDate: attendanceDate,
        status: newStatus,
      });
      setBanner({
        type: 'success',
        text: `Marked ${item.fullName} as ${STATUS_OPTIONS.find((o) => o.value === newStatus)?.label}.`,
      });
      await loadData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to mark attendance',
      });
    } finally {
      setSavingId(null);
    }
  }

  async function handleConfirmEdit(reason: string) {
    if (!pendingEdit || !pendingEdit.item.attendance) return;
    const { item, newStatus } = pendingEdit;
    const existing = item.attendance!;

    setSavingId(item.id);
    try {
      await updateAttendance(existing.id, {
        status: newStatus,
        houseId: item.assignedHouseId,
        version: existing.version,
        reason,
      });
      setBanner({
        type: 'success',
        text: `Updated ${item.fullName} to ${STATUS_OPTIONS.find((o) => o.value === newStatus)?.label}.`,
      });
      setPendingEdit(null);
      await loadData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update attendance',
      });
    } finally {
      setSavingId(null);
    }
  }

  const counts = roster.reduce(
    (acc, item) => {
      if (item.attendance) {
        acc[item.attendance.status] += 1;
      }
      return acc;
    },
    { present: 0, half_day: 0, absent: 0, leave: 0 },
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
          Daily Attendance
        </h1>
        <p className="mt-1 text-sm text-muted">
          Mark daily attendance (Present, Half-Day, Absent, Leave) — one record per employee per date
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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="att-date" className="block text-xs font-medium text-foreground">
              Attendance Date
            </label>
            <input
              id="att-date"
              type="date"
              value={attendanceDate}
              onChange={(e) => setAttendanceDate(e.target.value)}
              className="mt-1 min-h-[48px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm text-foreground"
            />
          </div>

          <div>
            <label htmlFor="att-house" className="block text-xs font-medium text-foreground">
              House Filter (Any House)
            </label>
            <select
              id="att-house"
              value={selectedHouseId}
              onChange={(e) => setSelectedHouseId(e.target.value)}
              className="mt-1 min-h-[48px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm font-medium text-foreground"
            >
              <option value="all">All Houses</option>
              {houses.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.houseName} ({h.primarySupervisorName || h.houseCode})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-4 gap-3 rounded-lg border border-border bg-background p-3.5 text-center sm:text-left">
          <div>
            <p className="text-[11px] font-medium text-status-nominal">Present</p>
            <p className="font-mono text-base font-semibold text-foreground">{counts.present}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-status-warning">Half-Day</p>
            <p className="font-mono text-base font-semibold text-foreground">{counts.half_day}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-status-alert">Absent</p>
            <p className="font-mono text-base font-semibold text-foreground">{counts.absent}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-muted">Leave</p>
            <p className="font-mono text-base font-semibold text-foreground">{counts.leave}</p>
          </div>
        </div>

        <div className="mt-4 divide-y divide-border rounded-lg border border-border">
          {loading ? (
            <div className="p-6 text-center text-xs text-muted">Loading active employees...</div>
          ) : roster.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted">
              No active employees found. Add employees in the Employees module first.
            </div>
          ) : (
            roster.map((item) => {
              const currentStatus = item.attendance?.status ?? null;
              const isBusy = savingId === item.id;

              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {item.fullName}{' '}
                      <span className="font-mono text-xs font-normal text-muted">
                        ({item.employeeCode})
                      </span>
                    </p>
                    <p className="text-xs text-muted">
                      {item.designation}
                      {item.assignedHouseName ? ` · ${item.assignedHouseName}` : ''}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                    {STATUS_OPTIONS.map((opt) => {
                      const active = currentStatus === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleMarkStatus(item, opt.value)}
                          className={`min-h-[44px] rounded-md border px-3 py-1.5 text-xs font-medium transition-all duration-200 disabled:opacity-50 ${
                            active
                              ? 'border-primary bg-primary text-white shadow-sm'
                              : 'border-border bg-background text-foreground hover:border-primary/40'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      <ConfirmModal
        open={Boolean(pendingEdit)}
        title="Update Attendance Record"
        description={
          pendingEdit
            ? `Change ${pendingEdit.item.fullName}'s attendance (${attendanceDate}) to ${STATUS_OPTIONS.find((o) => o.value === pendingEdit.newStatus)?.label}?`
            : ''
        }
        confirmLabel="Save Correction"
        showReasonInput
        reasonRequired
        reasonLabel="Correction Reason"
        reasonPlaceholder="e.g., Marked absent by mistake"
        busy={savingId !== null}
        onConfirm={handleConfirmEdit}
        onCancel={() => setPendingEdit(null)}
      />
    </div>
  );
}
