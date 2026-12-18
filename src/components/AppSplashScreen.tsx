import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import logoKgSrc from '../assets/logo-kg.png';

interface AppSplashScreenProps {
  onFinish: () => void;
}

export const AppSplashScreen: React.FC<AppSplashScreenProps> = ({
  onFinish,
}) => {
  const [isLeaving, setIsLeaving] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const holdMs = prefersReduced ? 400 : 1700;
    const fadeMs = prefersReduced ? 150 : 300;

    const fadeTimer = window.setTimeout(() => {
      setIsLeaving(true);
    }, holdMs);

    const doneTimer = window.setTimeout(() => {
      onFinish();
    }, holdMs + fadeMs);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFinish]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center px-6 pt-[var(--app-safe-top)] pb-[var(--app-safe-bottom)] bg-white select-none no-print transition-opacity duration-300 ease-out ${
        isLeaving ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      aria-label="Memuat Kalkulator GajiKu"
      role="status"
    >
      <div className="relative flex flex-col items-center justify-center text-center">
        <div
          aria-hidden="true"
          className="absolute -top-6 w-40 h-40 rounded-full bg-gradient-to-br from-[#3EA1FC]/20 via-[#3EB8F9]/15 to-[#40D5FF]/20 blur-2xl pointer-events-none"
        />
        <img
          src={logoKgSrc}
          alt="Logo Kalkulator GajiKu"
          className="relative w-21 h-21 sm:w-24 sm:h-24 rounded-[22px] sm:rounded-[24px] ring-1 ring-sky-100 shadow-[0_18px_42px_-10px_rgba(62,161,252,0.45)] object-cover"
        />
        <h1 className="relative mt-5 font-display text-[24px] sm:text-[28px] font-bold tracking-tight leading-[1.15] whitespace-nowrap">
          <span className="text-slate-900">Kalkulator </span>
          <span className="bg-gradient-to-br from-[#3EA1FC] via-[#3EB8F9] to-[#40D5FF] bg-clip-text text-transparent inline-block pb-0.5">
            GajiKu
          </span>
        </h1>
      </div>
    </div>,
    document.body
  );
};
