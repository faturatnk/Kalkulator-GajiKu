import { Capacitor, registerPlugin } from '@capacitor/core';
import { AppSettings, AppTab, ShiftCalendarConfig, ShiftCode } from '../types/income';
import {
  MONTH_NAMES,
  getActiveCutoffPeriodForDate,
  getIndonesianDayName,
  getPayrollCutoffPeriodInfo,
  parseDateString,
} from './formatters';
import {
  SHIFT_META,
  getAutoScheduleForDate,
  getMondayStr,
  getResolvedRotation,
  isPureNationalHoliday,
  toDateStr,
} from './shiftSchedule';

const SHORT_MONTH_NAMES = [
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

export const SHIFT_NOTIFICATION_HOURS: Record<
  Exclude<ShiftCode, '' | 'off'>,
  number
> = {
  shift_1: 6,
  ls_1: 6,
  shift_2: 14,
  ls_2: 18,
  shift_3: 22,
};

export interface ResolvedDateReminderSchedule {
  hour: number;
  shiftCode: Exclude<ShiftCode, ''> | null;
  shiftShort: string | null;
}

export type NotificationPermissionState =
  | 'granted'
  | 'denied'
  | 'prompt'
  | 'unsupported';

export type ReminderCategory = 'holiday' | 'weekend' | 'cutoff';

export type NotificationHistoryCategory = ReminderCategory | 'test';

export interface NotificationHistoryEntry {
  id: string;
  category: NotificationHistoryCategory;
  title: string;
  body: string;
  targetTab: AppTab;
  triggeredAtMs: number;
  deliveredVia: 'system' | 'in_app';
  shiftShort?: string;
  isRead: boolean;
}

export interface ScheduledReminderItem {
  id: number;
  category: ReminderCategory;
  dateStr: string;
  triggerAtMs: number;
  title: string;
  body: string;
  targetTab: AppTab;
  previewDateLabel: string;
  shiftShort?: string;
}

interface ReminderNotificationsNativePlugin {
  checkPermission(): Promise<{ granted: boolean; status: string }>;
  requestPermission(): Promise<{ granted: boolean; status: string }>;
  scheduleReminders(options: {
    reminders: Array<{
      id: number;
      triggerAtMs: number;
      title: string;
      body: string;
      targetTab: string;
      category?: string;
      shiftShort?: string;
    }>;
  }): Promise<{ scheduledCount: number }>;
  cancelAllReminders(): Promise<{ cancelled: boolean }>;
  showTestNotification(options: {
    title: string;
    body: string;
    targetTab?: string;
  }): Promise<{ shown: boolean }>;
  consumePendingNavigation(): Promise<{ targetTab?: string | null }>;
  consumeFiredHistory(): Promise<{
    items?: Array<{
      id?: number;
      category?: string;
      title?: string;
      body?: string;
      targetTab?: string;
      shiftShort?: string;
      triggeredAtMs?: number;
    }>;
  }>;
  addListener(
    eventName: 'notificationOpened',
    listenerFunc: (data: { targetTab?: string }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const ReminderNotifications = registerPlugin<ReminderNotificationsNativePlugin>(
  'ReminderNotifications'
);

const WEB_SENT_STORAGE_KEY = 'kasgaji_notif_sent_v1';
const NOTIF_HISTORY_STORAGE_KEY = 'kasgaji_notif_history_v1';
const NOTIF_HISTORY_UPDATED_EVENT = 'kasgaji-notif-history-updated';
const MAX_NOTIF_HISTORY_ITEMS = 100;

export function supportsNativeReminderNotifications(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.isPluginAvailable('ReminderNotifications')
    );
  } catch {
    return false;
  }
}

export async function getNotificationPermissionStatus(): Promise<NotificationPermissionState> {
  if (supportsNativeReminderNotifications()) {
    try {
      const res = await ReminderNotifications.checkPermission();
      if (res.granted) return 'granted';
      if (res.status === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }

  try {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'unsupported';
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (supportsNativeReminderNotifications()) {
    try {
      const res = await ReminderNotifications.requestPermission();
      if (res.granted) return 'granted';
      if (res.status === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }

  try {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    const result = await Notification.requestPermission();
    if (result === 'granted') return 'granted';
    if (result === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'unsupported';
  }
}

function stableHashId(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % 2_000_000_000 + 1000;
}

function clampHour(raw: number | undefined, fallback = 8): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.max(0, Math.min(23, Math.round(raw)));
}

export function resolveReminderScheduleForDate(
  date: Date,
  dateStr: string,
  settings: AppSettings,
  shiftCalendar: ShiftCalendarConfig
): ResolvedDateReminderSchedule {
  const fallbackHour = clampHour(settings.reminderTimeHour, 8);
  const manualShift = shiftCalendar.shiftByDate?.[dateStr];
  const rotation = getResolvedRotation(
    shiftCalendar.rotation,
    getMondayStr(date)
  );
  const autoShift = getAutoScheduleForDate(dateStr, rotation);
  const effectiveRaw = manualShift || autoShift || null;
  const shiftCode: Exclude<ShiftCode, ''> | null =
    effectiveRaw && effectiveRaw in SHIFT_META
      ? (effectiveRaw as Exclude<ShiftCode, ''>)
      : null;

  const shiftShort =
    shiftCode && shiftCode !== 'off' ? SHIFT_META[shiftCode].short : null;

  if (settings.reminderTimeMode === 'custom') {
    return {
      hour: fallbackHour,
      shiftCode,
      shiftShort,
    };
  }

  if (shiftCode && shiftCode !== 'off') {
    return {
      hour: SHIFT_NOTIFICATION_HOURS[shiftCode],
      shiftCode,
      shiftShort,
    };
  }

  return {
    hour: fallbackHour,
    shiftCode,
    shiftShort: shiftCode === 'off' ? SHIFT_META.off.short : null,
  };
}

function formatPreviewDateLabel(
  date: Date,
  hour: number,
  shiftTag?: string | null
): string {
  const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const dayLabel = dayNames[date.getDay()] ?? '';
  const monthLabel = SHORT_MONTH_NAMES[date.getMonth()] ?? '';
  const hh = String(hour).padStart(2, '0');
  const base = `${dayLabel}, ${date.getDate()} ${monthLabel} · ${hh}.00`;
  return shiftTag ? `${base} (${shiftTag})` : base;
}

function formatShortCutoffDate(dateStr: string): string {
  const parsed = parseDateString(dateStr);
  if (!parsed) return dateStr;
  return `${parsed.getDate()} ${SHORT_MONTH_NAMES[parsed.getMonth()] ?? ''} ${parsed.getFullYear()}`;
}

export function buildUpcomingReminderSchedule(
  settings: AppSettings,
  shiftCalendar: ShiftCalendarConfig,
  now: Date = new Date(),
  horizonDays = 45
): ScheduledReminderItem[] {
  const items: ScheduledReminderItem[] = [];
  const followShiftMode = settings.reminderTimeMode !== 'custom';
  const nowMs = now.getTime();
  const horizonEndMs = nowMs + horizonDays * 86_400_000;

  const notifyHoliday = settings.notifyHolidayOvertime !== false;
  const notifyWeekend = settings.notifyWeekendOvertime !== false;
  const notifyCutoff = settings.notifyCutoffReminder !== false;
  const cutoffLeadDays =
    settings.cutoffReminderDaysBefore === 1 ||
    settings.cutoffReminderDaysBefore === 2 ||
    settings.cutoffReminderDaysBefore === 3 ||
    settings.cutoffReminderDaysBefore === 5
      ? settings.cutoffReminderDaysBefore
      : 3;

  const pureHolidayByDate = new Map<string, string>();
  (shiftCalendar.holidays ?? []).forEach((h) => {
    if (isPureNationalHoliday(h) && !pureHolidayByDate.has(h.date)) {
      pureHolidayByDate.set(h.date, h.name);
    }
  });

  const holidayTriggeredDates = new Set<string>();

  for (let offset = 0; offset <= horizonDays; offset += 1) {
    const dayBase = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset
    );
    const dateStr = toDateStr(
      dayBase.getFullYear(),
      dayBase.getMonth(),
      dayBase.getDate()
    );
    const resolved = resolveReminderScheduleForDate(
      dayBase,
      dateStr,
      settings,
      shiftCalendar
    );
    const dayDate = new Date(
      dayBase.getFullYear(),
      dayBase.getMonth(),
      dayBase.getDate(),
      resolved.hour,
      0,
      0,
      0
    );
    const triggerAtMs = dayDate.getTime();
    const dow = dayDate.getDay();
    const dayName = getIndonesianDayName(dateStr);
    const shiftBadge = followShiftMode ? resolved.shiftShort : null;

    if (notifyHoliday && pureHolidayByDate.has(dateStr)) {
      holidayTriggeredDates.add(dateStr);
      if (triggerAtMs > nowMs && triggerAtMs <= horizonEndMs) {
        const holidayName = pureHolidayByDate.get(dateStr) || 'Libur Nasional';
        items.push({
          id: stableHashId(`holiday:${dateStr}`),
          category: 'holiday',
          dateStr,
          triggerAtMs,
          title: `Libur Nasional: ${holidayName}`,
          body: `Hari ini tanggal merah (${holidayName}). Jika masuk kerja, jangan lupa catat jam lembur OT Holiday di Kalkulator GajiKu.`,
          targetTab: 'lembur',
          previewDateLabel: formatPreviewDateLabel(
            dayDate,
            resolved.hour,
            shiftBadge
          ),
          shiftShort: shiftBadge ?? undefined,
        });
      }
    }

    if (
      notifyWeekend &&
      (dow === 6 || dow === 0) &&
      !holidayTriggeredDates.has(dateStr)
    ) {
      if (triggerAtMs > nowMs && triggerAtMs <= horizonEndMs) {
        const effectiveShift = resolved.shiftCode;

        let bodyText = `Akhir pekan (${dayName}). Jika hari ini masuk lembur atau backup shift, jangan lupa catat datanya agar perhitungan gaji tetap akurat.`;
        if (effectiveShift === 'ls_1') {
          bodyText = `Akhir pekan (${dayName}) dengan jadwal LS1 (06.00 – 18.00). Jangan lupa input catatan lembur hari ini di Kalkulator GajiKu.`;
        } else if (effectiveShift === 'ls_2') {
          bodyText = `Akhir pekan (${dayName}) dengan jadwal LS2 (18.00 – 06.00). Jangan lupa input catatan lembur hari ini di Kalkulator GajiKu.`;
        }

        items.push({
          id: stableHashId(`weekend:${dateStr}`),
          category: 'weekend',
          dateStr,
          triggerAtMs,
          title: `Pengingat Lembur Akhir Pekan (${dayName})`,
          body: bodyText,
          targetTab: 'lembur',
          previewDateLabel: formatPreviewDateLabel(
            dayDate,
            resolved.hour,
            shiftBadge
          ),
          shiftShort: shiftBadge ?? undefined,
        });
      }
    }
  }

  if (notifyCutoff) {
    const activePeriod = getActiveCutoffPeriodForDate(
      now,
      settings.payrollCutoffDay
    );
    const nextPeriod =
      activePeriod.month === 11
        ? { month: 0, year: activePeriod.year + 1 }
        : { month: activePeriod.month + 1, year: activePeriod.year };

    [activePeriod, nextPeriod].forEach((period) => {
      const info = getPayrollCutoffPeriodInfo(
        period.year,
        period.month,
        settings.payrollCutoffDay,
        settings.workDaysPerWeek
      );
      const endDate = parseDateString(info.endDateStr);
      if (!endDate) return;

      const monthLabel = `${MONTH_NAMES[period.month] ?? ''} ${period.year}`;
      const endDateFormatted = formatShortCutoffDate(info.endDateStr);

      // Milestone H-N sebelum batas akhir cut-off
      const leadBase = new Date(
        endDate.getFullYear(),
        endDate.getMonth(),
        endDate.getDate() - cutoffLeadDays
      );
      const leadDateStr = toDateStr(
        leadBase.getFullYear(),
        leadBase.getMonth(),
        leadBase.getDate()
      );
      const leadResolved = resolveReminderScheduleForDate(
        leadBase,
        leadDateStr,
        settings,
        shiftCalendar
      );
      const leadShiftBadge = followShiftMode ? leadResolved.shiftShort : null;
      const leadDate = new Date(
        leadBase.getFullYear(),
        leadBase.getMonth(),
        leadBase.getDate(),
        leadResolved.hour,
        0,
        0,
        0
      );
      const leadMs = leadDate.getTime();
      if (leadMs > nowMs && leadMs <= horizonEndMs) {
        items.push({
          id: stableHashId(`cutoff-lead:${info.endDateStr}:h-${cutoffLeadDays}`),
          category: 'cutoff',
          dateStr: leadDateStr,
          triggerAtMs: leadMs,
          title: `${cutoffLeadDays} Hari Menjelang Cut-Off (${monthLabel})`,
          body: `Periode ${info.rangeLabel} berakhir ${cutoffLeadDays} hari lagi (${endDateFormatted}). Segera lengkapi data gaji, lembur, dan absensi bulan ini.`,
          targetTab: 'pemasukan',
          previewDateLabel: formatPreviewDateLabel(
            leadDate,
            leadResolved.hour,
            leadShiftBadge
          ),
          shiftShort: leadShiftBadge ?? undefined,
        });
      }

      // Milestone H-0 tepat di hari batas akhir sebelum cut-off berganti
      const finalBase = new Date(
        endDate.getFullYear(),
        endDate.getMonth(),
        endDate.getDate()
      );
      const finalResolved = resolveReminderScheduleForDate(
        finalBase,
        info.endDateStr,
        settings,
        shiftCalendar
      );
      const finalShiftBadge = followShiftMode ? finalResolved.shiftShort : null;
      const finalDate = new Date(
        finalBase.getFullYear(),
        finalBase.getMonth(),
        finalBase.getDate(),
        finalResolved.hour,
        0,
        0,
        0
      );
      const finalMs = finalDate.getTime();
      if (finalMs > nowMs && finalMs <= horizonEndMs) {
        items.push({
          id: stableHashId(`cutoff-final:${info.endDateStr}`),
          category: 'cutoff',
          dateStr: info.endDateStr,
          triggerAtMs: finalMs,
          title: `Batas Akhir Periode Cut-Off (${monthLabel})`,
          body: `Hari ini batas akhir periode ${info.rangeLabel}. Pastikan seluruh lembur, tunjangan, dan potongan sudah lengkap sebelum periode berganti.`,
          targetTab: 'pemasukan',
          previewDateLabel: formatPreviewDateLabel(
            finalDate,
            finalResolved.hour,
            finalShiftBadge
          ),
          shiftShort: finalShiftBadge ?? undefined,
        });
      }
    });
  }

  return items.sort((a, b) => a.triggerAtMs - b.triggerAtMs);
}

export async function syncScheduledReminders(
  settings: AppSettings,
  shiftCalendar: ShiftCalendarConfig
): Promise<{ scheduledCount: number; preview: ScheduledReminderItem[] }> {
  const preview = buildUpcomingReminderSchedule(settings, shiftCalendar);

  if (!supportsNativeReminderNotifications()) {
    return {
      scheduledCount: settings.notificationsEnabled ? preview.length : 0,
      preview,
    };
  }

  try {
    if (!settings.notificationsEnabled) {
      await ReminderNotifications.cancelAllReminders();
      return { scheduledCount: 0, preview };
    }

    const perm = await ReminderNotifications.checkPermission();
    if (!perm.granted) {
      await ReminderNotifications.cancelAllReminders();
      return { scheduledCount: 0, preview };
    }

    const res = await ReminderNotifications.scheduleReminders({
      reminders: preview.map((item) => ({
        id: item.id,
        triggerAtMs: item.triggerAtMs,
        title: item.title,
        body: item.body,
        targetTab: item.targetTab,
        category: item.category,
        shiftShort: item.shiftShort,
      })),
    });
    return { scheduledCount: res.scheduledCount ?? preview.length, preview };
  } catch {
    return { scheduledCount: 0, preview };
  }
}

export async function showSystemNotification(
  title: string,
  body: string,
  targetTab: AppTab = 'ringkasan'
): Promise<boolean> {
  if (supportsNativeReminderNotifications()) {
    try {
      const perm = await ReminderNotifications.checkPermission();
      if (!perm.granted) return false;
      const res = await ReminderNotifications.showTestNotification({
        title,
        body,
        targetTab,
      });
      return Boolean(res.shown);
    } catch {
      return false;
    }
  }

  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) {
    return false;
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1200)),
      ]);
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: `kg-${targetTab}-${Date.now()}`,
          data: { targetTab },
        });
        return true;
      }
    }
  } catch {
    // Fallback to Notification constructor below
  }

  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
    });
    return true;
  } catch {
    return false;
  }
}

function readSentLog(): Record<string, number> {
  try {
    const raw = localStorage.getItem(WEB_SENT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSentLog(log: Record<string, number>): void {
  try {
    const cutoff = Date.now() - 45 * 86_400_000;
    const pruned: Record<string, number> = {};
    Object.entries(log).forEach(([k, ts]) => {
      if (typeof ts === 'number' && ts >= cutoff) {
        pruned[k] = ts;
      }
    });
    localStorage.setItem(WEB_SENT_STORAGE_KEY, JSON.stringify(pruned));
  } catch {
    // Ignore storage errors
  }
}

function isValidAppTab(tab: unknown): tab is AppTab {
  return (
    tab === 'ringkasan' ||
    tab === 'pemasukan' ||
    tab === 'lembur' ||
    tab === 'potongan' ||
    tab === 'riwayat' ||
    tab === 'simulasi' ||
    tab === 'kalender' ||
    tab === 'umk' ||
    tab === 'bandingkan' ||
    tab === 'app_settings'
  );
}

function isValidHistoryCategory(
  category: unknown
): category is NotificationHistoryCategory {
  return (
    category === 'holiday' ||
    category === 'weekend' ||
    category === 'cutoff' ||
    category === 'test'
  );
}

function emitHistoryUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NOTIF_HISTORY_UPDATED_EVENT));
  }
}

export function readNotificationHistory(): NotificationHistoryEntry[] {
  try {
    const raw = localStorage.getItem(NOTIF_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is NotificationHistoryEntry => {
        return (
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          typeof item.title === 'string' &&
          typeof item.body === 'string' &&
          typeof item.triggeredAtMs === 'number' &&
          Number.isFinite(item.triggeredAtMs)
        );
      })
      .map((item): NotificationHistoryEntry => ({
        id: item.id,
        category: isValidHistoryCategory(item.category) ? item.category : 'test',
        title: item.title,
        body: item.body,
        targetTab: isValidAppTab(item.targetTab) ? item.targetTab : 'ringkasan',
        triggeredAtMs: item.triggeredAtMs,
        deliveredVia: item.deliveredVia === 'system' ? 'system' : 'in_app',
        shiftShort:
          typeof item.shiftShort === 'string' && item.shiftShort.trim()
            ? item.shiftShort.trim()
            : undefined,
        isRead: Boolean(item.isRead),
      }))
      .sort((a, b) => b.triggeredAtMs - a.triggeredAtMs)
      .slice(0, MAX_NOTIF_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

function writeNotificationHistory(entries: NotificationHistoryEntry[]): void {
  try {
    const normalized = [...entries]
      .sort((a, b) => b.triggeredAtMs - a.triggeredAtMs)
      .slice(0, MAX_NOTIF_HISTORY_ITEMS);
    localStorage.setItem(NOTIF_HISTORY_STORAGE_KEY, JSON.stringify(normalized));
    emitHistoryUpdated();
  } catch {
    // Ignore storage errors
  }
}

export function appendNotificationHistoryEntry(
  entry: Omit<NotificationHistoryEntry, 'id' | 'isRead'> & {
    id?: string;
    isRead?: boolean;
  }
): NotificationHistoryEntry[] {
  const existing = readNotificationHistory();
  const entryId =
    entry.id && entry.id.trim()
      ? entry.id.trim()
      : `${entry.category}:${entry.triggeredAtMs}:${Math.random().toString(36).slice(2, 7)}`;

  const deduped = existing.filter((item) => item.id !== entryId);
  const nextEntry: NotificationHistoryEntry = {
    id: entryId,
    category: entry.category,
    title: entry.title,
    body: entry.body,
    targetTab: entry.targetTab,
    triggeredAtMs: entry.triggeredAtMs,
    deliveredVia: entry.deliveredVia,
    shiftShort: entry.shiftShort,
    isRead: entry.isRead ?? false,
  };
  const next = [nextEntry, ...deduped]
    .sort((a, b) => b.triggeredAtMs - a.triggeredAtMs)
    .slice(0, MAX_NOTIF_HISTORY_ITEMS);
  writeNotificationHistory(next);
  return next;
}

export function markNotificationHistoryRead(
  id: string
): NotificationHistoryEntry[] {
  const existing = readNotificationHistory();
  let changed = false;
  const next = existing.map((item) => {
    if (item.id === id && !item.isRead) {
      changed = true;
      return { ...item, isRead: true };
    }
    return item;
  });
  if (changed) {
    writeNotificationHistory(next);
  }
  return next;
}

export function markAllNotificationHistoryRead(): NotificationHistoryEntry[] {
  const existing = readNotificationHistory();
  const hasUnread = existing.some((item) => !item.isRead);
  if (!hasUnread) return existing;
  const next = existing.map((item) => ({ ...item, isRead: true }));
  writeNotificationHistory(next);
  return next;
}

export function deleteNotificationHistoryEntry(
  id: string
): NotificationHistoryEntry[] {
  const existing = readNotificationHistory();
  const next = existing.filter((item) => item.id !== id);
  writeNotificationHistory(next);
  return next;
}

export function clearNotificationHistory(): NotificationHistoryEntry[] {
  writeNotificationHistory([]);
  return [];
}

export function subscribeNotificationHistoryUpdated(
  onUpdate: () => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleCustom = () => onUpdate();
  const handleStorage = (e: StorageEvent) => {
    if (e.key === NOTIF_HISTORY_STORAGE_KEY) onUpdate();
  };
  window.addEventListener(NOTIF_HISTORY_UPDATED_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(NOTIF_HISTORY_UPDATED_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}

export async function syncNativeNotificationHistory(): Promise<
  NotificationHistoryEntry[]
> {
  if (!supportsNativeReminderNotifications()) {
    return readNotificationHistory();
  }
  try {
    const res = await ReminderNotifications.consumeFiredHistory();
    const nativeItems = Array.isArray(res?.items) ? res.items : [];
    if (nativeItems.length === 0) {
      return readNotificationHistory();
    }

    const existing = readNotificationHistory();
    const byId = new Map(existing.map((item) => [item.id, item]));

    nativeItems.forEach((raw, idx) => {
      const triggeredAtMs =
        typeof raw.triggeredAtMs === 'number' && Number.isFinite(raw.triggeredAtMs)
          ? raw.triggeredAtMs
          : Date.now();
      const title =
        typeof raw.title === 'string' && raw.title.trim()
          ? raw.title.trim()
          : 'Pengingat Kalkulator GajiKu';
      const body = typeof raw.body === 'string' ? raw.body.trim() : '';
      const category = isValidHistoryCategory(raw.category)
        ? raw.category
        : 'test';
      const targetTab = isValidAppTab(raw.targetTab) ? raw.targetTab : 'ringkasan';
      const shiftShort =
        typeof raw.shiftShort === 'string' && raw.shiftShort.trim()
          ? raw.shiftShort.trim()
          : undefined;
      const entryId = `native:${raw.id ?? idx}:${triggeredAtMs}`;
      if (!byId.has(entryId)) {
        byId.set(entryId, {
          id: entryId,
          category,
          title,
          body,
          targetTab,
          triggeredAtMs,
          deliveredVia: 'system',
          shiftShort,
          isRead: false,
        });
      }
    });

    const merged = Array.from(byId.values())
      .sort((a, b) => b.triggeredAtMs - a.triggeredAtMs)
      .slice(0, MAX_NOTIF_HISTORY_ITEMS);
    writeNotificationHistory(merged);
    return merged;
  } catch {
    return readNotificationHistory();
  }
}

export interface ForegroundReminderDue {
  dedupKey: string;
  category: ReminderCategory;
  title: string;
  body: string;
  targetTab: AppTab;
  shiftShort?: string;
  deliveredVia: 'system' | 'in_app';
}

export async function runWebReminderCheckIfDue(
  settings: AppSettings,
  shiftCalendar: ShiftCalendarConfig,
  now: Date = new Date()
): Promise<ForegroundReminderDue | null> {
  if (!settings.notificationsEnabled) return null;

  // Pada APK Android native, AlarmManager menangani jadwal di latar belakang.
  // Pada Web/PWA, pemeriksaan harian ini memicu notifikasi saat pengguna membuka aplikasi pada hari pengingat.
  if (supportsNativeReminderNotifications()) return null;

  const todayStr = toDateStr(now.getFullYear(), now.getMonth(), now.getDate());
  const todayResolved = resolveReminderScheduleForDate(
    now,
    todayStr,
    settings,
    shiftCalendar
  );
  if (now.getHours() < todayResolved.hour) {
    return null;
  }

  const perm = await getNotificationPermissionStatus();

  const sentLog = readSentLog();
  const dow = now.getDay();
  const dayName = getIndonesianDayName(todayStr);
  const shiftBadge =
    settings.reminderTimeMode !== 'custom' && todayResolved.shiftShort
      ? todayResolved.shiftShort
      : undefined;

  const dueCandidates: Omit<ForegroundReminderDue, 'deliveredVia'>[] = [];

  if (settings.notifyHolidayOvertime !== false) {
    const holiday = (shiftCalendar.holidays ?? []).find(
      (h) => h.date === todayStr && isPureNationalHoliday(h)
    );
    if (holiday) {
      dueCandidates.push({
        dedupKey: `holiday:${todayStr}`,
        category: 'holiday',
        title: `Libur Nasional: ${holiday.name}`,
        body: `Hari ini tanggal merah (${holiday.name}). Jika Anda masuk kerja, segera catat jam lembur OT Holiday.`,
        targetTab: 'lembur',
        shiftShort: shiftBadge,
      });
    }
  }

  if (settings.notifyWeekendOvertime !== false && (dow === 6 || dow === 0)) {
    const isHoliday = (shiftCalendar.holidays ?? []).some(
      (h) => h.date === todayStr && isPureNationalHoliday(h)
    );
    if (!isHoliday) {
      let bodyText = `Akhir pekan (${dayName}). Jangan lupa isi catatan lembur Anda jika ada lembur atau backup shift.`;
      if (todayResolved.shiftCode === 'ls_1') {
        bodyText = `Akhir pekan (${dayName}) dengan jadwal LS1 (06.00 – 18.00). Jangan lupa isi catatan lembur hari ini.`;
      } else if (todayResolved.shiftCode === 'ls_2') {
        bodyText = `Akhir pekan (${dayName}) dengan jadwal LS2 (18.00 – 06.00). Jangan lupa isi catatan lembur hari ini.`;
      }
      dueCandidates.push({
        dedupKey: `weekend:${todayStr}`,
        category: 'weekend',
        title: `Pengingat Lembur Akhir Pekan (${dayName})`,
        body: bodyText,
        targetTab: 'lembur',
        shiftShort: shiftBadge,
      });
    }
  }

  if (settings.notifyCutoffReminder !== false) {
    const activePeriod = getActiveCutoffPeriodForDate(
      now,
      settings.payrollCutoffDay
    );
    const info = getPayrollCutoffPeriodInfo(
      activePeriod.year,
      activePeriod.month,
      settings.payrollCutoffDay,
      settings.workDaysPerWeek
    );
    const endDate = parseDateString(info.endDateStr);
    if (endDate) {
      const todayMidnight = Date.UTC(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
      );
      const endMidnight = Date.UTC(
        endDate.getFullYear(),
        endDate.getMonth(),
        endDate.getDate()
      );
      const daysLeft = Math.round((endMidnight - todayMidnight) / 86_400_000);
      const leadDays = settings.cutoffReminderDaysBefore ?? 3;
      if (daysLeft >= 0 && daysLeft <= leadDays) {
        const monthLabel = `${MONTH_NAMES[activePeriod.month] ?? ''} ${activePeriod.year}`;
        dueCandidates.push({
          dedupKey: `cutoff:${info.endDateStr}:${todayStr}`,
          category: 'cutoff',
          title:
            daysLeft === 0
              ? `Hari Terakhir Periode Cut-Off (${monthLabel})`
              : `${daysLeft} Hari Menjelang Cut-Off (${monthLabel})`,
          body:
            daysLeft === 0
              ? `Periode ${info.rangeLabel} berakhir hari ini. Segera lengkapi data gaji, lembur, dan potongan bulan ini.`
              : `Periode ${info.rangeLabel} ditutup ${daysLeft} hari lagi. Cek dan lengkapi data bulan ini agar akurat.`,
          targetTab: 'pemasukan',
          shiftShort: shiftBadge,
        });
      }
    }
  }

  const nextDue = dueCandidates.find((c) => !sentLog[c.dedupKey]);
  if (!nextDue) return null;

  const shownSystem =
    perm === 'granted'
      ? await showSystemNotification(
          nextDue.title,
          nextDue.body,
          nextDue.targetTab
        )
      : false;

  const deliveredVia: 'system' | 'in_app' = shownSystem ? 'system' : 'in_app';

  sentLog[nextDue.dedupKey] = Date.now();
  writeSentLog(sentLog);

  appendNotificationHistoryEntry({
    id: nextDue.dedupKey,
    category: nextDue.category,
    title: nextDue.title,
    body: nextDue.body,
    targetTab: nextDue.targetTab,
    triggeredAtMs: now.getTime(),
    deliveredVia,
    shiftShort: nextDue.shiftShort,
    isRead: false,
  });

  return {
    ...nextDue,
    deliveredVia,
  };
}

export async function consumePendingNotificationTab(): Promise<AppTab | null> {
  if (!supportsNativeReminderNotifications()) {
    return null;
  }
  try {
    const res = await ReminderNotifications.consumePendingNavigation();
    const tab = res?.targetTab;
    if (
      tab === 'ringkasan' ||
      tab === 'pemasukan' ||
      tab === 'lembur' ||
      tab === 'potongan' ||
      tab === 'riwayat' ||
      tab === 'kalender' ||
      tab === 'app_settings'
    ) {
      return tab;
    }
    return null;
  } catch {
    return null;
  }
}

export function subscribeNotificationOpened(
  onOpenTab: (tab: AppTab) => void
): () => void {
  if (!supportsNativeReminderNotifications()) {
    return () => {};
  }
  let removed = false;
  let handle: { remove: () => Promise<void> } | null = null;

  void ReminderNotifications.addListener('notificationOpened', (payload) => {
    const tab = payload?.targetTab;
    if (
      tab === 'ringkasan' ||
      tab === 'pemasukan' ||
      tab === 'lembur' ||
      tab === 'potongan' ||
      tab === 'riwayat' ||
      tab === 'kalender' ||
      tab === 'app_settings'
    ) {
      onOpenTab(tab);
    }
  }).then((h) => {
    if (removed) {
      void h.remove();
    } else {
      handle = h;
    }
  });

  return () => {
    removed = true;
    if (handle) {
      void handle.remove();
    }
  };
}
