import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md';
  variant?: 'default' | 'light';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  variant = 'default',
}) => {
  const iconDim = size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';
  const textSize = size === 'sm' ? 'text-[15px]' : 'text-[18px] sm:text-[19px]';
  const isLight = variant === 'light';

  return (
    <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <div
        className={`${iconDim} rounded-lg flex items-center justify-center shadow-xs shrink-0 ${
          isLight
            ? 'bg-white/18 border border-white/35 backdrop-blur-xs'
            : 'bg-gradient-to-br from-sky-500 via-sky-600 to-cyan-600 border border-sky-400/40'
        }`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="w-4 h-4 text-white"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect
            x="3"
            y="5"
            width="18"
            height="14"
            rx="3"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path
            d="M3 9.5H21"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <path
            d="M7.5 14.5H12.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="16.5" cy="14.5" r="1.25" fill="currentColor" />
        </svg>
      </div>
      <span
        className={`font-display ${textSize} font-bold tracking-tight whitespace-nowrap`}
      >
        {isLight ? (
          <span className="text-white">Kalkulator GajiKu</span>
        ) : (
          <>
            <span className="text-slate-900">Kalkulator </span>
            <span className="text-sky-600">GajiKu</span>
          </>
        )}
      </span>
    </div>
  );
};
