import { Capacitor, registerPlugin } from '@capacitor/core';
import {
  OvertimeConfig,
  ShiftCalendarConfig,
} from '../types/income';
import {
  formatIDR,
  getPayrollCutoffEndDate,
  getPayrollCutoffPeriodInfo,
  parseDateString,
} from './formatters';
import {
  SHIFT_META,
  getTodayShiftNotificationInfo,
} from './shiftSchedule';

const SHORT_MONTH_NAMES_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export type HomeWidgetAction =
  | 'open_summary'
  | 'open_payslip'
  | 'open_overtime'
  | 'open_calendar';

export interface HomeWidgetPayload {
  periodLabel: string;
  nettoText: string;
  brutoText: string;
  deductionsText: string;
  privacyMasked: boolean;
  overtimePayText: string;
  overtimeDetailText: string;
  cutoffBadgeText: string;
  cutoffRangeText: string;
  cutoffProgressPct: number;
  todayLabel: string;
  todayShiftTitle: string;
  todayShiftHours: string;
  tomorrowShiftText: string;
  nextHolidayText: string;
  hasUpcomingHoliday: boolean;
  shiftBadgeTone: 'sky' | 'amber' | 'emerald' | 'rose' | 'orange' | 'purple';
  paydayTitle: string;
  paydayCountdownText: string;
  updatedAtLabel: string;
}

interface HomeWidgetsNativePlugin {
  updateWidgetData(options: { payload: HomeWidgetPayload }): Promise<{ updated: boolean }>;
  setPrivacyMasked(options: { masked: boolean }): Promise<{ masked: boolean }>;
  consumePendingWidgetAction(): Promise<{ action?: string | null }>;
  addListener(
    eventName: 'widgetActionOpened',
    listenerFunc: (payload: { action?: string | null }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const HomeWidgets = registerPlugin<HomeWidgetsNativePlugin>('HomeWidgets');

const VALID_ACTIONS = new Set<HomeWidgetAction>([
  'open_summary',
  'open_payslip',
  'open_overtime',
  'open_calendar',
]);

function normalizeWidgetAction(raw?: string | null): HomeWidgetAction | null {
  if (!raw) return null;
  return VALID_ACTIONS.has(raw as HomeWidgetAction)
    ? (raw as HomeWidgetAction)
    : null;
}

export function supportsNativeHomeWidgets(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'android' &&
      Capacitor.isPluginAvailable('HomeWidgets')
    );
  } catch {
    return false;
  }
}

function formatShortNumber(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(1).replace('.', ',');
}

function resolveShiftBadgeTone(
  shiftCode: string
): HomeWidgetPayload['shiftBadgeTone'] {
  switch (shiftCode) {
    case 'shift_1':
      return 'amber';
    case 'shift_2':
      return 'emerald';
    case 'shift_3':
      return 'sky';
    case 'ls_1':
      return 'orange';
    case 'ls_2':
      return 'purple';
    case 'off':
    case 'holiday':
      return 'rose';
    default:
      return 'sky';
  }
}

function toLocalMidnightMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day);
}

function formatDateKey(d: Date): string {
  const pad2 = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export interface BuildHomeWidgetPayloadInput {
  now: Date;
  selectedYear: number;
  selectedMonth: number;
  periodLabel: string;
  paydayDay?: number;
  payrollCutoffDay: number;
  workDaysPerWeek: 5 | 6;
  totalNetto: number;
  totalBruto: number;
  totalDeductions: number;
  overtimePay: number;
  overtimeDurationHours: number;
  overtimeConversionHours: number;
  baseSalary: number;
  overtimeConfig: OvertimeConfig;
  shiftCalendar: ShiftCalendarConfig;
  privacyMasked: boolean;
}

export function buildHomeWidgetPayload(
  input: BuildHomeWidgetPayloadInput
): HomeWidgetPayload {
  const {
    now,
    selectedYear,
    selectedMonth,
    periodLabel,
    paydayDay,
    payrollCutoffDay,
    workDaysPerWeek,
    totalNetto,
    totalBruto,
    totalDeductions,
    overtimePay,
    overtimeDurationHours,
    overtimeConversionHours,
    baseSalary,
    overtimeConfig,
    shiftCalendar,
    privacyMasked,
  } = input;

  const todayMidnightMs = toLocalMidnightMs(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );

  // Cutoff progress & countdown
  const cutoffPeriod = getPayrollCutoffPeriodInfo(
    selectedYear,
    selectedMonth,
    payrollCutoffDay,
    workDaysPerWeek
  );
  const startParsed = parseDateString(cutoffPeriod.startDateStr);
  const endParsed = parseDateString(cutoffPeriod.endDateStr);

  const startMs = startParsed
    ? toLocalMidnightMs(
        startParsed.getFullYear(),
        startParsed.getMonth(),
        startParsed.getDate()
      )
    : todayMidnightMs;
  const endMs = endParsed
    ? toLocalMidnightMs(
        endParsed.getFullYear(),
        endParsed.getMonth(),
        endParsed.getDate()
      )
    : todayMidnightMs;

  const totalSpanDays = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
  const elapsedDays = Math.max(
    0,
    Math.min(totalSpanDays, Math.round((todayMidnightMs - startMs) / 86_400_000) + 1)
  );
  const cutoffProgressPct = Math.max(
    0,
    Math.min(100, Math.round((elapsedDays / totalSpanDays) * 100))
  );

  const daysToCutoff = Math.round((endMs - todayMidnightMs) / 86_400_000);
  const cutoffBadgeText =
    daysToCutoff > 0
      ? `Cut-off ${daysToCutoff} hari lagi`
      : daysToCutoff === 0
      ? 'Cut-off hari ini'
      : 'Periode selesai';

  const startShort = startParsed
    ? `${startParsed.getDate()} ${SHORT_MONTH_NAMES_ID[startParsed.getMonth()]}`
    : '';
  const endShort = endParsed
    ? `${endParsed.getDate()} ${SHORT_MONTH_NAMES_ID[endParsed.getMonth()]}`
    : '';
  const cutoffRangeText =
    startShort && endShort
      ? `Periode: ${startShort} – ${endShort}`
      : `Periode ${periodLabel}`;

  // Payday countdown (gunakan tanggal gajian khusus jika diatur, else akhir cut-off)
  const validPaydayDay =
    typeof paydayDay === 'number' && Number.isFinite(paydayDay)
      ? Math.max(1, Math.min(31, Math.round(paydayDay)))
      : undefined;

  let paydayEnd: { year: number; month: number; day: number };
  let paydayMs: number;
  if (validPaydayDay) {
    const getClampedDate = (year: number, month: number, day: number) => {
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      return { year, month, day: Math.min(day, daysInMonth) };
    };
    paydayEnd = getClampedDate(now.getFullYear(), now.getMonth(), validPaydayDay);
    paydayMs = toLocalMidnightMs(paydayEnd.year, paydayEnd.month, paydayEnd.day);
    if (paydayMs < todayMidnightMs) {
      const nextMonth = now.getMonth() === 11 ? 0 : now.getMonth() + 1;
      const nextYear = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
      paydayEnd = getClampedDate(nextYear, nextMonth, validPaydayDay);
      paydayMs = toLocalMidnightMs(paydayEnd.year, paydayEnd.month, paydayEnd.day);
    }
  } else {
    paydayEnd = getPayrollCutoffEndDate(
      now.getFullYear(),
      now.getMonth(),
      payrollCutoffDay
    );
    paydayMs = toLocalMidnightMs(paydayEnd.year, paydayEnd.month, paydayEnd.day);
    if (paydayMs < todayMidnightMs) {
      const nextMonth = now.getMonth() === 11 ? 0 : now.getMonth() + 1;
      const nextYear = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
      paydayEnd = getPayrollCutoffEndDate(nextYear, nextMonth, payrollCutoffDay);
      paydayMs = toLocalMidnightMs(paydayEnd.year, paydayEnd.month, paydayEnd.day);
    }
  }
  const daysToPayday = Math.max(0, Math.round((paydayMs - todayMidnightMs) / 86_400_000));
  const paydayTitle = `Gajian ${paydayEnd.day} ${SHORT_MONTH_NAMES_ID[paydayEnd.month]}`;
  const paydayCountdownText =
    daysToPayday === 0
      ? validPaydayDay
        ? 'Hari ini tanggal gajian'
        : 'Hari ini tanggal cut-off / gajian'
      : `${daysToPayday} hari lagi menuju gajian`;

  // Shift hari ini, besok & libur nasional terdekat
  const todayInfo = getTodayShiftNotificationInfo(
    now,
    shiftCalendar,
    baseSalary,
    overtimeConfig
  );
  const tomorrowDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const tomorrowInfo = getTodayShiftNotificationInfo(
    tomorrowDate,
    shiftCalendar,
    baseSalary,
    overtimeConfig
  );

  const todayLabel = `${now.getDate()} ${SHORT_MONTH_NAMES_ID[now.getMonth()]}`;

  let todayShiftTitle = todayInfo.shiftTitle;
  if (todayInfo.shiftCode === 'shift_1') {
    todayShiftTitle = `${SHIFT_META.shift_1.short} · Pagi`;
  } else if (todayInfo.shiftCode === 'shift_2') {
    todayShiftTitle = `${SHIFT_META.shift_2.short} · Siang`;
  } else if (todayInfo.shiftCode === 'shift_3') {
    todayShiftTitle = `${SHIFT_META.shift_3.short} · Malam`;
  } else if (todayInfo.shiftCode === 'holiday' && todayInfo.holiday) {
    todayShiftTitle = 'Libur Nasional';
  }

  let tomorrowShort = 'Shift 1';
  if (tomorrowInfo.shiftCode === 'holiday') {
    tomorrowShort = 'Libur';
  } else if (tomorrowInfo.shiftCode === 'off') {
    tomorrowShort = 'Libur';
  } else if (tomorrowInfo.shiftCode in SHIFT_META) {
    tomorrowShort = SHIFT_META[tomorrowInfo.shiftCode as keyof typeof SHIFT_META].short;
  }

  const todayKey = formatDateKey(now);
  const nextHoliday = [...shiftCalendar.holidays]
    .filter((h) => h.date >= todayKey)
    .sort((a, b) => a.date.localeCompare(b.date))[0];

  let nextHolidayText = 'Tidak ada libur terdekat';
  let hasUpcomingHoliday = false;
  if (nextHoliday) {
    const parsedHoliday = parseDateString(nextHoliday.date);
    if (parsedHoliday) {
      hasUpcomingHoliday = true;
      const hShort = `${parsedHoliday.getDate()} ${SHORT_MONTH_NAMES_ID[parsedHoliday.getMonth()]}`;
      const labelShort =
        nextHoliday.name.length > 18
          ? `${nextHoliday.name.slice(0, 16)}…`
          : nextHoliday.name;
      nextHolidayText =
        nextHoliday.date === todayKey
          ? `Hari ini: ${labelShort}`
          : `${hShort}: ${labelShort}`;
    }
  }

  const updatedAtLabel = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);

  return {
    periodLabel,
    nettoText: formatIDR(totalNetto),
    brutoText: formatIDR(totalBruto),
    deductionsText: totalDeductions > 0 ? `-${formatIDR(totalDeductions)}` : formatIDR(0),
    privacyMasked,
    overtimePayText: formatIDR(overtimePay),
    overtimeDetailText: `${formatShortNumber(overtimeDurationHours)} jam durasi · ${formatShortNumber(overtimeConversionHours)} jam konversi`,
    cutoffBadgeText,
    cutoffRangeText,
    cutoffProgressPct,
    todayLabel,
    todayShiftTitle,
    todayShiftHours: todayInfo.shiftHours,
    tomorrowShiftText: `Besok: ${tomorrowShort}`,
    nextHolidayText,
    hasUpcomingHoliday,
    shiftBadgeTone: resolveShiftBadgeTone(todayInfo.shiftCode),
    paydayTitle,
    paydayCountdownText,
    updatedAtLabel,
  };
}

export async function syncHomeWidgetData(payload: HomeWidgetPayload): Promise<boolean> {
  if (!supportsNativeHomeWidgets()) return false;
  try {
    const res = await HomeWidgets.updateWidgetData({ payload });
    return Boolean(res?.updated);
  } catch {
    return false;
  }
}

export async function syncHomeWidgetPrivacy(masked: boolean): Promise<boolean> {
  if (!supportsNativeHomeWidgets()) return false;
  try {
    const res = await HomeWidgets.setPrivacyMasked({ masked });
    return Boolean(res?.masked === masked);
  } catch {
    return false;
  }
}

export async function consumePendingWidgetAction(): Promise<HomeWidgetAction | null> {
  if (!supportsNativeHomeWidgets()) return null;
  try {
    const res = await HomeWidgets.consumePendingWidgetAction();
    return normalizeWidgetAction(res?.action);
  } catch {
    return null;
  }
}

export function subscribeWidgetActionOpened(
  onAction: (action: HomeWidgetAction) => void
): () => void {
  if (!supportsNativeHomeWidgets()) return () => {};
  let removed = false;
  let removeFn: (() => Promise<void>) | null = null;

  void HomeWidgets.addListener('widgetActionOpened', (payload) => {
    const action = normalizeWidgetAction(payload?.action);
    if (action && !removed) {
      onAction(action);
    }
  })
    .then((handle) => {
      if (removed) {
        void handle.remove();
      } else {
        removeFn = handle.remove;
      }
    })
    .catch(() => {
      // Abaikan jika plugin belum tersedia pada APK versi lama
    });

  return () => {
    removed = true;
    if (removeFn) {
      void removeFn();
    }
  };
}
