import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Clock,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  HolidayEntry,
  OvertimeConfig,
  ShiftCalendarConfig,
  ShiftRotationConfig,
  WorkingShiftCode,
} from '../types/income';
import {
  ALL_OFFICIAL_HOLIDAYS,
  OFFICIAL_HOLIDAYS_BY_YEAR,
} from '../data/presets';
import {
  MONTH_NAMES,
  formatShortExcelDate,
  getIndonesianDayName,
  parseDateString,
} from '../utils/formatters';
import {
  SHIFT_META,
  getMondayStr,
  getResolvedRotation,
  getRotatedWeekShift,
  isCutiBersama,
  isPureNationalHoliday,
  toDateStr,
} from '../utils/shiftSchedule';
import { DatePicker } from './DatePicker';
import { MonthlyShiftCalendarGrid } from './MonthlyShiftCalendarGrid';
import { useScrollLock } from '../hooks/useScrollLock';
import { getDynamicYearOptions, useRealtimeNow } from '../hooks/useRealtimeNow';

interface ShiftHolidayCalendarPanelProps {
  config: ShiftCalendarConfig;
  onChange: (next: ShiftCalendarConfig) => void;
  overtimeByMonth: Record<string, OvertimeConfig>;
  payrollCutoffDay?: number;
  onRequestConfirm: (confirm: {
    title: string;
    message: string;
    itemName?: string;
    confirmLabel?: string;
    tone?: 'danger' | 'primary';
    onConfirm: () => void;
  }) => void;
}

export const ShiftHolidayCalendarPanel: React.FC<ShiftHolidayCalendarPanelProps> = ({
  config,
  onChange,
  overtimeByMonth,
  payrollCutoffDay = 1,
  onRequestConfirm,
}) => {
  const today = useRealtimeNow();
  const liveMonth = today.getMonth();
  const liveYear = today.getFullYear();

  const [viewMonth, setViewMonth] = useState<number>(() => new Date().getMonth());
  const [viewYear, setViewYear] = useState<number>(() => new Date().getFullYear());
  const prevLiveMonthKeyRef = useRef<string>(`${liveYear}-${liveMonth}`);

  useEffect(() => {
    const nextKey = `${liveYear}-${liveMonth}`;
    const prevKey = prevLiveMonthKeyRef.current;
    if (nextKey !== prevKey) {
      const [prevY, prevM] = prevKey.split('-').map(Number);
      if (viewYear === prevY && viewMonth === prevM) {
        setViewMonth(liveMonth);
        setViewYear(liveYear);
      }
      prevLiveMonthKeyRef.current = nextKey;
    }
  }, [liveMonth, liveYear, viewMonth, viewYear]);

  const yearOptions = useMemo(() => getDynamicYearOptions(liveYear), [liveYear]);

  const [customHolidayDate, setCustomHolidayDate] = useState<string>('');
  const [customHolidayName, setCustomHolidayName] = useState<string>('');
  const [pendingShiftToApply, setPendingShiftToApply] =
    useState<WorkingShiftCode | null>(null);
  const [isEditingShift, setIsEditingShift] = useState<boolean>(false);

  useScrollLock(Boolean(pendingShiftToApply));

  const showShiftSelector = !config.isShiftLocked || isEditingShift;

  const currentWeekMondayStr = getMondayStr(today);
  const currentWeekSundayStr = useMemo(() => {
    const m = parseDateString(currentWeekMondayStr);
    if (!m) return '';
    const s = new Date(m.getFullYear(), m.getMonth(), m.getDate() + 6);
    return toDateStr(s.getFullYear(), s.getMonth(), s.getDate());
  }, [currentWeekMondayStr]);

  const rotation: ShiftRotationConfig = useMemo(
    () => getResolvedRotation(config.rotation, currentWeekMondayStr),
    [config.rotation, currentWeekMondayStr]
  );

  // Hitung shift minggu berjalan saat ini dari anchor
  const activeCurrentWeekShift = useMemo<WorkingShiftCode>(
    () => getRotatedWeekShift(currentWeekMondayStr, rotation) ?? rotation.anchorShift,
    [currentWeekMondayStr, rotation]
  );

  const holidayMap = useMemo(() => {
    const map = new Map<string, HolidayEntry>();
    config.holidays.forEach((h) => map.set(h.date, h));
    return map;
  }, [config.holidays]);

  const holidayNameMap = useMemo(() => {
    const map = new Map<string, string>();
    config.holidays.forEach((h) => map.set(h.date, h.name));
    return map;
  }, [config.holidays]);

  const holidaysInViewYear = useMemo(
    () =>
      [...config.holidays]
        .filter((h) => h.date.startsWith(`${viewYear}-`))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [config.holidays, viewYear]
  );

  const pureNationalCountInViewYear = useMemo(
    () => holidaysInViewYear.filter((h) => isPureNationalHoliday(h)).length,
    [holidaysInViewYear]
  );

  const holidaysGroupedByMonth = useMemo(() => {
    const groups = new Map<number, HolidayEntry[]>();
    holidaysInViewYear.forEach((h) => {
      const mIdx = Number(h.date.slice(5, 7)) - 1;
      if (Number.isNaN(mIdx) || mIdx < 0 || mIdx > 11) return;
      const list = groups.get(mIdx) ?? [];
      list.push(h);
      groups.set(mIdx, list);
    });
    return Array.from(groups.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([monthIdx, items]) => ({
        monthIdx,
        monthName: MONTH_NAMES[monthIdx],
        items,
      }));
  }, [holidaysInViewYear]);

  const handleConfirmApplyShift = () => {
    if (!pendingShiftToApply) return;
    onChange({
      ...config,
      isShiftLocked: true,
      rotation: {
        enabled: true,
        anchorMonday: currentWeekMondayStr,
        anchorShift: pendingShiftToApply,
      },
    });
    setPendingShiftToApply(null);
    setIsEditingShift(false);
  };

  const handleRemoveHoliday = (dateStr: string) => {
    const target = holidayMap.get(dateStr);
    onRequestConfirm({
      title: 'Hapus Tanggal Merah?',
      message:
        'Tanggal ini tidak akan lagi terdeteksi otomatis sebagai hari libur pada perhitungan Input Data Lemburan.',
      itemName: target
        ? `${formatShortExcelDate(dateStr)} · ${target.name}`
        : dateStr,
      onConfirm: () => {
        onChange({
          ...config,
          holidays: config.holidays.filter((h) => h.date !== dateStr),
        });
      },
    });
  };

  const handleAddCustomHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customHolidayDate || !customHolidayName.trim()) return;
    const trimmed = customHolidayName.trim();
    const exists = config.holidays.some((h) => h.date === customHolidayDate);
    const nextHolidays = exists
      ? config.holidays.map((h) =>
          h.date === customHolidayDate
            ? { ...h, name: trimmed, isNational: false }
            : h
        )
      : [
          ...config.holidays,
          { date: customHolidayDate, name: trimmed, isNational: false },
        ];
    onChange({ ...config, holidays: nextHolidays });
    setCustomHolidayDate('');
    setCustomHolidayName('');
  };

  const officialHolidaysForViewYear = OFFICIAL_HOLIDAYS_BY_YEAR[viewYear];

  const handleRestoreOfficialHolidays = () => {
    const targetList = officialHolidaysForViewYear ?? ALL_OFFICIAL_HOLIDAYS;
    const yearLabel = officialHolidaysForViewYear ? String(viewYear) : '2026–2028';

    onRequestConfirm({
      title: `Pulihkan Libur Nasional ${yearLabel}?`,
      message: officialHolidaysForViewYear
        ? `Daftar tanggal merah tahun ${viewYear} akan memulihkan seluruh ${targetList.length} hari Libur Nasional${
            viewYear === 2028
              ? ' 2028 (Kalender Nasional; Cuti Bersama dapat ditambah manual setelah SKB 3 Menteri terbit)'
              : ` & Cuti Bersama ${viewYear} (SKB 3 Menteri)`
          } tanpa menghapus hari libur kustom atau tahun lainnya.`
        : 'Daftar tanggal merah akan memulihkan seluruh hari Libur Nasional & Cuti Bersama 2026–2028 tanpa menghapus hari libur kustom Anda.',
      confirmLabel: 'Ya, Pulihkan',
      tone: 'primary',
      onConfirm: () => {
        const merged = new Map<string, HolidayEntry>();
        config.holidays.forEach((h) => {
          if (!h.isNational || (officialHolidaysForViewYear && !h.date.startsWith(`${viewYear}-`))) {
            merged.set(h.date, h);
          }
        });
        targetList.forEach((h) => merged.set(h.date, h));
        onChange({ ...config, holidays: Array.from(merged.values()) });
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Kontrol Shift Minggu Berjalan */}
      <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
        <div className="px-6 py-4.5 border-b border-sky-100/80">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-slate-900">
              Kalender Shift & Tanggal Merah · {MONTH_NAMES[viewMonth]} {viewYear}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Rotasi mingguan Senin–Jumat (Shift 1 → Shift 3 → Shift 2) beserta lembur akhir pekan (LS1/LS2/Libur) & deteksi tanggal merah otomatis
            </p>
          </div>
        </div>

        {/* Pilihan: Sekarang Sedang Shift Berapa? (Tampil saat belum disimpan atau saat klik Edit) */}
        {showShiftSelector ? (
          <div className="px-6 py-4 bg-sky-50/45 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-sky-700 shrink-0" />
                  <p className="text-xs font-semibold text-slate-900">
                    Sekarang Sedang Shift Berapa?
                  </p>
                </div>
                {config.isShiftLocked && isEditingShift && (
                  <button
                    type="button"
                    onClick={() => setIsEditingShift(false)}
                    className="lg:hidden text-xs font-medium text-slate-500 hover:text-slate-800"
                  >
                    Batal
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Minggu berjalan ({formatShortExcelDate(currentWeekMondayStr)} –{' '}
                {formatShortExcelDate(currentWeekSundayStr)}) · Jadwal sebulan penuh otomatis mengikuti urutan{' '}
                <span className="font-medium text-slate-700">
                  Shift 1 → Shift 3 → Shift 2 → Shift 1
                </span>
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
              <div
                role="radiogroup"
                aria-label="Pilih shift minggu berjalan"
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                {(['shift_1', 'shift_2', 'shift_3'] as const).map((code) => {
                  const meta = SHIFT_META[code];
                  const isSelected = activeCurrentWeekShift === code;
                  const isDarkText = code === 'shift_1';
                  return (
                    <button
                      key={code}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setPendingShiftToApply(code)}
                      className={`px-3.5 py-2 rounded-xl border text-left transition-all ${
                        isSelected
                          ? meta.selectorActiveClass
                          : 'bg-white border-sky-200 text-slate-700 hover:bg-sky-50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2.5 h-2.5 rounded-xs shrink-0 ${
                            isSelected
                              ? isDarkText
                                ? 'bg-yellow-950'
                                : 'bg-white'
                              : meta.dotClass
                          }`}
                        />
                        <span className="text-xs font-semibold">{meta.short}</span>
                      </div>
                      <p
                        className={`text-[11px] font-mono tabular-nums mt-0.5 pl-4.5 ${
                          isSelected
                            ? isDarkText
                              ? 'text-yellow-900'
                              : 'text-white/90'
                            : 'text-slate-500'
                        }`}
                      >
                        {meta.hours}
                      </p>
                    </button>
                  );
                })}
              </div>

              {config.isShiftLocked && isEditingShift && (
                <button
                  type="button"
                  onClick={() => setIsEditingShift(false)}
                  className="hidden lg:inline-flex px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-xl transition-colors"
                >
                  Batal
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="px-6 py-3 bg-sky-50/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-700 min-w-0">
              <span
                className={`w-2.5 h-2.5 rounded-xs shrink-0 ${SHIFT_META[activeCurrentWeekShift].dotClass}`}
              />
              <span className="leading-snug break-words">
                Shift Minggu Ini:{' '}
                <strong className="font-semibold text-slate-900">
                  {SHIFT_META[activeCurrentWeekShift].label}
                </strong>{' '}
                <span className="text-slate-500 font-mono tabular-nums">
                  ({formatShortExcelDate(currentWeekMondayStr)} –{' '}
                  {formatShortExcelDate(currentWeekSundayStr)})
                </span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsEditingShift(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-700 bg-white hover:bg-sky-50 border border-sky-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit Shift</span>
            </button>
          </div>
        )}
      </section>

      {/* Kalender Bulanan (Tampilan Jadwal) */}
      <MonthlyShiftCalendarGrid
        viewMonth={viewMonth}
        viewYear={viewYear}
        shiftCalendar={config}
        overtimeByMonth={overtimeByMonth}
        payrollCutoffDay={payrollCutoffDay}
        allowQuickAdd={false}
        onChangeMonth={setViewMonth}
        onChangeYear={setViewYear}
        yearOptions={yearOptions}
        onSelectToday={() => {
          const now = new Date();
          setViewMonth(now.getMonth());
          setViewYear(now.getFullYear());
        }}
      />

      {/* Daftar Hari Libur Nasional & Tambah Libur Kustom */}
      <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-sky-100/80 bg-sky-50/35 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-[15px] font-semibold text-slate-900">
              Jadwal Tanggal Merah {viewYear} ({holidaysInViewYear.length} hari)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {viewYear === 2028
                ? 'Acuan Kalender Nasional 2028 (Cuti Bersama menyusul SKB 3 Menteri)'
                : `Acuan resmi Libur Nasional & Cuti Bersama ${
                    officialHolidaysForViewYear ? viewYear : '2026–2028'
                  } (SKB 3 Menteri)`}
            </p>
          </div>

          <button
            type="button"
            onClick={handleRestoreOfficialHolidays}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-700 bg-white hover:bg-sky-50 border border-sky-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>
              {officialHolidaysForViewYear
                ? `Pulihkan Libur Resmi ${viewYear}`
                : 'Pulihkan Libur Resmi 2026–2028'}
            </span>
          </button>
        </div>

        {/* Ringkasan Libur Nasional Setahun (di atas list bulan) */}
        <div className="px-5 sm:px-6 py-2.5 bg-rose-50/35 border-b border-sky-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="inline-flex items-center gap-1.5 text-slate-700">
            <span className="font-mono text-xs font-extrabold text-red-600 leading-none">
              {pureNationalCountInViewYear}
            </span>
            <span>
              <strong className="font-semibold text-slate-900">
                Libur Nasional
              </strong>{' '}
              selama tahun {viewYear}
            </span>
          </div>
          {holidaysInViewYear.length > pureNationalCountInViewYear && (
            <span className="text-[11px] text-slate-500 tabular-nums">
              + {holidaysInViewYear.length - pureNationalCountInViewYear} hari Cuti Bersama / Tambahan
            </span>
          )}
        </div>

        {holidaysGroupedByMonth.length === 0 ? (
          <div className="px-6 py-8 text-center text-xs text-slate-500">
            Belum ada daftar tanggal merah tersimpan untuk tahun {viewYear}. Gunakan form di bawah untuk menambahkan tanggal merah.
          </div>
        ) : (
          <div>
            {holidaysGroupedByMonth.map((group, groupIdx) => (
              <div key={group.monthIdx}>
                {/* Pemisah Antar Bulan */}
                <div
                  className={`px-6 py-2 bg-sky-50/75 border-b border-sky-200/70 flex items-center justify-between ${
                    groupIdx > 0 ? 'border-t border-sky-200/70' : ''
                  }`}
                >
                  <span className="text-xs font-bold uppercase tracking-wider text-sky-900">
                    {group.monthName} {viewYear}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">
                    {group.items.length} hari
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {group.items.map((holiday) => {
                    const isPureNational = isPureNationalHoliday(holiday);
                    const isCuti = isCutiBersama(holiday);
                    const dayNum = holiday.date.slice(8, 10);
                    const monthShort = group.monthName.slice(0, 3);
                    const dayShort = getIndonesianDayName(holiday.date).slice(0, 3);

                    return (
                      <div
                        key={holiday.date}
                        className="px-6 py-2.5 flex items-center justify-between gap-3 hover:bg-sky-50/25 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <span
                            className={`w-24 shrink-0 font-mono text-xs font-bold tabular-nums ${
                              isPureNational ? 'text-red-600' : 'text-slate-700'
                            }`}
                          >
                            {dayNum} {monthShort}{' '}
                            <span className="font-sans font-normal text-slate-400">
                              ({dayShort})
                            </span>
                          </span>

                          <p className="text-xs font-medium text-slate-900 leading-snug break-words">
                            {holiday.name}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded border text-[10.5px] font-medium ${
                              isPureNational
                                ? 'bg-red-50 text-red-700 border-red-200'
                                : isCuti
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-sky-50 text-sky-700 border-sky-200'
                            }`}
                          >
                            {isPureNational
                              ? 'Libur Nasional'
                              : isCuti
                              ? 'Cuti Bersama'
                              : 'Kustom'}
                          </span>

                          <button
                            type="button"
                            onClick={() => handleRemoveHoliday(holiday.date)}
                            aria-label={`Hapus ${holiday.name}`}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Form Tambah Libur Manual (Posisi di Bawah) */}
        <form
          onSubmit={handleAddCustomHoliday}
          className="px-6 py-4 bg-sky-50/35 border-t border-sky-200/80 space-y-3"
        >
          <p className="text-xs font-semibold text-slate-800">
            Tambah Libur Manual
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-3">
              <label
                htmlFor="custom-holiday-date"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Tanggal Libur
              </label>
              <DatePicker
                id="custom-holiday-date"
                ariaLabel="Pilih tanggal libur tambahan"
                value={customHolidayDate}
                defaultMonth={viewMonth}
                defaultYear={viewYear}
                holidayDates={holidayNameMap}
                onChange={setCustomHolidayDate}
              />
            </div>

            <div className="sm:col-span-6">
              <label
                htmlFor="custom-holiday-name"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Keterangan Hari Libur
              </label>
              <input
                id="custom-holiday-name"
                type="text"
                value={customHolidayName}
                onChange={(e) => setCustomHolidayName(e.target.value)}
                placeholder="Misal: Libur Ulang Tahun Perusahaan / Cuti Bersama"
                className="w-full h-9 px-3 text-xs bg-white border border-sky-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
              />
            </div>

            <div className="sm:col-span-3">
              <button
                type="submit"
                className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Tanggal Merah</span>
              </button>
            </div>
          </div>
        </form>
      </section>

      {pendingShiftToApply &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs overscroll-none"
          role="dialog"
          aria-modal="true"
          aria-labelledby="apply-shift-modal-title"
        >
          <div className="w-full max-w-sm max-h-[85dvh] bg-white border border-sky-200/80 shadow-xl rounded-2xl flex flex-col overflow-hidden overscroll-contain">
            <div className="px-4 py-3.5 bg-sky-600 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Clock className="w-4 h-4 text-sky-100 shrink-0" />
                <h3
                  id="apply-shift-modal-title"
                  className="font-display text-sm font-semibold leading-snug"
                >
                  Terapkan Shift Ini ke Kalender?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingShiftToApply(null)}
                aria-label="Tutup konfirmasi shift"
                className="p-1 text-sky-100 hover:text-white hover:bg-sky-700 rounded-lg transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 space-y-3">
              <div className="px-3.5 py-3 rounded-xl bg-sky-50/70 border border-sky-200/80 space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-xs shrink-0 ${SHIFT_META[pendingShiftToApply].dotClass}`}
                  />
                  <span className="text-xs font-bold text-slate-900">
                    {SHIFT_META[pendingShiftToApply].label}
                  </span>
                </div>
                <p className="text-[11px] font-mono text-slate-600 tabular-nums pl-4.5">
                  Minggu {formatShortExcelDate(currentWeekMondayStr)} –{' '}
                  {formatShortExcelDate(currentWeekSundayStr)}
                </p>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                Jadwal kalender sebulan penuh dan rotasi mingguan (
                <span className="font-medium text-slate-800">
                  Shift 1 → Shift 3 → Shift 2
                </span>
                ) akan otomatis mengikuti pilihan ini. Anda tetap bisa mengubahnya kapan saja lewat tombol <strong>Edit Shift</strong>.
              </p>
            </div>

            <div className="px-4 py-3 bg-sky-50/50 border-t border-sky-100 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPendingShiftToApply(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmApplyShift}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Ya, Terapkan</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
