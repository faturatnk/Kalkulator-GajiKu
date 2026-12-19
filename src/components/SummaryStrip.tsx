import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  History,
  RotateCcw,
} from 'lucide-react';
import { formatCompactIDR, formatIDR } from '../utils/formatters';
import { BlueCardBackdrop } from './BlueCardBackdrop';

export interface SummaryMonthOption {
  monthKey: string;
  label: string;
  shortLabel: string;
  isCurrent?: boolean;
}

interface SummaryStripProps {
  periodLabel: string;
  cutoffRangeLabel?: string;
  totalBruto: number;
  overtimePay: number;
  overtimeHours: number;
  totalDeductions: number;
  totalNetto: number;
  activeCount: number;
  overtimeSharePct: number;
  defaultHideAmounts?: boolean;
  compactNumbers?: boolean;
  hideAmounts?: boolean;
  onToggleHideAmounts?: () => void;
  onSaveMonth: () => void;
  onOpenPayslipModal: () => void;
  isPreviewMode?: boolean;
  monthOptions?: SummaryMonthOption[];
  selectedMonthKey?: string;
  onSelectMonthKey?: (monthKey: string) => void;
  canGoPrevMonth?: boolean;
  canGoNextMonth?: boolean;
  prevMonthLabel?: string;
  nextMonthLabel?: string;
  onGoPrevMonth?: () => void;
  onGoNextMonth?: () => void;
  onResetToCurrentMonth?: () => void;
  onOpenInHistory?: () => void;
}

export const SummaryStrip: React.FC<SummaryStripProps> = ({
  periodLabel,
  cutoffRangeLabel,
  totalBruto,
  overtimePay,
  overtimeHours,
  totalDeductions,
  totalNetto,
  activeCount,
  overtimeSharePct,
  defaultHideAmounts = false,
  compactNumbers = false,
  hideAmounts: controlledHideAmounts,
  onToggleHideAmounts,
  onSaveMonth,
  onOpenPayslipModal,
  isPreviewMode = false,
  monthOptions = [],
  selectedMonthKey,
  onSelectMonthKey,
  canGoPrevMonth = false,
  canGoNextMonth = false,
  prevMonthLabel,
  nextMonthLabel,
  onGoPrevMonth,
  onGoNextMonth,
  onResetToCurrentMonth,
  onOpenInHistory,
}) => {
  const [internalHideAmounts, setInternalHideAmounts] = useState(defaultHideAmounts);
  const [isMonthMenuOpen, setIsMonthMenuOpen] = useState(false);
  const monthMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setInternalHideAmounts(defaultHideAmounts);
  }, [defaultHideAmounts]);

  useEffect(() => {
    if (!isMonthMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        monthMenuRef.current &&
        !monthMenuRef.current.contains(e.target as Node)
      ) {
        setIsMonthMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMonthMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isMonthMenuOpen]);

  const hideAmounts =
    typeof controlledHideAmounts === 'boolean'
      ? controlledHideAmounts
      : internalHideAmounts;

  const handleTogglePrivacy = () => {
    if (onToggleHideAmounts) {
      onToggleHideAmounts();
    } else {
      setInternalHideAmounts((prev) => !prev);
    }
  };

  const deductionRatio =
    totalBruto > 0
      ? ((totalDeductions / totalBruto) * 100).toFixed(1).replace('.', ',')
      : '0,0';

  const maskCurrency = (value: string) => (hideAmounts ? 'Rp ••••••••' : value);

  return (
    <section
      aria-label="Ringkasan Pendapatan Bulanan"
      className="bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-2xl"
    >
      {/* Focal Digital Payroll Card Hero ala m-Banking */}
      <div className="relative rounded-t-2xl px-5 sm:px-8 py-6 sm:py-7 bg-gradient-to-br from-sky-500 via-sky-600 to-sky-800 text-white">
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-t-2xl">
          <BlueCardBackdrop variant="hero" />
        </div>

        <div className="relative flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2.5 min-w-0 flex-1">
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-sky-100/90 font-medium min-w-0">
                <span className="font-semibold text-white">Kalkulator GajiKu</span>
                <span className="text-sky-300/75" aria-hidden="true">
                  ·
                </span>
                <span>
                  Periode {periodLabel}
                  {cutoffRangeLabel ? ` (${cutoffRangeLabel})` : ''}
                </span>
              </div>

              <button
                type="button"
                onClick={handleTogglePrivacy}
                aria-label={
                  hideAmounts ? 'Tampilkan nominal gaji' : 'Sembunyikan nominal gaji'
                }
                title={hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
                className="sm:hidden inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-xl bg-white/15 hover:bg-white/25 text-sky-50 transition-colors shrink-0 no-print"
              >
                {hideAmounts ? (
                  <Eye className="w-4 h-4" />
                ) : (
                  <EyeOff className="w-4 h-4" />
                )}
              </button>
            </div>

            <div>
              <p className="text-xs font-medium text-sky-100/85">
                Pendapatan Bersih (Take-Home Pay)
              </p>
              <div className="mt-1 flex items-center gap-3">
                <p className="font-mono text-[26px] sm:text-[38px] leading-tight font-bold tracking-tight text-white tabular-nums break-words">
                  {maskCurrency(formatIDR(totalNetto))}
                </p>
                <button
                  type="button"
                  onClick={handleTogglePrivacy}
                  aria-label={
                    hideAmounts ? 'Tampilkan nominal gaji' : 'Sembunyikan nominal gaji'
                  }
                  title={hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
                  className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 text-sky-50 transition-colors shrink-0 no-print"
                >
                  {hideAmounts ? (
                    <Eye className="w-4 h-4" />
                  ) : (
                    <EyeOff className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Sub-metrik Bruto & Potongan (nominal penuh secara default, ringkas jika diaktifkan) */}
            <div className="pt-2.5 mt-1 border-t border-white/15 flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs">
              <div>
                <span className="text-sky-200/95">Bruto: </span>
                <strong className="font-mono text-white tabular-nums">
                  {hideAmounts
                    ? 'Rp •••••'
                    : compactNumbers
                    ? formatCompactIDR(totalBruto)
                    : formatIDR(totalBruto)}
                </strong>
              </div>
              <div>
                <span className="text-sky-200/95">Potongan: </span>
                <strong className="font-mono text-rose-100 tabular-nums">
                  {hideAmounts
                    ? 'Rp •••••'
                    : totalDeductions > 0
                    ? `-${
                        compactNumbers
                          ? formatCompactIDR(totalDeductions)
                          : formatIDR(totalDeductions)
                      }`
                    : formatIDR(0)}
                </strong>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 no-print">
            {isPreviewMode ? (
              <>
                {onResetToCurrentMonth && (
                  <button
                    type="button"
                    onClick={onResetToCurrentMonth}
                    className="flex-1 sm:flex-initial min-w-[165px] inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-white/18 hover:bg-white/28 backdrop-blur-md rounded-xl transition-colors text-center leading-tight cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4 text-sky-100 shrink-0" />
                    <span>Kembali ke Bulan Ini</span>
                  </button>
                )}

                {onOpenInHistory && (
                  <button
                    type="button"
                    onClick={onOpenInHistory}
                    className="flex-1 sm:flex-initial min-w-[140px] inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-sky-900 bg-white/95 hover:bg-white backdrop-blur-md rounded-xl transition-colors text-center leading-tight shadow-[0_4px_12px_-3px_rgba(12,74,110,0.2)] whitespace-nowrap cursor-pointer"
                  >
                    <History className="w-4 h-4 text-sky-700 shrink-0" />
                    <span>Lihat di Riwayat</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onSaveMonth}
                  className="flex-1 sm:flex-initial min-w-[165px] inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-white/18 hover:bg-white/28 backdrop-blur-md rounded-xl transition-colors text-center leading-tight"
                >
                  <BookmarkPlus className="w-4 h-4 text-sky-100 shrink-0" />
                  <span>Simpan {periodLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenPayslipModal}
                  className="flex-1 sm:flex-initial min-w-[140px] inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-sky-900 bg-white/95 hover:bg-white backdrop-blur-md rounded-xl transition-colors text-center leading-tight shadow-[0_4px_12px_-3px_rgba(12,74,110,0.2)] whitespace-nowrap"
                >
                  <FileText className="w-4 h-4 text-sky-700 shrink-0" />
                  <span>Cetak Slip PDF</span>
                </button>
              </>
            )}
          </div>
        </div>

        {(monthOptions.length > 1 || canGoPrevMonth || canGoNextMonth) && (
          <div className="relative mt-5 pt-3.5 border-t border-white/15 flex items-center justify-between gap-3 no-print">
            <div ref={monthMenuRef} className="relative min-w-0">
              <button
                type="button"
                onClick={() => setIsMonthMenuOpen((prev) => !prev)}
                aria-expanded={isMonthMenuOpen}
                aria-haspopup="listbox"
                className="inline-flex items-center gap-2 min-h-[36px] px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white transition-colors cursor-pointer max-w-full"
              >
                <CalendarDays className="w-3.5 h-3.5 text-sky-100 shrink-0" />
                <span className="text-xs font-semibold truncate">{periodLabel}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-sky-100/90 shrink-0 transition-transform duration-150 ${
                    isMonthMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isMonthMenuOpen && monthOptions.length > 0 && (
                <div
                  role="listbox"
                  aria-label="Pilih bulan tampilan ringkasan"
                  className="absolute left-0 top-full mt-2 z-30 w-60 max-h-64 overflow-y-auto rounded-2xl bg-white text-slate-800 shadow-[0_14px_34px_-8px_rgba(15,23,42,0.22)] p-1.5 space-y-0.5"
                >
                  {monthOptions.map((opt) => {
                    const isActive = opt.monthKey === selectedMonthKey;
                    return (
                      <button
                        key={opt.monthKey}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onClick={() => {
                          onSelectMonthKey?.(opt.monthKey);
                          setIsMonthMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-sky-50 text-sky-900 font-semibold'
                            : 'text-slate-700 hover:bg-slate-50 font-medium'
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        <span className="inline-flex items-center gap-1.5 shrink-0">
                          {opt.isCurrent && (
                            <span className="text-[10px] font-semibold text-sky-700 bg-sky-100/80 px-1.5 py-0.5 rounded-md">
                              Saat ini
                            </span>
                          )}
                          {isActive && (
                            <Check className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={!canGoPrevMonth}
                onClick={() => {
                  setIsMonthMenuOpen(false);
                  onGoPrevMonth?.();
                }}
                aria-label={
                  prevMonthLabel
                    ? `Lihat bulan sebelumnya (${prevMonthLabel})`
                    : 'Lihat bulan sebelumnya'
                }
                title={
                  prevMonthLabel
                    ? `Sebelumnya: ${prevMonthLabel}`
                    : 'Tidak ada bulan sebelumnya'
                }
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white disabled:opacity-30 transition-colors cursor-pointer disabled:cursor-default"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                disabled={!canGoNextMonth}
                onClick={() => {
                  setIsMonthMenuOpen(false);
                  onGoNextMonth?.();
                }}
                aria-label={
                  nextMonthLabel
                    ? `Lihat bulan berikutnya (${nextMonthLabel})`
                    : 'Lihat bulan berikutnya'
                }
                title={
                  nextMonthLabel
                    ? `Berikutnya: ${nextMonthLabel}`
                    : 'Sudah di bulan saat ini'
                }
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white disabled:opacity-30 transition-colors cursor-pointer disabled:cursor-default"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Supporting 3-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-5 p-4 sm:px-8 sm:py-5 bg-white rounded-b-2xl">
        <div className="px-3.5 py-3 sm:p-0 rounded-xl bg-slate-50/75 sm:bg-transparent">
          <p className="text-xs font-medium text-slate-500">
            Pendapatan Kotor (Bruto)
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
            {maskCurrency(formatIDR(totalBruto))}
          </p>
          <p className="mt-0.5 text-[11.5px] text-slate-500 tabular-nums">
            {activeCount} sumber aktif
          </p>
        </div>

        <div className="px-3.5 py-3 sm:p-0 rounded-xl bg-slate-50/75 sm:bg-transparent">
          <p className="text-xs font-medium text-slate-500">Total Upah Lembur</p>
          <p className="mt-1 font-mono text-lg font-bold text-sky-800 tabular-nums">
            {maskCurrency(formatIDR(overtimePay))}
          </p>
          <p className="mt-0.5 text-[11.5px] text-slate-500 tabular-nums">
            {overtimeHours} jam · {overtimeSharePct.toFixed(1).replace('.', ',')}% dari bruto
          </p>
        </div>

        <div className="px-3.5 py-3 sm:p-0 rounded-xl bg-slate-50/75 sm:bg-transparent">
          <p className="text-xs font-medium text-slate-500">
            Total Potongan &amp; Pajak
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-rose-600 tabular-nums">
            {hideAmounts
              ? 'Rp ••••••••'
              : totalDeductions > 0
              ? `-${formatIDR(totalDeductions)}`
              : formatIDR(0)}
          </p>
          <p className="mt-0.5 text-[11.5px] text-slate-500 tabular-nums">
            {deductionRatio}% dari total bruto
          </p>
        </div>
      </div>
    </section>
  );
};
