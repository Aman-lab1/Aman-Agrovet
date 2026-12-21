interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'h-7 w-7',
  md: 'h-9 w-9',
  lg: 'h-14 w-14',
} as const;

export function BrandLogo({
  size = 'md',
  showWordmark = false,
  subtitle,
  className = '',
}: BrandLogoProps) {
  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${SIZE_CLASSES[size]} shrink-0`}
        aria-hidden="true"
      >
        {/* Forest green rounded badge */}
        <rect width="40" height="40" rx="10" fill="#166534" />
        {/* Subtle geometric gable / roof chevron forming the 'A' */}
        <path
          d="M10.5 29L20 10L29.5 29"
          stroke="#FFFFFF"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Clean egg / hatch core centered inside the A */}
        <path
          d="M20 18.2C22 18.2 23.6 21.1 23.6 23.4C23.6 25.5 22 27 20 27C18 27 16.4 25.5 16.4 23.4C16.4 21.1 18 18.2 20 18.2Z"
          fill="#DCFCE7"
        />
      </svg>

      {showWordmark && (
        <div className="min-w-0 leading-tight">
          <span className="block truncate font-display text-sm font-bold tracking-tight text-foreground sm:text-base">
            AMAN Agrovet
          </span>
          {subtitle && (
            <span className="block truncate text-[11px] font-medium text-muted">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
