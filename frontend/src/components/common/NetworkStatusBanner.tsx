import { Wifi, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';

/**
 * Global network status banner for farm sheds with patchy 4G.
 * Displays an immediate offline warning and a brief "Back online" confirmation on recovery.
 */
export function NetworkStatusBanner() {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [showReconnected, setShowReconnected] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;

    const handleOffline = () => {
      if (timer) clearTimeout(timer);
      setShowReconnected(false);
      setIsOnline(false);
    };

    const handleOnline = () => {
      setIsOnline(true);
      setShowReconnected(true);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        setShowReconnected(false);
      }, 4000);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      if (timer) clearTimeout(timer);
    };
  }, []);

  if (isOnline && !showReconnected) {
    return null;
  }

  if (!isOnline) {
    return (
      <div
        role="alert"
        className="sticky top-[52px] z-20 flex items-center justify-center gap-2 border-b border-status-alert/30 bg-status-alert px-4 py-2 text-center text-xs font-semibold text-white shadow-sm lg:top-14"
      >
        <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>No internet connection — entries cannot be saved until signal returns.</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="sticky top-[52px] z-20 flex items-center justify-center gap-2 border-b border-primary/30 bg-primary px-4 py-2 text-center text-xs font-semibold text-white shadow-sm lg:top-14"
    >
      <Wifi className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Back online — internet connection restored.</span>
    </div>
  );
}
