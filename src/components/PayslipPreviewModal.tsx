import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  FileDown,
  Image,
  ImageDown,
  Printer,
  Scale,
  Share2,
  X,
} from 'lucide-react';
import {
  DeductionItem,
  IncomeCategory,
  IncomeItem,
  OvertimeConfig,
  PayslipProfile,
} from '../types/income';
import { PayslipDocument } from './PayslipDocument';
import { exportPayslipPDF, printPayslipPDF } from '../utils/payslipPdf';
import {
  downloadPayslipImage,
  shareOrDownloadPayslipImage,
} from '../utils/payslipImage';
import { useScrollLock } from '../hooks/useScrollLock';

interface PayslipPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDownloaded: () => void;
  onSharedImage?: (mode: 'shared' | 'downloaded') => void;
  onCompareWithHr?: () => void;
  periodLabel: string;
  monthKey: string;
  profile: PayslipProfile;
  items: IncomeItem[];
  deductions: DeductionItem[];
  overtimeConfig: OvertimeConfig;
  byCategory: Record<IncomeCategory, number>;
  baseSalary: number;
  fixedAllowances: number;
  fixedBase: number;
  totalBruto: number;
  taxableBruto: number;
  totalDeductions: number;
  totalNetto: number;
  holidayDates?: Set<string>;
}

export const PayslipPreviewModal: React.FC<PayslipPreviewModalProps> = ({
  isOpen,
  onClose,
  onDownloaded,
  onSharedImage,
  onCompareWithHr,
  periodLabel,
  monthKey,
  profile,
  items,
  deductions,
  overtimeConfig,
  byCategory,
  baseSalary,
  fixedAllowances,
  fixedBase,
  totalBruto,
  taxableBruto,
  totalDeductions,
  totalNetto,
  holidayDates,
}) => {
  useScrollLock(isOpen);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isDownloadingImage, setIsDownloadingImage] = useState(false);
  const [isSharingImage, setIsSharingImage] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!isOpen || typeof document === 'undefined') return null;

  const payslipPayload = {
    periodLabel,
    monthKey,
    profile,
    items,
    deductions,
    overtimeConfig,
    byCategory,
    baseSalary,
    fixedAllowances,
    fixedBase,
    totalBruto,
    taxableBruto,
    totalDeductions,
    totalNetto,
    holidayDates,
  };

  const handleDownloadPDF = async () => {
    if (isDownloadingPdf) return;
    setActionError(null);
    setActionSuccess(null);
    setIsDownloadingPdf(true);
    try {
      const result = await exportPayslipPDF(payslipPayload);
      setActionSuccess(
        result.savedPath
          ? `PDF berhasil disimpan di ${result.savedPath}`
          : `PDF slip gaji ${periodLabel} berhasil diunduh`
      );
      onDownloaded();
    } catch (err) {
      setActionError(
        err instanceof Error && err.message
          ? `Gagal mengunduh PDF: ${err.message}`
          : 'Gagal mengunduh file PDF slip gaji. Silakan coba lagi.'
      );
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleDownloadImage = async () => {
    if (isDownloadingImage) return;
    setActionError(null);
    setActionSuccess(null);
    setIsDownloadingImage(true);
    try {
      const result = await downloadPayslipImage(payslipPayload);
      setActionSuccess(
        result.savedPath
          ? `Gambar PNG berhasil disimpan di ${result.savedPath}`
          : `Gambar slip gaji ${periodLabel} (.png) berhasil diunduh`
      );
      onSharedImage?.('downloaded');
    } catch (err) {
      setActionError(
        err instanceof Error && err.message
          ? `Gagal mengunduh gambar: ${err.message}`
          : 'Gagal mengunduh gambar PNG slip gaji. Silakan coba lagi.'
      );
    } finally {
      setIsDownloadingImage(false);
    }
  };

  const handleShareImage = async () => {
    if (isSharingImage) return;
    setActionError(null);
    setActionSuccess(null);
    setIsSharingImage(true);
    try {
      const mode = await shareOrDownloadPayslipImage(payslipPayload);
      if (mode !== 'cancelled') {
        setActionSuccess(
          mode === 'shared'
            ? `Gambar slip gaji ${periodLabel} siap dibagikan`
            : `Gambar slip gaji ${periodLabel} (.png) berhasil diunduh`
        );
        onSharedImage?.(mode);
      }
    } catch {
      setActionError('Gagal menyiapkan gambar PNG slip gaji. Silakan coba lagi.');
    } finally {
      setIsSharingImage(false);
    }
  };

  const handlePrint = async () => {
    if (isPrinting) return;
    setActionError(null);
    setActionSuccess(null);
    setIsPrinting(true);
    try {
      const mode = await printPayslipPDF(payslipPayload);
      if (mode === 'shared') {
        setActionSuccess(
          'Pilih aplikasi penampil PDF atau layanan cetak untuk mencetak slip gaji.'
        );
      }
    } catch (err) {
      setActionError(
        err instanceof Error && err.message
          ? `Gagal mencetak: ${err.message}`
          : 'Fitur cetak tidak tersedia. Gunakan tombol "Unduh PDF" untuk mencetak.'
      );
    } finally {
      setIsPrinting(false);
    }
  };

  const hasProfileInfo = Boolean(
    profile.companyName.trim() ||
      profile.employeeName.trim() ||
      profile.employeeId.trim() ||
      profile.jobTitle.trim() ||
      profile.department.trim()
  );

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/50 backdrop-blur-xs no-print overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payslip-modal-title"
    >
      <div className="w-full max-w-[860px] max-h-[86dvh] sm:max-h-[88dvh] bg-[#F8FAFC] border border-sky-200/80 rounded-2xl shadow-xl flex flex-col overflow-hidden overscroll-contain">
        {/* Top Action Bar */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-white border-b border-sky-100 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="min-w-0">
            <h2
              id="payslip-modal-title"
              className="font-display text-sm sm:text-base font-semibold text-slate-900 leading-snug break-words"
            >
              Pratinjau Slip Gaji · {periodLabel}
            </h2>
            <p className="text-[11.5px] sm:text-xs text-slate-500 mt-0.5">
              Siap unduh PDF, unduh/bagikan PNG, atau cetak A4
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onCompareWithHr && (
              <button
                type="button"
                onClick={onCompareWithHr}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <Scale className="w-3.5 h-3.5 text-sky-600" />
                <span>Bandingkan Slip HR</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleShareImage()}
              disabled={isSharingImage}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-sky-800 bg-white hover:bg-sky-50 border border-sky-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              {isSharingImage ? (
                <Image className="w-3.5 h-3.5 text-sky-600 animate-pulse" />
              ) : (
                <Share2 className="w-3.5 h-3.5 text-sky-600" />
              )}
              <span>{isSharingImage ? 'Menyiapkan...' : 'Bagikan Gambar'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handlePrint()}
              disabled={isPrinting}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-sky-50 border border-sky-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Printer
                className={`w-3.5 h-3.5 text-sky-600 ${isPrinting ? 'animate-pulse' : ''}`}
              />
              <span>{isPrinting ? 'Menyiapkan...' : 'Cetak'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadImage()}
              disabled={isDownloadingImage}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <ImageDown
                className={`w-3.5 h-3.5 text-sky-600 ${
                  isDownloadingImage ? 'animate-pulse' : ''
                }`}
              />
              <span>{isDownloadingImage ? 'Menyimpan...' : 'Unduh Gambar'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadPDF()}
              disabled={isDownloadingPdf}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <FileDown
                className={`w-3.5 h-3.5 ${isDownloadingPdf ? 'animate-pulse' : ''}`}
              />
              <span>{isDownloadingPdf ? 'Menyimpan...' : 'Unduh PDF'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau slip gaji"
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-sky-50 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable A4 Preview Area */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-3 sm:p-6 space-y-3">
          {actionSuccess && (
            <div
              role="status"
              className="max-w-[780px] mx-auto px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span className="break-words">{actionSuccess}</span>
            </div>
          )}

          {actionError && (
            <div
              role="alert"
              className="max-w-[780px] mx-auto px-3.5 py-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700"
            >
              {actionError}
            </div>
          )}
          <div className="max-w-[780px] mx-auto shadow-sm rounded-xl">
            <PayslipDocument
              periodLabel={periodLabel}
              monthKey={monthKey}
              profile={profile}
              items={items}
              deductions={deductions}
              overtimeConfig={overtimeConfig}
              byCategory={byCategory}
              baseSalary={baseSalary}
              fixedAllowances={fixedAllowances}
              fixedBase={fixedBase}
              totalBruto={totalBruto}
              taxableBruto={taxableBruto}
              totalDeductions={totalDeductions}
              totalNetto={totalNetto}
              holidayDates={holidayDates}
            />
          </div>

          {!hasProfileInfo && (
            <p className="max-w-[780px] mx-auto text-[11.5px] text-slate-500 text-center">
              Tips: Tambahkan Nama Karyawan, Jabatan, NIK, atau Nama Perusahaan melalui{' '}
              <span className="font-medium text-sky-700">Pengaturan → Identitas Slip Gaji PDF</span>{' '}
              agar otomatis tercantum pada slip PDF.
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
