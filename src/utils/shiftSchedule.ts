import {
  HolidayEntry,
  OvertimeConfig,
  OvertimeShiftType,
  ShiftCalendarConfig,
  ShiftCode,
  ShiftRotationConfig,
  WorkingShiftCode,
} from '../types/income';
import { DEFAULT_SHIFT_CALENDAR } from '../data/presets';
import {
  OVERTIME_SHIFT_PRESETS,
  computeConversionHours,
  getIndonesianDayName,
  isWeekendDate,
  parseDateString,
} from './formatters';

// Urutan rotasi mingguan: Shift 1 -> Shift 3 -> Shift 2 -> Shift 1
export const ROTATION_ORDER: WorkingShiftCode[] = ['shift_1', 'shift_3', 'shift_2'];

export interface ShiftMetaInfo {
  short: string;
  label: string;
  hours: string;
  tileClass: string;
  dayClass: string;
  subTextClass: string;
  selectorActiveClass: string;
  overrideActiveClass: string;
  dotClass: string;
}

export const SHIFT_META: Record<Exclude<ShiftCode, ''>, ShiftMetaInfo> = {
  shift_1: {
    short: 'Shift 1',
    label: 'Shift 1 (06.00 – 14.00)',
    hours: '06.00 – 14.00',
    tileClass: 'bg-yellow-200/85 border-yellow-400/90 text-yellow-950 hover:bg-yellow-200',
    dayClass: 'text-yellow-950',
    subTextClass: 'text-yellow-900/75',
    selectorActiveClass: 'bg-yellow-300 border-yellow-500 text-yellow-950 shadow-xs',
    overrideActiveClass: 'bg-yellow-300 border-yellow-500 text-yellow-950',
    dotClass: 'bg-yellow-400',
  },
  shift_2: {
    short: 'Shift 2',
    label: 'Shift 2 (14.00 – 22.00)',
    hours: '14.00 – 22.00',
    tileClass:
      'bg-emerald-200/80 border-emerald-400/90 text-emerald-950 hover:bg-emerald-200',
    dayClass: 'text-emerald-950',
    subTextClass: 'text-emerald-900/75',
    selectorActiveClass: 'bg-emerald-600 border-emerald-700 text-white shadow-xs',
    overrideActiveClass: 'bg-emerald-600 border-emerald-700 text-white',
    dotClass: 'bg-emerald-500',
  },
  shift_3: {
    short: 'Shift 3',
    label: 'Shift 3 (22.00 – 06.00)',
    hours: '22.00 – 06.00',
    tileClass: 'bg-sky-200/85 border-sky-400/90 text-sky-950 hover:bg-sky-200',
    dayClass: 'text-sky-950',
    subTextClass: 'text-sky-900/75',
    selectorActiveClass: 'bg-sky-600 border-sky-700 text-white shadow-xs',
    overrideActiveClass: 'bg-sky-600 border-sky-700 text-white',
    dotClass: 'bg-sky-500',
  },
  ls_1: {
    short: 'LS1',
    label: 'LS1 (Lembur Akhir Pekan)',
    hours: '06.00 – 18.00',
    tileClass: 'bg-orange-100/90 border-orange-300 text-orange-950 hover:bg-orange-200/70',
    dayClass: 'text-orange-950',
    subTextClass: 'text-orange-800/80',
    selectorActiveClass: 'bg-orange-500 border-orange-600 text-white shadow-xs',
    overrideActiveClass: 'bg-orange-500 border-orange-600 text-white',
    dotClass: 'bg-orange-500',
  },
  ls_2: {
    short: 'LS2',
    label: 'LS2 (Lembur Akhir Pekan)',
    hours: '18.00 – 06.00',
    tileClass: 'bg-purple-100/90 border-purple-300 text-purple-950 hover:bg-purple-200/70',
    dayClass: 'text-purple-950',
    subTextClass: 'text-purple-800/80',
    selectorActiveClass: 'bg-purple-600 border-purple-700 text-white shadow-xs',
    overrideActiveClass: 'bg-purple-600 border-purple-700 text-white',
    dotClass: 'bg-purple-500',
  },
  off: {
    short: 'Libur',
    label: 'Libur (Akhir Pekan)',
    hours: 'Libur',
    tileClass: 'bg-rose-200/80 border-rose-400 text-rose-950 hover:bg-rose-200',
    dayClass: 'text-slate-900',
    subTextClass: 'text-rose-900/75',
    selectorActiveClass: 'bg-rose-600 border-rose-700 text-white shadow-xs',
    overrideActiveClass: 'bg-rose-600 border-rose-700 text-white',
    dotClass: 'bg-rose-500',
  },
};

export const OVERTIME_TIMES_BY_SHIFT: Record<
  WorkingShiftCode,
  { start: string; end: string }
> = {
  shift_1: {
    start: OVERTIME_SHIFT_PRESETS.overtime_shift_1.defaultStart,
    end: OVERTIME_SHIFT_PRESETS.overtime_shift_1.defaultEnd,
  },
  shift_2: {
    start: OVERTIME_SHIFT_PRESETS.overtime_shift_2.defaultStart,
    end: OVERTIME_SHIFT_PRESETS.overtime_shift_2.defaultEnd,
  },
  shift_3: {
    start: OVERTIME_SHIFT_PRESETS.overtime_shift_3.defaultStart,
    end: OVERTIME_SHIFT_PRESETS.overtime_shift_3.defaultEnd,
  },
};

export const BACKUP_MAN_POWER_TIMES_BY_SHIFT: Record<
  WorkingShiftCode,
  { start: string; end: string }
> = {
  shift_1: {
    start: OVERTIME_SHIFT_PRESETS.overtime_shift_1.defaultStart,
    end: OVERTIME_SHIFT_PRESETS.overtime_shift_1.defaultEnd,
  },
  shift_2: {
    start: '18:00',
    end: '22:00',
  },
  shift_3: {
    start: OVERTIME_SHIFT_PRESETS.overtime_shift_3.defaultStart,
    end: OVERTIME_SHIFT_PRESETS.overtime_shift_3.defaultEnd,
  },
};

export function getScheduledWorkingShiftForDate(
  dateStr: string,
  calendarConfig?: ShiftCalendarConfig
): WorkingShiftCode {
  const targetDate = parseDateString(dateStr);
  if (!targetDate || !calendarConfig) return 'shift_1';

  const manualShift = calendarConfig.shiftByDate?.[dateStr];
  if (
    manualShift === 'shift_1' ||
    manualShift === 'shift_2' ||
    manualShift === 'shift_3'
  ) {
    return manualShift;
  }

  const rotation = getResolvedRotation(
    calendarConfig.rotation,
    getMondayStr(targetDate)
  );
  return getRotatedWeekShift(dateStr, rotation) ?? 'shift_1';
}

export function getDefaultTimesForBackupManPower(
  dateStr?: string,
  calendarConfig?: ShiftCalendarConfig,
  weekdayShift?: WorkingShiftCode | null
): { start: string; end: string } {
  if (weekdayShift) {
    return BACKUP_MAN_POWER_TIMES_BY_SHIFT[weekdayShift];
  }
  if (dateStr && calendarConfig) {
    const shift = getScheduledWorkingShiftForDate(dateStr, calendarConfig);
    return BACKUP_MAN_POWER_TIMES_BY_SHIFT[shift];
  }
  if (calendarConfig) {
    const now = new Date();
    const todayStr = toDateStr(now.getFullYear(), now.getMonth(), now.getDate());
    const shift = getScheduledWorkingShiftForDate(todayStr, calendarConfig);
    return BACKUP_MAN_POWER_TIMES_BY_SHIFT[shift];
  }
  return BACKUP_MAN_POWER_TIMES_BY_SHIFT.shift_1;
}

export function isCutiBersama(holiday: HolidayEntry): boolean {
  return holiday.name.toLowerCase().includes('cuti bersama');
}

export function isPureNationalHoliday(holiday: HolidayEntry): boolean {
  return Boolean(holiday.isNational) && !isCutiBersama(holiday);
}

export function toDateStr(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getMondayUtcMs(date: Date): number {
  const dow = date.getDay();
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate() + diffToMonday);
}

export function getMondayStr(date: Date): string {
  const dow = date.getDay();
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + diffToMonday
  );
  return toDateStr(monday.getFullYear(), monday.getMonth(), monday.getDate());
}

export function getResolvedRotation(
  rotation?: ShiftRotationConfig,
  fallbackMondayStr?: string
): ShiftRotationConfig {
  return (
    rotation ??
    DEFAULT_SHIFT_CALENDAR.rotation ?? {
      enabled: true,
      anchorMonday: fallbackMondayStr ?? getMondayStr(new Date()),
      anchorShift: 'shift_1',
    }
  );
}

export function getRotatedWeekShift(
  dateStr: string,
  rotation: ShiftRotationConfig
): WorkingShiftCode | null {
  if (!rotation.enabled) return null;
  const targetDate = parseDateString(dateStr);
  const anchorDate = parseDateString(rotation.anchorMonday);
  if (!targetDate || !anchorDate) return null;

  const targetMondayMs = getMondayUtcMs(targetDate);
  const anchorMondayMs = Date.UTC(
    anchorDate.getFullYear(),
    anchorDate.getMonth(),
    anchorDate.getDate()
  );
  const weekDiff = Math.round((targetMondayMs - anchorMondayMs) / (7 * 86_400_000));

  const startIdx = ROTATION_ORDER.indexOf(rotation.anchorShift);
  const safeStartIdx = startIdx === -1 ? 0 : startIdx;
  const rotIdx = (((safeStartIdx + weekDiff) % 3) + 3) % 3;
  return ROTATION_ORDER[rotIdx];
}

export function getAutoScheduleForDate(
  dateStr: string,
  rotation: ShiftRotationConfig
): Exclude<ShiftCode, ''> | null {
  const weekShift = getRotatedWeekShift(dateStr, rotation);
  if (!weekShift) return null;

  const targetDate = parseDateString(dateStr);
  if (!targetDate) return null;

  const dow = targetDate.getDay();
  // Senin - Jum'at
  if (dow >= 1 && dow <= 5) return weekShift;

  // Akhir pekan mengikuti shift minggu berjalan:
  // Shift 1 -> Sabtu LS1, Minggu LS2
  // Shift 2 -> Sabtu Libur, Minggu LS1
  // Shift 3 -> Sabtu LS2, Minggu Libur
  if (dow === 6) {
    if (weekShift === 'shift_1') return 'ls_1';
    if (weekShift === 'shift_2') return 'off';
    return 'ls_2';
  }
  // Minggu (dow === 0)
  if (weekShift === 'shift_1') return 'ls_2';
  if (weekShift === 'shift_2') return 'ls_1';
  return 'off';
}

export interface TodayShiftNotificationInfo {
  dateStr: string;
  shiftCode: Exclude<ShiftCode, ''> | 'holiday';
  shiftTitle: string;
  shiftHours: string;
  dotClass: string;
  holiday?: HolidayEntry;
  weekShift: WorkingShiftCode | null;
  autoDurationHours: number;
  autoConversionHours: number;
  estimatedPay: number;
  optionalOtLabel: string | null;
  optionalOtDuration: number;
  optionalOtConversion: number;
  optionalOtPay: number;
  overtimeSuggestionType: Exclude<OvertimeShiftType, ''> | null;
}

export function getTodayShiftNotificationInfo(
  date: Date,
  calendarConfig: ShiftCalendarConfig,
  baseSalary: number,
  overtimeConfig: OvertimeConfig
): TodayShiftNotificationInfo {
  const dateStr = toDateStr(date.getFullYear(), date.getMonth(), date.getDate());
  const rotation = getResolvedRotation(calendarConfig.rotation, getMondayStr(date));
  const holiday = calendarConfig.holidays.find((h) => h.date === dateStr);
  const manualShift = calendarConfig.shiftByDate[dateStr];
  const autoShift = getAutoScheduleForDate(dateStr, rotation);
  const weekShift = getRotatedWeekShift(dateStr, rotation);

  const hourlyRate = overtimeConfig.useAutoHourlyRate
    ? baseSalary > 0
      ? Math.round(baseSalary / 173)
      : 0
    : Math.max(0, overtimeConfig.customHourlyRate);

  const effectiveShift = manualShift ?? (holiday ? undefined : autoShift ?? undefined);

  if (holiday && !manualShift) {
    const otDur = 0;
    const otConv = 0;
    const optionalHolidayHours = !isWeekendDate(dateStr) ? 7 : 8;
    const optionalHolidayConv = computeConversionHours(optionalHolidayHours, true);
    return {
      dateStr,
      shiftCode: 'holiday',
      shiftTitle: isCutiBersama(holiday)
        ? `Cuti Bersama · ${holiday.name}`
        : `Libur Nasional · ${holiday.name}`,
      shiftHours: 'Tanggal Merah',
      dotClass: 'bg-red-500',
      holiday,
      weekShift,
      autoDurationHours: otDur,
      autoConversionHours: otConv,
      estimatedPay: 0,
      optionalOtLabel: 'OT Holiday (jika masuk lembur)',
      optionalOtDuration: optionalHolidayHours,
      optionalOtConversion: optionalHolidayConv,
      optionalOtPay: Math.round(optionalHolidayConv * hourlyRate),
      overtimeSuggestionType: 'overtime_holiday',
    };
  }

  const resolvedShift: Exclude<ShiftCode, ''> = effectiveShift ?? 'shift_1';
  const meta = SHIFT_META[resolvedShift];
  const isHolidayDay = Boolean(holiday) || isWeekendDate(dateStr);

  if (resolvedShift === 'ls_1' || resolvedShift === 'ls_2') {
    const duration = 11; // 12 jam span dikurangi 1 jam istirahat
    const conversion = computeConversionHours(duration, true);
    const suggestionType: Exclude<OvertimeShiftType, ''> =
      resolvedShift === 'ls_1' ? 'longshift_day' : 'longshift_night';
    return {
      dateStr,
      shiftCode: resolvedShift,
      shiftTitle: `${meta.short} (Longshift)`,
      shiftHours: meta.hours,
      dotClass: meta.dotClass,
      holiday,
      weekShift,
      autoDurationHours: duration,
      autoConversionHours: conversion,
      estimatedPay: Math.round(conversion * hourlyRate),
      optionalOtLabel: OVERTIME_SHIFT_PRESETS[suggestionType].label,
      optionalOtDuration: duration,
      optionalOtConversion: conversion,
      optionalOtPay: Math.round(conversion * hourlyRate),
      overtimeSuggestionType: suggestionType,
    };
  }

  if (resolvedShift === 'off') {
    return {
      dateStr,
      shiftCode: 'off',
      shiftTitle: 'Libur Akhir Pekan',
      shiftHours: 'Tidak ada jadwal shift',
      dotClass: meta.dotClass,
      holiday,
      weekShift,
      autoDurationHours: 0,
      autoConversionHours: 0,
      estimatedPay: 0,
      optionalOtLabel: null,
      optionalOtDuration: 0,
      optionalOtConversion: 0,
      optionalOtPay: 0,
      overtimeSuggestionType: null,
    };
  }

  // Regular weekday shift_1 / shift_2 / shift_3
  const otType: Exclude<OvertimeShiftType, ''> =
    resolvedShift === 'shift_1'
      ? 'overtime_shift_1'
      : resolvedShift === 'shift_2'
      ? 'overtime_shift_2'
      : 'overtime_shift_3';
  const preset = OVERTIME_SHIFT_PRESETS[otType];
  const optDur = 4;
  const optConv = computeConversionHours(optDur, isHolidayDay);

  return {
    dateStr,
    shiftCode: resolvedShift,
    shiftTitle: meta.short,
    shiftHours: meta.hours,
    dotClass: meta.dotClass,
    holiday,
    weekShift,
    autoDurationHours: 0,
    autoConversionHours: 0,
    estimatedPay: 0,
    optionalOtLabel: `${preset.shortCode} (${preset.defaultStart}–${preset.defaultEnd})`,
    optionalOtDuration: optDur,
    optionalOtConversion: optConv,
    optionalOtPay: Math.round(optConv * hourlyRate),
    overtimeSuggestionType: otType,
  };
}

export interface AutoOvertimeDraftForDate {
  date: string;
  dayName: string;
  reasonLabel: string;
  type: Exclude<OvertimeShiftType, ''>;
  typeLabel: string;
  startTime: string;
  endTime: string;
  durationHours: number;
  conversionHours: number;
}

export function getAutoOvertimePresetForHolidayDate(
  dateStr: string,
  calendarConfig: ShiftCalendarConfig
): AutoOvertimeDraftForDate | null {
  const targetDate = parseDateString(dateStr);
  if (!targetDate) return null;

  const isWeekend = isWeekendDate(dateStr);
  const holiday = calendarConfig.holidays.find((h) => h.date === dateStr);
  if (!isWeekend && !holiday) {
    return null;
  }

  const rotation = getResolvedRotation(calendarConfig.rotation, getMondayStr(targetDate));
  const weekShift = getRotatedWeekShift(dateStr, rotation) ?? 'shift_1';
  const manualShift = calendarConfig.shiftByDate[dateStr];
  const autoShift = getAutoScheduleForDate(dateStr, rotation);
  const effectiveShift = manualShift ?? (holiday ? undefined : autoShift ?? undefined);
  const dayName = getIndonesianDayName(dateStr);

  if (effectiveShift === 'ls_1') {
    const preset = OVERTIME_SHIFT_PRESETS.longshift_day;
    const durationHours = 11;
    return {
      date: dateStr,
      dayName,
      reasonLabel: holiday ? holiday.name : 'Akhir Pekan · Jadwal LS1',
      type: 'longshift_day',
      typeLabel: `${preset.shortCode} · ${preset.label}`,
      startTime: preset.defaultStart,
      endTime: preset.defaultEnd,
      durationHours,
      conversionHours: computeConversionHours(durationHours, true),
    };
  }

  if (effectiveShift === 'ls_2') {
    const preset = OVERTIME_SHIFT_PRESETS.longshift_night;
    const durationHours = 11;
    return {
      date: dateStr,
      dayName,
      reasonLabel: holiday ? holiday.name : 'Akhir Pekan · Jadwal LS2',
      type: 'longshift_night',
      typeLabel: `${preset.shortCode} · ${preset.label}`,
      startTime: preset.defaultStart,
      endTime: preset.defaultEnd,
      durationHours,
      conversionHours: computeConversionHours(durationHours, true),
    };
  }

  // Hari Libur Nasional / Cuti Bersama / Akhir Pekan Libur (OFF)
  const preset = OVERTIME_SHIFT_PRESETS.overtime_holiday;
  const shiftHoursMap: Record<WorkingShiftCode, { start: string; end: string }> = {
    shift_1: { start: '06:00', end: '14:00' },
    shift_2: { start: '14:00', end: '22:00' },
    shift_3: { start: '22:00', end: '06:00' },
  };
  const times = shiftHoursMap[weekShift];
  const durationHours = !isWeekend && Boolean(holiday) ? 7 : 8;

  const reasonLabel = holiday
    ? isPureNationalHoliday(holiday)
      ? `Libur Nasional · ${holiday.name}`
      : holiday.name
    : 'Akhir Pekan · Jadwal Libur';

  return {
    date: dateStr,
    dayName,
    reasonLabel,
    type: 'overtime_holiday',
    typeLabel: `${preset.shortCode} · ${preset.label}`,
    startTime: times.start,
    endTime: times.end,
    durationHours,
    conversionHours: computeConversionHours(durationHours, true),
  };
}

export interface ScheduleCheckResult {
  isMismatch: boolean;
  scheduledLabel: string;
  expectedOvertimeType: Exclude<OvertimeShiftType, ''> | null;
  mismatchReason: string | null;
}

export function checkOvertimeAgainstSchedule(
  dateStr: string,
  overtimeType: Exclude<OvertimeShiftType, ''>,
  calendarConfig: ShiftCalendarConfig
): ScheduleCheckResult {
  const targetDate = parseDateString(dateStr);
  if (!targetDate) {
    return {
      isMismatch: false,
      scheduledLabel: 'Tanggal tidak valid',
      expectedOvertimeType: null,
      mismatchReason: null,
    };
  }

  const holiday = calendarConfig.holidays.find((h) => h.date === dateStr);
  const rotation = getResolvedRotation(calendarConfig.rotation, getMondayStr(targetDate));
  const manualShift = calendarConfig.shiftByDate[dateStr];
  const autoShift = getAutoScheduleForDate(dateStr, rotation);
  const effectiveShift = manualShift ?? (holiday ? undefined : autoShift ?? undefined);

  const chosenPreset = OVERTIME_SHIFT_PRESETS[overtimeType];
  const chosenLabel = `${chosenPreset.shortCode} (${chosenPreset.label})`;

  if (holiday && !manualShift) {
    const scheduledLabel = isCutiBersama(holiday)
      ? `Cuti Bersama · ${holiday.name}`
      : `Libur Nasional · ${holiday.name}`;
    const isMismatch = overtimeType !== 'overtime_holiday';
    return {
      isMismatch,
      scheduledLabel,
      expectedOvertimeType: 'overtime_holiday',
      mismatchReason: isMismatch
        ? `Kalender mencatat ${scheduledLabel}, sedangkan catatan AI memilih ${chosenLabel}.`
        : null,
    };
  }

  if (effectiveShift === 'ls_1') {
    const isMismatch = overtimeType !== 'longshift_day';
    return {
      isMismatch,
      scheduledLabel: 'LS1 (06.00 – 18.00)',
      expectedOvertimeType: 'longshift_day',
      mismatchReason: isMismatch
        ? `Jadwal kalender pada tanggal ini adalah LS1, sedangkan catatan AI Anda ${chosenLabel}.`
        : null,
    };
  }

  if (effectiveShift === 'ls_2') {
    const isMismatch = overtimeType !== 'longshift_night';
    return {
      isMismatch,
      scheduledLabel: 'LS2 (18.00 – 06.00)',
      expectedOvertimeType: 'longshift_night',
      mismatchReason: isMismatch
        ? `Jadwal kalender pada tanggal ini adalah LS2, sedangkan catatan AI Anda ${chosenLabel}.`
        : null,
    };
  }

  if (effectiveShift === 'off') {
    return {
      isMismatch: true,
      scheduledLabel: 'Libur (Akhir Pekan)',
      expectedOvertimeType: null,
      mismatchReason: `Tanggal ini dijadwalkan Libur di kalender, namun Anda menambahkan ${chosenLabel}.`,
    };
  }

  if (
    effectiveShift === 'shift_1' ||
    effectiveShift === 'shift_2' ||
    effectiveShift === 'shift_3'
  ) {
    const expectedMap: Record<WorkingShiftCode, Exclude<OvertimeShiftType, ''>> = {
      shift_1: 'overtime_shift_1',
      shift_2: 'overtime_shift_2',
      shift_3: 'overtime_shift_3',
    };
    const expectedOvertimeType = expectedMap[effectiveShift];
    const meta = SHIFT_META[effectiveShift];
    const expectedPreset = OVERTIME_SHIFT_PRESETS[expectedOvertimeType];
    const isMismatch = overtimeType !== expectedOvertimeType;

    return {
      isMismatch,
      scheduledLabel: meta.label,
      expectedOvertimeType,
      mismatchReason: isMismatch
        ? `Jadwal kalender adalah ${meta.short} (sesuai ${expectedPreset.shortCode}), sedangkan catatan AI Anda ${chosenLabel}.`
        : null,
    };
  }

  return {
    isMismatch: false,
    scheduledLabel: isWeekendDate(dateStr)
      ? 'Akhir Pekan (Tanpa Jadwal Tetap)'
      : 'Belum ada jadwal shift',
    expectedOvertimeType: null,
    mismatchReason: null,
  };
}

