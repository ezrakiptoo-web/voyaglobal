import { useId } from 'react';

interface BrandLogoProps {
  size?: number;
  showWordmark?: boolean;
}

export function BrandLogo({ size = 42, showWordmark = true }: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');
  const bgId = `ez-bg-${uid}`;
  const bezelId = `ez-bezel-${uid}`;
  const pinId = `ez-pin-${uid}`;
  const arcId = `ez-arc-${uid}`;
  const sheenId = `ez-sheen-${uid}`;

  return (
    <span className="inline-flex items-center gap-3 select-none group">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_3px_12px_rgba(249,115,22,0.34)] transition-transform duration-200 group-hover:scale-105"
      >
        <defs>
          <radialGradient id={bgId} cx="28" cy="20" r="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#292524" />
            <stop offset="52%" stopColor="#0C0A09" />
            <stop offset="100%" stopColor="#000000" />
          </radialGradient>
          <linearGradient id={bezelId} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="35%" stopColor="#FB923C" />
            <stop offset="70%" stopColor="#F97316" />
            <stop offset="100%" stopColor="#9A3412" />
          </linearGradient>
          <linearGradient id={pinId} x1="20" y1="12" x2="44" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDBA74" />
            <stop offset="45%" stopColor="#F97316" />
            <stop offset="100%" stopColor="#C2410C" />
          </linearGradient>
          <linearGradient id={arcId} x1="10" y1="45" x2="55" y2="12" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#EA580C" stopOpacity="0.15" />
            <stop offset="50%" stopColor="#FB923C" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#FEF08A" />
          </linearGradient>
          <linearGradient id={sheenId} x1="12" y1="8" x2="36" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Outer Obsidian Medallion & Precision Metallic Orange Bezel */}
        <circle
          cx="32"
          cy="32"
          r="29.2"
          fill={`url(#${bgId})`}
          stroke={`url(#${bezelId})`}
          strokeWidth="2.6"
        />
        <circle
          cx="32"
          cy="32"
          r="25.2"
          stroke="#FB923C"
          strokeOpacity="0.24"
          strokeWidth="0.9"
        />

        {/* Top-Left Specular Glass Sheen */}
        <path
          d="M12.5 22.5C15.8 14.8 23.2 9.5 32 9.5C36.8 9.5 41.2 11.1 44.8 13.8"
          stroke={`url(#${sheenId})`}
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* 8-Point Precision Compass Dial Ticks */}
        <path
          d="M32 5.2V9.2M32 54.8V58.8M5.2 32H9.2M54.8 32H58.8"
          stroke="#FDBA74"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M13.5 13.5L16.2 16.2M47.8 47.8L50.5 50.5M50.5 13.5L47.8 16.2M16.2 47.8L13.5 50.5"
          stroke="#F97316"
          strokeOpacity="0.55"
          strokeWidth="1.15"
          strokeLinecap="round"
        />

        {/* Globe Meridian & Latitude Arcs */}
        <ellipse
          cx="32"
          cy="32"
          rx="11.8"
          ry="24.6"
          stroke="#F97316"
          strokeOpacity="0.2"
          strokeWidth="1"
        />
        <path
          d="M9.5 24C16.5 27 47.5 27 54.5 24"
          stroke="#F97316"
          strokeOpacity="0.18"
          strokeWidth="1"
        />
        <path
          d="M9.5 40C16.5 37 47.5 37 54.5 40"
          stroke="#F97316"
          strokeOpacity="0.18"
          strokeWidth="1"
        />

        {/* Sweeping Orbital Flight Contrail */}
        <path
          d="M10.5 41.5C18.5 48.5 42.5 38 51.8 16.5"
          stroke={`url(#${arcId})`}
          strokeWidth="1.9"
          strokeLinecap="round"
        />

        {/* Central Luxury Pin Crest */}
        <path
          d="M32 13C24 13 17.5 19.5 17.5 27.5C17.5 37.6 32 51 32 51C32 51 46.5 37.6 46.5 27.5C46.5 19.5 40 13 32 13Z"
          fill={`url(#${pinId})`}
        />

        {/* Obsidian Inner Crest Vault */}
        <circle cx="32" cy="27" r="9.8" fill="#09090B" stroke="#FDE68A" strokeOpacity="0.32" strokeWidth="0.8" />

        {/* Architectural Roofline + Stylized NaviaGlobal 'V' Crest */}
        <path
          d="M25.6 26.2L32 20.6L38.4 26.2"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M27.4 28.8L32 33.8L36.6 28.8"
          stroke="#FDBA74"
          strokeWidth="2.0"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="32" cy="27" r="1.75" fill="#FEF08A" />

        {/* Ascending Executive Jet Silhouette */}
        <path
          d="M53.6 13.6L47.6 16.6L50 18.2L49.1 21L53.6 13.6Z"
          fill="#FEF08A"
        />
      </svg>

      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span className="font-display text-xl font-bold tracking-tight text-neutral-950 dark:text-white whitespace-nowrap shrink-0">
            Navia
            <span className="bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 dark:from-orange-400 dark:via-amber-300 dark:to-orange-400 bg-clip-text text-transparent">
              Global
            </span>
          </span>
          <span className="hidden sm:block text-[9px] font-semibold tracking-[0.2em] uppercase text-neutral-500 dark:text-orange-300/75 mt-0.5 whitespace-nowrap">
            Stays · Mobility · Aviation
          </span>
        </span>
      )}
    </span>
  );
}
