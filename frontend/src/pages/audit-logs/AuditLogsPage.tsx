import { RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { OwnerOnlyNotice } from '../../components/common/OwnerOnlyNotice';
import { ListSkeleton, RefreshingBar } from '../../components/common/Skeletons';
import { useAuth } from '../../contexts/AuthContext';
import { fetchAuditLogs } from '../../services/apiClient';
import type { AuditLogEntry } from '../../types';

const ENTITY_LABELS: Record<string, string> = {
  house: 'House',
  flock_batch: 'Flock Batch',
  employee: 'Employee',
  user: 'App User',
  attendance: 'Attendance',
  egg_production: 'Egg Production',
  feed_consumption: 'Feed Consumption',
  mortality: 'Mortality',
};

const FIELD_LABELS: Record<string, string> = {
  houseCode: 'Code',
  houseName: 'Name',
  primarySupervisorName: 'Supervisor',
  isActive: 'Active',
  batchCode: 'Batch',
  placementDate: 'Housing Date',
  startingAgeWeeks: 'Start Age (Wks)',
  initialFemales: 'Initial Females',
  initialMales: 'Initial Males',
  status: 'Status',
  closedDate: 'Closed Date',
  fullName: 'Name',
  designation: 'Role/Designation',
  monthlySalary: 'Salary (₹)',
  hatchingEggs: 'Hatching',
  commercialEggs: 'Commercial',
  rejectEggs: 'Reject',
  femalesCount: 'Female Deaths',
  malesCount: 'Male Deaths',
  reasonCategory: 'Reason',
  feedType: 'Feed Type',
  quantity: 'Quantity',
  date: 'Date',
  notes: 'Notes',
  passcodeReset: 'Passcode Reset',
};

function formatHumanValues(values: Record<string, unknown> | null): string {
  if (!values) return '—';
  const parts = Object.entries(values)
    .filter(([, val]) => val !== null && val !== undefined && val !== '')
    .map(([key, val]) => {
      const label = FIELD_LABELS[key] ?? key;
      if (key === 'isActive') {
        return `Status: ${val ? 'Active' : 'Inactive'}`;
      }
      if (typeof val === 'boolean') {
        return `${label}: ${val ? 'Yes' : 'No'}`;
      }
      return `${label}: ${String(val)}`;
    });
  return parts.length > 0 ? parts.join(' · ') : '—';
}

export function AuditLogsPage() {
  const { isOwner } = useAuth();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [entityFilter, setEntityFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');

  const loadLogs = useCallback(async () => {
    if (!isOwner) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAuditLogs({
        entityType: entityFilter || undefined,
        action: actionFilter || undefined,
      });
      setLogs(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  }, [isOwner, entityFilter, actionFilter]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  if (!isOwner) {
    return <OwnerOnlyNotice moduleName="Activity & Audit Logs" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Activity &amp; Audit Logs (Owner-Only)
          </h1>
          <p className="mt-1 text-sm text-muted">
            Append-only PostgreSQL audit trail recorded inside every mutation transaction
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadLogs()}
          disabled={loading}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-border bg-surface px-4 py-2 text-xs font-medium text-foreground transition-colors hover:border-primary/40 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-3 rounded-lg border border-border bg-surface p-4">
        <select
          aria-label="Filter by module"
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          className="min-h-[44px] rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground sm:min-h-[38px]"
        >
          <option value="">All Modules</option>
          <option value="house">Houses</option>
          <option value="flock_batch">Flock Batches</option>
          <option value="attendance">Attendance</option>
          <option value="egg_production">Egg Production</option>
          <option value="feed_consumption">Feed Consumption</option>
          <option value="mortality">Mortality</option>
          <option value="employee">Employees</option>
          <option value="user">App Users</option>
        </select>

        <select
          aria-label="Filter by action"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="min-h-[44px] rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground sm:min-h-[38px]"
        >
          <option value="">All Actions</option>
          <option value="CREATE">Created</option>
          <option value="UPDATE">Updated</option>
          <option value="VOID">Voided</option>
          <option value="DEACTIVATE">Deactivated</option>
        </select>
      </div>

      <RefreshingBar active={loading && logs.length > 0} />

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-status-alert/40 bg-surface px-4 py-3 text-xs font-medium text-status-alert"
        >
          {error}
        </div>
      )}

      {loading && logs.length === 0 ? (
        <ListSkeleton count={5} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-border bg-background text-xs font-semibold uppercase tracking-wide text-muted">
                  <th className="whitespace-nowrap px-4 py-3">Timestamp</th>
                  <th className="whitespace-nowrap px-4 py-3">Actor</th>
                  <th className="whitespace-nowrap px-4 py-3">Action</th>
                  <th className="whitespace-nowrap px-4 py-3">Module</th>
                  <th className="whitespace-nowrap px-4 py-3">Summary</th>
                  <th className="whitespace-nowrap px-4 py-3">Values &amp; Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-xs text-muted">
                      No audit log entries found.
                    </td>
                  </tr>
                ) : (
                  logs.map((entry) => (
                    <tr key={entry.id} className="align-top hover:bg-background/60">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted">
                        {new Date(entry.createdAt).toLocaleString()}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <p className="font-medium text-foreground">{entry.actorName}</p>
                        <p className="font-mono text-[11px] text-muted">{entry.actorUsername}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-primary">
                        {entry.action}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-foreground">
                        {ENTITY_LABELS[entry.entityType] ?? entry.entityType}
                      </td>
                      <td className="px-4 py-3 text-xs text-foreground">
                        <p className="font-medium">{entry.summaryText}</p>
                        {entry.reason && (
                          <p className="mt-1 text-[11px] text-muted">Reason: {entry.reason}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted">
                        {entry.previousValues && (
                          <p className="text-[11px]">
                            <span className="font-semibold text-foreground">Before:</span>{' '}
                            {formatHumanValues(entry.previousValues)}
                          </p>
                        )}
                        {entry.updatedValues && (
                          <p className="mt-0.5 text-[11px]">
                            <span className="font-semibold text-foreground">After:</span>{' '}
                            {formatHumanValues(entry.updatedValues)}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
