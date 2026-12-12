import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useScrollLock } from '../hooks/useScrollLock';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useScrollLock(showIOSGuide);

  useEffect(() => {
    if (!showIOSGuide) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowIOSGuide(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showIOSGuide]);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        title="Pasang aplikasi ke perangkat"
        aria-label="Install Aplikasi"
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{compact ? 'Install' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    const iosGuideModal =
      showIOSGuide && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-xs no-print overscroll-none"
              role="dialog"
              aria-modal="true"
              aria-labelledby="ios-install-guide-title"
            >
              <div
                className="fixed inset-0 touch-none overscroll-none"
                onClick={() => setShowIOSGuide(false)}
                aria-hidden="true"
              />

              <div className="relative w-full sm:max-w-md max-h-[88dvh] bg-white border border-sky-200/80 shadow-xl rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden overscroll-contain">
                {/* Sticky Header */}
                <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-sky-100/80 bg-sky-50/35 flex items-center justify-between gap-2.5 shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-sky-100 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
                      <Smartphone className="w-4 h-4" />
                    </span>
                    <h3
                      id="ios-install-guide-title"
                      className="font-display text-sm sm:text-base font-bold text-slate-900 leading-snug break-words"
                    >
                      Pasang di iPhone / iPad
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    aria-label="Tutup panduan"
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-white rounded-lg transition-colors shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Scrollable Body */}
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 space-y-3">
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Ikuti langkah singkat berikut di Safari agar Kalkulator GajiKu bisa dibuka langsung dari layar utama seperti aplikasi:
                  </p>

                  <ol className="text-xs sm:text-[13px] text-slate-700 space-y-2.5 leading-relaxed list-decimal list-inside">
                    <li className="break-words">
                      Ketuk tombol{' '}
                      <span className="inline-flex items-center gap-1 font-semibold text-sky-800">
                        <Share className="w-3.5 h-3.5 inline shrink-0" /> Bagikan (Share)
                      </span>{' '}
                      pada bilah browser Safari.
                    </li>
                    <li className="break-words">
                      Gulir ke bawah lalu pilih{' '}
                      <strong className="text-slate-900">
                        Tambah ke Layar Utama (Add to Home Screen)
                      </strong>
                      .
                    </li>
                    <li className="break-words">
                      Ketuk <strong className="text-slate-900">Tambah (Add)</strong> di pojok kanan atas untuk menyelesaikan pemasangan.
                    </li>
                  </ol>
                </div>

                {/* Sticky Footer with Safe-Area Support */}
                <div className="px-4 sm:px-5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:py-3.5 bg-slate-50/70 border-t border-sky-100 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    className="w-full min-h-[40px] py-2 text-xs sm:text-[13px] font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors"
                  >
                    Mengerti
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null;

    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Cara pasang di iPhone / iPad"
          aria-label="Pasang di iOS"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Install</span>
        </button>

        {iosGuideModal}
      </>
    );
  }

  return null;
};
