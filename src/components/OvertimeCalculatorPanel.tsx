import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Check, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  IncomeItem,
  OvertimeConfig,
  OvertimeRow,
  OvertimeShiftType,
  ShiftCalendarConfig,
} from '../types/income';
import { DEFAULT_OVERTIME_CONFIG, DEFAULT_SHIFT_CALENDAR } from '../data/presets';
import {
  MONTH_NAMES,
  OVERTIME_SHIFT_PRESETS,
  OVERTIME_TYPE_LIST,
  calculateOvertimeBreakdown,
  computeAutoDurationHours,
  computeConversionHours,
  formatConversionFormula,
  formatIDR,
  formatNumberID,
  formatShortExcelDate,
  getActiveCutoffPeriodForDate,
  getCutoffMonthKeyForDateStr,
  getCutoffPeriodForDateStr,
  getIndonesianDayName,
  getOvertimeBadgeClass,
  isAutoHolidayShiftType,
  isWeekendDate,
  parseCurrencyDigits,
} from '../utils/formatters';
import { DatePicker } from './DatePicker';
import { TimeScrollPicker } from './TimeScrollPicker';
import { ResponsiveTableWrapper } from './ResponsiveTableWrapper';
import {
  CalendarDayCell,
  MonthlyShiftCalendarGrid,
} from './MonthlyShiftCalendarGrid';
import { CalendarOvertimeQuickAddModal } from './CalendarOvertimeQuickAddModal';
import { ThemedSelect } from './ThemedSelect';
import { getDynamicYearOptions, useRealtimeNow } from '../hooks/useRealtimeNow';
import { getDefaultTimesForBackupManPower } from '../utils/shiftSchedule';
import { BlueCardBackdrop } from './BlueCardBackdrop';

interface OvertimeCalculatorPanelProps {
  selectedMonth: number;
  selectedYear: number;
  onChangeMonth: (month: number) => void;
  onChangeYear: (year: number) => void;
  onChangePeriod?: (month: number, year: number) => void;
  config: OvertimeConfig;
  onChange: (next: OvertimeConfig) => void;
  overtimeByMonth: Record<string, OvertimeConfig>;
  baseSalary: number;
  fixedAllowances: number;
  monthName: string;
  manualOvertimeItems: IncomeItem[];
  onAddManualOvertime: (name: string, amount: number, notes?: string) => void;
  onToggleManualOvertime: (id: string) => void;
  onUpdateManualOvertimeAmount: (id: string, amount: number) => void;
  onDeleteManualOvertime: (id: string) => void;
  onAddOvertimeFromCalendar?: (row: OvertimeRow) => void;
  onDeleteOvertimeFromCalendar?: (targetMonthKey: string, rowIds: string[]) => void;
  holidayMap?: Map<string, string>;
  shiftCalendar?: ShiftCalendarConfig;
  hourlyDivisor?: number;
  payrollCutoffDay?: number;
  cutoffRangeLabel?: string;
  crossYearBaseSalaryByYear?: Record<number, number>;
  isPeriodLocked?: boolean;
  onShowBottomPopup?: (message: string, isError?: boolean) => void;
  onRequestConfirm: (confirm: {
    title: string;
    message: string;
    itemName?: string;
    confirmLabel?: string;
    onConfirm: () => void;
  }) => void;
}

interface DraftOvertimeForm {
  date: string;
  isHolidayOverride: boolean;
  type: OvertimeShiftType;
  backupPersonName: string;
  startTime: string;
  endTime: string;
  manualDuration: string;
}

const INITIAL_DRAFT: DraftOvertimeForm = {
  date: '',
  isHolidayOverride: false,
  type: '',
  backupPersonName: '',
  startTime: '',
  endTime: '',
  manualDuration: '',
};

function computeDraftPreview(
  draft: DraftOvertimeForm,
  enabled: boolean,
  hourlyRate: number,
  holidayMap?: Map<string, string>
) {
  const autoHolidayType = isAutoHolidayShiftType(draft.type);
  const calendarHolidayName = draft.date ? holidayMap?.get(draft.date) ?? '' : '';
  const isCalendarHoliday = Boolean(calendarHolidayName);

  const tempRow: OvertimeRow = {
    id: 'draft-preview',
    date: draft.date,
    isHolidayOverride:
      autoHolidayType || isCalendarHoliday || draft.isHolidayOverride,
    type: draft.type,
    startTime: draft.startTime,
    endTime: draft.endTime,
    manualDuration:
      draft.manualDuration !== ''
        ? Math.max(0, Number(draft.manualDuration) || 0)
        : null,
  };

  const dayName = getIndonesianDayName(draft.date);
  const isAutoWeekend = isWeekendDate(draft.date);
  const isWeekendOrHoliday =
    autoHolidayType ||
    isCalendarHoliday ||
    draft.isHolidayOverride ||
    isAutoWeekend;

  const autoDuration = computeAutoDurationHours(tempRow, isCalendarHoliday);
  const duration =
    draft.manualDuration !== ''
      ? Math.max(0, Number(draft.manualDuration) || 0)
      : autoDuration;

  const conversion = computeConversionHours(duration, isWeekendOrHoliday);
  const pay = enabled ? Math.round(conversion * hourlyRate) : 0;

  return {
    dayName,
    isAutoWeekend,
    isCalendarHoliday,
    calendarHolidayName,
    isWeekendOrHoliday,
    duration,
    conversion,
    pay,
    formula: formatConversionFormula(duration, isWeekendOrHoliday),
  };
}

export const OvertimeCalculatorPanel: React.FC<OvertimeCalculatorPanelProps> = ({
  selectedMonth,
  selectedYear,
  onChangeMonth,
  onChangeYear,
  onChangePeriod,
  config,
  onChange,
  overtimeByMonth,
  baseSalary,
  fixedAllowances,
  monthName,
  manualOvertimeItems,
  onAddManualOvertime,
  onToggleManualOvertime,
  onUpdateManualOvertimeAmount,
  onDeleteManualOvertime,
  onAddOvertimeFromCalendar,
  onDeleteOvertimeFromCalendar,
  holidayMap,
  shiftCalendar = DEFAULT_SHIFT_CALENDAR,
  hourlyDivisor = 173,
  payrollCutoffDay = 1,
  cutoffRangeLabel,
  crossYearBaseSalaryByYear,
  isPeriodLocked = false,
  onShowBottomPopup,
  onRequestConfirm,
}) => {
  const [draft, setDraft] = useState<DraftOvertimeForm>(INITIAL_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<DraftOvertimeForm>(INITIAL_DRAFT);
  const [editError, setEditError] = useState<string | null>(null);
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualAmount, setManualAmount] = useState('');
  const [manualNotes, setManualNotes] = useState('');
  const [selectedCalendarCell, setSelectedCalendarCell] =
    useState<CalendarDayCell | null>(null);

  const today = useRealtimeNow();
  const liveMonth = today.getMonth();
  const liveYear = today.getFullYear();

  const [calendarMonth, setCalendarMonth] = useState<number>(() =>
    isPeriodLocked ? selectedMonth : new Date().getMonth()
  );
  const [calendarYear, setCalendarYear] = useState<number>(() =>
    isPeriodLocked ? selectedYear : new Date().getFullYear()
  );
  const prevLiveMonthKeyRef = useRef<string>(`${liveYear}-${liveMonth}`);

  useEffect(() => {
    if (isPeriodLocked) {
      setCalendarMonth(selectedMonth);
      setCalendarYear(selectedYear);
      return;
    }
    const nextKey = `${liveYear}-${liveMonth}`;
    const prevKey = prevLiveMonthKeyRef.current;
    if (nextKey !== prevKey) {
      const [prevY, prevM] = prevKey.split('-').map(Number);
      if (calendarYear === prevY && calendarMonth === prevM) {
        setCalendarMonth(liveMonth);
        setCalendarYear(liveYear);
      }
      prevLiveMonthKeyRef.current = nextKey;
    }
  }, [isPeriodLocked, selectedMonth, selectedYear, liveMonth, liveYear, calendarMonth, calendarYear]);

  const yearOptions = useMemo(() => getDynamicYearOptions(liveYear), [liveYear]);

  const holidayDates = useMemo(
    () => (holidayMap ? new Set(holidayMap.keys()) : undefined),
    [holidayMap]
  );

  const result = calculateOvertimeBreakdown(
    baseSalary,
    fixedAllowances,
    config,
    holidayDates,
    hourlyDivisor,
    crossYearBaseSalaryByYear
  );
  const rows = Array.isArray(config.rows) ? config.rows : [];
  const activeMonthKey = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`;

  useEffect(() => {
    setEditingRowId(null);
    setEditError(null);
  }, [activeMonthKey]);

  const manualOvertimeTotal = manualOvertimeItems.reduce(
    (sum, item) => (item.enabled ? sum + item.amount : sum),
    0
  );
  const combinedOvertimeTotal = result.totalPay + manualOvertimeTotal;

  const monthlySummaryList = useMemo(() => {
    return Object.entries(overtimeByMonth)
      .filter(([, cfg]) => Array.isArray(cfg.rows) && cfg.rows.length > 0)
      .map(([key, cfg]) => {
        const [yrStr, moStr] = key.split('-');
        const yearNum = Number(yrStr);
        const monthIdx = Number(moStr) - 1;
        const label =
          MONTH_NAMES[monthIdx] && Number.isFinite(yearNum)
            ? `${MONTH_NAMES[monthIdx]} ${yearNum}`
            : key;
        const calc = calculateOvertimeBreakdown(
          baseSalary,
          fixedAllowances,
          cfg,
          holidayDates,
          hourlyDivisor
        );
        return {
          key,
          yearNum,
          monthIdx,
          label,
          rowCount: calc.rows.length,
          totalDurationHours: calc.totalDurationHours,
          totalConversionHours: calc.totalConversionHours,
          totalPay: calc.totalPay,
          enabled: cfg.enabled,
        };
      })
      .sort((a, b) => b.key.localeCompare(a.key));
  }, [overtimeByMonth, baseSalary, fixedAllowances, holidayDates, hourlyDivisor]);

  const draftCutoffPeriod = useMemo(
    () =>
      draft.date && /^\d{4}-\d{2}-\d{2}$/.test(draft.date)
        ? getCutoffPeriodForDateStr(draft.date, payrollCutoffDay)
        : null,
    [draft.date, payrollCutoffDay]
  );

  const liveActiveCutoffPeriod = useMemo(
    () => getActiveCutoffPeriodForDate(today, payrollCutoffDay),
    [today, payrollCutoffDay]
  );
  const datePickerDefaultMonth =
    liveActiveCutoffPeriod.month === selectedMonth &&
    liveActiveCutoffPeriod.year === selectedYear
      ? liveMonth
      : selectedMonth;
  const datePickerDefaultYear =
    liveActiveCutoffPeriod.month === selectedMonth &&
    liveActiveCutoffPeriod.year === selectedYear
      ? liveYear
      : selectedYear;

  const isHolidayType = draft.type === 'overtime_holiday';

  const draftEffectiveRate = useMemo(() => {
    if (
      config.useAutoHourlyRate &&
      crossYearBaseSalaryByYear &&
      draft.date &&
      /^\d{4}-\d{2}-\d{2}$/.test(draft.date)
    ) {
      const yr = Number(draft.date.slice(0, 4));
      const base = crossYearBaseSalaryByYear[yr];
      if (typeof base === 'number' && base > 0) {
        return Math.round(base / Math.max(1, hourlyDivisor));
      }
    }
    return result.hourlyRate;
  }, [config.useAutoHourlyRate, crossYearBaseSalaryByYear, draft.date, hourlyDivisor, result.hourlyRate]);

  const editEffectiveRate = useMemo(() => {
    if (
      config.useAutoHourlyRate &&
      crossYearBaseSalaryByYear &&
      editDraft.date &&
      /^\d{4}-\d{2}-\d{2}$/.test(editDraft.date)
    ) {
      const yr = Number(editDraft.date.slice(0, 4));
      const base = crossYearBaseSalaryByYear[yr];
      if (typeof base === 'number' && base > 0) {
        return Math.round(base / Math.max(1, hourlyDivisor));
      }
    }
    return result.hourlyRate;
  }, [config.useAutoHourlyRate, crossYearBaseSalaryByYear, editDraft.date, hourlyDivisor, result.hourlyRate]);

  const draftPreview = useMemo(
    () => computeDraftPreview(draft, config.enabled, draftEffectiveRate, holidayMap),
    [draft, config.enabled, draftEffectiveRate, holidayMap]
  );

  const editPreview = useMemo(
    () => computeDraftPreview(editDraft, config.enabled, editEffectiveRate, holidayMap),
    [editDraft, config.enabled, editEffectiveRate, holidayMap]
  );

  const getPresetTimesForForm = (
    otType: OvertimeShiftType,
    dateStr: string
  ): { start: string; end: string } => {
    if (!otType) return { start: '', end: '' };
    if (otType === 'backup_man_power') {
      return getDefaultTimesForBackupManPower(dateStr, shiftCalendar);
    }
    const preset = OVERTIME_SHIFT_PRESETS[otType];
    return {
      start: preset?.defaultStart ?? '',
      end: preset?.defaultEnd ?? '',
    };
  };

  const handleDraftTypeChange = (nextType: OvertimeShiftType) => {
    setFormError(null);
    if (!nextType) {
      setDraft((prev) => ({
        ...prev,
        type: '',
        backupPersonName: '',
        isHolidayOverride: false,
        startTime: '',
        endTime: '',
        manualDuration: '',
      }));
      return;
    }

    setDraft((prev) => {
      const defaultTimes = getPresetTimesForForm(nextType, prev.date);
      return {
        ...prev,
        type: nextType,
        backupPersonName: nextType === 'backup_man_power' ? prev.backupPersonName : '',
        isHolidayOverride: isAutoHolidayShiftType(nextType),
        startTime: defaultTimes.start,
        endTime: defaultTimes.end,
        manualDuration: '',
      };
    });
  };

  const handleSubmitDraft = (e: React.FormEvent) => {
    e.preventDefault();

    if (!draft.date || !draft.type || !draft.startTime || !draft.endTime) {
      setFormError(
        'Lengkapi tanggal, jenis lembur, jam mulai, dan jam selesai terlebih dahulu.'
      );
      return;
    }

    const trimmedBackupName = draft.backupPersonName.trim();
    const newEntry: OvertimeRow = {
      id: `ot-row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: draft.date,
      isHolidayOverride:
        isAutoHolidayShiftType(draft.type) || draft.isHolidayOverride,
      type: draft.type,
      backupPersonName:
        draft.type === 'backup_man_power' && trimmedBackupName
          ? trimmedBackupName
          : undefined,
      startTime: draft.startTime,
      endTime: draft.endTime,
      manualDuration:
        draft.manualDuration !== ''
          ? Math.max(0, Number(draft.manualDuration) || 0)
          : null,
    };

    if (
      !isPeriodLocked &&
      onAddOvertimeFromCalendar &&
      draftCutoffPeriod &&
      draftCutoffPeriod.monthKey !== activeMonthKey
    ) {
      onAddOvertimeFromCalendar(newEntry);
    } else {
      onChange({
        ...config,
        enabled: true,
        rows: [...rows, newEntry],
      });
      const presetShort =
        (newEntry.type && OVERTIME_SHIFT_PRESETS[newEntry.type]?.shortCode) ||
        'Lembur';
      const dateLabel = formatShortExcelDate(newEntry.date);
      onShowBottomPopup?.(
        `Data lembur ${dateLabel} (${presetShort}) berhasil disimpan ke ${monthName} ${selectedYear}`
      );
    }

    setDraft(INITIAL_DRAFT);
    setFormError(null);
  };

  const handleSubmitManualOvertime = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualName.trim();
    if (!trimmed) return;
    onAddManualOvertime(
      trimmed,
      parseCurrencyDigits(manualAmount),
      manualNotes.trim() || undefined
    );
    onShowBottomPopup?.(`Upah lembur "${trimmed}" berhasil disimpan`);
    setManualName('');
    setManualAmount('');
    setManualNotes('');
    setShowManualForm(false);
  };

  const handleResetDraft = () => {
    setDraft(INITIAL_DRAFT);
    setFormError(null);
  };

  const handleStartEditRow = (row: OvertimeRow) => {
    setEditingRowId(row.id);
    setEditError(null);
    setEditDraft({
      date: row.date ?? '',
      isHolidayOverride: Boolean(row.isHolidayOverride),
      type: row.type ?? '',
      backupPersonName: row.backupPersonName ?? '',
      startTime: row.startTime ?? '',
      endTime: row.endTime ?? '',
      manualDuration:
        typeof row.manualDuration === 'number' && row.manualDuration >= 0
          ? String(row.manualDuration)
          : '',
    });
  };

  const handleEditTypeChange = (nextType: OvertimeShiftType) => {
    setEditError(null);
    if (!nextType) {
      setEditDraft((prev) => ({
        ...prev,
        type: '',
        backupPersonName: '',
        isHolidayOverride: false,
        startTime: '',
        endTime: '',
        manualDuration: '',
      }));
      return;
    }

    setEditDraft((prev) => {
      const defaultTimes = getPresetTimesForForm(nextType, prev.date);
      return {
        ...prev,
        type: nextType,
        backupPersonName: nextType === 'backup_man_power' ? prev.backupPersonName : '',
        isHolidayOverride: isAutoHolidayShiftType(nextType),
        startTime: defaultTimes.start || prev.startTime,
        endTime: defaultTimes.end || prev.endTime,
        manualDuration: '',
      };
    });
  };

  const handleSaveEditRow = () => {
    if (!editingRowId) return;
    if (!editDraft.date || !editDraft.type || !editDraft.startTime || !editDraft.endTime) {
      setEditError(
        'Lengkapi tanggal, jenis lembur, jam mulai, dan jam selesai terlebih dahulu.'
      );
      return;
    }

    const trimmedBackupName = editDraft.backupPersonName.trim();
    onChange({
      ...config,
      rows: rows.map((r) =>
        r.id === editingRowId
          ? {
              ...r,
              date: editDraft.date,
              isHolidayOverride:
                isAutoHolidayShiftType(editDraft.type) || editDraft.isHolidayOverride,
              type: editDraft.type,
              backupPersonName:
                editDraft.type === 'backup_man_power' && trimmedBackupName
                  ? trimmedBackupName
                  : undefined,
              startTime: editDraft.startTime,
              endTime: editDraft.endTime,
              manualDuration:
                editDraft.manualDuration !== ''
                  ? Math.max(0, Number(editDraft.manualDuration) || 0)
                  : null,
            }
          : r
      ),
    });

    const presetShort =
      (editDraft.type && OVERTIME_SHIFT_PRESETS[editDraft.type]?.shortCode) ||
      'Lembur';
    const dateLabel = formatShortExcelDate(editDraft.date);
    onShowBottomPopup?.(
      `Perubahan data lembur ${dateLabel} (${presetShort}) berhasil disimpan`
    );

    setEditingRowId(null);
    setEditError(null);
  };

  const handleDeleteRow = (id: string) => {
    const target = rows.find((r) => r.id === id);
    if (!target) return;
    const presetLabel = target.type
      ? (OVERTIME_SHIFT_PRESETS[target.type]?.shortCode ?? target.type)
      : 'Lembur';
    onRequestConfirm({
      title: 'Hapus Catatan Lembur?',
      message:
        'Apakah Anda yakin ingin menghapus catatan lembur ini? Total upah lembur akan dihitung ulang secara otomatis.',
      itemName: `${formatShortExcelDate(target.date)} · ${presetLabel}`,
      onConfirm: () => {
        if (editingRowId === id) {
          setEditingRowId(null);
          setEditError(null);
        }
        onChange({ ...config, rows: rows.filter((r) => r.id !== id) });
      },
    });
  };

  const handleClearAll = () => {
    if (rows.length === 0) return;
    onRequestConfirm({
      title: 'Kosongkan Daftar Lembur?',
      message: `Apakah Anda yakin ingin menghapus semua (${rows.length}) catatan lembur pada bulan ${monthName} ${selectedYear}?`,
      confirmLabel: 'Ya, Kosongkan',
      onConfirm: () => {
        onChange({ ...config, rows: [] });
      },
    });
  };

  const shiftTypeCounts = OVERTIME_TYPE_LIST.map((key) => {
    const count = result.rows.filter((r) => r.row.type === key).length;
    return {
      key,
      label: OVERTIME_SHIFT_PRESETS[key].shortCode,
      count,
    };
  }).filter((item) => item.count > 0);

  return (
    <div className="space-y-6">
      {/* Kartu Pocket "Dompet Lembur" ala m-Banking */}
      <section
        aria-label="Dompet Lembur"
        className="relative overflow-hidden bg-gradient-to-br from-sky-500 via-sky-600 to-sky-800 text-white rounded-2xl p-5 sm:p-6 shadow-xs"
      >
        <BlueCardBackdrop variant="hero" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <p className="text-xs font-medium text-sky-100/90">
              Dompet Lembur · {monthName} {selectedYear}
              {cutoffRangeLabel ? ` (${cutoffRangeLabel})` : ''}
            </p>
            <p className="font-mono text-2xl sm:text-3xl font-bold tracking-tight text-white tabular-nums">
              {formatIDR(combinedOvertimeTotal)}
            </p>
            <p className="text-xs text-sky-100/85 tabular-nums">
              {result.rows.length} catatan · {result.totalDurationHours} jam kerja ·{' '}
              {result.totalConversionHours} jam konversi
              {manualOvertimeTotal > 0 ? ` · +Manual ${formatIDR(manualOvertimeTotal)}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isPeriodLocked ? (
              <div className="inline-flex items-center gap-2 bg-white/15 rounded-xl px-3 py-2 text-xs font-semibold text-white">
                <CalendarDays className="w-4 h-4 text-sky-100 shrink-0" />
                <span>
                  Arsip: {monthName} {selectedYear}
                </span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 bg-white/12 rounded-xl p-1.5">
                <CalendarDays className="w-4 h-4 text-sky-100 ml-1 shrink-0" />
                <ThemedSelect
                  ariaLabel="Pilih bulan data lembur"
                  popupTitle="Pilih Bulan Data Lembur"
                  value={String(selectedMonth)}
                  onChange={(val) => onChangeMonth(Number(val))}
                  options={MONTH_NAMES.map((name, idx) => ({
                    value: String(idx),
                    label: name,
                  }))}
                  className="h-8.5 px-2.5 text-xs font-semibold bg-white hover:bg-sky-50 rounded-lg text-slate-900 focus:outline-none transition-colors"
                />
                <ThemedSelect
                  ariaLabel="Pilih tahun data lembur"
                  popupTitle="Pilih Tahun Data Lembur"
                  value={String(selectedYear)}
                  onChange={(val) => onChangeYear(Number(val))}
                  options={yearOptions.map((yr) => ({
                    value: String(yr),
                    label: String(yr),
                  }))}
                  className="h-8.5 px-2.5 text-xs font-mono font-semibold tabular-nums bg-white hover:bg-sky-50 rounded-lg text-slate-900 focus:outline-none transition-colors"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                document
                  .getElementById('form-lembur-manual')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-xs font-semibold text-sky-900 bg-white hover:bg-sky-50 rounded-xl transition-colors whitespace-nowrap shadow-xs"
            >
              <Plus className="w-3.5 h-3.5 text-sky-700 shrink-0" />
              <span>Catat Lembur</span>
            </button>
          </div>
        </div>
      </section>

      {/* Kalender Shift & Input Lembur Cepat (di bawah Dompet Lembur) */}
      <MonthlyShiftCalendarGrid
        viewMonth={calendarMonth}
        viewYear={calendarYear}
        shiftCalendar={shiftCalendar}
        overtimeByMonth={overtimeByMonth}
        payrollCutoffDay={payrollCutoffDay}
        allowQuickAdd={true}
        title={`Kalender Shift & Input Lembur · ${MONTH_NAMES[calendarMonth]} ${calendarYear}`}
        subtitle={
          isPeriodLocked
            ? `Mode edit arsip ${monthName} ${selectedYear} · Klik tanggal untuk tambah atau hapus lembur`
            : payrollCutoffDay > 1
            ? `Cut-off tgl ${payrollCutoffDay} · Tanggal setelah tgl ${payrollCutoffDay - 1} otomatis masuk ke bulan berikutnya`
            : 'Posisi otomatis mengikuti bulan berjalan · Klik tanggal untuk input lemburan cepat'
        }
        onChangeMonth={isPeriodLocked ? undefined : setCalendarMonth}
        onChangeYear={isPeriodLocked ? undefined : setCalendarYear}
        yearOptions={yearOptions}
        onClickDate={(cell) => setSelectedCalendarCell(cell)}
        onSelectToday={() => {
          if (isPeriodLocked) {
            setCalendarMonth(selectedMonth);
            setCalendarYear(selectedYear);
            return;
          }
          const now = new Date();
          setCalendarMonth(now.getMonth());
          setCalendarYear(now.getFullYear());
        }}
      />

      {/* Bagian 1: Form Pengisian Lembur per Bulan */}
      <section
        id="form-lembur-manual"
        className="bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-2xl overflow-hidden scroll-mt-20"
      >
        <div className="px-6 py-4.5 border-b border-slate-100 bg-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-slate-900">
              Form Pengisian Lembur · {monthName} {selectedYear}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Isi detail lembur di bawah ini, lalu klik tombol Tambah Lemburan untuk memasukkan ke rekap bulan ini
            </p>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700 select-none">
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => onChange({ ...config, enabled: e.target.checked })}
              className="h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-600"
            />
            <span>Sertakan ke Total Gaji</span>
          </label>
        </div>

        {/* Ringkasan Angka Cepat */}
        <div className="p-4 sm:px-6 sm:py-3.5 bg-slate-50/75 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4">
          <div className="px-3.5 py-2.5 sm:p-0 bg-white sm:bg-transparent rounded-xl flex items-center justify-between sm:block">
            <span className="text-xs text-slate-500">Total Durasi Lembur</span>
            <p className="sm:mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {result.totalDurationHours} jam{' '}
              <span className="text-xs font-sans font-normal text-slate-500">
                ({result.rows.length} catatan)
              </span>
            </p>
          </div>

          <div className="px-3.5 py-2.5 sm:p-0 bg-white sm:bg-transparent rounded-xl flex items-center justify-between sm:block">
            <span className="text-xs text-slate-500">Total Jam Konversi</span>
            <p className="sm:mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {result.totalConversionHours.toFixed(1)} jam
            </p>
          </div>

          <div className="px-3.5 py-2.5 sm:p-0 bg-white sm:bg-transparent rounded-xl flex items-center justify-between sm:block">
            <span className="text-xs text-slate-500">Total Upah Lembur</span>
            <p className="sm:mt-0.5 font-mono text-sm font-semibold text-sky-700 tabular-nums">
              {formatIDR(combinedOvertimeTotal)}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmitDraft} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {/* Tanggal */}
            <div>
              <label
                htmlFor="draft-ot-date"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Tanggal
              </label>
              <DatePicker
                id="draft-ot-date"
                ariaLabel="Pilih tanggal lembur"
                value={draft.date}
                defaultMonth={datePickerDefaultMonth}
                defaultYear={datePickerDefaultYear}
                holidayDates={holidayMap}
                onChange={(nextDate) => {
                  setFormError(null);
                  setDraft((prev) => {
                    if (prev.type === 'backup_man_power') {
                      const prevDefault = getDefaultTimesForBackupManPower(
                        prev.date,
                        shiftCalendar
                      );
                      const isStillDefault =
                        (!prev.startTime && !prev.endTime) ||
                        (prev.startTime === prevDefault.start &&
                          prev.endTime === prevDefault.end);
                      const nextDefault = isStillDefault
                        ? getDefaultTimesForBackupManPower(nextDate, shiftCalendar)
                        : null;
                      return {
                        ...prev,
                        date: nextDate,
                        isHolidayOverride: isAutoHolidayShiftType(prev.type),
                        ...(nextDefault
                          ? {
                              startTime: nextDefault.start,
                              endTime: nextDefault.end,
                              manualDuration: '',
                            }
                          : {}),
                      };
                    }
                    return {
                      ...prev,
                      date: nextDate,
                      isHolidayOverride: isAutoHolidayShiftType(prev.type),
                    };
                  });
                }}
              />
              {draftPreview.dayName && (
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-600 leading-snug break-words">
                    {draftPreview.dayName}, {formatShortExcelDate(draft.date)}
                  </span>
                  {draftPreview.isCalendarHoliday ? (
                    <span
                      title={draftPreview.calendarHolidayName}
                      className="text-rose-700 font-medium shrink-0"
                    >
                      Tanggal Merah
                    </span>
                  ) : isAutoHolidayShiftType(draft.type) ? (
                    <span className="text-amber-700 font-medium shrink-0">
                      {draftPreview.isAutoWeekend ? 'Akhir Pekan' : 'Akhir Pekan / Libur'}
                    </span>
                  ) : !draftPreview.isAutoWeekend ? (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          isHolidayOverride: !prev.isHolidayOverride,
                        }))
                      }
                      className={`font-medium hover:underline shrink-0 ${
                        draft.isHolidayOverride ? 'text-amber-700' : 'text-slate-500'
                      }`}
                    >
                      {draft.isHolidayOverride ? 'Libur' : 'Hari Kerja'}
                    </button>
                  ) : (
                    <span className="text-amber-700 font-medium shrink-0">
                      Akhir Pekan
                    </span>
                  )}
                </div>
              )}
              {draftPreview.isCalendarHoliday && (
                <p className="mt-0.5 text-[10.5px] text-rose-700 leading-snug break-words">
                  {draftPreview.calendarHolidayName}
                </p>
              )}
              {!isPeriodLocked &&
                draftCutoffPeriod &&
                draftCutoffPeriod.monthKey !== activeMonthKey && (
                  <p className="mt-0.5 text-[10.5px] font-medium text-sky-700 leading-snug break-words">
                    Masuk periode: {draftCutoffPeriod.label}
                  </p>
                )}
            </div>

            {/* Jenis Lembur */}
            <div>
              <label
                htmlFor="draft-ot-type"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Jenis Over Time
              </label>
              <ThemedSelect
                id="draft-ot-type"
                popupTitle="Pilih Jenis Over Time"
                ariaLabel="Jenis Over Time"
                placeholder="Pilih jenis lembur..."
                value={draft.type}
                onChange={(val) =>
                  handleDraftTypeChange(val as OvertimeShiftType)
                }
                options={OVERTIME_TYPE_LIST.map((key) => {
                  const preset = OVERTIME_SHIFT_PRESETS[key];
                  return {
                    value: key,
                    label: `${preset.shortCode} — ${preset.label}`,
                  };
                })}
                className="w-full h-9 px-2.5 text-xs bg-white hover:bg-sky-50/40 border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
              />
              {draft.type === 'backup_man_power' && (
                <div className="mt-2.5">
                  <label
                    htmlFor="draft-ot-backup-name"
                    className="block text-[11px] font-medium text-slate-600 mb-1"
                  >
                    Nama Man Power yang Dibackup
                  </label>
                  <input
                    id="draft-ot-backup-name"
                    type="text"
                    value={draft.backupPersonName}
                    onChange={(e) => {
                      setFormError(null);
                      setDraft((prev) => ({
                        ...prev,
                        backupPersonName: e.target.value,
                      }));
                    }}
                    placeholder="Masukkan nama..."
                    className="w-full h-9 px-2.5 text-xs bg-white border border-sky-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                  />
                </div>
              )}
            </div>

            {/* Start */}
            <div>
              <label
                htmlFor="draft-ot-start"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Start (jam)
              </label>
              <TimeScrollPicker
                id="draft-ot-start"
                ariaLabel="Pilih jam mulai lembur"
                value={draft.startTime}
                defaultValue={getPresetTimesForForm(draft.type, draft.date).start}
                onChange={(nextVal) => {
                  setFormError(null);
                  setDraft((prev) => ({
                    ...prev,
                    startTime: nextVal,
                    manualDuration: '',
                  }));
                }}
              />
            </div>

            {/* End */}
            <div>
              <label
                htmlFor="draft-ot-end"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                End (jam)
              </label>
              <TimeScrollPicker
                id="draft-ot-end"
                ariaLabel="Pilih jam selesai lembur"
                value={draft.endTime}
                defaultValue={getPresetTimesForForm(draft.type, draft.date).end}
                onChange={(nextVal) => {
                  setFormError(null);
                  setDraft((prev) => ({
                    ...prev,
                    endTime: nextVal,
                    manualDuration: '',
                  }));
                }}
              />
            </div>

            {/* Durasi */}
            <div>
              <label
                htmlFor="draft-ot-duration"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Durasi (jam)
              </label>
              <input
                id="draft-ot-duration"
                type="number"
                min={0}
                step={0.5}
                placeholder="Otomatis"
                value={
                  draft.manualDuration !== ''
                    ? draft.manualDuration
                    : draftPreview.duration > 0
                    ? draftPreview.duration
                    : ''
                }
                onChange={(e) => {
                  setFormError(null);
                  setDraft((prev) => ({ ...prev, manualDuration: e.target.value }));
                }}
                className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
              />
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-xs text-rose-700 font-medium">
              {formError}
            </p>
          )}

          {/* Pratinjau Hitungan & Tombol Tambah Lemburan */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600 tabular-nums">
              {draftPreview.duration > 0 ? (
                <span>
                  Estimasi hitungan:{' '}
                  <strong className="font-mono text-slate-900">
                    {draftPreview.duration} jam
                  </strong>{' '}
                  ({draftPreview.formula}) ={' '}
                  <strong className="font-mono text-slate-900">
                    {Number.isInteger(draftPreview.conversion)
                      ? draftPreview.conversion
                      : draftPreview.conversion.toFixed(1)}{' '}
                    jam konversi
                  </strong>{' '}
                  ·{' '}
                  <strong className="font-mono text-sky-700">
                    {formatIDR(draftPreview.pay)}
                  </strong>
                </span>
              ) : (
                <span>
                  {isHolidayType
                    ? 'Pilih tanggal dan atur jam Start & End secara manual — jumlah jam, indeks libur (×2/×3/×4) & upah dihitung otomatis.'
                    : 'Isi tanggal, jenis lembur, dan jam kerja untuk melihat estimasi konversi otomatis.'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {(draft.date ||
                draft.type ||
                draft.backupPersonName ||
                draft.startTime ||
                draft.endTime ||
                draft.manualDuration) && (
                <button
                  type="button"
                  onClick={handleResetDraft}
                  className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg transition-colors"
                >
                  Reset Form
                </button>
              )}
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Lemburan</span>
              </button>
            </div>
          </div>
        </form>

        {/* Pengaturan Tarif Per Jam */}
        <div className="px-6 py-3.5 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-500">Tarif per jam:</span>
            <ThemedSelect
              ariaLabel="Metode tarif lembur"
              popupTitle="Metode Tarif Lembur per Jam"
              value={config.useAutoHourlyRate ? 'auto' : 'manual'}
              onChange={(val) =>
                onChange({ ...config, useAutoHourlyRate: val === 'auto' })
              }
              options={[
                {
                  value: 'auto',
                  label: `Otomatis 1/173 × Gaji Pokok (${formatIDR(result.hourlyRate)}/jam)`,
                },
                { value: 'manual', label: 'Tarif Manual' },
              ]}
              className="h-8 px-2.5 bg-white hover:bg-sky-50/40 border border-sky-200 rounded-lg text-xs text-slate-800"
            />

            {!config.useAutoHourlyRate && (
              <input
                type="text"
                inputMode="numeric"
                value={config.customHourlyRate.toLocaleString('id-ID')}
                onChange={(e) =>
                  onChange({
                    ...config,
                    customHourlyRate: parseCurrencyDigits(e.target.value),
                  })
                }
                aria-label="Tarif lembur manual per jam"
                className="w-28 h-8 px-2.5 text-right font-mono tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900"
              />
            )}
          </div>

          {rows.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Kosongkan Daftar</span>
            </button>
          )}
        </div>
      </section>

      {/* Bagian 2: Tabel Rincian Jumlah Lemburan Bulan Ini */}
      <section className="bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-2xl overflow-hidden">
        <div className="px-6 py-4.5 border-b border-slate-100 bg-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-[15px] font-semibold text-slate-900">
              Rincian Jumlah Lemburan · {monthName} {selectedYear}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Daftar seluruh lemburan yang didapatkan bulan ini beserta durasi dan upahnya
            </p>
          </div>

          {shiftTypeCounts.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600">
              {shiftTypeCounts.map((item, idx) => (
                <React.Fragment key={item.key}>
                  {idx > 0 && (
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                  )}
                  <span className="font-mono tabular-nums">
                    {item.label}: <strong className="text-slate-900">{item.count}×</strong>
                  </span>
                </React.Fragment>
              ))}
            </div>
          )}
        </div>

        {result.rows.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            Belum ada lemburan yang tercatat untuk bulan {monthName} {selectedYear}. Gunakan form di atas lalu klik{' '}
            <span className="font-medium text-slate-700">Tambah Lemburan</span>.
          </div>
        ) : (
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
                  <th className="py-3 px-2.5 sm:px-4 text-right min-w-[125px] sm:min-w-[140px] whitespace-nowrap">
                    Upah Lembur
                  </th>
                  <th className="py-3 pl-3 pr-4 sm:pr-6 text-right min-w-[116px] sm:min-w-[104px] whitespace-nowrap">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px] sm:text-[13.5px]">
                {result.rows.map(
                  ({ row, dayName, isWeekendOrHoliday, duration, conversion, rowHourlyRate, rowPay: computedRowPay }, idx) => {
                    const formattedDate = formatShortExcelDate(row.date);
                    const preset = row.type ? OVERTIME_SHIFT_PRESETS[row.type] : null;
                    const effectiveRowHourlyRate = rowHourlyRate ?? result.hourlyRate;
                    const rowPay =
                      typeof computedRowPay === 'number'
                        ? computedRowPay
                        : config.enabled
                        ? Math.round(conversion * effectiveRowHourlyRate)
                        : 0;
                    const isEditingThisRow = editingRowId === row.id;

                    if (isEditingThisRow) {
                      return (
                        <tr key={row.id} className="bg-sky-50/60">
                          <td colSpan={6} className="px-4 sm:px-6 py-4">
                            <div className="space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-semibold text-sky-900">
                                  Edit Catatan Lembur #{idx + 1}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingRowId(null);
                                    setEditError(null);
                                  }}
                                  aria-label="Batal edit baris lembur"
                                  className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] text-slate-400 hover:text-slate-700 hover:bg-sky-100/60 rounded-lg transition-colors"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                                <div>
                                  <label
                                    htmlFor={`edit-ot-date-${row.id}`}
                                    className="block text-[11px] font-medium text-slate-600 mb-1"
                                  >
                                    Tanggal
                                  </label>
                                  <DatePicker
                                    id={`edit-ot-date-${row.id}`}
                                    ariaLabel={`Edit tanggal lembur #${idx + 1}`}
                                    value={editDraft.date}
                                    defaultMonth={selectedMonth}
                                    defaultYear={selectedYear}
                                    holidayDates={holidayMap}
                                    onChange={(nextDate) => {
                                      setEditError(null);
                                      setEditDraft((prev) => {
                                        if (prev.type === 'backup_man_power') {
                                          const prevDefault = getDefaultTimesForBackupManPower(
                                            prev.date,
                                            shiftCalendar
                                          );
                                          const isStillDefault =
                                            (!prev.startTime && !prev.endTime) ||
                                            (prev.startTime === prevDefault.start &&
                                              prev.endTime === prevDefault.end);
                                          const nextDefault = isStillDefault
                                            ? getDefaultTimesForBackupManPower(
                                                nextDate,
                                                shiftCalendar
                                              )
                                            : null;
                                          return {
                                            ...prev,
                                            date: nextDate,
                                            isHolidayOverride: isAutoHolidayShiftType(prev.type),
                                            ...(nextDefault
                                              ? {
                                                  startTime: nextDefault.start,
                                                  endTime: nextDefault.end,
                                                  manualDuration: '',
                                                }
                                              : {}),
                                          };
                                        }
                                        return {
                                          ...prev,
                                          date: nextDate,
                                          isHolidayOverride: isAutoHolidayShiftType(prev.type),
                                        };
                                      });
                                    }}
                                  />
                                  {editPreview.dayName && (
                                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                      <span className="text-slate-600 leading-snug break-words">
                                        {editPreview.dayName}, {formatShortExcelDate(editDraft.date)}
                                      </span>
                                      {editPreview.isCalendarHoliday ? (
                                        <span
                                          title={editPreview.calendarHolidayName}
                                          className="text-rose-700 font-medium shrink-0"
                                        >
                                          Tanggal Merah
                                        </span>
                                      ) : isAutoHolidayShiftType(editDraft.type) ? (
                                        <span className="text-amber-700 font-medium shrink-0">
                                          {editPreview.isAutoWeekend
                                            ? 'Akhir Pekan'
                                            : 'Akhir Pekan / Libur'}
                                        </span>
                                      ) : !editPreview.isAutoWeekend ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setEditDraft((prev) => ({
                                              ...prev,
                                              isHolidayOverride: !prev.isHolidayOverride,
                                            }))
                                          }
                                          className={`font-medium hover:underline shrink-0 ${
                                            editDraft.isHolidayOverride
                                              ? 'text-amber-700'
                                              : 'text-slate-500'
                                          }`}
                                        >
                                          {editDraft.isHolidayOverride ? 'Libur' : 'Hari Kerja'}
                                        </button>
                                      ) : (
                                        <span className="text-amber-700 font-medium shrink-0">
                                          Akhir Pekan
                                        </span>
                                      )}
                                    </div>
                                  )}
                                  {editPreview.isCalendarHoliday && (
                                    <p className="mt-0.5 text-[10.5px] text-rose-700 leading-snug break-words">
                                      {editPreview.calendarHolidayName}
                                    </p>
                                  )}
                                </div>

                                <div>
                                  <label
                                    htmlFor={`edit-ot-type-${row.id}`}
                                    className="block text-[11px] font-medium text-slate-600 mb-1"
                                  >
                                    Jenis Over Time
                                  </label>
                                  <ThemedSelect
                                    id={`edit-ot-type-${row.id}`}
                                    popupTitle="Pilih Jenis Over Time"
                                    ariaLabel={`Edit jenis Over Time #${idx + 1}`}
                                    placeholder="Pilih jenis lembur..."
                                    value={editDraft.type}
                                    onChange={(val) =>
                                      handleEditTypeChange(val as OvertimeShiftType)
                                    }
                                    options={OVERTIME_TYPE_LIST.map((key) => {
                                      const presetOpt = OVERTIME_SHIFT_PRESETS[key];
                                      return {
                                        value: key,
                                        label: `${presetOpt.shortCode} — ${presetOpt.label}`,
                                      };
                                    })}
                                    className="w-full h-9 px-2.5 text-xs bg-white hover:bg-sky-50/40 border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                                  />
                                  {editDraft.type === 'backup_man_power' && (
                                    <div className="mt-2.5">
                                      <label
                                        htmlFor={`edit-ot-backup-name-${row.id}`}
                                        className="block text-[11px] font-medium text-slate-600 mb-1"
                                      >
                                        Nama Man Power yang Dibackup
                                      </label>
                                      <input
                                        id={`edit-ot-backup-name-${row.id}`}
                                        type="text"
                                        value={editDraft.backupPersonName}
                                        onChange={(e) => {
                                          setEditError(null);
                                          setEditDraft((prev) => ({
                                            ...prev,
                                            backupPersonName: e.target.value,
                                          }));
                                        }}
                                        placeholder="Masukkan nama..."
                                        className="w-full h-9 px-2.5 text-xs bg-white border border-sky-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600"
                                      />
                                    </div>
                                  )}
                                </div>

                                <div>
                                  <label
                                    htmlFor={`edit-ot-start-${row.id}`}
                                    className="block text-[11px] font-medium text-slate-600 mb-1"
                                  >
                                    Start (jam)
                                  </label>
                                  <TimeScrollPicker
                                    id={`edit-ot-start-${row.id}`}
                                    ariaLabel={`Edit jam mulai lembur #${idx + 1}`}
                                    value={editDraft.startTime}
                                    defaultValue={
                                      getPresetTimesForForm(editDraft.type, editDraft.date).start
                                    }
                                    onChange={(nextVal) => {
                                      setEditError(null);
                                      setEditDraft((prev) => ({
                                        ...prev,
                                        startTime: nextVal,
                                        manualDuration: '',
                                      }));
                                    }}
                                  />
                                </div>

                                <div>
                                  <label
                                    htmlFor={`edit-ot-end-${row.id}`}
                                    className="block text-[11px] font-medium text-slate-600 mb-1"
                                  >
                                    End (jam)
                                  </label>
                                  <TimeScrollPicker
                                    id={`edit-ot-end-${row.id}`}
                                    ariaLabel={`Edit jam selesai lembur #${idx + 1}`}
                                    value={editDraft.endTime}
                                    defaultValue={
                                      getPresetTimesForForm(editDraft.type, editDraft.date).end
                                    }
                                    onChange={(nextVal) => {
                                      setEditError(null);
                                      setEditDraft((prev) => ({
                                        ...prev,
                                        endTime: nextVal,
                                        manualDuration: '',
                                      }));
                                    }}
                                  />
                                </div>

                                <div>
                                  <label
                                    htmlFor={`edit-ot-duration-${row.id}`}
                                    className="block text-[11px] font-medium text-slate-600 mb-1"
                                  >
                                    Durasi (jam)
                                  </label>
                                  <input
                                    id={`edit-ot-duration-${row.id}`}
                                    type="number"
                                    min={0}
                                    step={0.5}
                                    placeholder="Otomatis"
                                    value={
                                      editDraft.manualDuration !== ''
                                        ? editDraft.manualDuration
                                        : editPreview.duration > 0
                                        ? editPreview.duration
                                        : ''
                                    }
                                    onChange={(e) => {
                                      setEditError(null);
                                      setEditDraft((prev) => ({
                                        ...prev,
                                        manualDuration: e.target.value,
                                      }));
                                    }}
                                    className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                                  />
                                </div>
                              </div>

                              {editError && (
                                <p role="alert" className="text-xs text-rose-700 font-medium">
                                  {editError}
                                </p>
                              )}

                              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                                <div className="text-xs text-slate-600 tabular-nums">
                                  {editPreview.duration > 0 ? (
                                    <span>
                                      Estimasi:{' '}
                                      <strong className="font-mono text-slate-900">
                                        {editPreview.duration} jam
                                      </strong>{' '}
                                      ({editPreview.formula}) ={' '}
                                      <strong className="font-mono text-slate-900">
                                        {Number.isInteger(editPreview.conversion)
                                          ? editPreview.conversion
                                          : editPreview.conversion.toFixed(1)}{' '}
                                        jam konversi
                                      </strong>{' '}
                                      ·{' '}
                                      <strong className="font-mono text-sky-700">
                                        {formatIDR(editPreview.pay)}
                                      </strong>
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">
                                      Sesuaikan detail lembur lalu klik Simpan.
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2.5 sm:gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingRowId(null);
                                      setEditError(null);
                                    }}
                                    className="inline-flex items-center justify-center min-h-[38px] sm:min-h-[34px] px-3.5 py-2 sm:py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200/70 rounded-xl sm:rounded-lg transition-colors"
                                  >
                                    Batal
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleSaveEditRow}
                                    className="inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[34px] px-4 py-2 sm:py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl sm:rounded-lg transition-colors"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Simpan</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr
                        key={row.id}
                        className="odd:bg-white even:bg-sky-50/[0.18] hover:bg-sky-50/60 transition-colors"
                      >
                        <td className="py-3.5 pl-4 sm:pl-6 pr-2 align-middle text-center font-mono text-xs text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>

                        <td className="py-3.5 px-2.5 sm:px-4 align-middle whitespace-nowrap">
                          <div className="font-semibold text-slate-900 leading-snug">
                            {dayName ? `${dayName}, ${formattedDate}` : `Catatan #${idx + 1}`}
                          </div>
                          {row.date && holidayMap?.get(row.date) ? (
                            <div className="text-[11.5px] text-rose-700 font-medium mt-0.5">
                              Tanggal Merah · {holidayMap.get(row.date)}
                            </div>
                          ) : (
                            <div className="text-[11.5px] text-slate-500 mt-0.5">
                              {isWeekendOrHoliday ? 'Akhir Pekan / Libur' : 'Hari Kerja Normal'}
                            </div>
                          )}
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
                              <span className="text-slate-500">Belum dipilih</span>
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
                              : 'Jam belum diisi'}
                          </div>
                        </td>

                        <td className="py-3.5 px-2.5 sm:px-4 align-middle text-right font-mono text-xs sm:text-[13px] font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                          <div>{duration} jam</div>
                          <div className="text-[11px] font-normal text-slate-500">
                            Konversi {Number.isInteger(conversion) ? conversion : conversion.toFixed(1)} jam
                          </div>
                          {duration > 0 && (
                            <div className="text-[10.5px] font-normal text-slate-400">
                              {formatConversionFormula(duration, isWeekendOrHoliday)}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-2.5 sm:px-4 align-middle text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="text-xs sm:text-sm font-bold text-sky-800">
                            {formatIDR(rowPay)}
                          </div>
                          <div className="text-[10.5px] font-normal text-slate-400">
                            {formatIDR(effectiveRowHourlyRate)}/jam
                          </div>
                        </td>

                        <td className="py-3.5 pl-3 pr-4 sm:pr-6 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2.5 sm:gap-2">
                            <button
                              type="button"
                              onClick={() => handleStartEditRow(row)}
                              aria-label={`Edit lembur #${idx + 1}`}
                              className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] sm:min-w-[34px] sm:min-h-[34px] text-sky-700 sm:text-slate-500 hover:text-sky-700 active:text-sky-800 bg-sky-50/90 sm:bg-transparent hover:bg-sky-100 active:bg-sky-100 rounded-xl sm:rounded-lg transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(row.id)}
                              aria-label={`Hapus lembur #${idx + 1}`}
                              className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] sm:min-w-[34px] sm:min-h-[34px] text-slate-500 hover:text-rose-600 active:text-rose-700 bg-slate-100/80 sm:bg-transparent hover:bg-rose-50 active:bg-rose-50 rounded-xl sm:rounded-lg transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }
                )}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50/80">
                  <td
                    colSpan={3}
                    className="py-3.5 pl-4 sm:pl-6 pr-3 text-xs font-semibold text-sky-950"
                  >
                    Total Lemburan Bulan {monthName} ({result.rows.length} catatan)
                  </td>
                  <td className="py-3.5 px-2.5 sm:px-4 text-right font-mono text-xs sm:text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">
                    {result.totalDurationHours} jam
                  </td>
                  <td className="py-3.5 px-2.5 sm:px-4 text-right font-mono text-sm font-bold text-sky-700 tabular-nums whitespace-nowrap">
                    {formatIDR(result.totalPay)}
                  </td>
                  <td className="py-3.5 pr-4 sm:pr-6" />
                </tr>
              </tfoot>
            </table>
          </ResponsiveTableWrapper>
        )}
      </section>

      {/* Bagian 3: Upah Lembur Tambahan (Manual / Flat) */}
      <section className="bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-2xl overflow-hidden">
        <div className="px-6 py-4.5 border-b border-slate-100 bg-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-[15px] font-semibold text-slate-900">
              Upah Lembur Tambahan (Manual)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tambahkan nominal lembur tetap atau penyesuaian upah lembur di luar hitungan jam otomatis
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowManualForm((prev) => !prev)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-sky-700 bg-sky-50/90 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showManualForm ? 'Tutup' : 'Tambah Manual'}</span>
          </button>
        </div>

        {showManualForm && (
          <form
            onSubmit={handleSubmitManualOvertime}
            className="p-5 bg-slate-50/70 border-b border-slate-100 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="manual-ot-name"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Keterangan Lembur
                </label>
                <input
                  id="manual-ot-name"
                  type="text"
                  required
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="Misal: Lembur Piket / Insentif Shift"
                  className="w-full h-9 px-3 text-xs bg-white border border-sky-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                />
              </div>

              <div>
                <label
                  htmlFor="manual-ot-amount"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Nominal Upah (IDR)
                </label>
                <input
                  id="manual-ot-amount"
                  type="text"
                  inputMode="numeric"
                  required
                  value={manualAmount}
                  onChange={(e) =>
                    setManualAmount(formatNumberID(parseCurrencyDigits(e.target.value)))
                  }
                  placeholder="0"
                  className="w-full h-9 px-3 text-xs font-mono tabular-nums bg-white border border-sky-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                />
              </div>

              <div>
                <label
                  htmlFor="manual-ot-notes"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Catatan (Opsional)
                </label>
                <input
                  id="manual-ot-notes"
                  type="text"
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder="Opsional"
                  className="w-full h-9 px-3 text-xs bg-white border border-sky-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowManualForm(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg"
              >
                Simpan Upah Lembur
              </button>
            </div>
          </form>
        )}

        {manualOvertimeItems.length === 0 ? (
          <div className="px-6 py-5 text-xs text-slate-400">
            Belum ada upah lembur manual tambahan. Semua hitungan upah lembur otomatis berasal dari form jam lembur di atas.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {manualOvertimeItems.map((item) => (
              <div
                key={item.id}
                className={`px-6 py-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 ${
                  !item.enabled ? 'opacity-55 bg-slate-50/50' : ''
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <input
                    type="checkbox"
                    checked={item.enabled}
                    onChange={() => onToggleManualOvertime(item.id)}
                    aria-label={`Aktifkan ${item.name}`}
                    className="mt-1 h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-600 cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-slate-900">
                      {item.name}
                    </p>
                    {item.notes && (
                      <p className="text-xs text-slate-500 mt-0.5">{item.notes}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2.5 ml-auto shrink-0">
                  <div className="relative inline-flex items-center w-36">
                    <span className="absolute left-2.5 text-xs font-mono text-slate-400 pointer-events-none">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formatNumberID(item.amount)}
                      onChange={(e) =>
                        onUpdateManualOvertimeAmount(
                          item.id,
                          parseCurrencyDigits(e.target.value)
                        )
                      }
                      aria-label={`Nominal ${item.name}`}
                      className="w-full h-8 pl-8 pr-2.5 text-right font-mono text-xs font-medium tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteManualOvertime(item.id)}
                    aria-label={`Hapus ${item.name}`}
                    className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] sm:min-w-[34px] sm:min-h-[34px] text-slate-500 hover:text-rose-600 active:text-rose-700 bg-slate-100/80 sm:bg-transparent hover:bg-rose-50 active:bg-rose-50 rounded-xl sm:rounded-lg transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Bagian 4: Rekap Data Lembur Tersimpan per Bulan */}
      {monthlySummaryList.length > 0 && (
        <section className="bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-100 bg-white flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-[15px] font-semibold text-slate-900">
                Rekap Lembur per Bulan
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Daftar bulan yang sudah memiliki catatan lembur — klik Pilih Bulan untuk mengedit
              </p>
            </div>
            <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
              {monthlySummaryList.length} bulan terisi
            </span>
          </div>

          <ResponsiveTableWrapper>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/90 text-slate-600 text-[11.5px] sm:text-xs font-semibold tracking-wide">
                  <th className="py-3 pl-4 sm:pl-6 pr-3 min-w-[140px] sm:min-w-[160px] whitespace-nowrap">Bulan</th>
                  <th className="py-3 px-2.5 sm:px-4 text-right min-w-[90px] sm:min-w-[100px] whitespace-nowrap">Catatan</th>
                  <th className="py-3 px-2.5 sm:px-4 text-right min-w-[120px] sm:min-w-[130px] whitespace-nowrap">Durasi &amp; Konversi</th>
                  <th className="py-3 px-2.5 sm:px-4 text-right min-w-[135px] sm:min-w-[150px] whitespace-nowrap">Total Upah Lembur</th>
                  <th className="py-3 pl-3 pr-4 sm:pr-6 text-right min-w-[126px] whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px] sm:text-[13.5px]">
                {monthlySummaryList.map((entry) => {
                  const isActive = entry.key === activeMonthKey;
                  return (
                    <tr
                      key={entry.key}
                      className={`transition-colors ${
                        isActive
                          ? 'bg-sky-50/75 hover:bg-sky-100/55'
                          : 'odd:bg-white even:bg-sky-50/[0.18] hover:bg-sky-50/60'
                      }`}
                    >
                      <td className="py-3.5 pl-4 sm:pl-6 pr-3 font-semibold text-slate-900 whitespace-nowrap align-middle">
                        <div className="flex flex-wrap items-center gap-2">
                          <span>{entry.label}</span>
                          {isActive && (
                            <span className="px-2 py-0.5 text-[10.5px] font-semibold bg-sky-200/75 text-sky-900 rounded">
                              Sedang dibuka
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-2.5 sm:px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap align-middle">
                        {entry.rowCount} catatan
                      </td>
                      <td className="py-3.5 px-2.5 sm:px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap align-middle">
                        <div className="font-semibold text-slate-800">
                          {entry.totalDurationHours} jam
                        </div>
                        <div className="text-[11px] font-normal text-slate-500">
                          Konversi {entry.totalConversionHours.toFixed(1)} jam
                        </div>
                      </td>
                      <td className="py-3.5 px-2.5 sm:px-4 text-right font-mono tabular-nums whitespace-nowrap align-middle">
                        <div className="text-xs sm:text-sm font-bold text-sky-800">
                          {formatIDR(entry.totalPay)}
                        </div>
                        {!entry.enabled && (
                          <div className="text-[10.5px] font-sans font-normal text-amber-700">
                            Tidak disertakan ke gaji
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 pl-3 pr-4 sm:pr-6 text-right whitespace-nowrap align-middle">
                        {!isActive ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                Number.isFinite(entry.monthIdx) &&
                                entry.monthIdx >= 0 &&
                                entry.monthIdx <= 11
                              ) {
                                if (onChangePeriod) {
                                  onChangePeriod(entry.monthIdx, entry.yearNum);
                                } else {
                                  onChangeMonth(entry.monthIdx);
                                  onChangeYear(entry.yearNum);
                                }
                              }
                            }}
                            className="inline-flex items-center justify-center min-h-[38px] sm:min-h-[34px] px-3.5 py-2 sm:py-1.5 text-xs font-semibold text-sky-700 bg-sky-50/90 hover:bg-sky-100 active:bg-sky-100 rounded-xl sm:rounded-lg transition-colors"
                          >
                            Pilih Bulan
                          </button>
                        ) : (
                          <span className="inline-flex items-center justify-center px-2.5 py-1 text-xs font-semibold text-sky-700 bg-sky-100/70 rounded-lg">
                            Aktif
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50/80">
                  <td className="py-3 pl-4 sm:pl-6 pr-3 text-xs font-semibold text-sky-950">
                    Akumulasi {monthlySummaryList.length} Bulan
                  </td>
                  <td className="py-3 px-2.5 sm:px-4 text-right font-mono text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                    {monthlySummaryList.reduce((s, e) => s + e.rowCount, 0)} catatan
                  </td>
                  <td className="py-3 px-2.5 sm:px-4 text-right font-mono text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                    {monthlySummaryList.reduce((s, e) => s + e.totalDurationHours, 0)} jam
                  </td>
                  <td className="py-3 px-2.5 sm:px-4 text-right font-mono text-sm font-bold text-sky-700 tabular-nums whitespace-nowrap">
                    {formatIDR(monthlySummaryList.reduce((s, e) => s + e.totalPay, 0))}
                  </td>
                  <td className="py-3 pr-4 sm:pr-6" />
                </tr>
              </tfoot>
            </table>
          </ResponsiveTableWrapper>
        </section>
      )}

      <CalendarOvertimeQuickAddModal
        dateStr={selectedCalendarCell?.dateStr ?? null}
        holiday={selectedCalendarCell?.holiday}
        effectiveShift={selectedCalendarCell?.effectiveShift}
        weekShift={selectedCalendarCell?.weekShift}
        baseSalary={baseSalary}
        hourlyDivisor={hourlyDivisor}
        payrollCutoffDay={payrollCutoffDay}
        overtimeConfigForMonth={(() => {
          if (!selectedCalendarCell) return DEFAULT_OVERTIME_CONFIG;
          const cutoffKey = getCutoffMonthKeyForDateStr(
            selectedCalendarCell.dateStr,
            payrollCutoffDay
          );
          const calKey = selectedCalendarCell.dateStr.slice(0, 7);
          const primaryCfg = overtimeByMonth[cutoffKey] ?? DEFAULT_OVERTIME_CONFIG;
          const primaryRows = Array.isArray(primaryCfg.rows) ? primaryCfg.rows : [];
          if (calKey === cutoffKey) {
            return { ...primaryCfg, rows: primaryRows };
          }
          const extraRows = (overtimeByMonth[calKey]?.rows ?? []).filter(
            (r) =>
              r.date === selectedCalendarCell.dateStr &&
              !primaryRows.some((pr) => pr.id === r.id)
          );
          if (extraRows.length === 0) {
            return { ...primaryCfg, rows: primaryRows };
          }
          return {
            ...primaryCfg,
            rows: [...primaryRows, ...extraRows],
          };
        })()}
        onClose={() => setSelectedCalendarCell(null)}
        onConfirmAdd={(newRow) => {
          if (onAddOvertimeFromCalendar) {
            onAddOvertimeFromCalendar(newRow);
          } else {
            const nextRows = [...rows, newRow].sort((a, b) =>
              (a.date || '').localeCompare(b.date || '')
            );
            onChange({ ...config, enabled: true, rows: nextRows });
            const presetShort =
              (newRow.type && OVERTIME_SHIFT_PRESETS[newRow.type]?.shortCode) ||
              'Lembur';
            const dateLabel = formatShortExcelDate(newRow.date);
            onShowBottomPopup?.(
              `Data lembur ${dateLabel} (${presetShort}) berhasil disimpan`
            );
          }
        }}
        onRequestDelete={() => {
          if (!selectedCalendarCell) return;
          const targetDate = selectedCalendarCell.dateStr;
          const cutoffKey = getCutoffMonthKeyForDateStr(targetDate, payrollCutoffDay);
          const calKey = targetDate.slice(0, 7);
          const cutoffRows = (overtimeByMonth[cutoffKey]?.rows ?? []).filter(
            (r) => r.date === targetDate
          );
          const calRows =
            calKey !== cutoffKey
              ? (overtimeByMonth[calKey]?.rows ?? []).filter(
                  (r) => r.date === targetDate && !cutoffRows.some((cr) => cr.id === r.id)
                )
              : [];
          const targetRows = [...cutoffRows, ...calRows];
          if (targetRows.length === 0) return;

          const itemSummary =
            targetRows.length === 1
              ? (() => {
                  const row = targetRows[0];
                  const presetLabel = row.type
                    ? (OVERTIME_SHIFT_PRESETS[row.type]?.shortCode ?? row.type)
                    : 'Lembur';
                  const timeRange =
                    row.startTime && row.endTime
                      ? ` (${row.startTime}–${row.endTime})`
                      : '';
                  return `${formatShortExcelDate(targetDate)} · ${presetLabel}${timeRange}`;
                })()
              : `${formatShortExcelDate(targetDate)} · ${targetRows.length} catatan lembur`;

          onRequestConfirm({
            title:
              targetRows.length > 1
                ? 'Hapus Semua Lembur Tanggal Ini?'
                : 'Hapus Catatan Lembur?',
            message:
              'Apakah Anda yakin ingin menghapus catatan lembur pada tanggal ini? Total upah lembur akan dihitung ulang secara otomatis.',
            itemName: itemSummary,
            confirmLabel: 'Ya, Hapus',
            onConfirm: () => {
              if (onDeleteOvertimeFromCalendar) {
                if (cutoffRows.length > 0) {
                  onDeleteOvertimeFromCalendar(
                    cutoffKey,
                    cutoffRows.map((r) => r.id)
                  );
                }
                if (calRows.length > 0) {
                  onDeleteOvertimeFromCalendar(
                    calKey,
                    calRows.map((r) => r.id)
                  );
                }
              } else {
                const idSet = new Set(targetRows.map((r) => r.id));
                onChange({
                  ...config,
                  rows: rows.filter((r) => !idSet.has(r.id)),
                });
              }
              setSelectedCalendarCell(null);
            },
          });
        }}
      />
    </div>
  );
};
