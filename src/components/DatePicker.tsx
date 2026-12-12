import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { MONTH_NAMES, parseDateString } from '../utils/formatters';
import { ThemedSelect } from './ThemedSelect';
import { useScrollLock } from '../hooks/useScrollLock';

interface DatePickerProps {
  id?: string;
  value: string; // YYYY-MM-DD or ''
  onChange: (value: string) => void;
  defaultMonth?: number; // 0-11
  defaultYear?: number;
  holidayDates?: Map<string, string>;
  placeholder?: string;
  ariaLabel?: string;
}

const SHORT_WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const YEAR_OPTIONS = [2024, 2025, 2026, 2027, 2028];

function toDateStr(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatDisplayDate(dateStr: string): string {
  const d = parseDateString(dateStr);
  if (!d) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export const DatePicker: React.FC<DatePickerProps> = ({
  id,
  value,
  onChange,
  defaultMonth,
  defaultYear,
  holidayDates,
  placeholder = 'hh/bb/tttt',
  ariaLabel,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true
  );
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const now = new Date();
  const todayStr = toDateStr(now.getFullYear(), now.getMonth(), now.getDate());

  const initialDate = parseDateString(value);
  const [viewYear, setViewYear] = useState<number>(
    initialDate?.getFullYear() ?? defaultYear ?? now.getFullYear()
  );
  const [viewMonth, setViewMonth] = useState<number>(
    initialDate?.getMonth() ?? defaultMonth ?? now.getMonth()
  );

  useEffect(() => {
    if (!isOpen) return;
    const parsed = parseDateString(value);
    if (parsed) {
      setViewYear(parsed.getFullYear());
      setViewMonth(parsed.getMonth());
    } else {
      setViewYear(defaultYear ?? now.getFullYear());
      setViewMonth(defaultMonth ?? now.getMonth());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, value, defaultMonth, defaultYear]);

  const updatePopoverPosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popoverWidth = 304;
    const popoverHeight = 356;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow >= popoverHeight || rect.top < popoverHeight
        ? Math.min(rect.bottom + 6, window.innerHeight - popoverHeight - 12)
        : Math.max(12, rect.top - popoverHeight - 6);
    const left = Math.min(
      Math.max(12, rect.left),
      window.innerWidth - popoverWidth - 12
    );
    setCoords({ top, left });
  };

  useScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;

    setIsDesktop(window.innerWidth >= 640);
    updatePopoverPosition();

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        (target && triggerRef.current?.contains(target)) ||
        (target && popoverRef.current?.contains(target)) ||
        target?.closest?.('[data-themed-select-portal="true"]')
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handleResize = () => {
      setIsDesktop(window.innerWidth >= 640);
      updatePopoverPosition();
    };
    const handleScroll = (e: Event) => {
      if (e.target instanceof Node && popoverRef.current?.contains(e.target)) {
        return;
      }
      updatePopoverPosition();
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, true);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [isOpen]);

  const calendarCells = useMemo(() => {
    const firstDayDow = new Date(viewYear, viewMonth, 1).getDay();
    // Awal minggu Senin: Sen=0 .. Min=6
    const leadingDays = (firstDayDow + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();

    const cells: Array<{
      dateStr: string;
      day: number;
      inCurrentMonth: boolean;
      isWeekend: boolean;
    }> = [];

    for (let i = leadingDays - 1; i >= 0; i--) {
      const day = prevMonthDays - i;
      const prevDate = new Date(viewYear, viewMonth - 1, day);
      const dow = prevDate.getDay();
      cells.push({
        dateStr: toDateStr(prevDate.getFullYear(), prevDate.getMonth(), day),
        day,
        inCurrentMonth: false,
        isWeekend: dow === 0 || dow === 6,
      });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const curDate = new Date(viewYear, viewMonth, day);
      const dow = curDate.getDay();
      cells.push({
        dateStr: toDateStr(viewYear, viewMonth, day),
        day,
        inCurrentMonth: true,
        isWeekend: dow === 0 || dow === 6,
      });
    }

    const totalCells = cells.length <= 35 ? 35 : 42;
    const remaining = totalCells - cells.length;
    for (let day = 1; day <= remaining; day++) {
      const nextDate = new Date(viewYear, viewMonth + 1, day);
      const dow = nextDate.getDay();
      cells.push({
        dateStr: toDateStr(nextDate.getFullYear(), nextDate.getMonth(), day),
        day,
        inCurrentMonth: false,
        isWeekend: dow === 0 || dow === 6,
      });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const displayText = formatDisplayDate(value);

  const popoverNode =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          <>
            <div
              className="fixed inset-0 z-[70] bg-slate-900/30 sm:bg-transparent touch-none overscroll-none"
              onClick={() => setIsOpen(false)}
              aria-hidden="true"
            />

            <div
              ref={popoverRef}
              role="dialog"
              aria-label={ariaLabel || 'Pilih tanggal'}
              style={
                coords && isDesktop
                  ? { top: `${coords.top}px`, left: `${coords.left}px` }
                  : undefined
              }
              className="fixed inset-x-4 top-1/2 -translate-y-1/2 sm:translate-y-0 sm:inset-x-auto z-[75] sm:w-[304px] max-h-[85dvh] overflow-y-auto overscroll-contain touch-pan-y bg-white border border-sky-200 rounded-2xl shadow-xl"
            >
              {/* Header */}
              <div className="px-3 py-2.5 bg-sky-50/80 border-b border-sky-100 flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={goPrevMonth}
                  aria-label="Bulan sebelumnya"
                  className="p-1.5 text-slate-600 hover:text-sky-700 hover:bg-white border border-transparent hover:border-sky-200 rounded-lg transition-colors shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-1 min-w-0">
                  <ThemedSelect
                    ariaLabel="Bulan kalender picker"
                    popupTitle="Pilih Bulan"
                    value={String(viewMonth)}
                    onChange={(val) => setViewMonth(Number(val))}
                    options={MONTH_NAMES.map((name, idx) => ({
                      value: String(idx),
                      label: name,
                    }))}
                    className="h-7 px-2 text-xs font-semibold bg-white hover:bg-sky-50/50 border border-sky-200 rounded-lg text-sky-950 focus:outline-none focus:border-sky-600"
                  />
                  <ThemedSelect
                    ariaLabel="Tahun kalender picker"
                    popupTitle="Pilih Tahun"
                    value={String(viewYear)}
                    onChange={(val) => setViewYear(Number(val))}
                    options={YEAR_OPTIONS.map((yr) => ({
                      value: String(yr),
                      label: String(yr),
                    }))}
                    className="h-7 px-2 text-xs font-mono font-semibold tabular-nums bg-white hover:bg-sky-50/50 border border-sky-200 rounded-lg text-sky-950 focus:outline-none focus:border-sky-600"
                  />
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={goNextMonth}
                    aria-label="Bulan berikutnya"
                    className="p-1.5 text-slate-600 hover:text-sky-700 hover:bg-white border border-transparent hover:border-sky-200 rounded-lg transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    aria-label="Tutup kalender"
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-white rounded-lg transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Kalender */}
              <div className="p-3">
                <div className="grid grid-cols-7 gap-1 mb-1.5">
                  {SHORT_WEEKDAYS.map((day, idx) => (
                    <div
                      key={day}
                      className={`text-center text-[10.5px] font-semibold py-1 rounded-md ${
                        idx === 5 || idx === 6
                          ? 'text-rose-700 bg-rose-50/70'
                          : 'text-slate-600 bg-sky-50/50'
                      }`}
                    >
                      {day}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {calendarCells.map((cell) => {
                    const isSelected = value === cell.dateStr;
                    const isToday = todayStr === cell.dateStr;
                    const holidayName = holidayDates?.get(cell.dateStr);

                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        title={holidayName || undefined}
                        onClick={() => {
                          onChange(cell.dateStr);
                          setIsOpen(false);
                        }}
                        className={`h-8 w-full flex items-center justify-center rounded-lg font-mono text-xs tabular-nums transition-colors ${
                          isSelected
                            ? 'bg-sky-600 text-white font-bold shadow-xs'
                            : !cell.inCurrentMonth
                            ? holidayName || cell.isWeekend
                              ? 'text-rose-300 hover:bg-rose-50/60 hover:text-rose-500'
                              : 'text-slate-300 hover:bg-sky-50 hover:text-slate-500'
                            : holidayName
                            ? 'bg-rose-100/90 border border-rose-300 text-rose-900 font-bold hover:bg-rose-200/80'
                            : isToday
                            ? 'bg-sky-50 ring-2 ring-sky-600 text-sky-900 font-bold hover:bg-sky-100'
                            : cell.isWeekend
                            ? 'text-rose-600 font-semibold hover:bg-rose-50'
                            : 'text-slate-800 font-semibold hover:bg-sky-100/70 hover:text-sky-950'
                        }`}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Footer */}
              <div className="px-3 py-2.5 bg-sky-50/50 border-t border-sky-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onChange(todayStr);
                    setIsOpen(false);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-sky-700 bg-white hover:bg-sky-100/70 border border-sky-200 rounded-lg transition-colors"
                >
                  Hari Ini
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setIsOpen(false);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-white hover:bg-slate-100 hover:text-slate-900 border border-sky-200 rounded-lg transition-colors"
                >
                  Reset
                </button>
              </div>
            </div>
          </>,
          document.body
        )
      : null;

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full h-9 px-2.5 flex items-center justify-between gap-2 text-xs font-mono tabular-nums border rounded-lg transition-colors focus:outline-none ${
          isOpen
            ? 'bg-white border-sky-600 ring-2 ring-sky-500/20 text-slate-900'
            : 'bg-sky-50/35 hover:bg-white border-sky-200 text-slate-900 hover:border-sky-300'
        }`}
      >
        <span className={displayText ? 'font-medium text-slate-900' : 'text-slate-400'}>
          {displayText || placeholder}
        </span>
        <CalendarDays className="w-3.5 h-3.5 text-sky-600 shrink-0" />
      </button>

      {popoverNode}
    </div>
  );
};
