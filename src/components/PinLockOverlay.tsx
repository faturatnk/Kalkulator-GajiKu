import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Fingerprint } from 'lucide-react';
import { useScrollLock } from '../hooks/useScrollLock';
import { verifyBiometricCredential } from '../utils/biometricAuth';
import logoKgSrc from '../assets/logo-kg.png';

interface PinLockOverlayProps {
  isLocked: boolean;
  expectedPin: string;
  biometricEnabled?: boolean;
  biometricCredentialId?: string;
  title?: string;
  subtitle?: string;
  onUnlock: () => void;
  onCancel?: () => void;
  onForgotResetPin?: () => void;
}

const KEYPAD_DIGITS: { digit: string; letters: string }[] = [
  { digit: '1', letters: '' },
  { digit: '2', letters: 'ABC' },
  { digit: '3', letters: 'DEF' },
  { digit: '4', letters: 'GHI' },
  { digit: '5', letters: 'JKL' },
  { digit: '6', letters: 'MNO' },
  { digit: '7', letters: 'PQRS' },
  { digit: '8', letters: 'TUV' },
  { digit: '9', letters: 'WXYZ' },
];

export const PinLockOverlay: React.FC<PinLockOverlayProps> = ({
  isLocked,
  expectedPin,
  biometricEnabled = false,
  biometricCredentialId = '',
  title = 'Masukkan Kode Sandi',
  subtitle = 'Masukkan 6 digit PIN untuk membuka Kalkulator GajiKu',
  onUnlock,
  onCancel,
  onForgotResetPin,
}) => {
  const [entered, setEntered] = useState('');
  const [isShaking, setIsShaking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isVerifyingBio, setIsVerifyingBio] = useState(false);
  const autoTriedRef = useRef(false);
  const isVerifyingBioRef = useRef(false);
  const enteredRef = useRef('');
  const unlockTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);

  const clearPinTimers = useCallback(() => {
    if (unlockTimerRef.current !== null) {
      window.clearTimeout(unlockTimerRef.current);
      unlockTimerRef.current = null;
    }
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
  }, []);

  const canUseBiometric = Boolean(biometricEnabled && biometricCredentialId);

  useScrollLock(isLocked);

  const triggerBiometricUnlock = useCallback(
    async (isAutoAttempt = false) => {
      if (!canUseBiometric || isVerifyingBioRef.current) return;
      isVerifyingBioRef.current = true;
      setIsVerifyingBio(true);
      if (!isAutoAttempt) {
        setErrorMsg(null);
      }
      try {
        const res = await verifyBiometricCredential(biometricCredentialId);
        if (res.ok) {
          setErrorMsg(null);
          onUnlock();
        } else if (!isAutoAttempt && res.errorMessage) {
          setErrorMsg(res.errorMessage);
        }
      } finally {
        isVerifyingBioRef.current = false;
        setIsVerifyingBio(false);
      }
    },
    [canUseBiometric, biometricCredentialId, onUnlock]
  );

  useEffect(() => {
    if (!isLocked) {
      clearPinTimers();
      enteredRef.current = '';
      setEntered('');
      setErrorMsg(null);
      setIsShaking(false);
      isVerifyingBioRef.current = false;
      setIsVerifyingBio(false);
      autoTriedRef.current = false;
      return;
    }

    if (canUseBiometric && !autoTriedRef.current) {
      const timer = window.setTimeout(() => {
        autoTriedRef.current = true;
        void triggerBiometricUnlock(true);
      }, 220);
      return () => window.clearTimeout(timer);
    }
  }, [isLocked, canUseBiometric, triggerBiometricUnlock, clearPinTimers]);

  useEffect(() => {
    return () => {
      clearPinTimers();
    };
  }, [clearPinTimers]);

  const submitDigit = useCallback(
    (digit: string) => {
      if (enteredRef.current.length >= 6 || shakeTimerRef.current !== null) {
        return;
      }
      setErrorMsg(null);
      const next = enteredRef.current + digit;
      enteredRef.current = next;
      setEntered(next);

      if (next.length === 6) {
        if (next === expectedPin) {
          unlockTimerRef.current = window.setTimeout(() => {
            unlockTimerRef.current = null;
            onUnlock();
          }, 90);
        } else {
          setErrorMsg('Kode sandi salah, coba lagi');
          setIsShaking(true);
          shakeTimerRef.current = window.setTimeout(() => {
            shakeTimerRef.current = null;
            enteredRef.current = '';
            setEntered('');
            setIsShaking(false);
          }, 360);
        }
      }
    },
    [expectedPin, onUnlock]
  );

  const submitBackspace = useCallback(() => {
    if (shakeTimerRef.current !== null) return;
    setErrorMsg(null);
    const next = enteredRef.current.slice(0, -1);
    enteredRef.current = next;
    setEntered(next);
  }, []);

  useEffect(() => {
    if (!isLocked) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) {
        submitDigit(e.key);
      } else if (e.key === 'Backspace') {
        submitBackspace();
      } else if (e.key === 'Escape' && onCancel) {
        onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLocked, submitDigit, submitBackspace, onCancel]);

  if (!isLocked) return null;

  const handleDigitClick = (digit: string) => {
    submitDigit(digit);
  };

  const handleBackspace = () => {
    submitBackspace();
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] h-[100dvh] w-full flex flex-col justify-between items-center px-6 pt-8 sm:pt-12 pb-[max(1.5rem,env(safe-area-inset-bottom))] bg-white text-slate-900 select-none overflow-y-auto overscroll-none no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-lock-title"
    >
      {/* Top Lock & 6-Dot Passcode Indicator */}
      <div className="w-full max-w-xs flex flex-col items-center text-center pt-4 sm:pt-8 space-y-3">
        <img
          src={logoKgSrc}
          alt="Logo Kalkulator GajiKu"
          className="w-14 h-14 rounded-2xl ring-4 ring-sky-50 shadow-[0_14px_32px_-8px_rgba(2,132,199,0.4)] object-cover"
        />

        <div className="space-y-1">
          <h2
            id="pin-lock-title"
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900"
          >
            {title}
          </h2>
          <p
            className={`text-xs leading-relaxed ${
              errorMsg ? 'text-rose-600 font-medium' : 'text-slate-500'
            }`}
          >
            {errorMsg || subtitle}
          </p>
        </div>

        {/* 6-Dot Passcode Indicator */}
        <div
          className={`flex items-center justify-center gap-4 pt-3 pb-1 ${
            isShaking ? 'animate-pin-shake' : ''
          }`}
          aria-label={`${entered.length} dari 6 digit terisi`}
        >
          {[0, 1, 2, 3, 4, 5].map((idx) => {
            const filled = idx < entered.length;
            return (
              <span
                key={idx}
                className={`w-3.5 h-3.5 rounded-full border transition-all duration-150 ${
                  errorMsg
                    ? 'bg-rose-500 border-rose-500'
                    : filled
                    ? 'bg-sky-600 border-sky-600 scale-110 shadow-[0_2px_8px_rgba(2,132,199,0.35)]'
                    : 'bg-slate-100 border-slate-300'
                }`}
              />
            );
          })}
        </div>

        {canUseBiometric && (
          <button
            type="button"
            onClick={() => void triggerBiometricUnlock(false)}
            disabled={isVerifyingBio}
            className="mt-1 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white hover:bg-sky-50 border border-sky-200/80 shadow-xs text-xs font-semibold text-sky-800 hover:text-sky-900 active:scale-[0.97] transition-all cursor-pointer disabled:opacity-60"
          >
            <Fingerprint
              className={`w-4 h-4 text-sky-600 ${
                isVerifyingBio ? 'animate-pulse' : ''
              }`}
            />
            <span>
              {isVerifyingBio
                ? 'Memindai Biometrik...'
                : 'Buka dengan Sidik Jari / Wajah'}
            </span>
          </button>
        )}
      </div>

      {/* Center Classic Circular White Keypad */}
      <div className="w-full max-w-[290px] sm:max-w-[310px] my-auto py-4">
        <div className="grid grid-cols-3 gap-x-5 gap-y-4 sm:gap-x-6 sm:gap-y-4.5 place-items-center">
          {KEYPAD_DIGITS.map((item) => (
            <button
              key={item.digit}
              type="button"
              onClick={() => handleDigitClick(item.digit)}
              className="w-17 h-17 sm:w-[74px] sm:h-[74px] rounded-full bg-white hover:bg-sky-50 active:bg-sky-100 border border-slate-200 shadow-xs active:scale-[0.95] flex flex-col items-center justify-center transition-all duration-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 cursor-pointer"
            >
              <span className="text-[27px] sm:text-[29px] font-medium leading-none text-slate-900 tabular-nums">
                {item.digit}
              </span>
              {item.letters ? (
                <span className="text-[9px] font-semibold tracking-[0.2em] text-slate-400 mt-1 leading-none">
                  {item.letters}
                </span>
              ) : (
                <span className="h-[10px] mt-1" aria-hidden="true" />
              )}
            </button>
          ))}

          {/* Bottom Row: Spacer / 0 / Biometric Quick Key or Spacer */}
          <div aria-hidden="true" />
          <button
            type="button"
            onClick={() => handleDigitClick('0')}
            className="w-17 h-17 sm:w-[74px] sm:h-[74px] rounded-full bg-white hover:bg-sky-50 active:bg-sky-100 border border-slate-200 shadow-xs active:scale-[0.95] flex flex-col items-center justify-center transition-all duration-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 cursor-pointer"
          >
            <span className="text-[27px] sm:text-[29px] font-medium leading-none text-slate-900 tabular-nums">
              0
            </span>
          </button>
          {canUseBiometric ? (
            <button
              type="button"
              onClick={() => void triggerBiometricUnlock(false)}
              disabled={isVerifyingBio}
              aria-label="Buka kunci dengan sidik jari atau wajah"
              title="Sidik Jari / Face ID"
              className="w-17 h-17 sm:w-[74px] sm:h-[74px] rounded-full bg-white hover:bg-sky-50 active:bg-sky-100 border border-slate-200 shadow-xs active:scale-[0.95] flex items-center justify-center text-sky-700 transition-all duration-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 cursor-pointer disabled:opacity-50"
            >
              <Fingerprint
                className={`w-7 h-7 ${isVerifyingBio ? 'animate-pulse' : ''}`}
              />
            </button>
          ) : (
            <div aria-hidden="true" />
          )}
        </div>
      </div>

      {/* Bottom Utility Row */}
      <div className="w-full max-w-[290px] sm:max-w-[310px] pb-2 sm:pb-4 flex items-center justify-between text-sm font-medium">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-2 rounded-xl text-slate-700 hover:text-sky-700 hover:bg-sky-50 active:opacity-70 transition-colors cursor-pointer"
          >
            Batal
          </button>
        ) : onForgotResetPin ? (
          <button
            type="button"
            onClick={onForgotResetPin}
            className="px-3 py-2 rounded-xl text-sky-700 hover:text-sky-800 hover:bg-sky-50 active:opacity-70 transition-colors cursor-pointer"
          >
            Lupa PIN?
          </button>
        ) : (
          <span />
        )}

        {entered.length > 0 ? (
          <button
            type="button"
            onClick={handleBackspace}
            className="px-3 py-2 rounded-xl text-slate-700 hover:text-sky-700 hover:bg-sky-50 active:opacity-70 transition-colors cursor-pointer"
          >
            Hapus
          </button>
        ) : onCancel && onForgotResetPin ? (
          <button
            type="button"
            onClick={onForgotResetPin}
            className="px-3 py-2 rounded-xl text-sky-700 hover:text-sky-800 hover:bg-sky-50 active:opacity-70 transition-colors cursor-pointer"
          >
            Lupa PIN?
          </button>
        ) : (
          <span className="px-3 py-2 text-slate-300">Hapus</span>
        )}
      </div>
    </div>,
    document.body
  );
};
