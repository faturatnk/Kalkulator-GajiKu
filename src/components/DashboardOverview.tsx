import React, { useState } from 'react';
import {
  BellRing,
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
} from 'lucide-react';
import {
  AppTab,
  DeductionItem,
  IncomeCategory,
  IncomeItem,
  MonthlySnapshot,
  OvertimeConfig,
  QuickShortcutItem,
  QuickShortcutsConfig,
  ShiftCalendarConfig,
} from '../types/income';
import {
  DEFAULT_QUICK_SHORTCUTS_CONFIG,
  SHORTCUT_ICON_MAP,
  describeShortcutTarget,
} from '../data/shortcutsCatalog';
import {
  CATEGORY_LABELS,
  OVERTIME_SHIFT_PRESETS,
  OVERTIME_TYPE_LIST,
  calculateDeductionAmount,
  calculateOvertimeBreakdown,
  formatIDR,
  formatShortExcelDate,
  getCutoffMonthKeyForDateStr,
  getIndonesianDayName,
  getOvertimeBadgeClass,
  getPPh21TERInfo,
} from '../utils/formatters';
import { getTodayShiftNotificationInfo } from '../utils/shiftSchedule';
import { CompositionBreakdown } from './CompositionBreakdown';
import { MonthlyComparisonChart } from './MonthlyComparisonChart';
import { OnboardingFlowEmptyState } from './OnboardingFlowEmptyState';
import { ResponsiveTableWrapper } from './ResponsiveTableWrapper';

interface DashboardOverviewProps {
  monthName: string;
  selectedMonth: number;
  selectedYear: number;
  ruleYear?: number;
  crossYearBaseSalaryByYear?: Record<number, number>;
  snapshots: MonthlySnapshot[];
  currentSnapshot: MonthlySnapshot;
  byCategory: Record<IncomeCategory, number>;
  items: IncomeItem[];
  deductions: DeductionItem[];
  overtimeConfig: OvertimeConfig;
  overtimeByMonth: Record<string, OvertimeConfig>;
  shiftCalendar: ShiftCalendarConfig;
  baseSalary: number;
  fixedAllowances: number;
  totalBruto: number;
  taxableBruto: number;
  totalDeductions: number;
  totalNetto: number;
  holidayDates?: Set<string>;
  showTodayShiftBanner?: boolean;
  hourlyDivisor?: number;
  payrollCutoffDay?: number;
  quickShortcuts?: QuickShortcutsConfig;
  onExecuteShortcut?: (shortcut: QuickShortcutItem) => void;
  onOpenEditShortcuts?: () => void;
  onNavigateTab?: (tab: AppTab, targetElementId?: string) => void;
  isDemoMode?: boolean;
  isPreviewMode?: boolean;
  hasHrComparisons?: boolean;
  onLoadDemoSample?: () => void;
  onClearDemoSample?: () => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  monthName,
  selectedMonth,
  selectedYear,
  ruleYear,
  crossYearBaseSalaryByYear,
  snapshots,
  currentSnapshot,
  byCategory,
  items,
  deductions,
  overtimeConfig,
  overtimeByMonth,
  shiftCalendar,
  baseSalary,
  fixedAllowances,
  totalBruto,
  taxableBruto,
  totalDeductions,
  totalNetto,
  holidayDates,
  showTodayShiftBanner = true,
  hourlyDivisor = 173,
  payrollCutoffDay = 1,
  quickShortcuts = DEFAULT_QUICK_SHORTCUTS_CONFIG,
  onExecuteShortcut,
  onOpenEditShortcuts,
  onNavigateTab,
  isDemoMode = false,
  isPreviewMode = false,
  hasHrComparisons = false,
  onLoadDemoSample,
  onClearDemoSample,
}) => {
  const [isIncomeOpen, setIsIncomeOpen] = useState(false);
  const [isOvertimeOpen, setIsOvertimeOpen] = useState(false);
  const [isDeductionsOpen, setIsDeductionsOpen] = useState(false);

  const fixedAndOtherItems = items.filter(
    (i) => i.enabled && !i.isAutoOvertime && i.category !== 'lembur'
  );
  const manualOvertimeItems = items.filter(
    (i) => i.enabled && !i.isAutoOvertime && i.category === 'lembur'
  );
  const fixedAndOtherTotal =
    byCategory.gaji +
    byCategory.tunjangan +
    byCategory.tunjangan_perusahaan +
    byCategory.bonus +
    byCategory.lainnya;

  const activeDeductions = deductions.filter(
    (d) => d.enabled && (d.type !== 'absence_daily' || (d.absenceDays ?? 0) > 0)
  );
  const isTaxDeduction = (d: DeductionItem) =>
    d.type === 'pph21_ptkp' || /\bpph\s*21\b|\bpajak\b/i.test(d.name);
  const orderedActiveDeductions = [
    ...activeDeductions.filter((d) => !isTaxDeduction(d)),
    ...activeDeductions.filter((d) => isTaxDeduction(d)),
  ];
  const fixedBase = byCategory.gaji + byCategory.tunjangan;

  const activeRuleYear = ruleYear ?? selectedYear;
  const pphItem = deductions.find((d) => d.type === 'pph21_ptkp');
  const pphInfo = pphItem
    ? getPPh21TERInfo(pphItem.ptkpStatus ?? 'TK/0', taxableBruto, activeRuleYear)
    : null;

  const overtimeResult = calculateOvertimeBreakdown(
    baseSalary,
    fixedAllowances,
    overtimeConfig,
    holidayDates,
    hourlyDivisor,
    crossYearBaseSalaryByYear
  );

  const shiftSummary = OVERTIME_TYPE_LIST.map((key) => {
    const count = overtimeResult.rows.filter((r) => r.row.type === key).length;
    return {
      key,
      label: OVERTIME_SHIFT_PRESETS[key].shortCode,
      count,
    };
  }).filter((item) => item.count > 0);

  const today = new Date();
  const todayShiftInfo = getTodayShiftNotificationInfo(
    today,
    shiftCalendar,
    baseSalary,
    overtimeConfig
  );
  const todayMonthKey = getCutoffMonthKeyForDateStr(
    todayShiftInfo.dateStr,
    payrollCutoffDay
  );
  const todayOvertimeConfig = overtimeByMonth[todayMonthKey] ?? overtimeConfig;
  const todayOvertimeCalc = calculateOvertimeBreakdown(
    baseSalary,
    fixedAllowances,
    todayOvertimeConfig,
    holidayDates,
    hourlyDivisor
  );
  const todayLoggedRows = todayOvertimeCalc.rows.filter(
    (r) => r.row.date === todayShiftInfo.dateStr
  );
  const todayLoggedDuration = todayLoggedRows.reduce((s, r) => s + r.duration, 0);

  const handleShortcutClick = (shortcut: QuickShortcutItem) => {
    if (onExecuteShortcut) {
      onExecuteShortcut(shortcut);
      return;
    }
    if (shortcut.tab && onNavigateTab) {
      onNavigateTab(shortcut.tab, shortcut.targetId);
    }
  };

  const shouldShowOnboardingGuide =
    !isPreviewMode && !isDemoMode && baseSalary === 0 && snapshots.length === 0;

  return (
    <div className="space-y-6">
      {/* Panduan Alur Pengguna Baru & Contoh Data Uji Coba */}
      {shouldShowOnboardingGuide && (
        <OnboardingFlowEmptyState
          title="Mulai Hitung Gaji Bersih Anda dalam 4 Langkah"
          description="Belum ada gaji pokok atau arsip bulanan yang tersimpan. Ikuti alur singkat di bawah atau muat contoh data uji coba untuk melihat simulasinya."
          completion={{
            hasBaseSalary: baseSalary > 0,
            hasOvertime: overtimeResult.rows.length > 0,
            hasHrComparison: hasHrComparisons,
            hasHistorySnapshots: snapshots.length > 0,
          }}
          onNavigateTab={onNavigateTab}
          primaryAction={
            onNavigateTab
              ? {
                  label: 'Atur Gaji Pokok',
                  onClick: () =>
                    onNavigateTab('pemasukan', 'kelola-sec-pemasukan'),
                }
              : undefined
          }
          isDemoMode={isDemoMode}
          onLoadDemoSample={onLoadDemoSample}
          onClearDemoSample={onClearDemoSample}
          compact
        />
      )}

      {/* Kartu Pintasan Cepat (Customizable Layout & Order) */}
      {(onExecuteShortcut || onNavigateTab) && (
        <section
          aria-label="Menu Cepat"
          className="bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-2xl p-4 sm:p-5"
        >
          <div className="flex items-center justify-between gap-2 mb-3.5 px-1">
            <h2 className="font-display text-xs sm:text-[13px] font-semibold text-slate-800">
              Menu Cepat
            </h2>
            {onOpenEditShortcuts ? (
              <button
                type="button"
                onClick={onOpenEditShortcuts}
                className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 py-1 text-xs font-semibold text-sky-700 bg-sky-50/90 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Pencil className="w-3 h-3 shrink-0" />
                <span>Edit</span>
              </button>
            ) : (
              <span className="text-[11px] text-slate-400">
                Pintasan 1 ketukan
              </span>
            )}
          </div>

          {quickShortcuts.items.length === 0 ? (
            <div className="py-6 px-4 text-center space-y-2.5">
              <p className="text-xs text-slate-500">
                Belum ada kartu pintasan cepat yang ditampilkan.
              </p>
              {onOpenEditShortcuts && (
                <button
                  type="button"
                  onClick={onOpenEditShortcuts}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Pilih &amp; Buat Pintasan</span>
                </button>
              )}
            </div>
          ) : quickShortcuts.layout === 'cards_2' ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              {quickShortcuts.items.map((action) => {
                const Icon =
                  SHORTCUT_ICON_MAP[action.icon] ?? SHORTCUT_ICON_MAP.star;
                return (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => handleShortcutClick(action)}
                    className="group flex items-center gap-3 p-3 min-h-[58px] rounded-xl bg-slate-50/85 hover:bg-sky-50/90 active:scale-[0.98] transition-all text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/30"
                  >
                    <span className="w-10 h-10 rounded-xl bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)] flex items-center justify-center text-sky-700 transition-colors shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-800 group-hover:text-sky-950 truncate">
                        {action.label}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {action.description || describeShortcutTarget(action)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : quickShortcuts.layout === 'list' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
              {quickShortcuts.items.map((action) => {
                const Icon =
                  SHORTCUT_ICON_MAP[action.icon] ?? SHORTCUT_ICON_MAP.star;
                return (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => handleShortcutClick(action)}
                    className="group flex items-center justify-between gap-3 px-3 py-2.5 min-h-[52px] rounded-xl hover:bg-sky-50/75 active:scale-[0.99] transition-all text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/30"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="w-9 h-9 rounded-xl bg-sky-50/90 group-hover:bg-sky-100 flex items-center justify-center text-sky-700 transition-colors shrink-0">
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-semibold text-slate-800 group-hover:text-sky-950 truncate">
                          {action.label}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {action.description || describeShortcutTarget(action)}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-sky-600 shrink-0" />
                  </button>
                );
              })}
            </div>
          ) : (
            <div
              className={
                quickShortcuts.layout === 'grid_3'
                  ? 'grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5 sm:gap-3'
                  : 'grid grid-cols-4 md:grid-cols-8 gap-2 sm:gap-2.5'
              }
            >
              {quickShortcuts.items.map((action) => {
                const Icon =
                  SHORTCUT_ICON_MAP[action.icon] ?? SHORTCUT_ICON_MAP.star;
                const isGrid3 = quickShortcuts.layout === 'grid_3';
                return (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => handleShortcutClick(action)}
                    className="group flex flex-col items-center justify-start gap-2 py-2 px-1 min-h-[44px] rounded-xl hover:bg-sky-50/70 active:scale-[0.97] transition-all text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/30"
                  >
                    <span
                      className={`${
                        isGrid3 ? 'w-12 h-12' : 'w-11 h-11'
                      } rounded-2xl bg-sky-50/90 group-hover:bg-sky-100/80 flex items-center justify-center text-sky-700 transition-colors shrink-0`}
                    >
                      <Icon className={isGrid3 ? 'w-5 h-5' : 'w-5 h-5'} />
                    </span>
                    <span
                      className={`${
                        isGrid3 ? 'text-xs' : 'text-[11px] sm:text-xs'
                      } font-medium text-slate-700 group-hover:text-sky-900 leading-snug text-center break-words`}
                    >
                      {action.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Notifikasi Jadwal Shift Hari Ini & Estimasi Lembur Otomatis */}
      {showTodayShiftBanner && !isPreviewMode && (
      <section
        aria-label="Notifikasi Jadwal Shift Hari Ini"
        className="bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-sky-50 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
            <BellRing className="w-4 h-4 text-sky-600" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="text-xs font-medium text-slate-500">
                Jadwal Hari Ini ({getIndonesianDayName(todayShiftInfo.dateStr)},{' '}
                {formatShortExcelDate(todayShiftInfo.dateStr)}):
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${todayShiftInfo.dotClass}`} />
                <span>{todayShiftInfo.shiftTitle}</span>
                {todayShiftInfo.shiftHours && (
                  <span className="font-mono font-medium text-slate-500">
                    ({todayShiftInfo.shiftHours})
                  </span>
                )}
              </span>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {todayShiftInfo.autoDurationHours > 0 ? (
                <>
                  Estimasi lembur diakui otomatis:{' '}
                  <strong className="font-mono text-slate-900">
                    {todayShiftInfo.autoDurationHours} jam
                  </strong>{' '}
                  (<span className="font-mono">{todayShiftInfo.autoConversionHours} jam</span> konversi
                  {todayShiftInfo.estimatedPay > 0
                    ? ` · ${formatIDR(todayShiftInfo.estimatedPay)}`
                    : ''}
                  ).
                </>
              ) : todayShiftInfo.optionalOtLabel ? (
                <>
                  Estimasi lembur otomatis: <strong className="text-slate-900">0 jam</strong>{' '}
                  (shift reguler/libur). Jika ambil {todayShiftInfo.optionalOtLabel}, estimasi diakui{' '}
                  <strong className="font-mono text-sky-700">
                    {todayShiftInfo.optionalOtDuration} jam
                  </strong>{' '}
                  ({String(todayShiftInfo.optionalOtConversion).replace('.', ',')} konversi
                  {todayShiftInfo.optionalOtPay > 0
                    ? ` · ${formatIDR(todayShiftInfo.optionalOtPay)}`
                    : ''}
                  ).
                </>
              ) : (
                <>
                  Estimasi lembur diakui otomatis:{' '}
                  <strong className="text-slate-900">0 jam</strong> (hari libur terjadwal).
                </>
              )}
              {todayLoggedRows.length > 0 && (
                <span className="ml-1.5 font-medium text-emerald-700">
                  · Sudah tercatat {todayLoggedDuration} jam di rekap.
                </span>
              )}
            </p>
          </div>
        </div>

        {onNavigateTab && (
          <div className="flex items-center gap-2 shrink-0 pl-12 sm:pl-0">
            <button
              type="button"
              onClick={() => onNavigateTab('lembur')}
              className="px-3 py-1.5 text-xs font-semibold text-sky-700 bg-sky-50/90 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap"
            >
              Catat Lembur
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('kalender')}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100/80 hover:bg-slate-200/70 rounded-lg transition-colors whitespace-nowrap"
            >
              Lihat Shift
            </button>
          </div>
        )}
      </section>
      )}

      {/* Dua Kolom Utama: Rincian Terstruktur Collapsible (Kiri) & Komposisi (Kanan) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Lembar Rincian Kategori (Baca Saja & Dapat Di-collapse) */}
        <section
          aria-label="Rincian Per Kategori"
          className="lg:col-span-7 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-2xl overflow-hidden divide-y divide-slate-100"
        >
          {/* 1. Gaji & Pemasukan */}
          <div className="px-6 py-5 sm:px-7">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-[15px] font-semibold text-slate-900">
                  Gaji & Pemasukan
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <p className="text-xs text-slate-400 tabular-nums">
                    {fixedAndOtherItems.length} komponen aktif
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsIncomeOpen((prev) => !prev)}
                    aria-expanded={isIncomeOpen}
                    aria-controls="collapse-income-details"
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-sky-700 bg-sky-50/90 hover:bg-sky-100 rounded-md transition-colors whitespace-nowrap"
                  >
                    <span>{isIncomeOpen ? 'Tutup' : 'Detail'}</span>
                    <ChevronDown
                      className={`w-3 h-3 transition-transform duration-200 ${
                        isIncomeOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>
              </div>

              <span className="font-display text-base sm:text-[17px] font-semibold text-sky-950 tabular-nums whitespace-nowrap text-right shrink-0">
                {formatIDR(fixedAndOtherTotal)}
              </span>
            </div>

            {isIncomeOpen && (
              <div
                id="collapse-income-details"
                className="mt-4 pt-3.5 border-t border-slate-100 space-y-2.5 text-[13.5px]"
              >
                {fixedAndOtherItems.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Belum ada komponen gaji atau tunjangan aktif.
                  </p>
                ) : (
                  fixedAndOtherItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="text-slate-700">{item.name}</span>
                        <span className="ml-1.5 text-[11px] text-slate-400 whitespace-nowrap">
                          · {CATEGORY_LABELS[item.category]}
                        </span>
                      </div>
                      <span className="font-mono text-xs font-medium text-slate-800 tabular-nums whitespace-nowrap text-right shrink-0">
                        {formatIDR(item.amount)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* 2. Upah Lemburan */}
          <div className="px-6 py-5 sm:px-7">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-[15px] font-semibold text-slate-900">
                  Upah Lemburan
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <p className="text-xs text-slate-400 tabular-nums">
                    {overtimeResult.rows.length} catatan · {overtimeResult.totalDurationHours} jam
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsOvertimeOpen((prev) => !prev)}
                    aria-expanded={isOvertimeOpen}
                    aria-controls="collapse-overtime-details"
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-sky-700 bg-sky-50/90 hover:bg-sky-100 rounded-md transition-colors whitespace-nowrap"
                  >
                    <span>{isOvertimeOpen ? 'Tutup' : 'Detail'}</span>
                    <ChevronDown
                      className={`w-3 h-3 transition-transform duration-200 ${
                        isOvertimeOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>
              </div>

              <span className="font-display text-base sm:text-[17px] font-semibold text-sky-950 tabular-nums whitespace-nowrap text-right shrink-0">
                {formatIDR(byCategory.lembur)}
              </span>
            </div>

            {isOvertimeOpen && (
              <div
                id="collapse-overtime-details"
                className="mt-4 pt-3.5 border-t border-slate-100 space-y-2.5 text-[13.5px]"
              >
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-600">Tarif Lembur Per Jam</span>
                  <span className="font-mono text-xs font-medium text-slate-800 tabular-nums whitespace-nowrap text-right shrink-0">
                    {formatIDR(overtimeResult.hourlyRate)}/jam
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-600">Total Jam Konversi</span>
                  <span className="font-mono text-xs font-medium text-slate-800 tabular-nums whitespace-nowrap text-right shrink-0">
                    {overtimeResult.totalConversionHours} jam
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-600 shrink-0">Ringkasan Shift</span>
                  <span className="font-mono text-xs font-medium text-slate-800 tabular-nums text-right">
                    {shiftSummary.length > 0
                      ? shiftSummary.map((s) => `${s.label} (${s.count}×)`).join(', ')
                      : '-'}
                  </span>
                </div>
                {manualOvertimeItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-4 pt-1 border-t border-slate-100"
                  >
                    <span className="text-slate-600 min-w-0 flex-1">{item.name}</span>
                    <span className="font-mono text-xs font-medium text-slate-800 tabular-nums whitespace-nowrap text-right shrink-0">
                      {formatIDR(item.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3. Potongan & Pajak */}
          <div className="px-6 py-5 sm:px-7">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-[15px] font-semibold text-slate-900">
                  Potongan & Pajak
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <p className="text-xs text-slate-400 tabular-nums">
                    {activeDeductions.length} potongan aktif
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsDeductionsOpen((prev) => !prev)}
                    aria-expanded={isDeductionsOpen}
                    aria-controls="collapse-deductions-details"
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-sky-700 bg-sky-50/90 hover:bg-sky-100 rounded-md transition-colors whitespace-nowrap"
                  >
                    <span>{isDeductionsOpen ? 'Tutup' : 'Detail'}</span>
                    <ChevronDown
                      className={`w-3 h-3 transition-transform duration-200 ${
                        isDeductionsOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>
              </div>

              <span className="font-display text-base sm:text-[17px] font-semibold text-rose-700 tabular-nums whitespace-nowrap text-right shrink-0">
                {totalDeductions > 0 ? `-${formatIDR(totalDeductions)}` : formatIDR(0)}
              </span>
            </div>

            {isDeductionsOpen && (
              <div
                id="collapse-deductions-details"
                className="mt-4 pt-3.5 border-t border-slate-100 space-y-2.5 text-[13.5px]"
              >
                {orderedActiveDeductions.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Tidak ada potongan atau pajak aktif bulan ini.
                  </p>
                ) : (
                  orderedActiveDeductions.map((ded) => {
                    const amount = calculateDeductionAmount(
                      ded,
                      baseSalary,
                      fixedBase,
                      taxableBruto,
                      activeRuleYear
                    );
                    return (
                      <div key={ded.id} className="space-y-1">
                        <div className="flex items-center justify-between gap-4">
                          <div className="min-w-0 flex-1">
                            <span className="text-slate-700">{ded.name}</span>
                            <span className="ml-1.5 text-[11px] text-slate-400 whitespace-nowrap">
                              ·{' '}
                              {ded.type === 'pph21_ptkp' && pphInfo
                                ? `${pphInfo.ptkp} (${String(pphInfo.ratePct).replace('.', ',')}%)`
                                : ded.type === 'absence_daily'
                                ? `${ded.absenceDays ?? 0} hr unpaid · upah harian`
                                : ded.type === 'percentage'
                                ? `${ded.value}%`
                                : 'Manual'}
                            </span>
                          </div>
                          <span className="font-mono text-xs font-medium text-rose-700 tabular-nums whitespace-nowrap text-right shrink-0">
                            {amount > 0 ? `-${formatIDR(amount)}` : formatIDR(0)}
                          </span>
                        </div>
                        {ded.type === 'pph21_ptkp' &&
                          pphInfo &&
                          taxableBruto > 0 &&
                          pphInfo.ratePct === 0 && (
                            <p className="text-[11px] text-slate-500 leading-snug">
                              PP 58/2023 TER Kat. {pphInfo.terCategory}: tarif 0% selama Bruto Pajak ≤{' '}
                              {formatIDR(pphInfo.zeroTaxLimit)}/bln.
                            </p>
                          )}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </section>

        {/* Kolom Kanan: Komposisi Pendapatan */}
        <div className="lg:col-span-5">
          <CompositionBreakdown
            byCategory={byCategory}
            items={items}
            totalBruto={totalBruto}
            totalNetto={totalNetto}
            totalDeductions={totalDeductions}
          />
        </div>
      </div>

      {/* Tabel Rincian Lemburan (Baca Saja, tampil saat ada catatan lembur) */}
      {overtimeResult.rows.length > 0 && (
        <section className="bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-6 pt-5 pb-3.5 bg-white flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-[15px] font-semibold text-slate-900">
                Rincian Catatan Lembur · {monthName}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Daftar lemburan yang terhitung otomatis pada periode ini
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-sky-800 tabular-nums whitespace-nowrap">
              {overtimeResult.totalDurationHours} jam · {formatIDR(overtimeResult.totalPay)}
            </span>
          </div>

          <ResponsiveTableWrapper>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/90 text-slate-600 text-[11.5px] sm:text-xs font-semibold tracking-wide">
                  <th className="py-3 pl-4 sm:pl-6 pr-2 w-10 sm:w-11 text-center">No</th>
                  <th className="py-3 px-2.5 sm:px-4 min-w-[155px] sm:min-w-[180px] whitespace-nowrap">
                    Tanggal &amp; Hari
                  </th>
                  <th className="py-3 px-2.5 sm:px-4 min-w-[175px] sm:min-w-[200px] whitespace-nowrap">
                    Jenis &amp; Jam Kerja
                  </th>
                  <th className="py-3 px-2.5 sm:px-4 text-right min-w-[120px] sm:min-w-[130px] whitespace-nowrap">
                    Durasi &amp; Konversi
                  </th>
                  <th className="py-3 pl-2.5 pr-4 sm:pr-6 text-right min-w-[125px] sm:min-w-[140px] whitespace-nowrap">
                    Upah Lembur
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px] sm:text-[13.5px]">
                {overtimeResult.rows.map(
                  ({ row, dayName, isWeekendOrHoliday, duration, conversion, rowHourlyRate, rowPay: computedRowPay }, idx) => {
                    const formattedDate = formatShortExcelDate(row.date);
                    const preset = row.type ? OVERTIME_SHIFT_PRESETS[row.type] : null;
                    const effectiveRowHourlyRate = rowHourlyRate ?? overtimeResult.hourlyRate;
                    const rowPay =
                      typeof computedRowPay === 'number'
                        ? computedRowPay
                        : overtimeConfig.enabled
                        ? Math.round(conversion * effectiveRowHourlyRate)
                        : 0;

                    return (
                      <tr
                        key={row.id}
                        className="odd:bg-white even:bg-sky-50/[0.18] hover:bg-sky-50/60 transition-colors"
                      >
                        <td className="py-3.5 pl-4 sm:pl-6 pr-2 align-middle text-center font-mono text-xs text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-3.5 px-2.5 sm:px-4 align-middle whitespace-nowrap">
                          <div className="font-semibold text-slate-900">
                            {dayName ? `${dayName}, ${formattedDate}` : `Catatan #${idx + 1}`}
                          </div>
                          <div className="text-[11.5px] text-slate-500 mt-0.5">
                            {isWeekendOrHoliday ? 'Akhir Pekan / Libur' : 'Hari Kerja Normal'}
                          </div>
                        </td>
                        <td className="py-3.5 px-2.5 sm:px-4 align-middle">
                          <div className="flex items-center gap-2 whitespace-nowrap">
                            {preset ? (
                              <>
                                <span
                                  className={`inline-block px-2 py-0.5 text-[11px] font-mono font-semibold rounded-md ${getOvertimeBadgeClass(
                                    row.type
                                  )}`}
                                >
                                  {preset.shortCode}
                                </span>
                                <span className="font-medium text-slate-900">
                                  {preset.label}
                                </span>
                              </>
                            ) : (
                              <span className="text-slate-500">-</span>
                            )}
                          </div>
                          {row.type === 'backup_man_power' && row.backupPersonName && (
                            <div className="text-[11.5px] font-medium text-sky-700 mt-0.5 whitespace-nowrap">
                              Backup: {row.backupPersonName}
                            </div>
                          )}
                          <div className="text-[11.5px] font-mono text-slate-500 mt-0.5 tabular-nums whitespace-nowrap">
                            {row.startTime && row.endTime
                              ? `${row.startTime} – ${row.endTime}`
                              : row.type === 'overtime_holiday'
                              ? 'Input jam manual'
                              : '-'}
                          </div>
                        </td>
                        <td className="py-3.5 px-2.5 sm:px-4 align-middle text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="text-xs sm:text-[13px] font-semibold text-slate-800">
                            {duration} jam
                          </div>
                          <div className="text-[10.5px] text-slate-500">
                            Konversi {Number.isInteger(conversion) ? conversion : conversion.toFixed(1)} jam
                          </div>
                        </td>
                        <td className="py-3.5 pl-2.5 pr-4 sm:pr-6 align-middle text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="text-xs sm:text-sm font-bold text-sky-800">
                            {formatIDR(rowPay)}
                          </div>
                          <div className="text-[10.5px] text-slate-400">
                            {formatIDR(effectiveRowHourlyRate)}/jam
                          </div>
                        </td>
                      </tr>
                    );
                  }
                )}
              </tbody>
            </table>
          </ResponsiveTableWrapper>
        </section>
      )}

      {/* Grafik Batang Perbandingan 6 Bulan Terakhir (Bruto, Potongan, Netto) */}
      <MonthlyComparisonChart
        selectedMonth={selectedMonth}
        selectedYear={selectedYear}
        snapshots={snapshots}
        currentSnapshot={currentSnapshot}
      />
    </div>
  );
};
