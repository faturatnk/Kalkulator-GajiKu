import React, { useEffect, useState } from 'react';
import { BookmarkPlus, Eye, EyeOff, FileText } from 'lucide-react';
import { formatCompactIDR, formatIDR } from '../utils/formatters';
import { BlueCardBackdrop } from './BlueCardBackdrop';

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
}) => {
  const [internalHideAmounts, setInternalHideAmounts] = useState(defaultHideAmounts);

  useEffect(() => {
    setInternalHideAmounts(defaultHideAmounts);
  }, [defaultHideAmounts]);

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
      className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden"
    >
      {/* Focal Digital Payroll Card Hero ala m-Banking */}
      <div className="relative overflow-hidden px-5 sm:px-8 py-6 sm:py-7 bg-gradient-to-br from-sky-500 via-sky-600 to-sky-800 text-white">
        <BlueCardBackdrop variant="hero" />

        <div className="relative flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2.5 min-w-0 flex-1">
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-sky-100/90 font-medium">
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
                className="sm:hidden inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-sky-50 transition-colors shrink-0 no-print"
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
                  className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-sky-50 transition-colors shrink-0 no-print"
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
            <button
              type="button"
              onClick={onSaveMonth}
              className="flex-1 sm:flex-initial min-w-[165px] inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-white/18 hover:bg-white/28 backdrop-blur-md border border-white/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] rounded-xl transition-colors text-center leading-tight"
            >
              <BookmarkPlus className="w-4 h-4 text-sky-100 shrink-0" />
              <span>Simpan {periodLabel}</span>
            </button>

            <button
              type="button"
              onClick={onOpenPayslipModal}
              className="flex-1 sm:flex-initial min-w-[140px] inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-sky-900 bg-white/92 hover:bg-white backdrop-blur-md border border-white/90 rounded-xl transition-colors text-center leading-tight shadow-[inset_0_1px_0_rgba(255,255,255,1),0_4px_12px_-3px_rgba(12,74,110,0.22)] whitespace-nowrap"
            >
              <FileText className="w-4 h-4 text-sky-700 shrink-0" />
              <span>Cetak Slip PDF</span>
            </button>
          </div>
        </div>
      </div>

      {/* Supporting 3-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-sky-100/80 bg-white/45">
        <div className="px-5 sm:px-8 py-4 sm:py-5">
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

        <div className="px-5 sm:px-8 py-4 sm:py-5">
          <p className="text-xs font-medium text-slate-500">Total Upah Lembur</p>
          <p className="mt-1 font-mono text-lg font-bold text-sky-800 tabular-nums">
            {maskCurrency(formatIDR(overtimePay))}
          </p>
          <p className="mt-0.5 text-[11.5px] text-slate-500 tabular-nums">
            {overtimeHours} jam · {overtimeSharePct.toFixed(1).replace('.', ',')}% dari bruto
          </p>
        </div>

        <div className="px-5 sm:px-8 py-4 sm:py-5">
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
