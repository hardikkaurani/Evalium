interface EvaliumLogoProps {
  size?: number;
  variant?: 'tile' | 'light' | 'dark';
  className?: string;
}

/**
 * Geometric 6-fold interlocking aperture emblem for Evalium.
 * Matches the brand mark across dark (#0B1A2F) and light (#FFFFFF) institutional surfaces.
 */
export function EvaliumLogo({ size = 32, variant = 'tile', className = '' }: EvaliumLogoProps) {
  const fill = variant === 'light' ? '#FFFFFF' : variant === 'dark' ? '#2075CC' : '#FFFFFF';
  const angles = [0, 60, 120, 180, 240, 300];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {variant === 'tile' && (
        <>
          <defs>
            <linearGradient
              id="evalium-tile-grad"
              x1="0"
              y1="0"
              x2="100"
              y2="100"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="52%" stopColor="#2075CC" />
              <stop offset="100%" stopColor="#0B1A2F" />
            </linearGradient>
          </defs>
          <rect width="100" height="100" rx="18" fill="url(#evalium-tile-grad)" />
        </>
      )}
      <g fill={fill}>
        {angles.map((angle) => (
          <path
            key={angle}
            d="M 41 21 C 46 15, 56 15, 63 22 L 73 35 C 75 38, 72 41, 67 39 L 54 32 C 49 29, 44 31, 41 35 L 36 30 C 37 26, 39 23, 41 21 Z"
            transform={`rotate(${angle} 50 50)`}
          />
        ))}
      </g>
    </svg>
  );
}
