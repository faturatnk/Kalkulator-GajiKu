import React from 'react';
import logoKgSrc from '../assets/logo-kg.png';

interface BrandLogoProps {
  size?: 'sm' | 'md';
  variant?: 'default' | 'light';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  variant = 'default',
}) => {
  const iconDim = size === 'sm' ? 'w-7 h-7 rounded-[7px]' : 'w-8 h-8 rounded-[9px]';
  const textSize = size === 'sm' ? 'text-[15px]' : 'text-[18px] sm:text-[19px]';
  const isLight = variant === 'light';

  return (
    <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <img
        src={logoKgSrc}
        alt=""
        aria-hidden="true"
        className={`${iconDim} shrink-0 object-cover ${
          isLight
            ? 'ring-1 ring-white/45 shadow-xs'
            : 'shadow-[0_3px_10px_-2px_rgba(29,99,255,0.35)]'
        }`}
      />
      <span
        className={`font-display ${textSize} font-bold tracking-tight whitespace-nowrap`}
      >
        {isLight ? (
          <span className="text-white">Kalkulator GajiKu</span>
        ) : (
          <>
            <span className="text-slate-900">Kalkulator </span>
            <span className="bg-gradient-to-br from-[#3EA1FC] via-[#3EB8F9] to-[#40D5FF] bg-clip-text text-transparent">
              GajiKu
            </span>
          </>
        )}
      </span>
    </div>
  );
};
