import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileDown,
  Image,
  Pencil,
  Scale,
  Share2,
  Trash2,
} from 'lucide-react';
import {
  HrComparisonHistoryRecord,
  IncomeCategory,
  MonthlySnapshot,
  PayslipProfile,
} from '../types/income';
import {
  CATEGORY_LABELS,
  OVERTIME_SHIFT_PRESETS,
  calculateDeductionAmount,
  calculateOvertimeBreakdown,
  exportMonthlyCSV,
  formatIDR,
  formatShortExcelDate,
  getOvertimeBadgeClass,
  getPPh21TERInfo,
} from '../utils/formatters';
import { exportPayslipPDF } from '../utils/payslipPdf';
import { shareOrDownloadPayslipImage } from '../utils/payslipImage';
import { ResponsiveTableWrapper } from './ResponsiveTableWrapper';

const CATEGORY_ORDER: IncomeCategory[] = [
  'gaji',
  'tunjangan',
  'tunjangan_perusahaan',
  'lembur',
  'bonus',
  'lainnya',
];

interface MonthMutationReceiptProps {
  snapshot: MonthlySnapshot;
  isUnsavedActive?: boolean;
  payslipProfile: PayslipProfile;
  hrComparison?: HrComparisonHistoryRecord;
  onOpenComparison?: (monthKey: string) => void;
  onExportComparisonPDF?: (
    record: HrComparisonHistoryRecord,
    snapshot: MonthlySnapshot
  ) => void;
  onShareComparisonImage?: (
    record: HrComparisonHistoryRecord,
    snapshot: MonthlySnapshot
  ) => Promise<void> | void;
  onDownloadedPDF: (label: string) => void;
  onSharedImage?: (label: string, mode: 'shared' | 'downloaded') => void;
  onEdit?: () => void;
  onDelete?: () => void;
  showInlineActions?: boolean;
}

export const MonthMutationReceipt: React.FC<MonthMutationReceiptProps> = ({
  snapshot,
  isUnsavedActive = false,
  payslipProfile,
  hrComparison,
  onOpenComparison,
  onExportComparisonPDF,
  onShareComparisonImage,
  onDownloadedPDF,
  onSharedImage,
  onEdit,
  onDelete,
  showInlineActions = true,
}) => {
  const [showOvertimeTable, setShowOvertimeTable] = useState(false);
  const [isSharingImage, setIsSharingImage] = useState(false);
  const [isSharingCompImage, setIsSharingCompImage] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const hasItemizedData =
    Array.isArray(snapshot.items) &&
    Array.isArray(snapshot.deductionItems) &&
    Boolean(snapshot.overtimeConfig);

  const activeItems = (snapshot.items ?? []).filter(
    (i) => i.enabled && !i.isAutoOvertime
  );
  const activeDeductions = (snapshot.deductionItems ?? []).filter(
    (d) => d.enabled && (d.type !== 'absence_daily' || (d.absenceDays ?? 0) > 0)
  );

  const baseSalary = (snapshot.items ?? [])
    .filter(
      (i) => i.enabled && !i.isAutoOvertime && !i.autoRule && i.category === 'gaji'
    )
    .reduce((sum, i) => sum + i.amount, 0);

  const fixedAllowances = (snapshot.items ?? [])
    .filter(
      (i) =>
        i.enabled &&
        !i.isAutoOvertime &&
        !i.autoRule &&
        i.category === 'tunjangan'
    )
    .reduce((sum, i) => sum + i.amount, 0);

  const safeByCategory = {
    gaji: snapshot.byCategory?.gaji ?? 0,
    tunjangan: snapshot.byCategory?.tunjangan ?? 0,
    tunjangan_perusahaan: snapshot.byCategory?.tunjangan_perusahaan ?? 0,
    lembur: snapshot.byCategory?.lembur ?? 0,
    bonus: snapshot.byCategory?.bonus ?? 0,
    lainnya: snapshot.byCategory?.lainnya ?? 0,
  };

  const fixedBase = safeByCategory.gaji + safeByCategory.tunjangan;
  const taxableBruto = snapshot.taxableBruto ?? snapshot.bruto;

  const overtimeResult = snapshot.overtimeConfig
    ? calculateOvertimeBreakdown(
        baseSalary,
        fixedAllowances,
        snapshot.overtimeConfig
      )
    : null;

  const pphItem = activeDeductions.find((d) => d.type === 'pph21_ptkp');
  const pphInfo = pphItem
    ? getPPh21TERInfo(pphItem.ptkpStatus ?? 'TK/0', taxableBruto)
    : null;

  const handleDownloadPDF = () => {
    if (!snapshot.items || !snapshot.deductionItems || !snapshot.overtimeConfig)
      return;
    setActionError(null);
    try {
      exportPayslipPDF({
        periodLabel: snapshot.label,
        monthKey: snapshot.monthKey,
        profile: payslipProfile,
        items: snapshot.items,
        deductions: snapshot.deductionItems,
        overtimeConfig: snapshot.overtimeConfig,
        byCategory: safeByCategory,
        baseSalary,
        fixedAllowances,
        fixedBase,
        totalBruto: snapshot.bruto,
        taxableBruto,
        totalDeductions: snapshot.deductions,
        totalNetto: snapshot.netto,
      });
      onDownloadedPDF(snapshot.label);
    } catch {
      setActionError('Gagal mengunduh PDF slip gaji. Silakan coba lagi.');
    }
  };

  const handleShareImage = async () => {
    if (
      isSharingImage ||
      !snapshot.items ||
      !snapshot.deductionItems ||
      !snapshot.overtimeConfig
    ) {
      return;
    }
    setActionError(null);
    setIsSharingImage(true);
    try {
      const mode = await shareOrDownloadPayslipImage({
        periodLabel: snapshot.label,
        monthKey: snapshot.monthKey,
        profile: payslipProfile,
        items: snapshot.items,
        deductions: snapshot.deductionItems,
        overtimeConfig: snapshot.overtimeConfig,
        byCategory: safeByCategory,
        baseSalary,
        fixedAllowances,
        fixedBase,
        totalBruto: snapshot.bruto,
        taxableBruto,
        totalDeductions: snapshot.deductions,
        totalNetto: snapshot.netto,
      });
      if (mode !== 'cancelled') {
        onSharedImage?.(snapshot.label, mode);
      }
    } catch {
      setActionError('Gagal menyiapkan gambar slip gaji (.png). Silakan coba lagi.');
    } finally {
      setIsSharingImage(false);
    }
  };

  const handleDownloadCSV = () => {
    if (!snapshot.items || !snapshot.deductionItems) return;
    setActionError(null);
    try {
      exportMonthlyCSV(
        snapshot.label,
        snapshot.items,
        snapshot.deductionItems,
        baseSalary,
        fixedBase,
        snapshot.bruto,
        taxableBruto,
        snapshot.deductions,
        snapshot.netto
      );
    } catch {
      setActionError('Gagal mengekspor data CSV bulan ini. Silakan coba lagi.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Resi Baris-per-Baris ala Mutasi Rekening m-Banking */}
      {hasItemizedData ? (
        <div className="divide-y divide-sky-100/80 text-[13px] sm:text-[13.5px]">
          {activeItems.map((item) => (
            <div
              key={item.id}
              className="py-2.5 flex items-center justify-between gap-4"
            >
              <div className="min-w-0 flex-1">
                <p className="text-slate-800 font-medium leading-snug break-words">
                  {item.name}
                </p>
                <p className="text-[11px] text-slate-400">
                  {CATEGORY_LABELS[item.category] ?? item.category}
                </p>
              </div>
              <span className="font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap shrink-0">
                +{formatIDR(item.amount)}
              </span>
            </div>
          ))}

          <div className="py-2.5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-slate-800 font-medium">Upah Lembur</p>
              <p className="text-[11px] text-slate-400">
                {overtimeResult && overtimeResult.totalDurationHours > 0
                  ? `${overtimeResult.totalDurationHours} jam · ${formatIDR(
                      overtimeResult.hourlyRate
                    )}/jam`
                  : 'Rekap lembur bulanan'}
              </p>
            </div>
            <span className="font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap shrink-0">
              +{formatIDR(snapshot.overtimeTotal)}
            </span>
          </div>

          {activeDeductions.map((ded) => {
            const amount = calculateDeductionAmount(
              ded,
              baseSalary,
              fixedBase,
              taxableBruto
            );
            return (
              <div
                key={ded.id}
                className="py-2.5 flex items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-slate-700 leading-snug break-words">{ded.name}</p>
                  <p className="text-[11px] text-slate-400">
                    {ded.type === 'pph21_ptkp' && pphInfo
                      ? `${pphInfo.ptkp} (${String(pphInfo.ratePct).replace('.', ',')}%)`
                      : ded.type === 'absence_daily'
                      ? `${ded.absenceDays ?? 0} hari · upah harian`
                      : ded.type === 'percentage'
                      ? `${ded.value}%`
                      : 'Potongan manual'}
                  </p>
                </div>
                <span className="font-mono font-semibold text-rose-600 tabular-nums whitespace-nowrap shrink-0">
                  -{formatIDR(amount)}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="divide-y divide-sky-100/80 text-[13px] sm:text-[13.5px]">
          {CATEGORY_ORDER.map((cat) => {
            const val = safeByCategory[cat] ?? 0;
            if (val === 0 && cat === 'tunjangan_perusahaan') return null;
            return (
              <div
                key={cat}
                className="py-2.5 flex items-center justify-between gap-4"
              >
                <span className="text-slate-700 font-medium">
                  {CATEGORY_LABELS[cat] ?? cat}
                </span>
                <span className="font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                  +{formatIDR(val)}
                </span>
              </div>
            );
          })}
          <div className="py-2.5 flex items-center justify-between gap-4">
            <span className="text-slate-700">Total Potongan &amp; Pajak</span>
            <span className="font-mono font-semibold text-rose-600 tabular-nums whitespace-nowrap">
              {snapshot.deductions > 0
                ? `-${formatIDR(snapshot.deductions)}`
                : formatIDR(0)}
            </span>
          </div>
        </div>
      )}

      {/* Total Take-Home Pay (Netto) ala E-Receipt m-Banking */}
      <div className="pt-3.5 border-t border-dashed border-sky-200 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-slate-500 px-1">
          <span>Bruto: {formatIDR(snapshot.bruto)}</span>
          <span className="text-rose-600">
            Potongan:{' '}
            {snapshot.deductions > 0
              ? `-${formatIDR(snapshot.deductions)}`
              : formatIDR(0)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 rounded-xl bg-sky-50/85 border border-sky-200/75">
          <span className="font-display text-sm sm:text-[15px] font-bold text-slate-900">
            Total Diterima (Netto)
          </span>
          <span className="font-mono text-lg sm:text-xl font-bold text-sky-800 tabular-nums whitespace-nowrap">
            {formatIDR(snapshot.netto)}
          </span>
        </div>

        {/* Status Rekonsiliasi Slip HR Per Bulan (jika pernah dibandingkan) */}
        {hrComparison && (() => {
          const isMatched =
            hrComparison.nettoDiff === 0 && hrComparison.discrepancyCount === 0;
          const isNegative = hrComparison.nettoDiff < 0;
          const signedDiffStr =
            hrComparison.nettoDiff === 0
              ? formatIDR(0)
              : `${hrComparison.nettoDiff > 0 ? '+' : '-'}${formatIDR(
                  Math.abs(hrComparison.nettoDiff)
                )}`;

          return (
            <div
              className={`px-3.5 py-3 rounded-xl border space-y-2.5 ${
                isMatched
                  ? 'bg-emerald-50/60 border-emerald-200/80'
                  : isNegative
                  ? 'bg-rose-50/60 border-rose-200/80'
                  : 'bg-sky-50/60 border-sky-200/80'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    Rekonsiliasi Slip HR ·{' '}
                    <span
                      className={
                        isMatched
                          ? 'text-emerald-700'
                          : isNegative
                          ? 'text-rose-700'
                          : 'text-sky-700'
                      }
                    >
                      {isMatched
                        ? 'Cocok 100%'
                        : hrComparison.nettoDiff === 0
                        ? `${hrComparison.discrepancyCount} komponen selisih`
                        : `Selisih ${signedDiffStr}`}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {hrComparison.hrData.fileName} · HR Netto{' '}
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {formatIDR(hrComparison.hrNetto)}
                    </span>
                  </p>
                </div>

                {onOpenComparison && (
                  <button
                    type="button"
                    onClick={() => onOpenComparison(snapshot.monthKey)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11.5px] font-semibold text-sky-800 bg-white hover:bg-sky-50 border border-sky-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Scale className="w-3 h-3 text-sky-600" />
                    <span>Buka Bandingkan</span>
                  </button>
                )}
              </div>

              {(onExportComparisonPDF || onShareComparisonImage) && (
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/60">
                  {onExportComparisonPDF && (
                    <button
                      type="button"
                      onClick={() => onExportComparisonPDF(hrComparison, snapshot)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] font-semibold text-sky-900 bg-white hover:bg-sky-50 border border-sky-200 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <FileDown className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>Laporan Selisih PDF</span>
                    </button>
                  )}
                  {onShareComparisonImage && (
                    <button
                      type="button"
                      disabled={isSharingCompImage}
                      onClick={async () => {
                        if (isSharingCompImage) return;
                        setIsSharingCompImage(true);
                        try {
                          await onShareComparisonImage(hrComparison, snapshot);
                        } finally {
                          setIsSharingCompImage(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] font-semibold text-sky-900 bg-white hover:bg-sky-50 border border-sky-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                    >
                      <Share2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>
                        {isSharingCompImage ? 'Membuat...' : 'Gambar Selisih'}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* Aksi Resi Inline (Desktop Split Panel) */}
      {actionError && (
        <div
          role="alert"
          className="px-3.5 py-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700"
        >
          {actionError}
        </div>
      )}

      {showInlineActions &&
        (onEdit || hasItemizedData || (!isUnsavedActive && onDelete)) && (
          <div className="pt-2 space-y-2.5">
            {onEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors shadow-xs"
              >
                <Pencil className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isUnsavedActive
                    ? 'Edit Data Bulan Ini'
                    : 'Edit Data Bulanan (Potongan, Lemburan, Gaji)'}
                </span>
              </button>
            )}

            {(hasItemizedData || (!isUnsavedActive && onDelete)) && (
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                {hasItemizedData && (
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={handleShareImage}
                      disabled={isSharingImage}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200/80 rounded-xl transition-colors whitespace-nowrap disabled:opacity-60"
                    >
                      {isSharingImage ? (
                        <Image className="w-3.5 h-3.5 text-sky-700 shrink-0 animate-pulse" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                      )}
                      <span>{isSharingImage ? 'Membuat...' : 'Bagikan Gambar'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPDF}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-sky-800 bg-white hover:bg-sky-50 border border-sky-200/80 rounded-xl transition-colors whitespace-nowrap"
                    >
                      <FileDown className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                      <span>Slip PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadCSV}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-slate-700 bg-white hover:bg-sky-50 border border-sky-200 rounded-xl transition-colors whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>Ekspor CSV</span>
                    </button>
                  </div>
                )}

                {!isUnsavedActive && onDelete && (
                  <button
                    type="button"
                    onClick={onDelete}
                    aria-label="Hapus arsip bulan ini"
                    title="Hapus arsip bulan ini"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-rose-700 bg-rose-50/70 hover:bg-rose-100/80 border border-rose-200/80 rounded-xl transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

      {/* Rincian Catatan Lembur (Ringkas Collapsible agar Resi Tetap Simpel) */}
      {overtimeResult && overtimeResult.rows.length > 0 && (
        <div className="border border-sky-200/70 rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowOvertimeTable((prev) => !prev)}
            aria-expanded={showOvertimeTable}
            className="w-full px-4 py-2.5 bg-sky-50/50 hover:bg-sky-50/80 flex items-center justify-between gap-2 text-left transition-colors"
          >
            <span className="font-display text-xs font-semibold text-slate-900">
              Catatan Lembur ({overtimeResult.rows.length} catatan ·{' '}
              {overtimeResult.totalDurationHours} jam)
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 shrink-0">
              <span>{showOvertimeTable ? 'Tutup' : 'Lihat'}</span>
              {showOvertimeTable ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </span>
          </button>

          {showOvertimeTable && (
            <ResponsiveTableWrapper>
              <table className="w-full text-left border-collapse text-xs border-t border-sky-100">
                <thead>
                  <tr className="bg-sky-50/85 border-b border-sky-200/75 text-sky-900 font-semibold tracking-wide">
                    <th className="py-2.5 pl-3.5 sm:pl-4 pr-2.5 whitespace-nowrap">
                      Tanggal
                    </th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Jenis</th>
                    <th className="py-2.5 px-2.5 text-right whitespace-nowrap">
                      Durasi &amp; Konversi
                    </th>
                    <th className="py-2.5 pl-2.5 pr-3.5 sm:pr-4 text-right whitespace-nowrap">
                      Upah
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-100/80">
                  {overtimeResult.rows.map(
                    ({ row, dayName, duration, conversion }, idx) => {
                      const preset = row.type
                        ? OVERTIME_SHIFT_PRESETS[row.type]
                        : null;
                      const rowPay = snapshot.overtimeConfig?.enabled
                        ? Math.round(conversion * overtimeResult.hourlyRate)
                        : 0;
                      return (
                        <tr
                          key={row.id}
                          className="odd:bg-white even:bg-sky-50/[0.18] hover:bg-sky-50/60 transition-colors"
                        >
                          <td className="py-2.5 pl-3.5 sm:pl-4 pr-2.5 whitespace-nowrap align-middle">
                            <div className="font-medium text-slate-900">
                              {dayName
                                ? `${dayName}, ${formatShortExcelDate(row.date)}`
                                : `Catatan #${idx + 1}`}
                            </div>
                            {row.startTime && row.endTime && (
                              <div className="text-[10.5px] font-mono text-slate-400">
                                {row.startTime} – {row.endTime}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-2.5 whitespace-nowrap align-middle">
                            {preset ? (
                              <span
                                className={`inline-block px-2 py-0.5 text-[11px] font-mono font-semibold rounded border ${getOvertimeBadgeClass(
                                  row.type
                                )}`}
                              >
                                {preset.shortCode}
                              </span>
                            ) : (
                              <span className="text-slate-500">-</span>
                            )}
                            {row.type === 'backup_man_power' &&
                              row.backupPersonName && (
                                <div className="text-[11px] font-medium text-sky-700 mt-0.5">
                                  Backup: {row.backupPersonName}
                                </div>
                              )}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap align-middle">
                            <div className="font-medium text-slate-800">
                              {duration} jam
                            </div>
                            <div className="text-[10.5px] text-slate-400">
                              Konversi{' '}
                              {Number.isInteger(conversion)
                                ? conversion
                                : conversion.toFixed(1)}{' '}
                              jam
                            </div>
                          </td>
                          <td className="py-2.5 pl-2.5 pr-3.5 sm:pr-4 text-right font-mono font-semibold text-sky-800 tabular-nums whitespace-nowrap align-middle">
                            {formatIDR(rowPay)}
                          </td>
                        </tr>
                      );
                    }
                  )}
                </tbody>
              </table>
            </ResponsiveTableWrapper>
          )}
        </div>
      )}
    </div>
  );
};
