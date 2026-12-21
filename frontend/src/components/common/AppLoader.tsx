import { BrandLogo } from './BrandLogo';

interface AppLoaderProps {
  fullScreen?: boolean;
  label?: string;
}

export function AppLoader({ fullScreen = false, label = 'Loading AMAN Agrovet...' }: AppLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center bg-background px-4 ${
        fullScreen ? 'min-h-screen' : 'min-h-[320px] py-12'
      }`}
    >
      <div className="flex flex-col items-center">
        <div className="motion-safe:animate-pulse">
          <BrandLogo size={fullScreen ? 'lg' : 'md'} />
        </div>
        <p className="mt-3 font-display text-sm font-bold tracking-tight text-foreground">
          AMAN Agrovet
        </p>
        <p className="mt-0.5 text-xs text-muted">{label}</p>

        {/* Thin indeterminate shimmer progress bar */}
        <div className="mt-4 h-1 w-40 overflow-hidden rounded-full bg-border">
          <div className="loader-progress-bar h-full w-2/5 rounded-full bg-primary" />
        </div>
      </div>
    </div>
  );
}
