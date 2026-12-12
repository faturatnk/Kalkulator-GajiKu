import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, HardDriveUpload, Trash2, X } from 'lucide-react';
import { useScrollLock } from '../hooks/useScrollLock';

interface ConfirmDeleteModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  itemName?: string;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  isOpen,
  title,
  message,
  itemName,
  confirmLabel = 'Ya, Hapus',
  tone = 'danger',
  onCancel,
  onConfirm,
}) => {
  useScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen || typeof document === 'undefined') return null;

  const isPrimary = tone === 'primary';

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs no-print overscroll-none"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-title"
      aria-describedby="confirm-delete-desc"
    >
      <div
        className="fixed inset-0 touch-none overscroll-none"
        onClick={onCancel}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-md max-h-[85dvh] bg-white border border-sky-200/80 shadow-xl rounded-2xl flex flex-col overflow-hidden overscroll-contain">
        <div
          className={`px-4 sm:px-5 py-3.5 sm:py-4 border-b border-sky-100 flex items-center justify-between gap-3 shrink-0 ${
            isPrimary ? 'bg-sky-50/60' : 'bg-rose-50/50'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                isPrimary
                  ? 'bg-sky-100 border-sky-200'
                  : 'bg-rose-100 border-rose-200'
              }`}
            >
              {isPrimary ? (
                <HardDriveUpload className="w-4 h-4 text-sky-700" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              )}
            </div>
            <h2
              id="confirm-delete-title"
              className="font-display text-sm sm:text-base font-bold text-slate-900 leading-snug break-words"
            >
              {title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup konfirmasi"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-white rounded-lg transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 space-y-3">
          <p
            id="confirm-delete-desc"
            className="text-xs sm:text-[13.5px] text-slate-600 leading-relaxed"
          >
            {message}
          </p>

          {itemName && (
            <div className="px-3.5 py-2.5 bg-sky-50/70 border border-sky-200/70 rounded-xl text-xs sm:text-[13px] font-semibold text-slate-900 break-words">
              {itemName}
            </div>
          )}
        </div>

        <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-slate-50/70 border-t border-sky-100 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-xs sm:text-[13px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors"
          >
            Tidak, Batal
          </button>
          <button
            type="button"
            onClick={() => {
              onCancel();
              onConfirm();
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-[13px] font-semibold text-white rounded-xl transition-colors shadow-xs ${
              isPrimary
                ? 'bg-sky-600 hover:bg-sky-700'
                : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            {isPrimary ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
