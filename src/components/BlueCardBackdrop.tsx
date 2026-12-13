import React, { useId } from 'react';

interface BlueCardBackdropProps {
  variant?: 'hero' | 'compact' | 'sidebar';
  tone?: 'dark' | 'light';
}

export const BlueCardBackdrop: React.FC<BlueCardBackdropProps> = ({
  variant = 'hero',
  tone = 'dark',
}) => {
  const uid = useId().replace(/:/g, '');
  const dotPatternId = `card-dots-${uid}`;
  const maskGradId = `card-mask-grad-${uid}`;
  const maskId = `card-mask-${uid}`;
  const waveGradA = `card-wave-a-${uid}`;
  const waveGradB = `card-wave-b-${uid}`;

  const isHero = variant === 'hero';
  const isSidebar = variant === 'sidebar';
  const isLight = tone === 'light';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* Atmospheric Luminous Mesh Glows */}
      <div
        className={`absolute -top-24 -right-16 rounded-full blur-3xl ${
          isLight ? 'bg-sky-200/28' : 'bg-cyan-300/20'
        } ${isHero ? 'w-80 h-80' : isSidebar ? 'w-56 h-56' : 'w-52 h-52'}`}
      />
      <div
        className={`absolute -bottom-28 -left-16 rounded-full blur-3xl ${
          isLight ? 'bg-blue-100/35' : 'bg-sky-300/18'
        } ${isHero ? 'w-72 h-72' : isSidebar ? 'w-60 h-60' : 'w-44 h-44'}`}
      />
      {!isSidebar && (
        <div
          className={`absolute top-1/2 left-1/2 -translate-x-1/4 -translate-y-1/2 rounded-full blur-2xl ${
            isLight ? 'bg-sky-100/30' : 'bg-sky-200/15'
          } ${isHero ? 'w-96 h-48' : 'w-56 h-32'}`}
        />
      )}

      {/* Diagonal Glass Prism Sheen */}
      {!isSidebar && (
        <>
          <div
            className={`absolute -inset-y-12 right-[-12%] w-[58%] -skew-x-12 bg-gradient-to-b ${
              isLight
                ? 'from-sky-100/35 via-sky-50/15 to-transparent'
                : 'from-white/[0.11] via-sky-200/[0.04] to-transparent'
            }`}
          />
          <div
            className={`absolute -inset-y-12 right-[18%] w-[16%] -skew-x-12 bg-gradient-to-b ${
              isLight
                ? 'from-sky-200/20 via-transparent to-cyan-100/20'
                : 'from-white/[0.06] via-transparent to-cyan-300/[0.06]'
            }`}
          />
        </>
      )}

      {/* Precision SVG Dot Matrix & Topographic Wave Contours */}
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox={
          isHero
            ? '0 0 800 320'
            : isSidebar
            ? '0 0 280 800'
            : '0 0 400 240'
        }
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id={dotPatternId}
            width="18"
            height="18"
            patternUnits="userSpaceOnUse"
          >
            <circle
              cx="2"
              cy="2"
              r="1.1"
              fill={isLight ? '#3EA1FC' : '#E0F2FE'}
              fillOpacity={
                isLight ? (isSidebar ? '0.34' : '0.26') : isSidebar ? '0.24' : '0.4'
              }
            />
          </pattern>

          <radialGradient id={maskGradId} cx="82%" cy="32%" r="72%">
            <stop offset="0%" stopColor="white" stopOpacity="0.85" />
            <stop offset="55%" stopColor="white" stopOpacity="0.32" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </radialGradient>

          <mask id={maskId}>
            <rect width="100%" height="100%" fill={`url(#${maskGradId})`} />
          </mask>

          <linearGradient id={waveGradA} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop
              offset="0%"
              stopColor={isLight ? '#40D5FF' : '#BAE6FD'}
              stopOpacity="0"
            />
            <stop
              offset="45%"
              stopColor={isLight ? '#3EB8F9' : '#E0F2FE'}
              stopOpacity={isLight ? '0.3' : '0.32'}
            />
            <stop
              offset="100%"
              stopColor={isLight ? '#3EA1FC' : '#38BDF8'}
              stopOpacity={isLight ? '0.16' : '0.08'}
            />
          </linearGradient>

          <linearGradient id={waveGradB} x1="100%" y1="0%" x2="0%" y2="100%">
            <stop
              offset="0%"
              stopColor={isLight ? '#3EA1FC' : '#FFFFFF'}
              stopOpacity={isLight ? '0.2' : '0.24'}
            />
            <stop
              offset="60%"
              stopColor={isLight ? '#40D5FF' : '#7DD3FC'}
              stopOpacity={isLight ? '0.14' : '0.1'}
            />
            <stop offset="100%" stopColor={isLight ? '#3EA1FC' : '#0284C7'} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Masked Geometric Dot Grid */}
        <rect
          width="100%"
          height="100%"
          fill={`url(#${dotPatternId})`}
          mask={`url(#${maskId})`}
        />

        {isHero ? (
          <>
            {/* Flowing Topographic Ribbons */}
            <path
              d="M340 -30 C450 90, 560 40, 690 140 C760 194, 810 170, 860 150"
              stroke={`url(#${waveGradA})`}
              strokeWidth="1.5"
            />
            <path
              d="M380 -35 C495 95, 595 62, 725 162 C785 208, 825 190, 865 175"
              stroke={`url(#${waveGradA})`}
              strokeWidth="1.2"
            />
            <path
              d="M425 -40 C540 100, 630 85, 760 185 C810 224, 840 212, 870 200"
              stroke={`url(#${waveGradA})`}
              strokeWidth="1"
            />
            <path
              d="M270 350 C390 220, 540 280, 680 190 C750 145, 810 105, 860 65"
              stroke={`url(#${waveGradB})`}
              strokeWidth="1.4"
            />
            <path
              d="M330 355 C445 245, 575 295, 710 210 C775 168, 825 130, 865 95"
              stroke={`url(#${waveGradB})`}
              strokeWidth="1.1"
            />

            {/* Subtle Orbital Accent Arcs */}
            <circle
              cx="735"
              cy="65"
              r="145"
              stroke={isLight ? '#3EB8F9' : '#E0F2FE'}
              strokeOpacity={isLight ? '0.22' : '0.12'}
              strokeWidth="1"
            />
            <circle
              cx="735"
              cy="65"
              r="98"
              stroke={isLight ? '#3EA1FC' : '#BAE6FD'}
              strokeOpacity={isLight ? '0.2' : '0.16'}
              strokeWidth="1"
              strokeDasharray="4 6"
            />
          </>
        ) : isSidebar ? (
          <>
            <path
              d="M-30 120 C75 65, 165 140, 310 85"
              stroke={`url(#${waveGradA})`}
              strokeWidth="1.3"
              strokeOpacity={isLight ? '0.85' : '0.6'}
            />
            <path
              d="M-30 148 C85 92, 175 168, 310 112"
              stroke={`url(#${waveGradA})`}
              strokeWidth="1.1"
              strokeOpacity={isLight ? '0.65' : '0.45'}
            />
            <path
              d="M-20 675 C75 615, 190 660, 310 595"
              stroke={`url(#${waveGradB})`}
              strokeWidth="1.3"
              strokeOpacity={isLight ? '0.88' : '0.65'}
            />
            <circle
              cx="240"
              cy="75"
              r="110"
              stroke={isLight ? '#38BDF8' : '#E0F2FE'}
              strokeOpacity={isLight ? '0.24' : '0.1'}
              strokeWidth="1.1"
            />
            <circle
              cx="45"
              cy="740"
              r="130"
              stroke={isLight ? '#0284C7' : '#BAE6FD'}
              strokeOpacity={isLight ? '0.22' : '0.1'}
              strokeWidth="1.1"
              strokeDasharray="4 6"
            />
          </>
        ) : (
          <>
            <path
              d="M120 -20 C205 65, 275 35, 365 110 C395 135, 415 125, 430 115"
              stroke={`url(#${waveGradA})`}
              strokeWidth="1.25"
            />
            <path
              d="M155 -25 C235 72, 305 55, 395 132"
              stroke={`url(#${waveGradA})`}
              strokeWidth="1"
            />
            <circle
              cx="355"
              cy="38"
              r="86"
              stroke={isLight ? '#38BDF8' : '#E0F2FE'}
              strokeOpacity={isLight ? '0.2' : '0.14'}
              strokeWidth="1"
            />
            <circle
              cx="355"
              cy="38"
              r="54"
              stroke={isLight ? '#0284C7' : '#BAE6FD'}
              strokeOpacity={isLight ? '0.18' : '0.16'}
              strokeWidth="1"
              strokeDasharray="3 5"
            />
          </>
        )}
      </svg>

      {/* Crisp Inner Specular Border */}
      {!isSidebar && !isLight && (
        <div className="absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-white/20" />
      )}
    </div>
  );
};
