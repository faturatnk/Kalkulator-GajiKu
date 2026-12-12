import React, { useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  HolidayEntry,
  OvertimeConfig,
  ShiftCalendarConfig,
  ShiftCode,
  ShiftRotationConfig,
  WorkingShiftCode,
} from '../types/income';
import {
  MONTH_NAMES,
  formatShortExcelDate,
  getCutoffMonthKeyForDateStr,
  getIndonesianDayName,
  isWeekendDate,
} from '../utils/formatters';
import { ThemedSelect } from './ThemedSelect';
import {
  SHIFT_META,
  getAutoScheduleForDate,
  getMondayStr,
  getResolvedRotation,
  getRotatedWeekShift,
  isCutiBersama,
  isPureNationalHoliday,
  toDateStr,
} from '../utils/shiftSchedule';
import { getDynamicYearOptions, useRealtimeNow } from '../hooks/useRealtimeNow';

export interface CalendarDayCell {
  dateStr: string;
  day: number;
  holiday?: HolidayEntry;
  effectiveShift?: Exclude<ShiftCode, ''>;
  weekShift?: WorkingShiftCode | null;
}

interface MonthlyShiftCalendarGridProps {
  viewMonth: number;
  viewYear: number;
  shiftCalendar: ShiftCalendarConfig;
  overtimeByMonth: Record<string, OvertimeConfig>;
  payrollCutoffDay?: number;
  allowQuickAdd?: boolean;
  onClickDate?: (cell: CalendarDayCell) => void;
  onSelectToday?: () => void;
  onChangeMonth?: (month: number) => void;
  onChangeYear?: (year: number) => void;
  yearOptions?: number[];
  title?: string;
  subtitle?: string;
}

const SHORT_WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export const MonthlyShiftCalendarGrid: React.FC<MonthlyShiftCalendarGridProps> = ({
  viewMonth,
  viewYear,
  shiftCalendar,
  overtimeByMonth,
  payrollCutoffDay = 1,
  allowQuickAdd = false,
  onClickDate,
  onSelectToday,
  onChangeMonth,
  onChangeYear,
  yearOptions,
  title,
  subtitle,
}) => {
  const today = useRealtimeNow();
  const resolvedYearOptions = useMemo(
    () => yearOptions ?? getDynamicYearOptions(today.getFullYear()),
    [yearOptions, today]
  );
  const todayStr = toDateStr(today.getFullYear(), today.getMonth(), today.getDate());
  const currentWeekMondayStr = getMondayStr(today);

  const rotation: ShiftRotationConfig = useMemo(
    () => getResolvedRotation(shiftCalendar.rotation, currentWeekMondayStr),
    [shiftCalendar.rotation, currentWeekMondayStr]
  );

  const holidayMap = useMemo(() => {
    const map = new Map<string, HolidayEntry>();
    shiftCalendar.holidays.forEach((h) => map.set(h.date, h));
    return map;
  }, [shiftCalendar.holidays]);

  const calendarCells = useMemo(() => {
    const firstDow = new Date(viewYear, viewMonth, 1).getDay();
    const leadingEmpty = (firstDow + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<CalendarDayCell | null> = [];

    for (let i = 0; i < leadingEmpty; i++) {
      cells.push(null);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = toDateStr(viewYear, viewMonth, day);
      const holiday = holidayMap.get(dateStr);
      const manualShift = shiftCalendar.shiftByDate[dateStr];
      const autoShift = getAutoScheduleForDate(dateStr, rotation);
      const effectiveShift = manualShift ?? (holiday ? undefined : autoShift ?? undefined);
      const weekShift = getRotatedWeekShift(dateStr, rotation);

      cells.push({
        dateStr,
        day,
        holiday,
        effectiveShift,
        weekShift,
      });
    }

    return cells;
  }, [viewYear, viewMonth, holidayMap, shiftCalendar.shiftByDate, rotation]);

  const monthStats = useMemo(() => {
    const counts = {
      shift_1: 0,
      shift_2: 0,
      shift_3: 0,
      ls_1: 0,
      ls_2: 0,
      libur: 0,
    };
    calendarCells.forEach((cell) => {
      if (!cell) return;
      if (cell.holiday || cell.effectiveShift === 'off') {
        counts.libur += 1;
        return;
      }
      if (cell.effectiveShift) {
        counts[cell.effectiveShift] += 1;
      }
    });
    return counts;
  }, [calendarCells]);

  const holidaysInViewYear = useMemo(
    () =>
      [...shiftCalendar.holidays]
        .filter((h) => h.date.startsWith(`${viewYear}-`))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [shiftCalendar.holidays, viewYear]
  );

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;

  const nationalHolidaysInViewMonth = useMemo(
    () =>
      holidaysInViewYear.filter(
        (h) => h.date.startsWith(monthPrefix) && isPureNationalHoliday(h)
      ),
    [holidaysInViewYear, monthPrefix]
  );

  const otherHolidaysInViewMonth = useMemo(
    () =>
      holidaysInViewYear.filter(
        (h) => h.date.startsWith(monthPrefix) && !isPureNationalHoliday(h)
      ),
    [holidaysInViewYear, monthPrefix]
  );

  const minYear = resolvedYearOptions[0] ?? 2024;
  const maxYear = resolvedYearOptions[resolvedYearOptions.length - 1] ?? 2028;

  const handleStepMonth = (delta: -1 | 1) => {
    if (!onChangeMonth) return;
    let nextMonth = viewMonth + delta;
    let nextYear = viewYear;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear = viewYear - 1;
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear = viewYear + 1;
    }

    if (nextYear < minYear || nextYear > maxYear) {
      return;
    }
    if (nextYear !== viewYear) {
      onChangeYear?.(nextYear);
    }
    onChangeMonth(nextMonth);
  };

  const canStepPrev = viewYear > minYear || viewMonth > 0;
  const canStepNext = viewYear < maxYear || viewMonth < 11;

  return (
    <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
      {(title || subtitle) && (
        <div className="px-5 sm:px-6 py-4 border-b border-sky-100/80 bg-sky-50/35">
          <div className="min-w-0">
            {title && (
              <h3 className="font-display text-[15px] font-semibold text-slate-900">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>
      )}

      <div className="px-5 py-3.5 bg-sky-50/40 border-b border-sky-100 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-slate-700">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-yellow-300 border border-yellow-500/70 inline-block" />
            <span>
              Shift 1 <span className="text-slate-500 font-mono">({monthStats.shift_1})</span>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-emerald-400 border border-emerald-600/40 inline-block" />
            <span>
              Shift 2 <span className="text-slate-500 font-mono">({monthStats.shift_2})</span>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-sky-400 border border-sky-600/40 inline-block" />
            <span>
              Shift 3 <span className="text-slate-500 font-mono">({monthStats.shift_3})</span>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-orange-200 border border-orange-400 inline-block" />
            <span>
              LS1 <span className="text-slate-500 font-mono">({monthStats.ls_1})</span>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-purple-200 border border-purple-400 inline-block" />
            <span>
              LS2 <span className="text-slate-500 font-mono">({monthStats.ls_2})</span>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-rose-300 border border-rose-400 inline-block" />
            <span>
              Libur <span className="text-slate-500 font-mono">({monthStats.libur})</span>
            </span>
          </span>
        </div>

        <button
          type="button"
          onClick={onSelectToday}
          title="Klik untuk kembali ke bulan hari ini"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-sky-200 text-xs font-medium text-sky-900 hover:bg-sky-50 transition-colors"
        >
          <span className="w-2.5 h-2.5 rounded-xs bg-sky-600 shrink-0" />
          <span>
            Hari ini:{' '}
            <span className="font-semibold text-sky-700">
              {getIndonesianDayName(todayStr)}, {formatShortExcelDate(todayStr)}
            </span>
          </span>
        </button>
      </div>

      {/* Ringkasan Libur Nasional Bulan Ini */}
      <div className="px-5 py-3 bg-rose-50/40 border-b border-sky-100 flex flex-col gap-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-800 shrink-0">
            Libur Nasional {MONTH_NAMES[viewMonth]} {viewYear} (
            <span className="font-mono text-red-600">
              {nationalHolidaysInViewMonth.length} hari
            </span>
            ):
          </span>

          {nationalHolidaysInViewMonth.length === 0 ? (
            <span className="text-slate-500">
              Tidak ada hari libur nasional pada bulan ini.
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {nationalHolidaysInViewMonth.map((h) => (
                <span
                  key={h.date}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white border border-red-200 text-[11px]"
                >
                  <span className="font-mono font-bold text-red-600 tabular-nums">
                    {h.date.slice(8, 10)} {MONTH_NAMES[viewMonth].slice(0, 3)}
                  </span>
                  <span className="text-slate-700 font-medium">{h.name}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {otherHolidaysInViewMonth.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
            <span className="font-medium text-slate-500">
              Cuti Bersama / Tambahan ({otherHolidaysInViewMonth.length}):
            </span>
            {otherHolidaysInViewMonth.map((h) => (
              <span
                key={h.date}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/80 border border-slate-200"
              >
                <span className="font-mono font-semibold text-slate-700 tabular-nums">
                  {h.date.slice(8, 10)} {MONTH_NAMES[viewMonth].slice(0, 3)}
                </span>
                <span className="text-slate-600">{h.name}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="p-2.5 sm:p-5">
        {(onChangeMonth || onChangeYear) && (
          <div className="mb-3 px-3 py-2.5 rounded-xl bg-sky-50/80 border border-sky-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span className="text-xs font-semibold text-sky-950">
              Bulan &amp; Tahun Kalender
            </span>

            <div className="flex items-center gap-1.5 w-full sm:w-auto">
              {onChangeMonth && (
                <button
                  type="button"
                  onClick={() => handleStepMonth(-1)}
                  disabled={!canStepPrev}
                  aria-label="Bulan sebelumnya"
                  title="Bulan sebelumnya"
                  className="inline-flex items-center justify-center w-9 h-9 bg-white hover:bg-sky-100/70 disabled:opacity-40 disabled:pointer-events-none border border-sky-200 rounded-lg text-sky-700 transition-colors shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}
              <div className="flex items-center gap-1.5 flex-1 sm:flex-initial">
                {onChangeMonth && (
                  <ThemedSelect
                    ariaLabel="Pilih bulan kalender"
                    popupTitle="Pilih Bulan Kalender"
                    value={String(viewMonth)}
                    onChange={(val) => onChangeMonth(Number(val))}
                    options={MONTH_NAMES.map((name, idx) => ({
                      value: String(idx),
                      label: name,
                    }))}
                    className="flex-1 sm:w-36 h-9 px-3 text-xs font-semibold bg-white hover:bg-sky-50/50 border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600 transition-colors"
                  />
                )}
                {onChangeYear && (
                  <ThemedSelect
                    ariaLabel="Pilih tahun kalender"
                    popupTitle="Pilih Tahun Kalender"
                    value={String(viewYear)}
                    onChange={(val) => onChangeYear(Number(val))}
                    options={resolvedYearOptions.map((yr) => ({
                      value: String(yr),
                      label: String(yr),
                    }))}
                    className="w-24 h-9 px-3 text-xs font-mono font-semibold tabular-nums bg-white hover:bg-sky-50/50 border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600 transition-colors"
                  />
                )}
              </div>
              {onChangeMonth && (
                <button
                  type="button"
                  onClick={() => handleStepMonth(1)}
                  disabled={!canStepNext}
                  aria-label="Bulan berikutnya"
                  title="Bulan berikutnya"
                  className="inline-flex items-center justify-center w-9 h-9 bg-white hover:bg-sky-100/70 disabled:opacity-40 disabled:pointer-events-none border border-sky-200 rounded-lg text-sky-700 transition-colors shrink-0"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-7 gap-1 sm:gap-2.5 mb-1.5 sm:mb-2">
          {SHORT_WEEKDAYS.map((dayName, idx) => (
            <div
              key={dayName}
              className={`min-w-0 text-center text-[10.5px] sm:text-xs font-semibold py-1 sm:py-1.5 rounded-md sm:rounded-lg whitespace-nowrap ${
                idx === 5 || idx === 6
                  ? 'text-rose-700 bg-rose-50/70'
                  : 'text-slate-700 bg-sky-50/60'
              }`}
            >
              {dayName}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-2.5">
          {calendarCells.map((cell, idx) => {
            if (!cell) {
              return <div key={`empty-${idx}`} className="min-h-[68px] sm:min-h-[96px]" />;
            }

            const isToday = todayStr === cell.dateStr;
            const shiftMeta = cell.effectiveShift
              ? SHIFT_META[cell.effectiveShift]
              : null;
            const isNationalHol = Boolean(
              cell.holiday && isPureNationalHoliday(cell.holiday)
            );
            const isCutiHol = Boolean(cell.holiday && isCutiBersama(cell.holiday));
            const cellCutoffKey = getCutoffMonthKeyForDateStr(
              cell.dateStr,
              payrollCutoffDay
            );
            const cellCalendarKey = cell.dateStr.slice(0, 7);
            const cutoffRows = (overtimeByMonth[cellCutoffKey]?.rows ?? []).filter(
              (r) => r.date === cell.dateStr
            );
            const legacyCalRows =
              cellCalendarKey !== cellCutoffKey
                ? (overtimeByMonth[cellCalendarKey]?.rows ?? []).filter(
                    (r) =>
                      r.date === cell.dateStr &&
                      !cutoffRows.some((cr) => cr.id === r.id)
                  )
                : [];
            const loggedCount = cutoffRows.length + legacyCalRows.length;

            let tileClass = 'bg-white border-slate-200 text-slate-800';
            let dayClass = 'text-slate-900';

            if (cell.holiday) {
              if (isNationalHol) {
                tileClass = allowQuickAdd
                  ? 'bg-red-50/95 border-red-300 text-red-950 hover:bg-red-100/80'
                  : 'bg-red-50/95 border-red-300 text-red-950';
                dayClass = 'text-red-600';
              } else {
                tileClass = allowQuickAdd
                  ? 'bg-rose-100/80 border-rose-300 text-rose-950 hover:bg-rose-100'
                  : 'bg-rose-100/80 border-rose-300 text-rose-950';
                dayClass = 'text-slate-900';
              }
            } else if (shiftMeta) {
              tileClass = shiftMeta.tileClass;
              dayClass = shiftMeta.dayClass;
            }

            const baseCellClass = `min-w-0 w-full min-h-[68px] sm:min-h-[96px] p-1 sm:p-2 rounded-lg sm:rounded-xl border flex flex-col justify-between gap-1 text-left overflow-hidden transition-all ${tileClass} ${
              isToday
                ? 'ring-2 sm:ring-[3px] ring-sky-600 ring-offset-1 sm:ring-offset-2 shadow-md shadow-sky-500/20 relative z-10'
                : ''
            }`;

            const cellContent = (
              <>
                <div className="flex items-start justify-between gap-0.5 w-full min-w-0">
                  <span
                    className={`font-mono text-xs sm:text-lg font-extrabold tracking-tight tabular-nums leading-none ${dayClass} ${
                      isToday ? 'underline decoration-2 decoration-sky-600 underline-offset-2 sm:underline-offset-4' : ''
                    }`}
                  >
                    {cell.day}
                  </span>

                  <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                    {loggedCount > 0 && (
                      <span className="px-0.5 sm:px-1 py-[1px] sm:py-0.5 rounded bg-emerald-600 text-white font-mono text-[7.5px] sm:text-[9px] font-bold leading-none">
                        OT
                      </span>
                    )}
                    {isToday && (
                      <span className="w-1.5 h-1.5 sm:w-2.5 sm:h-2.5 rounded-xs bg-sky-600 shrink-0" />
                    )}
                  </div>
                </div>

                {cell.holiday ? (
                  <div className="w-full min-w-0 text-center space-y-0.5 overflow-hidden">
                    {isCutiHol ? (
                      <p className="text-[7.5px] sm:text-[11.5px] md:text-xs font-bold leading-[1.08] tracking-[-0.02em] sm:tracking-tight text-rose-950 break-words">
                        <span className="block sm:inline">Cuti</span>{' '}
                        <span className="block sm:inline">Bersama</span>
                      </p>
                    ) : (
                      <p
                        className={`text-[9.5px] sm:text-xs font-bold leading-tight break-words ${
                          isNationalHol ? 'text-red-700' : 'text-rose-950'
                        }`}
                      >
                        Libur
                      </p>
                    )}
                    {!isWeekendDate(cell.dateStr) && cell.weekShift && (
                      <p className="text-[7.5px] sm:text-[9.5px] font-semibold leading-tight text-slate-700">
                        {SHIFT_META[cell.weekShift].short}
                      </p>
                    )}
                    <p className="hidden sm:block text-[9.5px] md:text-[10px] leading-tight text-slate-700 break-words">
                      {cell.holiday.name}
                    </p>
                  </div>
                ) : shiftMeta ? (
                  <div className="w-full min-w-0 text-center space-y-0.5 overflow-hidden">
                    <p className="text-[9px] sm:text-xs md:text-[13px] font-bold tracking-tight leading-tight break-words">
                      {shiftMeta.short}
                    </p>
                    <p
                      className={`hidden sm:block font-mono text-[9px] md:text-[10px] font-medium tabular-nums leading-tight break-words ${shiftMeta.subTextClass}`}
                    >
                      {shiftMeta.hours}
                    </p>
                  </div>
                ) : null}
              </>
            );

            if (allowQuickAdd && onClickDate) {
              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => onClickDate(cell)}
                  title="Klik tanggal untuk menambahkan lembur otomatis ke rekap bulanan"
                  className={`${baseCellClass} cursor-pointer hover:ring-2 hover:ring-sky-500/60 focus:outline-none focus:ring-2 focus:ring-sky-600`}
                >
                  {cellContent}
                </button>
              );
            }

            return (
              <div key={cell.dateStr} className={baseCellClass}>
                {cellContent}
              </div>
            );
          })}
        </div>

        {allowQuickAdd && (
          <p className="mt-3 text-[11px] text-slate-500 text-center">
            Klik salah satu tanggal di kalender untuk menambahkan catatan lembur otomatis ke rekap bulan tersebut.
          </p>
        )}
      </div>
    </section>
  );
};
