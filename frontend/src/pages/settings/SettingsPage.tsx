import { useCallback, useEffect, useState } from 'react';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { OwnerOnlyNotice } from '../../components/common/OwnerOnlyNotice';
import { PasscodeResetModal } from '../../components/common/PasscodeResetModal';
import { RefreshingBar, SettingsSkeleton } from '../../components/common/Skeletons';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  ApiError,
  closeBatch,
  deactivateHouse,
  fetchBatches,
  fetchHouses,
  fetchUsers,
  reactivateHouse,
  updateUser,
} from '../../services/apiClient';
import type { AppUser, FlockBatch, House } from '../../types';
import { getTodayIsoDate } from '../../utils/flockMath';
import { BatchesSettingsTab } from './BatchesSettingsTab';
import { HousesSettingsTab } from './HousesSettingsTab';
import { UsersSettingsTab } from './UsersSettingsTab';

type SetupTab = 'houses' | 'new-batch' | 'supervisor-access';

type PendingConfirm =
  | { kind: 'deactivate-house'; house: House }
  | { kind: 'reactivate-house'; house: House }
  | { kind: 'close-batch'; batch: FlockBatch }
  | { kind: 'toggle-user'; targetUser: AppUser };

export function SettingsPage() {
  const { isOwner, user: currentUser } = useAuth();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<SetupTab>('houses');
  const [houses, setHouses] = useState<House[]>([]);
  const [batches, setBatches] = useState<FlockBatch[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleNotify = useCallback(
    (next: { type: 'success' | 'error'; text: string } | null) => {
      setBanner(next);
      if (!next) return;
      if (next.type === 'success') {
        toast.success(next.text);
      } else {
        toast.error(next.text);
      }
    },
    [toast],
  );

  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [resetTarget, setResetTarget] = useState<AppUser | null>(null);
  const [resetBusy, setResetBusy] = useState(false);

  const loadAll = useCallback(async () => {
    if (!isOwner) return;
    setLoading(true);
    try {
      const [housesData, batchesData, usersData] = await Promise.all([
        fetchHouses({ forceRefresh: true }),
        fetchBatches(),
        fetchUsers(),
      ]);
      setHouses(housesData);
      setBatches(batchesData);
      setUsers(usersData);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load setup data',
      });
    } finally {
      setLoading(false);
    }
  }, [isOwner]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (!isOwner) {
    return <OwnerOnlyNotice moduleName="Settings & Setup" />;
  }

  async function handleConfirmAction(reason: string) {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    setBanner(null);

    try {
      if (pendingConfirm.kind === 'deactivate-house') {
        await deactivateHouse(pendingConfirm.house.id, {
          version: pendingConfirm.house.version,
          reason: reason || undefined,
        });
        handleNotify({ type: 'success', text: `Deactivated ${pendingConfirm.house.houseName}.` });
      } else if (pendingConfirm.kind === 'reactivate-house') {
        await reactivateHouse(pendingConfirm.house.id, {
          version: pendingConfirm.house.version,
          reason: reason || undefined,
        });
        handleNotify({ type: 'success', text: `Reactivated ${pendingConfirm.house.houseName}.` });
      } else if (pendingConfirm.kind === 'close-batch') {
        await closeBatch(pendingConfirm.batch.id, {
          version: pendingConfirm.batch.version,
          closedDate: getTodayIsoDate(),
          reason: reason || 'Closed by Business Owner',
        });
        handleNotify({ type: 'success', text: `Closed batch ${pendingConfirm.batch.batchCode}.` });
      } else if (pendingConfirm.kind === 'toggle-user') {
        const u = pendingConfirm.targetUser;
        await updateUser(u.id, {
          isActive: !u.isActive,
          reason: reason || (u.isActive ? 'Deactivated by Owner' : 'Reactivated by Owner'),
        });
        handleNotify({
          type: 'success',
          text: `${u.isActive ? 'Deactivated' : 'Reactivated'} ${u.username}.`,
        });
      }
      setPendingConfirm(null);
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Action failed';
      setBanner({ type: 'error', text: msg });
      if (err instanceof ApiError && err.statusCode === 409) {
        toast.warning(msg);
      } else {
        toast.error(msg);
      }
    } finally {
      setConfirmBusy(false);
    }
  }

  async function handleResetPasscodeConfirm(newPasscodeValue: string) {
    if (!resetTarget) return;
    setResetBusy(true);
    setBanner(null);
    try {
      await updateUser(resetTarget.id, {
        passcode: newPasscodeValue,
        reason: 'Passcode reset by Business Owner',
      });
      handleNotify({ type: 'success', text: `Reset passcode for ${resetTarget.username}.` });
      setResetTarget(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to reset passcode';
      setBanner({ type: 'error', text: msg });
      if (err instanceof ApiError && err.statusCode === 409) {
        toast.warning(msg);
      } else {
        toast.error(msg);
      }
    } finally {
      setResetBusy(false);
    }
  }

  const confirmModalMeta = (() => {
    if (!pendingConfirm) {
      return {
        title: '',
        description: '',
        confirmLabel: 'Confirm',
        variant: 'primary' as const,
      };
    }
    if (pendingConfirm.kind === 'deactivate-house') {
      return {
        title: 'Deactivate House',
        description: `Deactivate ${pendingConfirm.house.houseName} (${pendingConfirm.house.houseCode})? Historical records will remain intact.`,
        confirmLabel: 'Deactivate House',
        variant: 'danger' as const,
      };
    }
    if (pendingConfirm.kind === 'reactivate-house') {
      return {
        title: 'Reactivate House',
        description: `Reactivate ${pendingConfirm.house.houseName} (${pendingConfirm.house.houseCode}) so it appears in active house operations?`,
        confirmLabel: 'Reactivate House',
        variant: 'primary' as const,
      };
    }
    if (pendingConfirm.kind === 'close-batch') {
      return {
        title: 'Close Breeder Batch',
        description: `Close batch ${pendingConfirm.batch.batchCode} (${pendingConfirm.batch.houseName})?`,
        confirmLabel: 'Close Batch',
        variant: 'danger' as const,
      };
    }
    const u = pendingConfirm.targetUser;
    return {
      title: u.isActive ? 'Deactivate App User' : 'Activate App User',
      description: u.isActive
        ? `Deactivate login "${u.username}" (${u.fullName})? They will immediately lose sign-in access.`
        : `Activate login "${u.username}" (${u.fullName})?`,
      confirmLabel: u.isActive ? 'Deactivate User' : 'Activate User',
      variant: u.isActive ? ('danger' as const) : ('primary' as const),
    };
  })();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
          Settings &amp; Setup (Owner-Only)
        </h1>
        <p className="mt-1 text-sm text-muted">
          Single Owner control engine for Houses, Breeder Batches, Primary Supervisors, and App User
          Access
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
        {[
          { id: 'houses', label: '1. Houses' },
          { id: 'new-batch', label: '2. Breeder Batches' },
          { id: 'supervisor-access', label: '3. App User Access' },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as SetupTab)}
              className={`min-h-[44px] border-b-2 px-4 py-2 text-sm font-medium transition-all duration-200 ${
                active
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <RefreshingBar active={loading && houses.length > 0} />

      {loading && houses.length === 0 ? (
        <SettingsSkeleton />
      ) : (
        <>
          {activeTab === 'houses' && (
            <HousesSettingsTab
              houses={houses}
              onNotify={handleNotify}
              onReload={loadAll}
              onRequestDeactivate={(house) =>
                setPendingConfirm({ kind: 'deactivate-house', house })
              }
              onRequestReactivate={(house) =>
                setPendingConfirm({ kind: 'reactivate-house', house })
              }
            />
          )}

          {activeTab === 'new-batch' && (
            <BatchesSettingsTab
              houses={houses}
              batches={batches}
              onNotify={handleNotify}
              onReload={loadAll}
              onRequestCloseBatch={(batch) => setPendingConfirm({ kind: 'close-batch', batch })}
            />
          )}

          {activeTab === 'supervisor-access' && (
            <UsersSettingsTab
              houses={houses}
              users={users}
              currentUserId={currentUser?.id}
              onNotify={handleNotify}
              onReload={loadAll}
              onRequestResetPasscode={setResetTarget}
              onRequestToggleUser={(targetUser) =>
                setPendingConfirm({ kind: 'toggle-user', targetUser })
              }
            />
          )}
        </>
      )}

      <ConfirmModal
        open={Boolean(pendingConfirm)}
        title={confirmModalMeta.title}
        description={confirmModalMeta.description}
        confirmLabel={confirmModalMeta.confirmLabel}
        variant={confirmModalMeta.variant}
        showReasonInput
        reasonLabel="Reason"
        reasonPlaceholder="Optional audit note"
        busy={confirmBusy}
        onConfirm={handleConfirmAction}
        onCancel={() => setPendingConfirm(null)}
      />

      <PasscodeResetModal
        open={Boolean(resetTarget)}
        username={resetTarget?.username ?? ''}
        fullName={resetTarget?.fullName ?? ''}
        busy={resetBusy}
        onConfirm={handleResetPasscodeConfirm}
        onCancel={() => setResetTarget(null)}
      />
    </div>
  );
}
