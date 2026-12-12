import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  APP_CURRENT_VERSION,
  RemoteReleaseInfo,
  formatApkFileSize,
  formatReleasePublishedDate,
} from '../utils/appUpdateChecker';
import {
  ApkDownloadProgress,
  cancelNativeInAppApkDownload,
  downloadApkInBrowserWithProgress,
  installSavedNativeApk,
  openAndroidInstallPermissionSettings,
  startNativeInAppApkUpdate,
  supportsNativeInAppApkUpdate,
} from '../utils/inAppApkUpdater';
import { BlueCardBackdrop } from './BlueCardBackdrop';
import { useScrollLock } from '../hooks/useScrollLock';

interface AppUpdateModalProps {
  isOpen: boolean;
  release: RemoteReleaseInfo | null;
  onClose: () => void;
  onSkipVersion: (releaseKey: string) => void;
  onDownloadStarted?: () => void;
}

type UpdateStage =
  | 'idle'
  | 'downloading'
  | 'installing'
  | 'ready'
  | 'needs_permission'
  | 'error';

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  isOpen,
  release,
  onClose,
  onSkipVersion,
  onDownloadStarted,
}) => {
  const [stage, setStage] = useState<UpdateStage>('idle');
  const [progress, setProgress] = useState<ApkDownloadProgress>({
    percent: 0,
    bytesDownloaded: 0,
    totalBytes: 0,
  });
  const [savedApkPath, setSavedApkPath] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const abortControllerRef = useRef<AbortController | null>(null);
  const isNativeUpdater = supportsNativeInAppApkUpdate();

  useScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      setStage('idle');
      setProgress({ percent: 0, bytesDownloaded: 0, totalBytes: 0 });
      setSavedApkPath(null);
      setErrorMessage('');
    }
  }, [isOpen, release?.releaseKey]);

  if (!isOpen || !release || typeof document === 'undefined') return null;

  const sizeLabel = formatApkFileSize(release.apkSizeBytes);
  const dateLabel = formatReleasePublishedDate(release.publishedAt);
  const currentLabel = `v${APP_CURRENT_VERSION}`;
  const nextLabel = `v${release.version}`;

  const downloadedLabel = formatApkFileSize(progress.bytesDownloaded);
  const totalLabel = formatApkFileSize(
    progress.totalBytes || release.apkSizeBytes
  );
  const percentClamped = Math.max(0, Math.min(100, Math.round(progress.percent)));
  const ringRadius = 36;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (percentClamped / 100) * ringCircumference;

  const handleStartDownload = async () => {
    setErrorMessage('');
    setSavedApkPath(null);
    setProgress({
      percent: 0,
      bytesDownloaded: 0,
      totalBytes: release.apkSizeBytes || 0,
    });
    setStage('downloading');
    onDownloadStarted?.();

    if (isNativeUpdater) {
      try {
        const result = await startNativeInAppApkUpdate(
          release.apkDownloadUrl,
          release.apkFileName,
          release.apkSizeBytes,
          (p) => setProgress(p)
        );
        if (result.status === 'cancelled') {
          setStage('idle');
          return;
        }
        if (result.filePath) {
          setSavedApkPath(result.filePath);
        }
        if (result.status === 'needs_permission') {
          setStage('needs_permission');
        } else {
          setStage('installing');
        }
      } catch (err) {
        setErrorMessage(
          err instanceof Error && err.message
            ? err.message
            : 'Gagal mengunduh file APK pembaruan.'
        );
        setStage('error');
      }
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      await downloadApkInBrowserWithProgress(
        release.apkDownloadUrl,
        release.apkFileName,
        release.apkSizeBytes,
        (p) => setProgress(p),
        controller.signal
      );
      setStage('ready');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStage('idle');
        return;
      }
      setErrorMessage(
        err instanceof Error && err.message
          ? err.message
          : 'Unduhan langsung diblokir oleh jaringan. Anda tetap dapat mengunduh lewat browser.'
      );
      setStage('error');
    } finally {
      abortControllerRef.current = null;
    }
  };

  const handleCancelDownload = async () => {
    if (isNativeUpdater) {
      await cancelNativeInAppApkDownload();
    } else {
      abortControllerRef.current?.abort();
    }
    setStage('idle');
  };

  const handleInstallSaved = async () => {
    if (!savedApkPath) {
      void handleStartDownload();
      return;
    }
    try {
      const result = await installSavedNativeApk(savedApkPath);
      if (result.status === 'needs_permission') {
        setStage('needs_permission');
      } else {
        setStage('installing');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error && err.message
          ? err.message
          : 'Gagal membuka pemasang Android.'
      );
      setStage('error');
    }
  };

  const handleCloseModal = () => {
    if (stage === 'downloading') return;
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-5 bg-slate-900/50 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-update-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleCloseModal();
        }
      }}
    >
      <div className="w-full max-w-[400px] bg-white rounded-3xl ring-1 ring-sky-100 shadow-[0_24px_60px_-15px_rgba(2,132,199,0.34),0_10px_28px_-10px_rgba(29,99,255,0.18)] overflow-hidden">
        {/* Header bertema biru serasi Kalkulator GajiKu */}
        <div className="relative overflow-hidden px-5 py-4 bg-gradient-to-br from-[#1D63FF] via-[#0284C7] to-[#0EA5E9] text-white flex items-start justify-between gap-3">
          <BlueCardBackdrop variant="compact" />
          <div className="relative z-10 flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/18 border border-white/30 text-white flex items-center justify-center shrink-0">
              {stage === 'downloading' ? (
                <Download className="w-5 h-5 animate-bounce" />
              ) : stage === 'ready' || stage === 'installing' ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <Sparkles className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="app-update-modal-title"
                className="font-display text-[15px] sm:text-base font-bold text-white leading-tight"
              >
                {stage === 'downloading'
                  ? 'Mengunduh Pembaruan'
                  : stage === 'installing' || stage === 'ready'
                  ? 'Pembaruan Siap'
                  : stage === 'needs_permission'
                  ? 'Izin Pemasangan'
                  : stage === 'error'
                  ? 'Gagal Mengunduh'
                  : 'Update Terbaru Tersedia'}
              </h2>
              <p className="text-xs text-sky-100 mt-0.5 truncate">
                {stage === 'downloading'
                  ? `Kalkulator GajiKu ${nextLabel}`
                  : 'Versi baru Kalkulator GajiKu siap dipasang'}
              </p>
            </div>
          </div>

          {stage !== 'downloading' && (
            <button
              type="button"
              onClick={handleCloseModal}
              aria-label="Tutup notifikasi update"
              className="relative z-10 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body */}
        {stage === 'idle' && (
          <div className="p-5 space-y-4">
            {/* Version comparison */}
            <div className="p-3.5 rounded-2xl bg-sky-50/60 border border-sky-100 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-medium text-slate-500">
                  Terpasang Sekarang
                </p>
                <p className="text-xs font-semibold text-slate-800 mt-0.5 tabular-nums">
                  {currentLabel}
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-sky-600 shrink-0" />
              <div className="text-right">
                <p className="text-[11px] font-medium text-sky-600">
                  Versi Terbaru
                </p>
                <p className="text-xs font-bold text-sky-800 mt-0.5 tabular-nums">
                  {nextLabel}
                </p>
              </div>
            </div>

            {(sizeLabel || dateLabel) && (
              <div className="flex items-center justify-between text-xs text-slate-500 px-0.5">
                <span>{dateLabel ? `Dirilis: ${dateLabel}` : 'Rilis Terbaru'}</span>
                {sizeLabel && (
                  <span className="font-medium text-slate-700 tabular-nums">
                    Ukuran APK: {sizeLabel}
                  </span>
                )}
              </div>
            )}

            {release.changelog && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                <p className="text-[11px] font-bold tracking-wide text-sky-700">
                  Catatan Pembaruan
                </p>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {release.changelog}
                </p>
              </div>
            )}

            <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <p className="text-xs text-emerald-900 leading-relaxed">
                {release.isSignedRelease
                  ? 'APK resmi bertanda tangan permanen — langsung memperbarui aplikasi tanpa menghapus data gaji Anda.'
                  : 'File APK diunduh langsung di dalam aplikasi agar lebih cepat dan praktis.'}
              </p>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => void handleStartDownload()}
                className="w-full h-11 px-4 inline-flex items-center justify-center gap-2 text-xs sm:text-[13px] font-semibold text-white bg-gradient-to-r from-[#1D63FF] via-[#0284C7] to-[#0EA5E9] hover:opacity-95 rounded-xl shadow-[0_10px_22px_-8px_rgba(2,132,199,0.5)] transition-opacity cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Unduh &amp; Update Sekarang</span>
              </button>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onSkipVersion(release.releaseKey)}
                  className="px-3 py-2 text-xs font-medium text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                >
                  Lewati Versi Ini
                </button>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Nanti Saja
                </button>
              </div>
            </div>
          </div>
        )}

        {stage === 'downloading' && (
          <div className="p-6 flex flex-col items-center text-center space-y-4">
            {/* Circular Progress Ring */}
            <div className="relative w-24 h-24 flex items-center justify-center">
              <svg className="w-24 h-24 -rotate-90" viewBox="0 0 88 88">
                <circle
                  cx="44"
                  cy="44"
                  r={ringRadius}
                  fill="none"
                  stroke="#E0F2FE"
                  strokeWidth="7"
                />
                <circle
                  cx="44"
                  cy="44"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#update-progress-grad)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-[stroke-dashoffset] duration-150 ease-out"
                />
                <defs>
                  <linearGradient
                    id="update-progress-grad"
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor="#1D63FF" />
                    <stop offset="50%" stopColor="#0284C7" />
                    <stop offset="100%" stopColor="#0EA5E9" />
                  </linearGradient>
                </defs>
              </svg>
              <span className="absolute font-display text-xl font-bold text-sky-900 tabular-nums">
                {percentClamped}%
              </span>
            </div>

            <div className="w-full space-y-2">
              <div className="w-full h-2.5 bg-sky-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#1D63FF] via-[#0284C7] to-[#0EA5E9] rounded-full transition-[width] duration-150 ease-out"
                  style={{ width: `${percentClamped}%` }}
                />
              </div>
              <p className="text-xs font-semibold text-slate-800 tabular-nums">
                {downloadedLabel
                  ? totalLabel
                    ? `${downloadedLabel} / ${totalLabel}`
                    : `${downloadedLabel} terunduh`
                  : 'Menghubungkan ke server rilis...'}
              </p>
              <p className="text-[11.5px] text-slate-500 leading-relaxed max-w-[30ch] mx-auto">
                Proses unduhan berjalan langsung di dalam aplikasi. Mohon tunggu sebentar.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleCancelDownload()}
              className="w-full h-10 px-4 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
            >
              Batalkan Unduhan
            </button>
          </div>
        )}

        {(stage === 'installing' || stage === 'ready') && (
          <div className="p-6 flex flex-col items-center text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-1.5">
              <h3 className="font-display text-base font-bold text-slate-900">
                {stage === 'installing'
                  ? 'Unduhan Selesai — Membuka Pemasang'
                  : 'File APK Berhasil Diunduh'}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed max-w-[32ch] mx-auto">
                {isNativeUpdater
                  ? 'Konfirmasi pemasangan Android akan muncul otomatis. Jika belum muncul, tekan tombol di bawah.'
                  : `File ${release.apkFileName} sudah selesai diunduh. Buka file tersebut untuk memperbarui aplikasi.`}
              </p>
            </div>

            <div className="w-full space-y-2 pt-1">
              {isNativeUpdater && (
                <button
                  type="button"
                  onClick={() => void handleInstallSaved()}
                  className="w-full h-11 px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1D63FF] via-[#0284C7] to-[#0EA5E9] hover:opacity-95 rounded-xl shadow-[0_10px_22px_-8px_rgba(2,132,199,0.5)] transition-opacity cursor-pointer"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Pasang Update Sekarang</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleCloseModal}
                className="w-full h-10 px-4 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        )}

        {stage === 'needs_permission' && (
          <div className="p-6 flex flex-col items-center text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
              <ShieldAlert className="w-8 h-8" />
            </div>

            <div className="space-y-1.5">
              <h3 className="font-display text-base font-bold text-slate-900">
                Aktifkan Izin Instal Aplikasi
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed max-w-[34ch] mx-auto">
                File update sudah selesai diunduh. Aktifkan izin{' '}
                <strong>Izinkan dari sumber ini</strong> pada pengaturan Android agar pembaruan dapat langsung dipasang.
              </p>
            </div>

            <div className="w-full space-y-2 pt-1">
              <button
                type="button"
                onClick={() => void handleInstallSaved()}
                className="w-full h-11 px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1D63FF] via-[#0284C7] to-[#0EA5E9] hover:opacity-95 rounded-xl shadow-[0_10px_22px_-8px_rgba(2,132,199,0.5)] transition-opacity cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Sudah Diizinkan, Pasang Sekarang</span>
              </button>
              <button
                type="button"
                onClick={() => void openAndroidInstallPermissionSettings()}
                className="w-full h-10 px-4 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors cursor-pointer"
              >
                Buka Pengaturan Izin Android
              </button>
            </div>
          </div>
        )}

        {stage === 'error' && (
          <div className="p-6 flex flex-col items-center text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
              <ShieldAlert className="w-8 h-8" />
            </div>

            <div className="space-y-1.5">
              <h3 className="font-display text-base font-bold text-slate-900">
                Unduhan Tidak Dapat Dilanjutkan
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed max-w-[34ch] mx-auto">
                {errorMessage ||
                  'Terjadi kendala saat mengunduh pembaruan di dalam aplikasi.'}
              </p>
            </div>

            <div className="w-full space-y-2 pt-1">
              <button
                type="button"
                onClick={() => void handleStartDownload()}
                className="w-full h-11 px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold text-white bg-gradient-to-r from-[#1D63FF] via-[#0284C7] to-[#0EA5E9] hover:opacity-95 rounded-xl shadow-[0_10px_22px_-8px_rgba(2,132,199,0.5)] transition-opacity cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 shrink-0" />
                <span>Coba Unduh Ulang</span>
              </button>
              <a
                href={release.apkDownloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleCloseModal}
                className="w-full h-10 px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span>Unduh Lewat Browser</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
