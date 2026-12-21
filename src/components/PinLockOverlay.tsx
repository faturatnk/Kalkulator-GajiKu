import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Fingerprint,
  HelpCircle,
  KeyRound,
  ScanFace,
  ShieldCheck,
} from 'lucide-react';
import { useScrollLock } from '../hooks/useScrollLock';
import {
  BiometricIconMode,
  BiometricModality,
  checkBiometricSupport,
  detectBiometricModalityWeb,
  getBiometricLabel,
  resolveBiometricModality,
  supportsNativeBiometric,
  verifyBiometricCredential,
} from '../utils/biometricAuth';
import {
  generateRecoveryCode,
  verifyRecoveryCode,
  verifySecurityAnswer,
} from '../utils/pinRecovery';
import logoKgSrc from '../assets/logo-kg.png';

interface PinLockOverlayProps {
  isLocked: boolean;
  expectedPin: string;
  biometricEnabled?: boolean;
  biometricCredentialId?: string;
  biometricIconMode?: BiometricIconMode;
  securityQuestion?: string;
  securityAnswerHash?: string;
  recoveryCode?: string;
  title?: string;
  subtitle?: string;
  onUnlock: () => void;
  onCancel?: () => void;
  onResetPinWithNewPin?: (newPin: string, nextRecoveryCode?: string) => void;
  onWipeDataAndResetPin?: () => void;
}

type OverlayMode = 'pin' | 'forgot' | 'new_pin';
type RecoveryMethod = 'question' | 'recovery';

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
  biometricIconMode = 'auto',
  securityQuestion = '',
  securityAnswerHash = '',
  recoveryCode = '',
  title = 'Masukkan Kode Sandi',
  subtitle = 'Masukkan 6 digit PIN untuk membuka Kalkulator GajiKu',
  onUnlock,
  onCancel,
  onResetPinWithNewPin,
  onWipeDataAndResetPin,
}) => {
  const hasSecurityQuestion = Boolean(
    securityQuestion.trim() && securityAnswerHash.trim()
  );
  const hasRecoveryCode = Boolean(recoveryCode.trim());
  const hasAnyRecoveryMethod = hasSecurityQuestion || hasRecoveryCode;

  const [mode, setMode] = useState<OverlayMode>('pin');
  const [recoveryMethod, setRecoveryMethod] = useState<RecoveryMethod>(() =>
    hasSecurityQuestion ? 'question' : 'recovery'
  );
  const [entered, setEntered] = useState('');
  const [isShaking, setIsShaking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isVerifyingBio, setIsVerifyingBio] = useState(false);
  const [detectedModality, setDetectedModality] = useState<BiometricModality>(
    () => detectBiometricModalityWeb()
  );

  // Recovery form states
  const [answerDraft, setAnswerDraft] = useState('');
  const [recoveryCodeDraft, setRecoveryCodeDraft] = useState('');
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [showWipeConfirm, setShowWipeConfirm] = useState(false);
  const [wipeConfirmText, setWipeConfirmText] = useState('');

  // New PIN form states
  const [newPinDraft, setNewPinDraft] = useState('');
  const [confirmPinDraft, setConfirmPinDraft] = useState('');
  const [newPinError, setNewPinError] = useState<string | null>(null);
  const [nextRotatedRecoveryCode, setNextRotatedRecoveryCode] = useState<
    string | undefined
  >(undefined);
  const [copiedNewCode, setCopiedNewCode] = useState(false);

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

  const canUseBiometric = Boolean(
    biometricEnabled && (biometricCredentialId || supportsNativeBiometric())
  );
  const effectiveModality = resolveBiometricModality(
    detectedModality,
    biometricIconMode
  );
  const biometricLabel = getBiometricLabel(effectiveModality);
  const isFaceIcon = effectiveModality === 'face';

  useScrollLock(isLocked);

  useEffect(() => {
    if (!isLocked || !canUseBiometric) return;
    let active = true;
    void checkBiometricSupport().then((status) => {
      if (active) {
        setDetectedModality(status.modality);
      }
    });
    return () => {
      active = false;
    };
  }, [isLocked, canUseBiometric]);

  const triggerBiometricUnlock = useCallback(
    async (isAutoAttempt = false) => {
      if (!canUseBiometric || isVerifyingBioRef.current) return;
      isVerifyingBioRef.current = true;
      setIsVerifyingBio(true);
      if (!isAutoAttempt) {
        setErrorMsg(null);
      }
      try {
        const res = await verifyBiometricCredential(biometricCredentialId, {
          title: `Buka dengan ${biometricLabel}`,
          subtitle: 'Verifikasi identitas Anda untuk membuka Kalkulator GajiKu',
          iconMode: biometricIconMode,
        });
        if (res.modality) {
          setDetectedModality(res.modality);
        }
        if (res.ok) {
          setErrorMsg(null);
          onUnlock();
        } else if (!isAutoAttempt && !res.cancelled && res.errorMessage) {
          setErrorMsg(res.errorMessage);
        }
      } finally {
        isVerifyingBioRef.current = false;
        setIsVerifyingBio(false);
      }
    },
    [canUseBiometric, biometricCredentialId, biometricIconMode, biometricLabel, onUnlock]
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
      setMode('pin');
      setRecoveryMethod(hasSecurityQuestion ? 'question' : 'recovery');
      setAnswerDraft('');
      setRecoveryCodeDraft('');
      setRecoveryError(null);
      setShowWipeConfirm(false);
      setWipeConfirmText('');
      setNewPinDraft('');
      setConfirmPinDraft('');
      setNewPinError(null);
      setNextRotatedRecoveryCode(undefined);
      setCopiedNewCode(false);
      return;
    }

    if (canUseBiometric && !autoTriedRef.current && mode === 'pin') {
      const timer = window.setTimeout(() => {
        autoTriedRef.current = true;
        void triggerBiometricUnlock(true);
      }, 220);
      return () => window.clearTimeout(timer);
    }
  }, [
    isLocked,
    canUseBiometric,
    triggerBiometricUnlock,
    clearPinTimers,
    hasSecurityQuestion,
    mode,
  ]);

  useEffect(() => {
    return () => {
      clearPinTimers();
    };
  }, [clearPinTimers]);

  const submitDigit = useCallback(
    (digit: string) => {
      if (
        mode !== 'pin' ||
        enteredRef.current.length >= 6 ||
        shakeTimerRef.current !== null
      ) {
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
    [expectedPin, onUnlock, mode]
  );

  const submitBackspace = useCallback(() => {
    if (mode !== 'pin' || shakeTimerRef.current !== null) return;
    setErrorMsg(null);
    const next = enteredRef.current.slice(0, -1);
    enteredRef.current = next;
    setEntered(next);
  }, [mode]);

  useEffect(() => {
    if (!isLocked) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (mode === 'pin') {
        if (/^\d$/.test(e.key)) {
          submitDigit(e.key);
        } else if (e.key === 'Backspace') {
          submitBackspace();
        } else if (e.key === 'Escape' && onCancel) {
          onCancel();
        }
      } else if (e.key === 'Escape') {
        setMode('pin');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLocked, mode, submitDigit, submitBackspace, onCancel]);

  if (!isLocked || typeof document === 'undefined') return null;

  const openForgotMode = () => {
    clearPinTimers();
    enteredRef.current = '';
    setEntered('');
    setErrorMsg(null);
    setRecoveryError(null);
    setAnswerDraft('');
    setRecoveryCodeDraft('');
    setShowWipeConfirm(false);
    setWipeConfirmText('');
    setRecoveryMethod(hasSecurityQuestion ? 'question' : 'recovery');
    setMode('forgot');
  };

  const handleVerifyQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!answerDraft.trim()) {
      setRecoveryError('Masukkan jawaban pertanyaan keamanan terlebih dahulu.');
      return;
    }
    if (!verifySecurityAnswer(answerDraft, securityAnswerHash)) {
      setRecoveryError('Jawaban belum sesuai. Coba periksa kembali ejaan Anda.');
      return;
    }
    setRecoveryError(null);
    setNextRotatedRecoveryCode(undefined);
    setNewPinDraft('');
    setConfirmPinDraft('');
    setNewPinError(null);
    setMode('new_pin');
  };

  const handleVerifyRecoveryCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryCodeDraft.trim()) {
      setRecoveryError('Masukkan kode pemulihan terlebih dahulu.');
      return;
    }
    if (!verifyRecoveryCode(recoveryCodeDraft, recoveryCode)) {
      setRecoveryError(
        'Kode pemulihan tidak cocok. Pastikan formatnya benar (misal KG-XXXX-XXXX).'
      );
      return;
    }
    setRecoveryError(null);
    setNextRotatedRecoveryCode(generateRecoveryCode());
    setNewPinDraft('');
    setConfirmPinDraft('');
    setNewPinError(null);
    setCopiedNewCode(false);
    setMode('new_pin');
  };

  const handleSaveNewPin = (e: React.FormEvent) => {
    e.preventDefault();
    const pin1 = newPinDraft.replace(/\D/g, '').slice(0, 6);
    const pin2 = confirmPinDraft.replace(/\D/g, '').slice(0, 6);

    if (pin1.length !== 6) {
      setNewPinError('PIN baru harus terdiri dari 6 digit angka.');
      return;
    }
    if (pin1 !== pin2) {
      setNewPinError('Konfirmasi PIN baru tidak cocok.');
      return;
    }
    setNewPinError(null);
    if (onResetPinWithNewPin) {
      onResetPinWithNewPin(pin1, nextRotatedRecoveryCode);
    } else {
      onUnlock();
    }
  };

  const handleCopyRotatedCode = () => {
    if (!nextRotatedRecoveryCode) return;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(nextRotatedRecoveryCode);
    }
    setCopiedNewCode(true);
    window.setTimeout(() => setCopiedNewCode(false), 2000);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[80] h-[100dvh] w-full flex flex-col justify-between items-center px-5 sm:px-6 pt-[max(2rem,calc(var(--app-safe-top)+0.75rem))] sm:pt-12 pb-[max(1.5rem,var(--app-safe-bottom))] bg-white text-slate-900 select-none overflow-y-auto overscroll-none no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-lock-title"
    >
      {mode === 'pin' && (
        <>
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
                {isFaceIcon ? (
                  <ScanFace
                    className={`w-4 h-4 text-sky-600 ${
                      isVerifyingBio ? 'animate-pulse' : ''
                    }`}
                  />
                ) : (
                  <Fingerprint
                    className={`w-4 h-4 text-sky-600 ${
                      isVerifyingBio ? 'animate-pulse' : ''
                    }`}
                  />
                )}
                <span>
                  {isVerifyingBio
                    ? `Memindai ${biometricLabel}...`
                    : `Buka dengan ${biometricLabel}`}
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
                  onClick={() => submitDigit(item.digit)}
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

              <div aria-hidden="true" />
              <button
                type="button"
                onClick={() => submitDigit('0')}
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
                  aria-label={`Buka kunci dengan ${biometricLabel}`}
                  title={biometricLabel}
                  className="w-17 h-17 sm:w-[74px] sm:h-[74px] rounded-full bg-white hover:bg-sky-50 active:bg-sky-100 border border-slate-200 shadow-xs active:scale-[0.95] flex items-center justify-center text-sky-700 transition-all duration-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 cursor-pointer disabled:opacity-50"
                >
                  {isFaceIcon ? (
                    <ScanFace
                      className={`w-7 h-7 ${isVerifyingBio ? 'animate-pulse' : ''}`}
                    />
                  ) : (
                    <Fingerprint
                      className={`w-7 h-7 ${isVerifyingBio ? 'animate-pulse' : ''}`}
                    />
                  )}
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
            ) : (
              <button
                type="button"
                id="pin-forgot-trigger-btn"
                onClick={openForgotMode}
                className="px-3 py-2 rounded-xl text-sky-700 hover:text-sky-800 hover:bg-sky-50 active:opacity-70 transition-colors cursor-pointer"
              >
                Lupa PIN?
              </button>
            )}

            {entered.length > 0 ? (
              <button
                type="button"
                onClick={submitBackspace}
                className="px-3 py-2 rounded-xl text-slate-700 hover:text-sky-700 hover:bg-sky-50 active:opacity-70 transition-colors cursor-pointer"
              >
                Hapus
              </button>
            ) : onCancel ? (
              <button
                type="button"
                id="pin-forgot-trigger-btn"
                onClick={openForgotMode}
                className="px-3 py-2 rounded-xl text-sky-700 hover:text-sky-800 hover:bg-sky-50 active:opacity-70 transition-colors cursor-pointer"
              >
                Lupa PIN?
              </button>
            ) : (
              <span className="px-3 py-2 text-slate-300">Hapus</span>
            )}
          </div>
        </>
      )}

      {mode === 'forgot' && (
        <div className="w-full max-w-md my-auto py-4 space-y-5 select-text">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-200/80 text-sky-600 flex items-center justify-center mx-auto">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h2
              id="pin-lock-title"
              className="font-display text-lg sm:text-xl font-bold text-slate-900"
            >
              Pemulihan Lupa PIN
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto">
              {hasAnyRecoveryMethod
                ? 'Verifikasi identitas Anda melalui pertanyaan keamanan atau kode pemulihan untuk membuat PIN baru.'
                : 'Pertanyaan keamanan dan kode pemulihan belum diatur untuk PIN ini.'}
            </p>
          </div>

          {hasAnyRecoveryMethod && (
            <div className="bg-sky-50/50 border border-sky-200/80 rounded-2xl p-4 sm:p-5 space-y-4">
              {hasSecurityQuestion && hasRecoveryCode && (
                <div
                  role="tablist"
                  aria-label="Metode pemulihan PIN"
                  className="grid grid-cols-2 gap-1.5 p-1 bg-white border border-sky-200/80 rounded-xl"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={recoveryMethod === 'question'}
                    onClick={() => {
                      setRecoveryMethod('question');
                      setRecoveryError(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      recoveryMethod === 'question'
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-sky-900 hover:bg-sky-50'
                    }`}
                  >
                    <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Pertanyaan</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={recoveryMethod === 'recovery'}
                    onClick={() => {
                      setRecoveryMethod('recovery');
                      setRecoveryError(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      recoveryMethod === 'recovery'
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-sky-900 hover:bg-sky-50'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5 shrink-0" />
                    <span>Kode Pemulihan</span>
                  </button>
                </div>
              )}

              {recoveryMethod === 'question' && hasSecurityQuestion ? (
                <form onSubmit={handleVerifyQuestion} className="space-y-3">
                  <div className="p-3 bg-white border border-sky-200/70 rounded-xl">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-700 mb-1">
                      Pertanyaan Keamanan
                    </p>
                    <p className="text-xs sm:text-[13px] font-semibold text-slate-900 leading-snug">
                      {securityQuestion}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="pin-recovery-answer-input"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Jawaban Anda
                    </label>
                    <input
                      id="pin-recovery-answer-input"
                      type="text"
                      value={answerDraft}
                      onChange={(e) => {
                        setAnswerDraft(e.target.value);
                        setRecoveryError(null);
                      }}
                      placeholder="Masukkan jawaban keamanan..."
                      autoComplete="off"
                      className="w-full h-11 px-3.5 text-sm bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                    />
                  </div>

                  {recoveryError && (
                    <p role="alert" className="text-xs font-medium text-rose-600">
                      {recoveryError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full min-h-[44px] px-4 py-2.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors cursor-pointer"
                  >
                    Verifikasi Jawaban
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyRecoveryCode} className="space-y-3">
                  <div>
                    <label
                      htmlFor="pin-recovery-code-input"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Kode Pemulihan (Recovery Code)
                    </label>
                    <input
                      id="pin-recovery-code-input"
                      type="text"
                      value={recoveryCodeDraft}
                      onChange={(e) => {
                        setRecoveryCodeDraft(e.target.value.toUpperCase());
                        setRecoveryError(null);
                      }}
                      placeholder="Contoh: KG-4H7M-9P2X"
                      autoComplete="off"
                      className="w-full h-11 px-3.5 font-mono text-sm font-semibold tracking-wider uppercase bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Masukkan kode pemulihan yang Anda simpan saat membuat PIN.
                    </p>
                  </div>

                  {recoveryError && (
                    <p role="alert" className="text-xs font-medium text-rose-600">
                      {recoveryError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full min-h-[44px] px-4 py-2.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors cursor-pointer"
                  >
                    Verifikasi Kode Pemulihan
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Fallback Reset Data Lokal dengan Konfirmasi Ketat */}
          {onWipeDataAndResetPin && (
            <div className="pt-1">
              {!showWipeConfirm ? (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setShowWipeConfirm(true)}
                    className="text-xs font-medium text-slate-500 hover:text-rose-700 underline underline-offset-2 transition-colors cursor-pointer"
                  >
                    {hasAnyRecoveryMethod
                      ? 'Lupa jawaban & kode pemulihan?'
                      : 'Reset kunci & data lokal untuk membuka aplikasi'}
                  </button>
                </div>
              ) : (
                <div className="p-4 bg-rose-50/70 border border-rose-200 rounded-2xl space-y-3">
                  <div className="flex items-start gap-2 text-xs text-rose-900 leading-relaxed">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>
                      Demi keamanan data gaji Anda, membuka PIN tanpa verifikasi akan{' '}
                      <strong>menghapus seluruh data lokal</strong>. Data tetap bisa dipulihkan kembali jika Anda memiliki file Backup JSON.
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="pin-wipe-confirm-input"
                      className="block text-[11px] font-semibold text-rose-800 mb-1"
                    >
                      Ketik <span className="font-mono">RESET</span> untuk melanjutkan:
                    </label>
                    <input
                      id="pin-wipe-confirm-input"
                      type="text"
                      value={wipeConfirmText}
                      onChange={(e) => setWipeConfirmText(e.target.value)}
                      placeholder="Ketik RESET"
                      autoComplete="off"
                      className="w-full h-10 px-3 text-xs font-mono uppercase bg-white border border-rose-200 rounded-xl text-slate-900 focus:outline-none focus:border-rose-500"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={wipeConfirmText.trim().toUpperCase() !== 'RESET'}
                      onClick={() => onWipeDataAndResetPin()}
                      className="flex-1 min-h-[40px] px-3 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-45 disabled:cursor-not-allowed rounded-xl transition-colors cursor-pointer"
                    >
                      Hapus Data Lokal &amp; Buka
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowWipeConfirm(false);
                        setWipeConfirmText('');
                      }}
                      className="min-h-[40px] px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => setMode('pin')}
              className="min-h-[42px] px-4 py-2 text-xs font-semibold text-sky-700 hover:text-sky-900 hover:bg-sky-50 rounded-xl transition-colors cursor-pointer"
            >
              Kembali ke Layar PIN
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[42px] px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Tutup
              </button>
            )}
          </div>
        </div>
      )}

      {mode === 'new_pin' && (
        <div className="w-full max-w-md my-auto py-4 space-y-5 select-text">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h2
              id="pin-lock-title"
              className="font-display text-lg sm:text-xl font-bold text-slate-900"
            >
              Buat PIN Baru
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto">
              Verifikasi berhasil. Silakan atur PIN 6 digit baru untuk membuka aplikasi.
            </p>
          </div>

          <form
            onSubmit={handleSaveNewPin}
            className="bg-sky-50/50 border border-sky-200/80 rounded-2xl p-4 sm:p-5 space-y-3.5"
          >
            <div>
              <label
                htmlFor="pin-new-code-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                PIN Baru (6 Angka)
              </label>
              <input
                id="pin-new-code-input"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPinDraft}
                onChange={(e) => {
                  setNewPinDraft(e.target.value.replace(/\D/g, '').slice(0, 6));
                  setNewPinError(null);
                }}
                placeholder="••••••"
                className="w-full h-11 px-3.5 text-center font-mono text-base font-bold tracking-[0.4em] bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
              />
            </div>

            <div>
              <label
                htmlFor="pin-confirm-code-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Ulangi PIN Baru
              </label>
              <input
                id="pin-confirm-code-input"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={confirmPinDraft}
                onChange={(e) => {
                  setConfirmPinDraft(
                    e.target.value.replace(/\D/g, '').slice(0, 6)
                  );
                  setNewPinError(null);
                }}
                placeholder="••••••"
                className="w-full h-11 px-3.5 text-center font-mono text-base font-bold tracking-[0.4em] bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
              />
            </div>

            {nextRotatedRecoveryCode && (
              <div className="p-3 bg-white border border-emerald-200 rounded-xl space-y-1.5">
                <p className="text-[11px] font-semibold text-emerald-800">
                  Kode Pemulihan Baru Anda (Simpan di Tempat Aman):
                </p>
                <div className="flex items-center justify-between gap-2">
                  <code className="font-mono text-xs sm:text-sm font-bold text-slate-900 tracking-wider">
                    {nextRotatedRecoveryCode}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyRotatedCode}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    {copiedNewCode ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {newPinError && (
              <p role="alert" className="text-xs font-medium text-rose-600">
                {newPinError}
              </p>
            )}

            <button
              type="submit"
              className="w-full min-h-[44px] px-4 py-2.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors cursor-pointer"
            >
              Simpan PIN Baru &amp; Buka Aplikasi
            </button>
          </form>

          <div className="text-center">
            <button
              type="button"
              onClick={() => setMode('pin')}
              className="min-h-[42px] px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            >
              Batal
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
