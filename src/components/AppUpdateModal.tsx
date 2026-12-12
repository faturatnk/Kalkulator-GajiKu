import React from 'react';
import {
  ArrowRight,
  Download,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  APP_CURRENT_BUILD,
  APP_CURRENT_VERSION,
  RemoteReleaseInfo,
  formatApkFileSize,
  formatReleasePublishedDate,
} from '../utils/appUpdateChecker';

interface AppUpdateModalProps {
  isOpen: boolean;
  release: RemoteReleaseInfo | null;
  onClose: () => void;
  onSkipVersion: (releaseKey: string) => void;
  onDownloadStarted?: () => void;
}

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  isOpen,
  release,
  onClose,
  onSkipVersion,
  onDownloadStarted,
}) => {
  if (!isOpen || !release) return null;

  const sizeLabel = formatApkFileSize(release.apkSizeBytes);
  const dateLabel = formatReleasePublishedDate(release.publishedAt);
  const currentLabel =
    APP_CURRENT_BUILD > 0
      ? `v${APP_CURRENT_VERSION} (Build #${APP_CURRENT_BUILD})`
      : `v${APP_CURRENT_VERSION}`;
  const nextLabel =
    release.buildNumber > 0
      ? `v${release.version} (Build #${release.buildNumber})`
      : `v${release.version}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-update-modal-title"
    >
      <div className="w-full sm:max-w-md bg-white border border-sky-200 rounded-t-3xl sm:rounded-2xl shadow-xl overflow-hidden animate-sheet-up">
        <div className="px-5 py-4 border-b border-sky-100 bg-sky-50/70 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="app-update-modal-title"
                className="font-display text-base font-bold text-slate-900 leading-tight"
              >
                Update Terbaru Tersedia
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Versi baru Kalkulator GajiKu siap diunduh
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup notifikasi update"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Version comparison */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                Terpasang Sekarang
              </p>
              <p className="text-xs font-semibold text-slate-700 mt-0.5">
                {currentLabel}
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-sky-500 shrink-0" />
            <div className="text-right">
              <p className="text-[11px] font-medium text-sky-600">
                Versi Terbaru
              </p>
              <p className="text-xs font-bold text-sky-800 mt-0.5">
                {nextLabel}
              </p>
            </div>
          </div>

          {(sizeLabel || dateLabel) && (
            <div className="flex items-center justify-between text-xs text-slate-500 px-0.5">
              <span>{dateLabel ? `Dirilis: ${dateLabel}` : 'Rilis Terbaru'}</span>
              {sizeLabel && (
                <span className="font-medium text-slate-700">
                  Ukuran APK: {sizeLabel}
                </span>
              )}
            </div>
          )}

          {release.changelog && (
            <div className="p-3.5 rounded-xl bg-sky-50/50 border border-sky-200/70 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                Catatan Pembaruan
              </p>
              <p className="text-xs text-slate-700 leading-relaxed">
                {release.changelog}
              </p>
            </div>
          )}

          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <p className="text-xs text-emerald-900 leading-relaxed">
              {release.isSignedRelease
                ? 'APK menggunakan kunci permanen — langsung instal menimpa aplikasi lama (Update) tanpa uninstall, data gaji tetap aman.'
                : 'Setelah selesai diunduh, buka file APK untuk memperbarui aplikasi. Disarankan mencadangkan data JSON terlebih dahulu di Pengaturan.'}
            </p>
          </div>

          <div className="space-y-2 pt-1">
            <a
              href={release.apkDownloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                onDownloadStarted?.();
                onClose();
              }}
              className="w-full h-11 px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl shadow-xs transition-colors"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Unduh &amp; Update APK Sekarang</span>
            </a>

            {release.htmlUrl && release.htmlUrl !== release.apkDownloadUrl && (
              <a
                href={release.htmlUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onClose}
                className="w-full h-9 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-sky-700 hover:text-sky-800 hover:bg-sky-50 rounded-xl transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span>Lihat Detail Rilis di GitHub</span>
              </a>
            )}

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
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                Nanti Saja
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
