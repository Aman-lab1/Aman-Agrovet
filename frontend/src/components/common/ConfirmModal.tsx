import { useEffect, useState, type FormEvent } from 'react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger';
  showReasonInput?: boolean;
  reasonRequired?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  busy?: boolean;
  onConfirm: (reason: string) => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  showReasonInput = false,
  reasonRequired = false,
  reasonLabel = 'Reason',
  reasonPlaceholder = 'Enter reason...',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const [reason, setReason] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason('');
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
    const trimmed = reason.trim();
    if (showReasonInput && reasonRequired && !trimmed) {
      setInlineError(`${reasonLabel} is required.`);
      return;
    }
    setInlineError(null);
    void onConfirm(trimmed);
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
        aria-labelledby="confirm-modal-title"
        className="w-full max-w-md rounded-lg border border-border bg-surface p-6 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="confirm-modal-title" className="font-display text-base font-bold text-foreground">
          {title}
        </h2>
        <p className="mt-2 text-sm text-muted">{description}</p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {showReasonInput && (
            <div>
              <label
                htmlFor="confirm-modal-reason"
                className="block text-xs font-medium text-foreground"
              >
                {reasonLabel} {reasonRequired ? '(Required)' : '(Optional)'}
              </label>
              <input
                id="confirm-modal-reason"
                type="text"
                autoFocus
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (inlineError) setInlineError(null);
                }}
                placeholder={reasonPlaceholder}
                className="mt-1 min-h-[44px] w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
              {inlineError && (
                <p className="mt-1 text-xs font-medium text-status-alert">{inlineError}</p>
              )}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="min-h-[44px] rounded-md border border-border bg-background px-4 py-2 text-xs font-medium text-foreground transition-colors hover:bg-surface disabled:opacity-60"
            >
              {cancelLabel}
            </button>
            <button
              type="submit"
              disabled={busy}
              className={`min-h-[44px] rounded-md px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-60 ${
                variant === 'danger'
                  ? 'bg-status-alert hover:opacity-90'
                  : 'bg-primary hover:bg-primary-hover'
              }`}
            >
              {busy ? 'Processing...' : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
