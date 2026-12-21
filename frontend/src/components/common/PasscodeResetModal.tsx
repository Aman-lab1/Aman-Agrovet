import { useEffect, useState, type FormEvent } from 'react';

interface PasscodeResetModalProps {
  open: boolean;
  username: string;
  fullName: string;
  busy?: boolean;
  onConfirm: (newPasscode: string) => void | Promise<void>;
  onCancel: () => void;
}

export function PasscodeResetModal({
  open,
  username,
  fullName,
  busy = false,
  onConfirm,
  onCancel,
}: PasscodeResetModalProps) {
  const [passcode, setPasscode] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setPasscode('');
      setInlineError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (passcode.length < 4) {
      setInlineError('Passcode must be at least 4 characters.');
      return;
    }
    setInlineError(null);
    void onConfirm(passcode);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 px-4"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="passcode-reset-title"
        className="w-full max-w-md rounded-lg border border-border bg-surface p-6 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="passcode-reset-title" className="font-display text-base font-bold text-foreground">
          Reset User Passcode
        </h2>
        <p className="mt-1.5 text-sm text-muted">
          Set a new passcode for <strong>{fullName}</strong>{' '}
          <span className="font-mono text-xs">({username})</span>.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="reset-passcode-input"
              className="block text-xs font-medium text-foreground"
            >
              New Passcode (Min 4 characters)
            </label>
            <input
              id="reset-passcode-input"
              type="password"
              autoFocus
              value={passcode}
              onChange={(e) => {
                setPasscode(e.target.value);
                if (inlineError) setInlineError(null);
              }}
              placeholder="Enter new passcode"
              className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            {inlineError && (
              <p className="mt-1 text-xs font-medium text-status-alert">{inlineError}</p>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="min-h-[44px] rounded-md border border-border bg-background px-4 py-2 text-xs font-medium text-foreground transition-colors hover:bg-surface disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] rounded-md bg-primary px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60"
            >
              {busy ? 'Resetting...' : 'Reset Passcode'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
