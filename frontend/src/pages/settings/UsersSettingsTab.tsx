import { Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { createUser, updateUser } from '../../services/apiClient';
import type { AppUser, House, UserRole } from '../../types';

interface UsersSettingsTabProps {
  houses: House[];
  users: AppUser[];
  currentUserId?: number;
  onNotify: (banner: { type: 'success' | 'error'; text: string } | null) => void;
  onReload: () => Promise<void>;
  onRequestResetPasscode: (user: AppUser) => void;
  onRequestToggleUser: (user: AppUser) => void;
}

export function UsersSettingsTab({
  houses,
  users,
  currentUserId,
  onNotify,
  onReload,
  onRequestResetPasscode,
  onRequestToggleUser,
}: UsersSettingsTabProps) {
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [newUsername, setNewUsername] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('manager');
  const [newDefaultHouseId, setNewDefaultHouseId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const resetForm = () => {
    setEditingUser(null);
    setNewUsername('');
    setNewFullName('');
    setNewPasscode('');
    setNewRole('manager');
    setNewDefaultHouseId('');
  };

  async function handleSaveUser(e: FormEvent) {
    e.preventDefault();
    onNotify(null);
    setSubmitting(true);
    const defaultHouseId = newDefaultHouseId ? Number(newDefaultHouseId) : null;
    try {
      if (editingUser) {
        await updateUser(editingUser.id, {
          fullName: newFullName,
          role: newRole,
          defaultHouseId,
          reason: 'Updated user details / default house',
        });
        onNotify({ type: 'success', text: `Updated user "${editingUser.username}".` });
      } else {
        await createUser({
          username: newUsername,
          fullName: newFullName,
          passcode: newPasscode,
          role: newRole,
          defaultHouseId,
        });
        onNotify({ type: 'success', text: `Created user login "${newUsername}".` });
      }
      resetForm();
      await onReload();
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save user',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <section className="rounded-lg border border-border bg-surface p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-foreground">
            {editingUser ? `Edit User: ${editingUser.username}` : 'Create App User Login'}
          </h2>
          {editingUser && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-muted hover:text-foreground"
            >
              Cancel
            </button>
          )}
        </div>
        <p className="mt-1 text-xs text-muted">
          {editingUser
            ? 'Update name, role, or default house for fast mobile data entry.'
            : 'Create Business Owner or Manager / Supervisor login credentials and assign a default house.'}
        </p>
        <form onSubmit={handleSaveUser} className="mt-4 space-y-3.5">
          {!editingUser && (
            <div>
              <label className="block text-xs font-medium text-foreground">Username</label>
              <input
                type="text"
                required
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="e.g., supervisor1"
                className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm text-foreground"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-foreground">Full Name</label>
            <input
              type="text"
              required
              value={newFullName}
              onChange={(e) => setNewFullName(e.target.value)}
              placeholder="e.g., Supervisor 1"
              className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {!editingUser && (
              <div>
                <label className="block text-xs font-medium text-foreground">Passcode</label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={newPasscode}
                  onChange={(e) => setNewPasscode(e.target.value)}
                  placeholder="Min 4 chars"
                  className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm text-foreground"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-foreground">Role</label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
              >
                <option value="manager">Manager / Supervisor</option>
                <option value="owner">Business Owner</option>
              </select>
            </div>
            <div className={editingUser ? '' : 'sm:col-span-2'}>
              <label className="block text-xs font-medium text-foreground">
                Default House (for + Add)
              </label>
              <select
                value={newDefaultHouseId}
                onChange={(e) => setNewDefaultHouseId(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
              >
                <option value="">None / First Active</option>
                {houses
                  .filter((h) => h.isActive)
                  .map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.houseName} ({h.houseCode})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-primary px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>
              {submitting
                ? 'Saving...'
                : editingUser
                  ? 'Update User Account'
                  : 'Create User Account'}
            </span>
          </button>
        </form>
      </section>

      <section className="rounded-lg border border-border bg-surface p-5">
        <h2 className="font-display text-base font-bold text-foreground">App Users</h2>
        <div className="mt-3 divide-y divide-border rounded-md border border-border">
          {users.map((u) => (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
            >
              <div>
                <p className="font-semibold text-foreground">
                  {u.fullName}{' '}
                  <span className="font-mono text-xs text-muted">({u.username})</span>
                </p>
                <p className="font-mono text-xs text-muted">
                  Role: {u.role} · Default:{' '}
                  <span className="text-foreground">{u.defaultHouseName || 'First Active'}</span> ·{' '}
                  <span className={u.isActive ? 'text-status-nominal' : 'text-status-alert'}>
                    {u.isActive ? 'Active' : 'Inactive'}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setEditingUser(u);
                    setNewUsername(u.username);
                    setNewFullName(u.fullName);
                    setNewRole(u.role);
                    setNewDefaultHouseId(u.defaultHouseId ? String(u.defaultHouseId) : '');
                  }}
                  className="rounded border border-border bg-background px-2.5 py-1 font-medium text-foreground"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => onRequestResetPasscode(u)}
                  className="rounded border border-border bg-background px-2.5 py-1 font-medium text-foreground"
                >
                  Reset Passcode
                </button>
                {u.id !== currentUserId && (
                  <button
                    type="button"
                    onClick={() => onRequestToggleUser(u)}
                    className="rounded border border-border bg-background px-2.5 py-1 font-medium text-foreground"
                  >
                    {u.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
