import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Calculator,
  Calendar,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  HardDriveDownload,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Scale,
  Settings,
  SlidersHorizontal,
  TableProperties,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppSettings,
  AppTab,
  DeductionItem,
  HrComparisonHistoryRecord,
  HrPayslipData,
  IncomeCategory,
  IncomeItem,
  MonthlySnapshot,
  OvertimeConfig,
  PTKPStatus,
  PayslipProfile,
  QuickShortcutItem,
  QuickShortcutsConfig,
  ShiftCalendarConfig,
  SnapshotEditSession,
} from './types/income';
import {
  DEFAULT_QUICK_SHORTCUTS_CONFIG,
  sanitizeQuickShortcutsConfig,
} from './data/shortcutsCatalog';
import {
  PreDemoBackupStash,
  createDemoSampleDataset,
} from './data/demoSample';
import {
  DEFAULT_DEDUCTIONS,
  DEFAULT_OVERTIME_CONFIG,
  DEFAULT_SHIFT_CALENDAR,
  INITIAL_HISTORY_SNAPSHOTS,
  OFFICIAL_HOLIDAYS_2027,
  OFFICIAL_HOLIDAYS_2028,
  PRESET_EMPLOYEE_ITEMS,
} from './data/presets';
import {
  BPJS_JP_MAX_WAGE_2026,
  BPJS_KES_MAX_WAGE,
  MONTH_NAMES,
  OVERTIME_SHIFT_PRESETS,
  calculateCompanyBenefitAmount,
  calculateDeductionAmount,
  calculateOvertimeBreakdown,
  calculateProratedAllowance,
  formatIDR,
  formatShortExcelDate,
  getActiveCutoffPeriodForDate,
  getBpjsJpMaxWageForYear,
  getBpjsKesMaxWageForYear,
  getCutoffPeriodForDateStr,
  getPayrollCutoffPeriodInfo,
  hasPeriodPassedCutoff,
  reconcileOvertimeByMonthForCutoff,
} from './utils/formatters';
import {
  getCrossYearUmkSplitBreakdown,
  getEffectiveUmkYearForPeriod,
  getUmkDatasetForYear,
} from './data/umkData';
import { getMondayStr, toDateStr } from './utils/shiftSchedule';
import { BrandLogo } from './components/BrandLogo';
import { BlueCardBackdrop } from './components/BlueCardBackdrop';
import { SidebarTakeHomeCard } from './components/SidebarTakeHomeCard';
import { SummaryStrip } from './components/SummaryStrip';
import { DashboardOverview } from './components/DashboardOverview';
import { IncomeLedgerTable } from './components/IncomeLedgerTable';
import { OvertimeCalculatorPanel } from './components/OvertimeCalculatorPanel';
import { DeductionsPanel } from './components/DeductionsPanel';
import { EditorSettingsPanel } from './components/EditorSettingsPanel';
import { HistoryView } from './components/HistoryView';
import { SalarySimulatorPanel } from './components/SalarySimulatorPanel';
import { ShiftHolidayCalendarPanel } from './components/ShiftHolidayCalendarPanel';
import { UmkTablePanel } from './components/UmkTablePanel';
import { useScrollLock } from './hooks/useScrollLock';
import { parseLocalDateKey, useRealtimeNow } from './hooks/useRealtimeNow';
import { AddIncomeModal } from './components/AddIncomeModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { PayslipPreviewModal } from './components/PayslipPreviewModal';
import { PayslipDocument } from './components/PayslipDocument';
import { PayslipComparisonPanel } from './components/PayslipComparisonPanel';
import { AppSettingsPanel, SettingsGroupId } from './components/AppSettingsPanel';
import { InitialSetupModal, InitialSetupResult } from './components/InitialSetupModal';
import { WelcomeScreenModal } from './components/WelcomeScreenModal';
import { QuickShortcutsModal } from './components/QuickShortcutsModal';
import { PinLockOverlay } from './components/PinLockOverlay';
import { AppSplashScreen } from './components/AppSplashScreen';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  AppOvertimeLineDetail,
  NormalizedAppSource,
  reconcileHrPayslipItems,
} from './utils/hrPayslipParser';
import {
  LinkedAutoBackupFileInfo,
  formatLastBackupSummary,
  getBackupReminderStatus,
  getLinkedAutoBackupFileInfo,
  pickAndLinkAutoBackupFile,
  requestPersistentBrowserStorage,
  supportsAutoBackupFileSync,
  syncLinkedAutoBackupFile,
  unlinkAutoBackupFile,
} from './utils/autoBackupFile';
import { App as CapacitorApp } from '@capacitor/app';
import {
  downloadBlobFileDetailed,
  isCapacitorNative,
} from './utils/nativeFileDownload';
import { AppUpdateModal } from './components/AppUpdateModal';
import {
  APP_CURRENT_BUILD,
  APP_CURRENT_VERSION,
  AppUpdateCheckResult,
  GITHUB_REPO_SLUG,
  RemoteReleaseInfo,
  checkForAppUpdate,
} from './utils/appUpdateChecker';
import {
  NotificationHistoryEntry,
  clearNotificationHistory,
  consumePendingNotificationTab,
  deleteNotificationHistoryEntry,
  getNotificationPermissionStatus,
  markAllNotificationHistoryRead,
  markNotificationHistoryRead,
  readNotificationHistory,
  requestNotificationPermission,
  resolveReminderScheduleForDate,
  runWebReminderCheckIfDue,
  subscribeNotificationHistoryUpdated,
  subscribeNotificationOpened,
  supportsNativeReminderNotifications,
  syncNativeNotificationHistory,
  syncScheduledReminders,
} from './utils/reminderNotifications';
import { NotificationHistoryPage } from './components/NotificationHistoryPage';
import { generateRecoveryCode } from './utils/pinRecovery';
import {
  HomeWidgetAction,
  buildHomeWidgetPayload,
  consumePendingWidgetAction,
  subscribeWidgetActionOpened,
  syncHomeWidgetData,
} from './utils/homeWidgets';

interface DeleteConfirmState {
  title: string;
  message: string;
  itemName?: string;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
}

const STORAGE_KEY = 'kasgaji_state_v6';
const PREV_STORAGE_KEYS = ['kasgaji_state_v5', 'kasgaji_state_v4', 'kasgaji_state_v3'];
const HR_COMPARISON_STORAGE_KEY = 'kasgaji_hr_payslip_v1';
const STANDALONE_SETUP_PROMPTED_KEY = 'kasgaji_standalone_setup_prompted_v1';
const NOTIF_STARTUP_PROMPTED_KEY = 'kasgaji_notif_startup_prompt_v1';
const WELCOME_SEEN_KEY = 'kasgaji_welcome_seen_v11';

function hasSeenWelcomeScreen(): boolean {
  try {
    return localStorage.getItem(WELCOME_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markWelcomeScreenSeen(): void {
  try {
    localStorage.setItem(WELCOME_SEEN_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

const DEFAULT_PAYSLIP_PROFILE: PayslipProfile = {
  companyName: '',
  employeeName: '',
  employeeId: '',
  jobTitle: '',
  department: '',
};

const DEFAULT_APP_SETTINGS: AppSettings = {
  hideAmountsByDefault: false,
  compactHistoryNumbers: false,
  showTodayShiftBanner: true,
  overtimeDivisor: 173,
  paydayDay: undefined,
  payrollCutoffDay: 1,
  workDaysPerWeek: 5,
  includeCompanyBpjsInOut: true,
  companyBpjsDefaultMigrated: true,
  absenceTransportFormulaMigrated: true,
  transportLeaveAutoMigrated: true,
  quickShortcutsDefaultV2Migrated: true,
  pinLockEnabled: false,
  pinLockHistory: false,
  pinCode: '',
  pinSecurityQuestion: '',
  pinSecurityAnswerHash: '',
  pinRecoveryCode: '',
  biometricEnabled: false,
  biometricCredentialId: '',
  biometricIconMode: 'auto',
  autoLockMinutes: 0,
  hasCompletedSetup: false,
  backupReminderIntervalDays: 14,
  autoBackupOnArchive: true,
  backupSaveToInternalStorage: true,
  autoBackupToInternalStorage: true,
  autoCheckUpdates: true,
  notificationsEnabled: true,
  notifyHolidayOvertime: true,
  notifyWeekendOvertime: true,
  notifyCutoffReminder: true,
  cutoffReminderDaysBefore: 3,
  reminderTimeMode: 'follow_shift',
  reminderTimeHour: 8,
  developerOptionsEnabled: false,
  developerSimulatedDate: undefined,
};

const COMPANY_BPJS_INCOME_SPECS: {
  id: string;
  autoRule: NonNullable<IncomeItem['autoRule']>;
  name: string;
  notes: string;
}[] = [
  {
    id: 'inc-co-bpjs-jht',
    autoRule: 'bpjs_jht_company',
    name: 'JHT Perusahaan (3,7%)',
    notes: 'Tunjangan iuran JHT perusahaan 3,7% × Gaji Pokok (Standar Slip HR)',
  },
  {
    id: 'inc-co-bpjs-jkk',
    autoRule: 'bpjs_jkk_company',
    name: 'JKK Perusahaan (0,24%)',
    notes: 'Tunjangan iuran JKK perusahaan 0,24% × Gaji Pokok (Standar Slip HR)',
  },
  {
    id: 'inc-co-bpjs-jkm',
    autoRule: 'bpjs_jkm_company',
    name: 'JKM Perusahaan (0,3%)',
    notes: 'Tunjangan iuran JKM perusahaan 0,3% × Gaji Pokok (Standar Slip HR)',
  },
  {
    id: 'inc-co-bpjs-jp',
    autoRule: 'bpjs_jp_company',
    name: 'JP Perusahaan (2%)',
    notes: 'Tunjangan iuran JP perusahaan 2% × Gaji Pokok (Standar Slip HR)',
  },
  {
    id: 'inc-co-bpjs-kes',
    autoRule: 'bpjs_kes_company',
    name: 'BPJS Kes C (Perusahaan 4%)',
    notes: 'Tunjangan iuran BPJS Kesehatan perusahaan 4% × Gaji Pokok (Standar Slip HR)',
  },
];

const COMPANY_BPJS_DEDUCTION_SPECS: DeductionItem[] = [
  {
    id: 'ded-co-bpjs-kes',
    name: 'Potongan BPJS Kes 4% (Perusahaan)',
    type: 'percentage',
    value: 4,
    basis: 'gaji_pokok',
    maxWageCap: BPJS_KES_MAX_WAGE,
    roleGroup: 'perusahaan',
    enabled: true,
    notes: 'Penyeimbang BPJS Kesehatan porsi perusahaan 4% (Standar Slip HR)',
  },
  {
    id: 'ded-co-bpjs-jht',
    name: 'Potongan JHT 3,7% (Perusahaan)',
    type: 'percentage',
    value: 3.7,
    basis: 'gaji_pokok',
    roleGroup: 'perusahaan',
    enabled: true,
    notes: 'Penyeimbang JHT porsi perusahaan 3,7% (Standar Slip HR)',
  },
  {
    id: 'ded-co-bpjs-jkk',
    name: 'Potongan JKK 0,24% (Perusahaan)',
    type: 'percentage',
    value: 0.24,
    basis: 'gaji_pokok',
    roleGroup: 'perusahaan',
    enabled: true,
    notes: 'Penyeimbang JKK porsi perusahaan 0,24% (Standar Slip HR)',
  },
  {
    id: 'ded-co-bpjs-jkm',
    name: 'Potongan JKM 0,3% (Perusahaan)',
    type: 'percentage',
    value: 0.3,
    basis: 'gaji_pokok',
    roleGroup: 'perusahaan',
    enabled: true,
    notes: 'Penyeimbang JKM porsi perusahaan 0,3% (Standar Slip HR)',
  },
  {
    id: 'ded-co-bpjs-jp',
    name: 'Potongan JP 2% (Perusahaan)',
    type: 'percentage',
    value: 2,
    basis: 'gaji_pokok',
    maxWageCap: BPJS_JP_MAX_WAGE_2026,
    roleGroup: 'perusahaan',
    enabled: true,
    notes: 'Penyeimbang Jaminan Pensiun porsi perusahaan 2% (Standar Slip HR)',
  },
];

function sanitizeAppSettings(raw?: Partial<AppSettings>): AppSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_APP_SETTINGS;
  const cleanedPin =
    typeof raw.pinCode === 'string'
      ? raw.pinCode.replace(/\D/g, '').slice(0, 6)
      : '';
  const hasValidPin = cleanedPin.length === 6;
  const rawPayday =
    typeof raw.paydayDay === 'number' && Number.isFinite(raw.paydayDay)
      ? Math.round(raw.paydayDay)
      : 0;
  const paydayDay = rawPayday >= 1 && rawPayday <= 31 ? rawPayday : undefined;
  const rawCutoff =
    typeof raw.payrollCutoffDay === 'number' &&
    Number.isFinite(raw.payrollCutoffDay)
      ? Math.round(raw.payrollCutoffDay)
      : 1;
  const payrollCutoffDay = rawCutoff >= 1 && rawCutoff <= 31 ? rawCutoff : 1;
  const autoLockMinutes: 0 | 3 | 5 | 10 =
    raw.autoLockMinutes === 3 ||
    raw.autoLockMinutes === 5 ||
    raw.autoLockMinutes === 10
      ? raw.autoLockMinutes
      : 0;
  const hasMigratedCompanyDefault = raw.companyBpjsDefaultMigrated === true;
  const includeCompanyBpjsInOut = hasMigratedCompanyDefault
    ? Boolean(raw.includeCompanyBpjsInOut)
    : true;
  const backupReminderIntervalDays: 0 | 7 | 14 | 30 =
    raw.backupReminderIntervalDays === 0 ||
    raw.backupReminderIntervalDays === 7 ||
    raw.backupReminderIntervalDays === 14 ||
    raw.backupReminderIntervalDays === 30
      ? raw.backupReminderIntervalDays
      : 14;
  const autoBackupOnArchive =
    typeof raw.autoBackupOnArchive === 'boolean'
      ? raw.autoBackupOnArchive
      : true;
  const backupSaveToInternalStorage =
    typeof raw.backupSaveToInternalStorage === 'boolean'
      ? raw.backupSaveToInternalStorage
      : true;
  const autoBackupToInternalStorage =
    typeof raw.autoBackupToInternalStorage === 'boolean'
      ? raw.autoBackupToInternalStorage
      : true;
  return {
    ...DEFAULT_APP_SETTINGS,
    ...raw,
    paydayDay,
    payrollCutoffDay,
    includeCompanyBpjsInOut,
    companyBpjsDefaultMigrated: true,
    absenceTransportFormulaMigrated: true,
    transportLeaveAutoMigrated: true,
    quickShortcutsDefaultV2Migrated: true,
    pinCode: cleanedPin,
    pinLockEnabled: hasValidPin ? Boolean(raw.pinLockEnabled) : false,
    pinLockHistory: hasValidPin ? Boolean(raw.pinLockHistory) : false,
    pinSecurityQuestion:
      typeof raw.pinSecurityQuestion === 'string'
        ? raw.pinSecurityQuestion.trim()
        : '',
    pinSecurityAnswerHash:
      typeof raw.pinSecurityAnswerHash === 'string'
        ? raw.pinSecurityAnswerHash.trim()
        : '',
    pinRecoveryCode:
      typeof raw.pinRecoveryCode === 'string' ? raw.pinRecoveryCode.trim() : '',
    biometricEnabled: hasValidPin ? Boolean(raw.biometricEnabled) : false,
    biometricCredentialId:
      hasValidPin && typeof raw.biometricCredentialId === 'string'
        ? raw.biometricCredentialId.trim()
        : '',
    biometricIconMode:
      raw.biometricIconMode === 'fingerprint' ||
      raw.biometricIconMode === 'face'
        ? raw.biometricIconMode
        : 'auto',
    autoLockMinutes,
    hasCompletedSetup: Boolean(raw.hasCompletedSetup),
    backupReminderIntervalDays,
    autoBackupOnArchive,
    backupSaveToInternalStorage,
    autoBackupToInternalStorage,
    lastBackupAt:
      typeof raw.lastBackupAt === 'string' && raw.lastBackupAt.trim()
        ? raw.lastBackupAt
        : undefined,
    backupReminderSnoozedUntil:
      typeof raw.backupReminderSnoozedUntil === 'string' &&
      raw.backupReminderSnoozedUntil.trim()
        ? raw.backupReminderSnoozedUntil
        : undefined,
    backupReminderBaselineAt:
      typeof raw.backupReminderBaselineAt === 'string' &&
      raw.backupReminderBaselineAt.trim()
        ? raw.backupReminderBaselineAt
        : new Date().toISOString(),
    autoCheckUpdates:
      typeof raw.autoCheckUpdates === 'boolean' ? raw.autoCheckUpdates : true,
    skippedUpdateKey:
      typeof raw.skippedUpdateKey === 'string' && raw.skippedUpdateKey.trim()
        ? raw.skippedUpdateKey
        : undefined,
    notificationsEnabled:
      typeof raw.notificationsEnabled === 'boolean'
        ? raw.notificationsEnabled
        : true,
    notifyHolidayOvertime:
      typeof raw.notifyHolidayOvertime === 'boolean'
        ? raw.notifyHolidayOvertime
        : true,
    notifyWeekendOvertime:
      typeof raw.notifyWeekendOvertime === 'boolean'
        ? raw.notifyWeekendOvertime
        : true,
    notifyCutoffReminder:
      typeof raw.notifyCutoffReminder === 'boolean'
        ? raw.notifyCutoffReminder
        : true,
    cutoffReminderDaysBefore:
      raw.cutoffReminderDaysBefore === 1 ||
      raw.cutoffReminderDaysBefore === 2 ||
      raw.cutoffReminderDaysBefore === 3 ||
      raw.cutoffReminderDaysBefore === 5
        ? raw.cutoffReminderDaysBefore
        : 3,
    reminderTimeMode:
      raw.reminderTimeMode === 'custom' ? 'custom' : 'follow_shift',
    reminderTimeHour:
      typeof raw.reminderTimeHour === 'number' &&
      Number.isFinite(raw.reminderTimeHour)
        ? Math.max(0, Math.min(23, Math.round(raw.reminderTimeHour)))
        : 8,
    developerOptionsEnabled: Boolean(raw.developerOptionsEnabled),
    developerSimulatedDate:
      typeof raw.developerSimulatedDate === 'string' &&
      parseLocalDateKey(raw.developerSimulatedDate)
        ? raw.developerSimulatedDate.trim()
        : undefined,
  };
}

interface StoredState {
  selectedMonth: number;
  selectedYear: number;
  items: IncomeItem[];
  overtimeConfig: OvertimeConfig;
  overtimeByMonth?: Record<string, OvertimeConfig>;
  deductions: DeductionItem[];
  snapshots: MonthlySnapshot[];
  payslipProfile?: PayslipProfile;
  shiftCalendar?: ShiftCalendarConfig;
  selectedWorkUmkId?: string;
  appSettings?: AppSettings;
  quickShortcuts?: QuickShortcutsConfig;
  autoClosedMonthKeys?: string[];
  editingSnapshotSession?: SnapshotEditSession | null;
  hrComparisonsByMonth?: Record<string, HrComparisonHistoryRecord>;
  isDemoMode?: boolean;
  preDemoStash?: PreDemoBackupStash | null;
}

function sanitizeHrComparisonsMap(
  raw?: unknown
): Record<string, HrComparisonHistoryRecord> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, HrComparisonHistoryRecord> = {};
  Object.entries(raw as Record<string, unknown>).forEach(([mk, rec]) => {
    if (
      rec &&
      typeof rec === 'object' &&
      'hrData' in rec &&
      (rec as HrComparisonHistoryRecord).hrData &&
      Array.isArray((rec as HrComparisonHistoryRecord).hrData.items)
    ) {
      const typed = rec as HrComparisonHistoryRecord;
      result[mk] = {
        ...typed,
        monthKey: typed.monthKey || mk,
        hrData: reconcileHrPayslipItems(typed.hrData),
      };
    }
  });
  return result;
}

function sanitizeOvertimeConfig(rawOvertime?: Partial<OvertimeConfig>): OvertimeConfig {
  if (!rawOvertime) return DEFAULT_OVERTIME_CONFIG;
  return {
    enabled: typeof rawOvertime.enabled === 'boolean' ? rawOvertime.enabled : true,
    useAutoHourlyRate:
      typeof rawOvertime.useAutoHourlyRate === 'boolean'
        ? rawOvertime.useAutoHourlyRate
        : true,
    includeFixedAllowancesInBase: false,
    customHourlyRate:
      typeof rawOvertime.customHourlyRate === 'number'
        ? rawOvertime.customHourlyRate
        : DEFAULT_OVERTIME_CONFIG.customHourlyRate,
    rows: Array.isArray(rawOvertime.rows)
      ? rawOvertime.rows.filter(
          (r) =>
            Boolean(r.date || r.type || r.startTime || r.endTime) ||
            typeof r.manualDuration === 'number'
        )
      : DEFAULT_OVERTIME_CONFIG.rows,
  };
}

function persistState(payload: StoredState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

function loadInitialState(): StoredState {
  let inheritedProfile: PayslipProfile = DEFAULT_PAYSLIP_PROFILE;

  try {
    for (const prevKey of PREV_STORAGE_KEYS) {
      const prevRaw = localStorage.getItem(prevKey);
      if (prevRaw) {
        const prevParsed = JSON.parse(prevRaw) as Partial<StoredState>;
        if (prevParsed.payslipProfile) {
          inheritedProfile = {
            ...DEFAULT_PAYSLIP_PROFILE,
            ...prevParsed.payslipProfile,
          };
          break;
        }
      }
    }

    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredState>;
      if (
        Array.isArray(parsed.items) &&
        (parsed.overtimeConfig || parsed.overtimeByMonth) &&
        Array.isArray(parsed.deductions) &&
        Array.isArray(parsed.snapshots)
      ) {
        const now = new Date();
        const selectedMonth =
          typeof parsed.selectedMonth === 'number' ? parsed.selectedMonth : now.getMonth();
        const selectedYear =
          typeof parsed.selectedYear === 'number' ? parsed.selectedYear : now.getFullYear();
        const activeMonthKey = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`;

        const overtimeByMonth: Record<string, OvertimeConfig> = {};
        if (parsed.overtimeByMonth && typeof parsed.overtimeByMonth === 'object') {
          Object.entries(parsed.overtimeByMonth).forEach(([k, v]) => {
            if (v && typeof v === 'object') {
              overtimeByMonth[k] = sanitizeOvertimeConfig(v);
            }
          });
        }

        const migratedOvertimeConfig = sanitizeOvertimeConfig(
          parsed.overtimeConfig ?? overtimeByMonth[activeMonthKey]
        );
        if (!overtimeByMonth[activeMonthKey]) {
          overtimeByMonth[activeMonthKey] = migratedOvertimeConfig;
        }

        const needsAbsenceFormulaMigration =
          parsed.appSettings?.absenceTransportFormulaMigrated !== true;
        const needsTransportLeaveAutoMigration =
          parsed.appSettings?.transportLeaveAutoMigrated !== true;

        const migratedItems = parsed.items.map((item) => {
          if (item.category === 'tunjangan' && /transport/i.test(item.name)) {
            return {
              ...item,
              fullMonthlyAmount: item.fullMonthlyAmount ?? item.amount,
              autoCutByAbsence: true,
              ...(needsTransportLeaveAutoMigration
                ? {
                    prorateByAttendance: false,
                    extraUnattendedDays: 0,
                  }
                : {}),
            };
          }
          return item;
        });

        const migratedDeductions = parsed.deductions.map((ded) => {
          if (ded.id === 'ded-pph21' && ded.type === 'percentage') {
            return {
              ...ded,
              name: 'Potongan PPh 21 (TER PP 58/2023)',
              type: 'pph21_ptkp' as const,
              basis: 'bruto' as const,
              roleGroup: 'karyawan' as const,
              ptkpStatus: ded.ptkpStatus ?? ('TK/0' as const),
              value: 0,
              notes: 'Tarif Efektif Rata-Rata bulanan sesuai status PTKP pemerintah',
            };
          }
          if (ded.id === 'ded-bpjs-kes' && !ded.maxWageCap) {
            return {
              ...ded,
              maxWageCap: 12000000,
              notes: 'Potongan iuran BPJS Kesehatan 1% (plafon upah maks. Rp 12.000.000)',
            };
          }
          if (
            ded.id === 'ded-bpjs-jp' &&
            (!ded.maxWageCap || ded.maxWageCap < 11086300)
          ) {
            return {
              ...ded,
              maxWageCap: 11086300,
              notes: 'Iuran Jaminan Pensiun 1% (plafon upah maks. Rp 11.086.300 per Maret 2026)',
            };
          }
          if (ded.type === 'absence_daily') {
            return {
              ...ded,
              enabled: true,
              paidLeaveDays: ded.paidLeaveDays ?? 0,
              ...(needsAbsenceFormulaMigration
                ? {
                    basis:
                      ded.basis === 'gaji_tetap' || ded.basis === 'gaji_pokok'
                        ? ('gaji_dan_transport' as const)
                        : ded.basis,
                    absenceDivisorMode:
                      ded.absenceDivisorMode ?? ('cutoff_workdays' as const),
                  }
                : {}),
            };
          }
          return ded;
        });

        const parsedSettings = sanitizeAppSettings(parsed.appSettings);
        const defaultAbsence = DEFAULT_DEDUCTIONS.find(
          (d) => d.type === 'absence_daily'
        );
        if (
          defaultAbsence &&
          !migratedDeductions.some((d) => d.type === 'absence_daily')
        ) {
          migratedDeductions.push({
            ...defaultAbsence,
            workDaysPerMonth: parsedSettings.workDaysPerWeek === 6 ? 25 : 21,
          });
        }

        const migratedShiftCalendar: ShiftCalendarConfig =
          parsed.shiftCalendar &&
          typeof parsed.shiftCalendar === 'object' &&
          Array.isArray(parsed.shiftCalendar.holidays)
            ? (() => {
                const existingHolidays = parsed.shiftCalendar.holidays;
                const existingDates = new Set(existingHolidays.map((h) => h.date));
                let mergedHolidays = [...existingHolidays];

                const has2027Official = existingHolidays.some(
                  (h) => h.date.startsWith('2027-') && h.isNational
                );
                if (!has2027Official) {
                  const missing2027 = OFFICIAL_HOLIDAYS_2027.filter(
                    (h) => !existingDates.has(h.date)
                  );
                  if (missing2027.length > 0) {
                    mergedHolidays = [...mergedHolidays, ...missing2027];
                    missing2027.forEach((h) => existingDates.add(h.date));
                  }
                }

                const has2028Official = existingHolidays.some(
                  (h) => h.date.startsWith('2028-') && h.isNational
                );
                if (!has2028Official) {
                  const missing2028 = OFFICIAL_HOLIDAYS_2028.filter(
                    (h) => !existingDates.has(h.date)
                  );
                  if (missing2028.length > 0) {
                    mergedHolidays = [...mergedHolidays, ...missing2028];
                  }
                }

                return {
                  shiftByDate:
                    parsed.shiftCalendar.shiftByDate &&
                    typeof parsed.shiftCalendar.shiftByDate === 'object'
                      ? parsed.shiftCalendar.shiftByDate
                      : {},
                  holidays: mergedHolidays,
                  rotation:
                    parsed.shiftCalendar.rotation ?? DEFAULT_SHIFT_CALENDAR.rotation,
                  isShiftLocked: Boolean(parsed.shiftCalendar.isShiftLocked),
                };
              })()
            : DEFAULT_SHIFT_CALENDAR;

        const inferredSetupDone =
          typeof parsed.appSettings?.hasCompletedSetup === 'boolean'
            ? parsed.appSettings.hasCompletedSetup
            : Boolean(
                parsed.payslipProfile?.employeeName?.trim() ||
                  parsed.selectedWorkUmkId ||
                  parsed.items.some(
                    (i) => i.id === 'inc-gaji-pokok' && i.amount > 0
                  )
              );

        const needsQuickShortcutsV2Migration =
          parsed.appSettings?.quickShortcutsDefaultV2Migrated !== true;
        const sanitizedShortcuts = sanitizeQuickShortcutsConfig(
          parsed.quickShortcuts
        );
        const migratedQuickShortcuts = needsQuickShortcutsV2Migration
          ? {
              layout: sanitizedShortcuts.layout,
              items: DEFAULT_QUICK_SHORTCUTS_CONFIG.items.map((item) => ({
                ...item,
              })),
            }
          : sanitizedShortcuts;

        return {
          selectedMonth,
          selectedYear,
          items: migratedItems,
          overtimeConfig: migratedOvertimeConfig,
          overtimeByMonth,
          deductions: migratedDeductions,
          snapshots: parsed.snapshots,
          payslipProfile: parsed.payslipProfile
            ? { ...DEFAULT_PAYSLIP_PROFILE, ...parsed.payslipProfile }
            : inheritedProfile,
          shiftCalendar: migratedShiftCalendar,
          selectedWorkUmkId:
            typeof parsed.selectedWorkUmkId === 'string'
              ? parsed.selectedWorkUmkId
              : '',
          appSettings: {
            ...sanitizeAppSettings(parsed.appSettings),
            hasCompletedSetup: inferredSetupDone,
          },
          quickShortcuts: migratedQuickShortcuts,
          autoClosedMonthKeys: Array.isArray(parsed.autoClosedMonthKeys)
            ? parsed.autoClosedMonthKeys.filter((k): k is string => typeof k === 'string')
            : [],
          editingSnapshotSession:
            parsed.editingSnapshotSession &&
            typeof parsed.editingSnapshotSession === 'object' &&
            parsed.editingSnapshotSession.snapshotId
              ? parsed.editingSnapshotSession
              : null,
          hrComparisonsByMonth: sanitizeHrComparisonsMap(
            parsed.hrComparisonsByMonth
          ),
          isDemoMode: Boolean(parsed.isDemoMode),
          preDemoStash:
            parsed.preDemoStash && typeof parsed.preDemoStash === 'object'
              ? parsed.preDemoStash
              : null,
        };
      }
    }
  } catch {
    // Fallback to clean defaults if localStorage is unavailable or malformed
  }

  const now = new Date();
  const initialPeriod = getActiveCutoffPeriodForDate(
    now,
    DEFAULT_APP_SETTINGS.payrollCutoffDay
  );
  const initialMonth = initialPeriod.month;
  const initialYear = initialPeriod.year;
  const initialMonthKey = `${initialYear}-${String(initialMonth + 1).padStart(2, '0')}`;

  return {
    selectedMonth: initialMonth,
    selectedYear: initialYear,
    items: PRESET_EMPLOYEE_ITEMS,
    overtimeConfig: DEFAULT_OVERTIME_CONFIG,
    overtimeByMonth: { [initialMonthKey]: DEFAULT_OVERTIME_CONFIG },
    deductions: DEFAULT_DEDUCTIONS,
    snapshots: INITIAL_HISTORY_SNAPSHOTS,
    payslipProfile: inheritedProfile,
    shiftCalendar: DEFAULT_SHIFT_CALENDAR,
    selectedWorkUmkId: '',
    appSettings: DEFAULT_APP_SETTINGS,
    quickShortcuts: DEFAULT_QUICK_SHORTCUTS_CONFIG,
    autoClosedMonthKeys: [],
    editingSnapshotSession: null,
    hrComparisonsByMonth: {},
    isDemoMode: false,
    preDemoStash: null,
  };
}

const BOTTOM_SLIDE_ORDER: AppTab[] = [
  'ringkasan',
  'pemasukan',
  'lembur',
  'riwayat',
];

function getPrimarySlideIndex(tab: AppTab): number {
  if (tab === 'ringkasan') return 0;
  if (tab === 'pemasukan' || tab === 'potongan' || tab === 'pengaturan') return 1;
  if (tab === 'lembur') return 2;
  if (tab === 'riwayat') return 3;
  return -1;
}

export default function App() {
  const [initial] = useState<StoredState>(() => loadInitialState());
  const realToday = useRealtimeNow();

  const [activeTab, setActiveTab] = useState<AppTab>('ringkasan');
  const [settingsGroupRequest, setSettingsGroupRequest] = useState<{
    groupId: SettingsGroupId;
    nonce: number;
  } | null>(null);
  const [tabMotionDir, setTabMotionDir] = useState<'next' | 'prev' | 'fade'>('fade');
  const dockTouchRef = useRef<{ x: number; y: number; swiped: boolean } | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<number>(initial.selectedMonth);
  const [selectedYear, setSelectedYear] = useState<number>(initial.selectedYear);
  const [items, setItems] = useState<IncomeItem[]>(initial.items);
  const [overtimeByMonth, setOvertimeByMonth] = useState<Record<string, OvertimeConfig>>(
    () =>
      initial.overtimeByMonth ?? {
        [`${initial.selectedYear}-${String(initial.selectedMonth + 1).padStart(2, '0')}`]:
          initial.overtimeConfig,
      }
  );
  const [deductions, setDeductions] = useState<DeductionItem[]>(initial.deductions);
  const [snapshots, setSnapshots] = useState<MonthlySnapshot[]>(initial.snapshots);
  const [autoClosedMonthKeys, setAutoClosedMonthKeys] = useState<string[]>(
    initial.autoClosedMonthKeys ?? []
  );
  const [editingSnapshotSession, setEditingSnapshotSession] =
    useState<SnapshotEditSession | null>(initial.editingSnapshotSession ?? null);
  const [focusedHistoryMonthKey, setFocusedHistoryMonthKey] = useState<string | null>(null);
  const [dashboardPreviewMonthKey, setDashboardPreviewMonthKey] = useState<string | null>(null);
  const manualPastBrowseRef = useRef<boolean>(false);
  const [payslipProfile, setPayslipProfile] = useState<PayslipProfile>(
    initial.payslipProfile ?? DEFAULT_PAYSLIP_PROFILE
  );
  const [shiftCalendar, setShiftCalendar] = useState<ShiftCalendarConfig>(
    initial.shiftCalendar ?? DEFAULT_SHIFT_CALENDAR
  );
  const [selectedWorkUmkId, setSelectedWorkUmkId] = useState<string>(
    initial.selectedWorkUmkId ?? ''
  );
  const [appSettings, setAppSettings] = useState<AppSettings>(
    initial.appSettings ?? DEFAULT_APP_SETTINGS
  );
  const today = useMemo(
    () => parseLocalDateKey(appSettings.developerSimulatedDate) ?? realToday,
    [appSettings.developerSimulatedDate, realToday]
  );
  const isSimulatedDateActive = Boolean(
    parseLocalDateKey(appSettings.developerSimulatedDate)
  );
  const activeDateLabel = useMemo(() => {
    try {
      return today.toLocaleDateString('id-ID', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return `${today.getDate()}/${today.getMonth() + 1}/${today.getFullYear()}`;
    }
  }, [today]);
  const [quickShortcuts, setQuickShortcuts] = useState<QuickShortcutsConfig>(
    initial.quickShortcuts ?? DEFAULT_QUICK_SHORTCUTS_CONFIG
  );
  const [hrComparisonsByMonth, setHrComparisonsByMonth] = useState<
    Record<string, HrComparisonHistoryRecord>
  >(() => initial.hrComparisonsByMonth ?? {});
  const [isDemoMode, setIsDemoMode] = useState<boolean>(
    Boolean(initial.isDemoMode)
  );
  const [preDemoStash, setPreDemoStash] = useState<PreDemoBackupStash | null>(
    initial.preDemoStash ?? null
  );
  const [isAppLocked, setIsAppLocked] = useState<boolean>(
    Boolean(
      initial.appSettings?.pinLockEnabled &&
        initial.appSettings?.pinCode?.length === 6
    )
  );
  const [isHistoryUnlocked, setIsHistoryUnlocked] = useState<boolean>(false);
  const [isHistoryUnlockPromptOpen, setIsHistoryUnlockPromptOpen] =
    useState<boolean>(false);
  const pendingHistoryUnlockRef = useRef<(() => void) | null>(null);

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isOtherMenuOpen, setIsOtherMenuOpen] = useState(false);
  const otherMenuRef = useRef<HTMLDivElement | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isPayslipModalOpen, setIsPayslipModalOpen] = useState(false);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);
  const hasPassedWelcomeRef = useRef<boolean>(
    Boolean(initial.appSettings?.hasCompletedSetup) && hasSeenWelcomeScreen()
  );
  const [showSplashScreen, setShowSplashScreen] = useState<boolean>(true);
  const [isWelcomeOpen, setIsWelcomeOpen] = useState<boolean>(
    () => !initial.appSettings?.hasCompletedSetup || !hasSeenWelcomeScreen()
  );
  const [isSetupModalOpen, setIsSetupModalOpen] = useState<boolean>(false);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [bottomBackupPopup, setBottomBackupPopup] = useState<{
    message: string;
    isError?: boolean;
  } | null>(null);
  const settingsBackHandlerRef = useRef<(() => boolean) | null>(null);
  const registerSettingsBackHandler = useCallback(
    (handler: (() => boolean) | null) => {
      settingsBackHandlerRef.current = handler;
    },
    []
  );
  const [showExitPopup, setShowExitPopup] = useState(false);
  const lastBackPressRef = useRef<number>(0);
  const exitPopupTimerRef = useRef<number | null>(null);
  const resetExitBackPrompt = useCallback(() => {
    lastBackPressRef.current = 0;
    if (exitPopupTimerRef.current !== null) {
      window.clearTimeout(exitPopupTimerRef.current);
      exitPopupTimerRef.current = null;
    }
    setShowExitPopup(false);
  }, []);
  const [linkedBackupFile, setLinkedBackupFile] =
    useState<LinkedAutoBackupFileInfo | null>(null);
  const isAutoBackupFileSupported = useMemo(
    () => supportsAutoBackupFileSync(),
    []
  );
  const lastAutoSyncFingerprintRef = useRef<string>('');
  const lastNativeAutoBackupFingerprintRef = useRef<string>('');
  const [updateCheckResult, setUpdateCheckResult] =
    useState<AppUpdateCheckResult | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [isNotifHistoryOpen, setIsNotifHistoryOpen] = useState(false);
  const [notificationHistory, setNotificationHistory] = useState<
    NotificationHistoryEntry[]
  >(() => readNotificationHistory());
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [isUpdatePreviewMode, setIsUpdatePreviewMode] = useState(false);
  const hasCheckedStartupUpdateRef = useRef(false);
  const hasAutoPromptedNotifRef = useRef(false);
  const prevRuleSyncRef = useRef<{ year: number; isCrossYear: boolean }>({
    year: getEffectiveUmkYearForPeriod(
      initial.selectedYear,
      initial.selectedMonth,
      initial.appSettings?.payrollCutoffDay ?? DEFAULT_APP_SETTINGS.payrollCutoffDay
    ),
    isCrossYear:
      (initial.appSettings?.payrollCutoffDay ?? DEFAULT_APP_SETTINGS.payrollCutoffDay) > 1 &&
      initial.selectedMonth === 0,
  });
  const [isAmountsHidden, setIsAmountsHidden] = useState<boolean>(
    Boolean(initial.appSettings?.hideAmountsByDefault)
  );
  const [hrPayslipData, setHrPayslipData] = useState<HrPayslipData | null>(() => {
    const activeMk = `${initial.selectedYear}-${String(
      initial.selectedMonth + 1
    ).padStart(2, '0')}`;
    const savedForActive = initial.hrComparisonsByMonth?.[activeMk]?.hrData;
    if (savedForActive) return savedForActive;

    try {
      const raw = localStorage.getItem(HR_COMPARISON_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as HrPayslipData;
      return parsed && Array.isArray(parsed.items)
        ? reconcileHrPayslipItems(parsed)
        : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      if (hrPayslipData) {
        localStorage.setItem(
          HR_COMPARISON_STORAGE_KEY,
          JSON.stringify(hrPayslipData)
        );
      } else {
        localStorage.removeItem(HR_COMPARISON_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [hrPayslipData]);

  useScrollLock(isMobileMenuOpen);

  useEffect(() => {
    if (!appSettings.hasCompletedSetup && !isAppLocked) {
      if (hasPassedWelcomeRef.current) {
        setIsSetupModalOpen(true);
      } else {
        setIsWelcomeOpen(true);
      }
    }
  }, [appSettings.hasCompletedSetup, isAppLocked]);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    const hasBaseSalary = items.some(
      (i) => i.category === 'gaji' && i.enabled && i.amount > 0
    );
    const hasEmptyCoreData =
      !hasBaseSalary &&
      !payslipProfile.employeeName.trim() &&
      !selectedWorkUmkId &&
      snapshots.length === 0;

    if (isStandalone) {
      try {
        const alreadyChecked = localStorage.getItem(STANDALONE_SETUP_PROMPTED_KEY);
        if (!alreadyChecked) {
          localStorage.setItem(STANDALONE_SETUP_PROMPTED_KEY, '1');
          if (!appSettings.hasCompletedSetup || hasEmptyCoreData) {
            if (hasPassedWelcomeRef.current) {
              setIsSetupModalOpen(true);
            } else {
              setIsWelcomeOpen(true);
            }
          }
        }
      } catch {
        if (!appSettings.hasCompletedSetup || hasEmptyCoreData) {
          if (hasPassedWelcomeRef.current) {
            setIsSetupModalOpen(true);
          } else {
            setIsWelcomeOpen(true);
          }
        }
      }
    }

    const handleAppInstalled = () => {
      if (!appSettings.hasCompletedSetup || hasEmptyCoreData) {
        if (hasPassedWelcomeRef.current) {
          setIsSetupModalOpen(true);
        } else {
          setIsWelcomeOpen(true);
        }
      }
    };
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [
    appSettings.hasCompletedSetup,
    items,
    payslipProfile.employeeName,
    selectedWorkUmkId,
    snapshots.length,
  ]);

  useEffect(() => {
    setIsAmountsHidden(Boolean(appSettings.hideAmountsByDefault));
  }, [appSettings.hideAmountsByDefault]);

  useEffect(() => {
    if (appSettings.pinCode.length === 6 && !appSettings.pinRecoveryCode?.trim()) {
      setAppSettings((prev) =>
        prev.pinCode.length === 6 && !prev.pinRecoveryCode?.trim()
          ? { ...prev, pinRecoveryCode: generateRecoveryCode() }
          : prev
      );
    }
  }, [appSettings.pinCode, appSettings.pinRecoveryCode]);

  useEffect(() => {
    const minutes = appSettings.autoLockMinutes ?? 0;
    if (minutes <= 0 || appSettings.pinCode.length !== 6 || isAppLocked) {
      return;
    }
    const timeoutMs = minutes * 60 * 1000;
    let timerId: number | null = null;

    const lockIdleApp = () => {
      setIsHistoryUnlocked(false);
      setIsHistoryUnlockPromptOpen(false);
      pendingHistoryUnlockRef.current = null;
      if (appSettings.pinLockEnabled) {
        setIsAppLocked(true);
      }
    };

    const resetIdleTimer = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(lockIdleApp, timeoutMs);
    };

    const events: (keyof WindowEventMap)[] = [
      'pointerdown',
      'keydown',
      'touchstart',
      'scroll',
    ];
    events.forEach((evt) =>
      window.addEventListener(evt, resetIdleTimer, { passive: true })
    );
    resetIdleTimer();

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      events.forEach((evt) => window.removeEventListener(evt, resetIdleTimer));
    };
  }, [
    appSettings.autoLockMinutes,
    appSettings.pinCode,
    appSettings.pinLockEnabled,
    isAppLocked,
  ]);

  const periodLabel = `${MONTH_NAMES[selectedMonth]} ${selectedYear}`;
  const monthKey = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`;
  const overtimeConfig = useMemo(
    () => overtimeByMonth[monthKey] ?? DEFAULT_OVERTIME_CONFIG,
    [overtimeByMonth, monthKey]
  );

  const holidayMap = useMemo(() => {
    const map = new Map<string, string>();
    shiftCalendar.holidays.forEach((h) => map.set(h.date, h.name));
    return map;
  }, [shiftCalendar.holidays]);

  const holidayDateSet = useMemo(
    () => new Set(holidayMap.keys()),
    [holidayMap]
  );

  const handleUpdateOvertimeConfig = (next: OvertimeConfig) => {
    setOvertimeByMonth((prev) => ({
      ...prev,
      [monthKey]: next,
    }));
  };

  const handleManualChangeMonth = (nextMonth: number) => {
    if (editingSnapshotSession) return;
    manualPastBrowseRef.current = hasPeriodPassedCutoff(
      selectedYear,
      nextMonth,
      appSettings.payrollCutoffDay,
      today
    );
    setSelectedMonth(nextMonth);
  };

  const handleManualChangeYear = (nextYear: number) => {
    if (editingSnapshotSession) return;
    manualPastBrowseRef.current = hasPeriodPassedCutoff(
      nextYear,
      selectedMonth,
      appSettings.payrollCutoffDay,
      today
    );
    setSelectedYear(nextYear);
  };

  const handleManualChangePeriod = (nextMonth: number, nextYear: number) => {
    if (editingSnapshotSession) return;
    manualPastBrowseRef.current = hasPeriodPassedCutoff(
      nextYear,
      nextMonth,
      appSettings.payrollCutoffDay,
      today
    );
    setSelectedMonth(nextMonth);
    setSelectedYear(nextYear);
  };

  const statePayload: StoredState = useMemo(
    () => ({
      selectedMonth,
      selectedYear,
      items,
      overtimeConfig,
      overtimeByMonth,
      deductions,
      snapshots,
      payslipProfile,
      shiftCalendar,
      selectedWorkUmkId,
      appSettings,
      quickShortcuts,
      autoClosedMonthKeys,
      editingSnapshotSession,
      hrComparisonsByMonth,
      isDemoMode,
      preDemoStash,
    }),
    [
      selectedMonth,
      selectedYear,
      items,
      overtimeConfig,
      overtimeByMonth,
      deductions,
      snapshots,
      payslipProfile,
      shiftCalendar,
      selectedWorkUmkId,
      appSettings,
      quickShortcuts,
      autoClosedMonthKeys,
      editingSnapshotSession,
      hrComparisonsByMonth,
      isDemoMode,
      preDemoStash,
    ]
  );

  const latestPayloadRef = useRef<StoredState>(statePayload);
  latestPayloadRef.current = statePayload;

  useEffect(() => {
    persistState(statePayload);
  }, [statePayload]);

  // Minta perlindungan penyimpanan persisten browser & cek file auto-backup tertaut
  useEffect(() => {
    void requestPersistentBrowserStorage();
    if (!appSettings.backupReminderBaselineAt) {
      setAppSettings((prev) =>
        prev.backupReminderBaselineAt
          ? prev
          : { ...prev, backupReminderBaselineAt: new Date().toISOString() }
      );
    }
    if (isAutoBackupFileSupported) {
      void getLinkedAutoBackupFileInfo().then((info) => {
        setLinkedBackupFile(info);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAutoBackupFileSupported]);

  // Fingerprint konten data (tanpa timestamp lastBackupAt/snooze agar tidak memicu loop tulis)
  const autoSyncFingerprint = useMemo(() => {
    const {
      lastBackupAt: _lb,
      backupReminderSnoozedUntil: _sn,
      ...restSettings
    } = statePayload.appSettings ?? DEFAULT_APP_SETTINGS;
    return JSON.stringify({
      ...statePayload,
      appSettings: restSettings,
    });
  }, [statePayload]);

  // Sinkronkan file JSON tertaut secara otomatis (debounced) saat ada perubahan data
  useEffect(() => {
    if (
      !isAutoBackupFileSupported ||
      !linkedBackupFile ||
      linkedBackupFile.needsReconnect ||
      isDemoMode
    ) {
      return;
    }
    if (!lastAutoSyncFingerprintRef.current) {
      lastAutoSyncFingerprintRef.current = autoSyncFingerprint;
      return;
    }
    if (lastAutoSyncFingerprintRef.current === autoSyncFingerprint) {
      return;
    }

    const timer = window.setTimeout(() => {
      const nowIso = new Date().toISOString();
      const backupPayload = {
        app: 'Kalkulator GajiKu',
        version: 6,
        exportedAt: nowIso,
        ...latestPayloadRef.current,
        appSettings: {
          ...(latestPayloadRef.current.appSettings ?? DEFAULT_APP_SETTINGS),
          lastBackupAt: nowIso,
          backupReminderSnoozedUntil: undefined,
        },
      };
      const jsonContent = JSON.stringify(backupPayload, null, 2);
      void syncLinkedAutoBackupFile(jsonContent, false).then((result) => {
        if (result === 'written') {
          lastAutoSyncFingerprintRef.current = autoSyncFingerprint;
          setAppSettings((prev) => ({
            ...prev,
            lastBackupAt: nowIso,
            backupReminderSnoozedUntil: undefined,
          }));
        } else if (result === 'permission_needed') {
          setLinkedBackupFile((prev) =>
            prev ? { ...prev, needsReconnect: true } : null
          );
        }
      });
    }, 2500);

    return () => window.clearTimeout(timer);
  }, [
    autoSyncFingerprint,
    isAutoBackupFileSupported,
    linkedBackupFile,
    isDemoMode,
  ]);

  // Sinkronkan file JSON auto-backup langsung ke penyimpanan internal HP secara otomatis (Capacitor Android)
  useEffect(() => {
    if (
      !isCapacitorNative() ||
      appSettings.autoBackupToInternalStorage === false ||
      isDemoMode ||
      showSplashScreen ||
      isWelcomeOpen
    ) {
      return;
    }
    if (!lastNativeAutoBackupFingerprintRef.current) {
      lastNativeAutoBackupFingerprintRef.current = autoSyncFingerprint;
      return;
    }
    if (lastNativeAutoBackupFingerprintRef.current === autoSyncFingerprint) {
      return;
    }

    const timer = window.setTimeout(() => {
      const nowIso = new Date().toISOString();
      const backupPayload = {
        app: 'Kalkulator GajiKu',
        version: 6,
        exportedAt: nowIso,
        ...latestPayloadRef.current,
        appSettings: {
          ...(latestPayloadRef.current.appSettings ?? DEFAULT_APP_SETTINGS),
          lastBackupAt: nowIso,
          backupReminderSnoozedUntil: undefined,
        },
      };
      const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
        type: 'application/json;charset=utf-8;',
      });
      void downloadBlobFileDetailed(
        blob,
        'kalkulator-gajiku-auto-backup.json',
        {
          saveToDocuments: true,
          openShareSheet: false,
          overwrite: true,
        }
      )
        .then(() => {
          lastNativeAutoBackupFingerprintRef.current = autoSyncFingerprint;
          setAppSettings((prev) => ({
            ...prev,
            lastBackupAt: nowIso,
            backupReminderSnoozedUntil: undefined,
          }));
        })
        .catch(() => {
          // Abaikan jika penyimpanan internal sementara tidak tersedia
        });
    }, 2800);

    return () => window.clearTimeout(timer);
  }, [
    autoSyncFingerprint,
    appSettings.autoBackupToInternalStorage,
    isDemoMode,
    showSplashScreen,
    isWelcomeOpen,
  ]);

  useEffect(() => {
    return () => {
      if (exitPopupTimerRef.current !== null) {
        window.clearTimeout(exitPopupTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    resetExitBackPrompt();
  }, [activeTab, resetExitBackPrompt]);

  useEffect(() => {
    if (!isCapacitorNative()) return;
    let active = true;
    let removeListener: (() => Promise<void>) | null = null;

    void CapacitorApp.addListener('backButton', () => {
      if (showSplashScreen) {
        return;
      }
      const hasSelectOpen = Boolean(
        document.querySelector('[data-themed-select-portal="true"]')
      );
      if (hasSelectOpen) {
        window.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
        );
        resetExitBackPrompt();
        return;
      }
      if (isUpdateModalOpen) {
        setIsUpdateModalOpen(false);
        resetExitBackPrompt();
        return;
      }
      if (deleteConfirm) {
        setDeleteConfirm(null);
        resetExitBackPrompt();
        return;
      }
      if (isAddModalOpen) {
        setIsAddModalOpen(false);
        resetExitBackPrompt();
        return;
      }
      if (isShortcutsModalOpen) {
        setIsShortcutsModalOpen(false);
        resetExitBackPrompt();
        return;
      }
      if (isPayslipModalOpen) {
        setIsPayslipModalOpen(false);
        resetExitBackPrompt();
        return;
      }
      if (isSetupModalOpen) {
        setIsSetupModalOpen(false);
        resetExitBackPrompt();
        return;
      }
      if (isHistoryUnlockPromptOpen) {
        setIsHistoryUnlockPromptOpen(false);
        pendingHistoryUnlockRef.current = null;
        resetExitBackPrompt();
        return;
      }
      if (isNotifHistoryOpen) {
        setIsNotifHistoryOpen(false);
        resetExitBackPrompt();
        return;
      }
      if (isMobileMenuOpen) {
        setIsMobileMenuOpen(false);
        resetExitBackPrompt();
        return;
      }
      if (isOtherMenuOpen) {
        setIsOtherMenuOpen(false);
        resetExitBackPrompt();
        return;
      }
      if (
        !isAppLocked &&
        !isWelcomeOpen &&
        activeTab === 'app_settings' &&
        settingsBackHandlerRef.current?.()
      ) {
        resetExitBackPrompt();
        return;
      }
      if (!isAppLocked && !isWelcomeOpen && activeTab !== 'ringkasan') {
        setActiveTab('ringkasan');
        resetExitBackPrompt();
        return;
      }
      const now = Date.now();
      if (lastBackPressRef.current > 0 && now - lastBackPressRef.current < 2200) {
        resetExitBackPrompt();
        void CapacitorApp.exitApp();
        return;
      }
      lastBackPressRef.current = now;
      setShowExitPopup(true);
      if (exitPopupTimerRef.current !== null) {
        window.clearTimeout(exitPopupTimerRef.current);
      }
      exitPopupTimerRef.current = window.setTimeout(() => {
        lastBackPressRef.current = 0;
        exitPopupTimerRef.current = null;
        setShowExitPopup(false);
      }, 2200);
    }).then((handle) => {
      if (!active) {
        void handle.remove();
      } else {
        removeListener = () => handle.remove();
      }
    });

    return () => {
      active = false;
      if (removeListener) {
        void removeListener();
      }
    };
  }, [
    showSplashScreen,
    isAppLocked,
    isWelcomeOpen,
    activeTab,
    isUpdateModalOpen,
    deleteConfirm,
    isAddModalOpen,
    isShortcutsModalOpen,
    isPayslipModalOpen,
    isSetupModalOpen,
    isHistoryUnlockPromptOpen,
    isNotifHistoryOpen,
    isMobileMenuOpen,
    isOtherMenuOpen,
    resetExitBackPrompt,
  ]);

  // Cek pembaruan APK otomatis sekali saat aplikasi siap dibuka
  useEffect(() => {
    if (
      hasCheckedStartupUpdateRef.current ||
      !isCapacitorNative() ||
      !GITHUB_REPO_SLUG ||
      appSettings.autoCheckUpdates === false ||
      isAppLocked ||
      isWelcomeOpen ||
      isSetupModalOpen
    ) {
      return;
    }

    hasCheckedStartupUpdateRef.current = true;
    let cancelled = false;

    const timer = window.setTimeout(() => {
      void checkForAppUpdate().then((res) => {
        if (cancelled) return;
        setUpdateCheckResult(res);
        if (
          res.status === 'update_available' &&
          res.release &&
          res.release.releaseKey !== appSettings.skippedUpdateKey
        ) {
          setIsUpdateModalOpen(true);
        }
      });
    }, 1800);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    appSettings.autoCheckUpdates,
    appSettings.skippedUpdateKey,
    isAppLocked,
    isWelcomeOpen,
    isSetupModalOpen,
  ]);

  useEffect(() => {
    if (activeTab !== 'riwayat') {
      if (isHistoryUnlocked) setIsHistoryUnlocked(false);
      if (isHistoryUnlockPromptOpen) setIsHistoryUnlockPromptOpen(false);
      pendingHistoryUnlockRef.current = null;
    }
  }, [activeTab, isHistoryUnlocked, isHistoryUnlockPromptOpen]);

  // Arahkan tab otomatis jika pengguna mengetuk notifikasi pengingat Android & sinkronkan riwayat
  useEffect(() => {
    let active = true;
    void syncNativeNotificationHistory().then((synced) => {
      if (active) setNotificationHistory(synced);
    });
    void consumePendingNotificationTab().then((tab) => {
      if (active && tab) {
        setActiveTab(tab);
      }
    });
    const unsubscribeOpened = subscribeNotificationOpened((tab) => {
      if (active) {
        void syncNativeNotificationHistory().then((synced) => {
          if (active) setNotificationHistory(synced);
        });
        if (tab) {
          setActiveTab(tab);
        }
      }
    });
    const unsubscribeHistory = subscribeNotificationHistoryUpdated(() => {
      if (active) {
        setNotificationHistory(readNotificationHistory());
      }
    });
    return () => {
      active = false;
      unsubscribeOpened();
      unsubscribeHistory();
    };
  }, []);

  // Arahkan halaman/modal otomatis jika pengguna mengetuk widget layar utama Android
  useEffect(() => {
    let active = true;
    const handleWidgetAction = (action: HomeWidgetAction) => {
      if (!active) return;
      if (action === 'open_payslip') {
        setActiveTab('ringkasan');
        setIsPayslipModalOpen(true);
      } else if (action === 'open_overtime') {
        setActiveTab('lembur');
      } else if (action === 'open_calendar') {
        setActiveTab('kalender');
      } else if (action === 'open_summary') {
        setActiveTab('ringkasan');
      }
    };

    void consumePendingWidgetAction().then((action) => {
      if (action) handleWidgetAction(action);
    });
    const unsubscribeWidget = subscribeWidgetActionOpened(handleWidgetAction);
    return () => {
      active = false;
      unsubscribeWidget();
    };
  }, []);

  useEffect(() => {
    const handleFlush = () => {
      persistState(latestPayloadRef.current);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleFlush();
      }
    };
    window.addEventListener('pagehide', handleFlush);
    window.addEventListener('beforeunload', handleFlush);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', handleFlush);
      window.removeEventListener('beforeunload', handleFlush);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const toastTimerRef = useRef<number | null>(null);
  const backupPopupTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (backupPopupTimerRef.current !== null) {
        window.clearTimeout(backupPopupTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setFeedbackMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setFeedbackMessage(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  const showBottomBackupPopup = useCallback(
    (message: string, isError = false) => {
      setBottomBackupPopup({ message, isError });
      if (backupPopupTimerRef.current !== null) {
        window.clearTimeout(backupPopupTimerRef.current);
      }
      backupPopupTimerRef.current = window.setTimeout(() => {
        setBottomBackupPopup(null);
        backupPopupTimerRef.current = null;
      }, 3600);
    },
    []
  );

  // Sinkronkan jadwal notifikasi pengingat & minta izin otomatis saat default aktif
  useEffect(() => {
    if (showSplashScreen || isWelcomeOpen || isSetupModalOpen) {
      return;
    }

    let scheduledTodayTimer: number | null = null;

    const ensureInitialNotificationPermission = async () => {
      if (
        !appSettings.notificationsEnabled ||
        isAppLocked ||
        hasAutoPromptedNotifRef.current
      ) {
        return;
      }
      if (!supportsNativeReminderNotifications()) {
        return;
      }
      hasAutoPromptedNotifRef.current = true;
      try {
        if (localStorage.getItem(NOTIF_STARTUP_PROMPTED_KEY) === '1') {
          return;
        }
        const status = await getNotificationPermissionStatus();
        if (status === 'prompt') {
          localStorage.setItem(NOTIF_STARTUP_PROMPTED_KEY, '1');
          const nextStatus = await requestNotificationPermission();
          if (nextStatus === 'granted') {
            await syncScheduledReminders(appSettings, shiftCalendar);
          }
        } else {
          localStorage.setItem(NOTIF_STARTUP_PROMPTED_KEY, '1');
        }
      } catch {
        // Abaikan jika permission prompt ditolak/tidak tersedia
      }
    };

    const checkWebDueNow = () => {
      if (isAppLocked) return;
      void syncNativeNotificationHistory().then((synced) => {
        setNotificationHistory(synced);
      });
      void runWebReminderCheckIfDue(appSettings, shiftCalendar).then((due) => {
        if (due && due.deliveredVia === 'in_app') {
          showToast(`${due.title} — ${due.body}`);
        }
      });
    };

    const timer = window.setTimeout(() => {
      void ensureInitialNotificationPermission();
      void syncScheduledReminders(appSettings, shiftCalendar);
      checkWebDueNow();

      if (appSettings.notificationsEnabled && !isAppLocked) {
        const now = new Date();
        const todayStr = toDateStr(now.getFullYear(), now.getMonth(), now.getDate());
        const todaySchedule = resolveReminderScheduleForDate(
          now,
          todayStr,
          appSettings,
          shiftCalendar
        );
        const targetTriggerMs = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          todaySchedule.hour,
          0,
          5,
          0
        ).getTime();
        const delayMs = targetTriggerMs - Date.now();
        if (delayMs > 0 && delayMs < 24 * 3_600_000) {
          scheduledTodayTimer = window.setTimeout(() => {
            checkWebDueNow();
          }, delayMs);
        }
      }
    }, 600);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkWebDueNow();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearTimeout(timer);
      if (scheduledTodayTimer !== null) {
        window.clearTimeout(scheduledTodayTimer);
      }
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [
    appSettings,
    shiftCalendar,
    showSplashScreen,
    isWelcomeOpen,
    isSetupModalOpen,
    isAppLocked,
    showToast,
  ]);

  const effectiveUmkYear = useMemo(
    () =>
      getEffectiveUmkYearForPeriod(
        selectedYear,
        selectedMonth,
        appSettings.payrollCutoffDay,
        today
      ),
    [selectedYear, selectedMonth, appSettings.payrollCutoffDay, today]
  );

  const crossYearUmkSplit = useMemo(
    () =>
      selectedWorkUmkId
        ? getCrossYearUmkSplitBreakdown(
            selectedWorkUmkId,
            selectedYear,
            selectedMonth,
            appSettings.payrollCutoffDay
          )
        : null,
    [selectedWorkUmkId, selectedYear, selectedMonth, appSettings.payrollCutoffDay]
  );

  // Sinkronisasi otomatis UMK, Gaji Pokok, BPJS & pajak mengikuti tahun kalender aktual
  // (bukan langsung melompat saat tanggal cut-off menyentuh Januari tahun baru di bulan Desember).
  // Pada periode lintas tahun (mis. 16 Des 2026 – 15 Jan 2027), bagian 16–31 Des tetap UMK 2026
  // dan setelah memasuki 1 Jan 2027 memakai prorata (16–31 Des UMK 2026 + 1–15 Jan UMK 2027).
  useEffect(() => {
    if (editingSnapshotSession) return;

    const isCrossYear = Boolean(crossYearUmkSplit);
    const prevSync = prevRuleSyncRef.current;

    // Koreksi atau sinkronisasi awal jika Gaji Pokok berstatus otomatis UMK
    // (termasuk koreksi jika sempat terlanjur UMK 2027 di Desember 2026, atau saat buka ulang aplikasi tepat 1 Jan / 16 Jan)
    if (selectedWorkUmkId) {
      const autoBaseUmk = getUmkDatasetForYear(effectiveUmkYear).find(
        (u) => u.id === selectedWorkUmkId
      );
      if (autoBaseUmk) {
        const shouldUseSplitOnLoad =
          Boolean(crossYearUmkSplit?.umkPrevYear && crossYearUmkSplit?.umkNewYear) &&
          effectiveUmkYear >= (crossYearUmkSplit?.newYear ?? effectiveUmkYear);
        const expectedAmount =
          shouldUseSplitOnLoad && crossYearUmkSplit
            ? crossYearUmkSplit.blendedTotalAmount
            : autoBaseUmk.amount;
        const expectedNotes =
          shouldUseSplitOnLoad && crossYearUmkSplit
            ? `Prorata lintas tahun: ${crossYearUmkSplit.prevYearRangeLabel} (${crossYearUmkSplit.prevYearDays} hr UMK ${crossYearUmkSplit.prevYear}) + ${crossYearUmkSplit.newYearRangeLabel} (${crossYearUmkSplit.newYearDays} hr UMK ${crossYearUmkSplit.newYear})`
            : `Diisi otomatis sesuai UMK ${autoBaseUmk.region} (${effectiveUmkYear})`;

        setItems((prev) => {
          const idx = prev.findIndex(
            (item) => item.id === 'inc-gaji-pokok' || item.category === 'gaji'
          );
          if (idx < 0) return prev;
          const target = prev[idx];
          const isAutoManaged =
            Boolean(target.notes?.startsWith('Diisi otomatis sesuai UMK')) ||
            Boolean(target.notes?.startsWith('Prorata lintas tahun:'));
          if (!isAutoManaged) return prev;
          if (target.amount === expectedAmount && target.notes === expectedNotes) {
            return prev;
          }
          const next = [...prev];
          next[idx] = {
            ...target,
            amount: expectedAmount,
            enabled: true,
            notes: expectedNotes,
          };
          return next;
        });
      }
    }

    if (prevSync.year === effectiveUmkYear && prevSync.isCrossYear === isCrossYear) {
      return;
    }
    const prevYear = prevSync.year;
    prevRuleSyncRef.current = { year: effectiveUmkYear, isCrossYear };

    const nextJpCap = getBpjsJpMaxWageForYear(effectiveUmkYear);

    if (!selectedWorkUmkId) {
      if (effectiveUmkYear !== prevYear) {
        showToast(
          `Aturan BPJS (plafon JP ${formatIDR(nextJpCap)}) & PPh 21 tahun ${effectiveUmkYear} aktif.`
        );
      }
      return;
    }

    const prevUmk = getUmkDatasetForYear(prevYear).find(
      (u) => u.id === selectedWorkUmkId
    );
    const nextUmk = getUmkDatasetForYear(effectiveUmkYear).find(
      (u) => u.id === selectedWorkUmkId
    );
    if (!nextUmk) return;

    const shouldApplyCrossYearSplit =
      Boolean(crossYearUmkSplit?.umkPrevYear && crossYearUmkSplit?.umkNewYear) &&
      effectiveUmkYear >= (crossYearUmkSplit?.newYear ?? effectiveUmkYear);

    const targetAmount =
      shouldApplyCrossYearSplit && crossYearUmkSplit
        ? crossYearUmkSplit.blendedTotalAmount
        : nextUmk.amount;

    const targetNotes =
      shouldApplyCrossYearSplit && crossYearUmkSplit
        ? `Prorata lintas tahun: ${crossYearUmkSplit.prevYearRangeLabel} (${crossYearUmkSplit.prevYearDays} hr UMK ${crossYearUmkSplit.prevYear}) + ${crossYearUmkSplit.newYearRangeLabel} (${crossYearUmkSplit.newYearDays} hr UMK ${crossYearUmkSplit.newYear})`
        : `Diisi otomatis sesuai UMK ${nextUmk.region} (${effectiveUmkYear})`;

    let didAutoUpdateBase = false;
    setItems((prev) => {
      const idx = prev.findIndex(
        (item) => item.id === 'inc-gaji-pokok' || item.category === 'gaji'
      );
      if (idx < 0) return prev;
      const target = prev[idx];
      const knownSplitAmount = crossYearUmkSplit?.blendedTotalAmount;
      const prevYearSplit = getCrossYearUmkSplitBreakdown(
        selectedWorkUmkId,
        effectiveUmkYear,
        0,
        appSettings.payrollCutoffDay
      )?.blendedTotalAmount;

      const matchesPrevOrKnownUmk =
        target.amount === 0 ||
        (prevUmk && target.amount === prevUmk.amount) ||
        (knownSplitAmount && target.amount === knownSplitAmount) ||
        (prevYearSplit && target.amount === prevYearSplit) ||
        Boolean(target.notes?.startsWith('Diisi otomatis sesuai UMK')) ||
        Boolean(target.notes?.startsWith('Prorata lintas tahun:')) ||
        [2026, 2027, 2028, 2029, 2030].some(
          (yr) =>
            getUmkDatasetForYear(yr).find((u) => u.id === selectedWorkUmkId)
              ?.amount === target.amount
        );

      if (!matchesPrevOrKnownUmk) return prev;
      didAutoUpdateBase = target.amount !== targetAmount;
      const next = [...prev];
      next[idx] = {
        ...target,
        amount: targetAmount,
        enabled: true,
        notes: targetNotes,
      };
      return next;
    });

    if (didAutoUpdateBase) {
      if (shouldApplyCrossYearSplit && crossYearUmkSplit) {
        showToast(
          `Periode lintas tahun: ${crossYearUmkSplit.prevYearRangeLabel} (UMK ${crossYearUmkSplit.prevYear}) + ${crossYearUmkSplit.newYearRangeLabel} (UMK ${crossYearUmkSplit.newYear}) → ${formatIDR(targetAmount)}.`
        );
      } else {
        showToast(
          `Aturan tahun ${effectiveUmkYear}: UMK ${nextUmk.region} (${formatIDR(targetAmount)}), tunjangan BPJS, potongan BPJS & pajak diperbarui otomatis.`
        );
      }
    } else if (effectiveUmkYear !== prevYear) {
      showToast(
        `Aturan BPJS (plafon JP ${formatIDR(nextJpCap)}) & pajak tahun ${effectiveUmkYear} aktif.`
      );
    }
  }, [
    effectiveUmkYear,
    crossYearUmkSplit,
    selectedWorkUmkId,
    appSettings.payrollCutoffDay,
    editingSnapshotSession,
    showToast,
  ]);

  const handleNavigateTab = (tab: AppTab, targetElementId?: string) => {
    const prevIdx = getPrimarySlideIndex(activeTab);
    const nextIdx = getPrimarySlideIndex(tab);
    if (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx) {
      setTabMotionDir(nextIdx > prevIdx ? 'next' : 'prev');
    } else if (activeTab !== tab) {
      setTabMotionDir('fade');
    }

    setActiveTab(tab);
    setIsMobileMenuOpen(false);
    setIsOtherMenuOpen(false);
    if (tab === 'app_settings') {
      if (targetElementId?.startsWith('settings-group-btn-')) {
        const groupId = targetElementId.replace(
          'settings-group-btn-',
          ''
        ) as SettingsGroupId;
        setSettingsGroupRequest({ groupId, nonce: Date.now() });
      } else {
        setSettingsGroupRequest(null);
      }
    }
    if (targetElementId === 'kelola-sec-thp') {
      setActiveKelolaSection('thp');
    } else if (tab === 'potongan' || targetElementId === 'kelola-sec-potongan') {
      setActiveKelolaSection('potongan');
    } else if (
      tab === 'pemasukan' ||
      tab === 'pengaturan' ||
      targetElementId === 'kelola-sec-pemasukan'
    ) {
      setActiveKelolaSection('pemasukan');
    }
    if (targetElementId) {
      window.setTimeout(() => {
        const el = document.getElementById(targetElementId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 80);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleDockTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    if (event.touches.length !== 1) return;
    const touch = event.touches[0];
    dockTouchRef.current = { x: touch.clientX, y: touch.clientY, swiped: false };
  };

  const handleDockTouchMove = (event: React.TouchEvent<HTMLDivElement>) => {
    const state = dockTouchRef.current;
    if (!state || event.touches.length !== 1) return;
    const touch = event.touches[0];
    const deltaX = touch.clientX - state.x;
    const deltaY = touch.clientY - state.y;
    if (Math.abs(deltaX) < 10 || Math.abs(deltaX) <= Math.abs(deltaY)) return;

    const hitEl = document.elementFromPoint(touch.clientX, touch.clientY);
    const tabBtn = hitEl?.closest<HTMLElement>('[data-bottom-tab]');
    const targetTab = tabBtn?.dataset.bottomTab as AppTab | undefined;
    if (targetTab) {
      const currentIdx = getPrimarySlideIndex(activeTab);
      const targetIdx = getPrimarySlideIndex(targetTab);
      if (targetIdx !== -1 && targetIdx !== currentIdx) {
        state.swiped = true;
        handleNavigateTab(targetTab);
      }
    }
  };

  const handleDockTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    const state = dockTouchRef.current;
    dockTouchRef.current = null;
    if (!state || state.swiped || event.changedTouches.length === 0) return;

    const currentIdx = getPrimarySlideIndex(activeTab);
    if (currentIdx === -1) return;

    const touch = event.changedTouches[0];
    const deltaX = touch.clientX - state.x;
    const deltaY = touch.clientY - state.y;
    if (Math.abs(deltaX) < 30 || Math.abs(deltaX) <= Math.abs(deltaY) * 1.2) {
      return;
    }

    const nextIdx = deltaX > 0 ? currentIdx + 1 : currentIdx - 1;
    if (nextIdx >= 0 && nextIdx < BOTTOM_SLIDE_ORDER.length) {
      handleNavigateTab(BOTTOM_SLIDE_ORDER[nextIdx]);
    }
  };

  const handleExecuteShortcut = (shortcut: QuickShortcutItem) => {
    switch (shortcut.actionType) {
      case 'open_payslip':
        setIsPayslipModalOpen(true);
        break;
      case 'save_month':
        requestSaveMonthWithConfirm();
        break;
      case 'toggle_privacy':
        setIsAmountsHidden((prev) => !prev);
        break;
      case 'open_setup':
        setIsSetupModalOpen(true);
        break;
      case 'navigate':
      default:
        if (shortcut.tab) {
          handleNavigateTab(shortcut.tab, shortcut.targetId);
        }
        break;
    }
  };

  const handleQuickLock = () => {
    setIsHistoryUnlocked(false);
    setIsHistoryUnlockPromptOpen(false);
    pendingHistoryUnlockRef.current = null;
    if (appSettings.pinLockEnabled && appSettings.pinCode.length === 6) {
      setIsAppLocked(true);
    } else if (appSettings.pinLockHistory && appSettings.pinCode.length === 6) {
      setActiveTab('riwayat');
      showToast('Detail riwayat gaji bulanan dikunci dengan PIN');
    } else {
      setActiveTab('app_settings');
      showToast('Aktifkan Kunci Pembukaan Aplikasi di menu Keamanan PIN');
    }
  };

  const cutoffPeriodInfo = useMemo(
    () =>
      getPayrollCutoffPeriodInfo(
        selectedYear,
        selectedMonth,
        appSettings.payrollCutoffDay,
        appSettings.workDaysPerWeek,
        {
          overtimeConfig,
          holidayDates: holidayDateSet,
          shiftByDate: shiftCalendar.shiftByDate,
        }
      ),
    [
      selectedYear,
      selectedMonth,
      appSettings.payrollCutoffDay,
      appSettings.workDaysPerWeek,
      overtimeConfig,
      holidayDateSet,
      shiftCalendar.shiftByDate,
    ]
  );

  const absenceConfigInfo = useMemo(() => {
    const abs = deductions.find((d) => d.type === 'absence_daily');
    const mode = abs?.absenceDivisorMode ?? 'cutoff_workdays';
    const divisor =
      mode === 'cutoff_workdays'
        ? cutoffPeriodInfo.recommendedWorkDays
        : mode === 'cutoff_calendar'
        ? cutoffPeriodInfo.calendarDays
        : abs?.workDaysPerMonth ?? 21;
    const days = Math.max(0, abs?.absenceDays ?? 0);
    const paidLeaveDays = Math.max(0, abs?.paidLeaveDays ?? 0);
    return {
      divisor: Math.max(1, divisor),
      days,
      paidLeaveDays,
      transportCutDays: days + paidLeaveDays,
    };
  }, [deductions, cutoffPeriodInfo]);

  const {
    baseSalary,
    fixedAllowances,
    fullTransportAllowances,
    proratedItemsMap,
  } = useMemo(() => {
    let gaji = 0;
    let tunjangan = 0;
    let transportUtuh = 0;
    const amountMap = new Map<string, number>();

    items.forEach((item) => {
      if (item.isAutoOvertime || item.autoRule) return;
      let effectiveAmount = item.amount;
      const fullAmt = item.fullMonthlyAmount ?? item.amount;
      const isTransportByName = /transport/i.test(item.name);
      const isManualProrated = !isTransportByName && Boolean(item.prorateByAttendance);
      const isAutoAbsenceCut =
        item.category === 'tunjangan' &&
        !isManualProrated &&
        (isTransportByName || Boolean(item.autoCutByAbsence));

      if (item.category === 'tunjangan' && isManualProrated) {
        const divisorDays = Math.max(
          1,
          item.prorateDivisorDays ?? absenceConfigInfo.divisor
        );
        const attendedDays = item.attendedDays ?? divisorDays;
        effectiveAmount = calculateProratedAllowance(
          fullAmt,
          attendedDays,
          divisorDays
        );
      } else if (isAutoAbsenceCut) {
        // Selalu ikuti pembagi hari cut-off & total hari absen (Unpaid + Annual Leave)
        const divisorDays = Math.max(1, absenceConfigInfo.divisor);
        const totalMissed = absenceConfigInfo.transportCutDays;
        effectiveAmount =
          totalMissed > 0
            ? calculateProratedAllowance(
                fullAmt,
                Math.max(0, divisorDays - totalMissed),
                divisorDays
              )
            : fullAmt;
      }
      amountMap.set(item.id, effectiveAmount);

      if (!item.enabled) return;
      if (item.category === 'gaji') gaji += effectiveAmount;
      if (item.category === 'tunjangan') {
        tunjangan += effectiveAmount;
        if (isTransportByName || isAutoAbsenceCut) {
          transportUtuh += fullAmt;
        }
      }
    });

    return {
      baseSalary: gaji,
      fixedAllowances: tunjangan,
      fullTransportAllowances: transportUtuh,
      proratedItemsMap: amountMap,
    };
  }, [items, absenceConfigInfo]);

  const crossYearOvertimeBaseByYear = useMemo(() => {
    if (
      !crossYearUmkSplit?.umkPrevYear ||
      !crossYearUmkSplit?.umkNewYear
    ) {
      return undefined;
    }
    const { umkPrevYear, umkNewYear, blendedTotalAmount, prevYear, newYear } =
      crossYearUmkSplit;
    const isUmkSynced =
      baseSalary === umkPrevYear.amount ||
      baseSalary === umkNewYear.amount ||
      baseSalary === blendedTotalAmount;
    if (!isUmkSynced) return undefined;
    return {
      [prevYear]: umkPrevYear.amount,
      [newYear]: umkNewYear.amount,
    };
  }, [crossYearUmkSplit, baseSalary]);

  const overtimeResult = useMemo(() => {
    return calculateOvertimeBreakdown(
      baseSalary,
      fixedAllowances,
      overtimeConfig,
      holidayDateSet,
      appSettings.overtimeDivisor,
      crossYearOvertimeBaseByYear
    );
  }, [
    baseSalary,
    fixedAllowances,
    overtimeConfig,
    holidayDateSet,
    appSettings.overtimeDivisor,
    crossYearOvertimeBaseByYear,
  ]);

  const resolvedItems = useMemo(() => {
    const hasAutoRow = items.some((item) => item.isAutoOvertime);
    const mapped = items.map((item) => {
      if (item.isAutoOvertime) {
        return {
          ...item,
          amount: overtimeResult.totalPay,
          enabled: overtimeConfig.enabled,
          notes: `Dihitung otomatis dari tarif 1/${appSettings.overtimeDivisor} × Gaji Pokok`,
        };
      }
      if (item.autoRule) {
        return {
          ...item,
          amount: calculateCompanyBenefitAmount(
            item.autoRule,
            baseSalary,
            effectiveUmkYear
          ),
        };
      }
      if (item.category === 'tunjangan') {
        return {
          ...item,
          enabled: true,
          amount: proratedItemsMap.get(item.id) ?? item.amount,
        };
      }
      if (item.category !== 'lembur') {
        return {
          ...item,
          enabled: true,
        };
      }
      return item;
    });

    if (!hasAutoRow && overtimeResult.totalPay > 0) {
      mapped.push({
        id: 'inc-lembur-auto',
        name: 'Upah Lembur Terhitung Otomatis',
        category: 'lembur',
        amount: overtimeResult.totalPay,
        enabled: overtimeConfig.enabled,
        isAutoOvertime: true,
        notes: `Dihitung otomatis dari tarif 1/${appSettings.overtimeDivisor} × Gaji Pokok`,
      });
    }

    COMPANY_BPJS_INCOME_SPECS.forEach((spec) => {
      if (!mapped.some((m) => m.autoRule === spec.autoRule)) {
        mapped.push({
          id: spec.id,
          name: spec.name,
          category: 'tunjangan_perusahaan',
          amount: calculateCompanyBenefitAmount(
            spec.autoRule,
            baseSalary,
            effectiveUmkYear
          ),
          enabled: Boolean(appSettings.includeCompanyBpjsInOut),
          autoRule: spec.autoRule,
          notes: spec.notes,
        });
      }
    });

    return mapped;
  }, [
    items,
    overtimeResult.totalPay,
    overtimeConfig.enabled,
    baseSalary,
    effectiveUmkYear,
    proratedItemsMap,
    appSettings.overtimeDivisor,
    appSettings.includeCompanyBpjsInOut,
  ]);

  const nonOvertimeItems = useMemo(
    () =>
      resolvedItems.filter(
        (item) => !item.isAutoOvertime && item.category !== 'lembur'
      ),
    [resolvedItems]
  );

  const manualOvertimeItems = useMemo(
    () =>
      resolvedItems.filter(
        (item) => item.category === 'lembur' && !item.isAutoOvertime
      ),
    [resolvedItems]
  );

  const resolvedDeductions = useMemo(() => {
    const jpMaxForYear = getBpjsJpMaxWageForYear(effectiveUmkYear);
    const kesMaxForYear = getBpjsKesMaxWageForYear(effectiveUmkYear);

    const mapped = deductions.map((ded) => {
      if (ded.id === 'ded-bpjs-jp' || ded.id === 'ded-co-bpjs-jp') {
        return {
          ...ded,
          maxWageCap: jpMaxForYear,
          notes:
            ded.id === 'ded-bpjs-jp'
              ? `Iuran Jaminan Pensiun 1% (plafon upah maks. ${formatIDR(jpMaxForYear)} · aturan ${effectiveUmkYear})`
              : `Penyeimbang Jaminan Pensiun porsi perusahaan 2% (plafon maks. ${formatIDR(jpMaxForYear)} · aturan ${effectiveUmkYear})`,
        };
      }
      if (ded.id === 'ded-bpjs-kes' || ded.id === 'ded-co-bpjs-kes') {
        return {
          ...ded,
          maxWageCap: kesMaxForYear,
        };
      }
      if (ded.type !== 'absence_daily') return ded;
      const mode = ded.absenceDivisorMode ?? 'cutoff_workdays';
      const workDaysPerMonth =
        mode === 'cutoff_workdays'
          ? cutoffPeriodInfo.recommendedWorkDays
          : mode === 'cutoff_calendar'
          ? cutoffPeriodInfo.calendarDays
          : ded.workDaysPerMonth ?? 21;
      const absenceBasisAmount = baseSalary + fullTransportAllowances;

      return {
        ...ded,
        enabled: true,
        basis: 'gaji_dan_transport' as const,
        absenceDivisorMode: mode,
        workDaysPerMonth,
        absenceBasisAmount,
      };
    });

    COMPANY_BPJS_DEDUCTION_SPECS.forEach((spec) => {
      const alreadyExists = mapped.some(
        (d) =>
          d.id === spec.id ||
          (d.roleGroup === 'perusahaan' && d.value === spec.value)
      );
      if (!alreadyExists) {
        const dynamicCap =
          spec.id === 'ded-co-bpjs-jp'
            ? jpMaxForYear
            : spec.id === 'ded-co-bpjs-kes'
            ? kesMaxForYear
            : spec.maxWageCap;
        mapped.push({
          ...spec,
          maxWageCap: dynamicCap,
          enabled: Boolean(appSettings.includeCompanyBpjsInOut),
        });
      }
    });

    return mapped;
  }, [
    deductions,
    effectiveUmkYear,
    cutoffPeriodInfo,
    baseSalary,
    fullTransportAllowances,
    appSettings.includeCompanyBpjsInOut,
  ]);

  const activeAbsenceDivisor = absenceConfigInfo.divisor;

  const financials = useMemo(() => {
    const byCategory: Record<IncomeCategory, number> = {
      gaji: 0,
      tunjangan: 0,
      tunjangan_perusahaan: 0,
      lembur: 0,
      bonus: 0,
      lainnya: 0,
    };

    let totalBruto = 0;
    let nonTaxableEmployerBenefits = 0;
    let activeCount = 0;

    resolvedItems.forEach((item) => {
      if (!item.enabled) return;
      activeCount += 1;
      byCategory[item.category] += item.amount;
      totalBruto += item.amount;

      // Sesuai PP 58/2023 & PMK 168/2023, JHT & JP Perusahaan tidak menambah Bruto Pajak TER
      if (
        item.autoRule === 'bpjs_jht_company' ||
        item.autoRule === 'bpjs_jp_company'
      ) {
        nonTaxableEmployerBenefits += item.amount;
      }
    });

    const fixedBase = byCategory.gaji + byCategory.tunjangan;
    const absenceDeductionTotal = resolvedDeductions
      .filter((d) => d.type === 'absence_daily')
      .reduce(
        (sum, ded) =>
          sum +
          calculateDeductionAmount(ded, baseSalary, fixedBase, 0, effectiveUmkYear),
        0
      );

    const taxableBruto = Math.max(
      0,
      totalBruto - nonTaxableEmployerBenefits - absenceDeductionTotal
    );
    const totalDeductions = resolvedDeductions.reduce(
      (sum, ded) =>
        sum +
        calculateDeductionAmount(
          ded,
          baseSalary,
          fixedBase,
          taxableBruto,
          effectiveUmkYear
        ),
      0
    );

    const totalNetto = Math.max(0, totalBruto - totalDeductions);
    const overtimePay = byCategory.lembur;
    const overtimeSharePct =
      totalBruto > 0 ? (overtimePay / totalBruto) * 100 : 0;

    return {
      byCategory,
      fixedBase,
      totalBruto,
      taxableBruto,
      totalDeductions,
      totalNetto,
      overtimePay,
      overtimeSharePct,
      activeCount,
    };
  }, [resolvedItems, resolvedDeductions, baseSalary, effectiveUmkYear]);

  // Sinkronkan ringkasan gaji, lembur, cut-off & jadwal shift ke widget Android
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const payload = buildHomeWidgetPayload({
        now: today,
        selectedYear,
        selectedMonth,
        periodLabel,
        paydayDay: appSettings.paydayDay,
        payrollCutoffDay: appSettings.payrollCutoffDay,
        workDaysPerWeek: appSettings.workDaysPerWeek,
        totalNetto: financials.totalNetto,
        totalBruto: financials.totalBruto,
        totalDeductions: financials.totalDeductions,
        overtimePay: financials.overtimePay,
        overtimeDurationHours: overtimeResult.totalDurationHours,
        overtimeConversionHours: overtimeResult.totalConversionHours,
        baseSalary,
        overtimeConfig,
        shiftCalendar,
        privacyMasked: isAmountsHidden,
      });
      void syncHomeWidgetData(payload);
    }, 350);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    today,
    selectedYear,
    selectedMonth,
    periodLabel,
    appSettings.paydayDay,
    appSettings.payrollCutoffDay,
    appSettings.workDaysPerWeek,
    financials.totalNetto,
    financials.totalBruto,
    financials.totalDeductions,
    financials.overtimePay,
    overtimeResult.totalDurationHours,
    overtimeResult.totalConversionHours,
    baseSalary,
    overtimeConfig,
    shiftCalendar,
    isAmountsHidden,
  ]);

  const activeAppSource: NormalizedAppSource = useMemo(
    () => ({
      monthKey,
      sourceLabel: periodLabel,
      items: resolvedItems,
      deductions: resolvedDeductions,
      baseSalary,
      fixedBase: financials.fixedBase,
      totalBruto: financials.totalBruto,
      taxableBruto: financials.taxableBruto,
      totalDeductions: financials.totalDeductions,
      totalNetto: financials.totalNetto,
      overtimeHours: overtimeResult.totalDurationHours,
      overtimeConversionHours: overtimeResult.totalConversionHours,
      overtimeHourlyRate: overtimeResult.hourlyRate,
      overtimeDivisor: appSettings.overtimeDivisor,
      overtimePayAuto: overtimeResult.totalPay,
      overtimePayManual: manualOvertimeItems
        .filter((i) => i.enabled)
        .reduce((s, i) => s + i.amount, 0),
      overtimePayTotal: financials.overtimePay,
      overtimeRows: overtimeResult.rows.map(
        ({ row, dayName, duration, conversion, rowHourlyRate, rowPay }, idx): AppOvertimeLineDetail => {
          const preset = row.type ? OVERTIME_SHIFT_PRESETS[row.type] : null;
          return {
            id: row.id,
            date: row.date || '',
            formattedDate: row.date
              ? `${dayName ? `${dayName}, ` : ''}${formatShortExcelDate(row.date)}`
              : `Catatan #${idx + 1}`,
            shiftLabel: preset ? `${preset.shortCode} · ${preset.label}` : 'Lembur',
            workHours:
              row.startTime && row.endTime ? `${row.startTime} – ${row.endTime}` : '-',
            durationHours: duration,
            conversionHours: conversion,
            amount:
              typeof rowPay === 'number'
                ? rowPay
                : overtimeConfig.enabled
                ? Math.round(conversion * (rowHourlyRate ?? overtimeResult.hourlyRate))
                : 0,
          };
        }
      ),
    }),
    [
      monthKey,
      periodLabel,
      resolvedItems,
      resolvedDeductions,
      baseSalary,
      financials,
      overtimeResult,
      appSettings.overtimeDivisor,
      manualOvertimeItems,
      overtimeConfig.enabled,
    ]
  );

  const workflowCompletion = useMemo(
    () => ({
      hasBaseSalary: baseSalary > 0,
      hasOvertime:
        overtimeResult.rows.length > 0 ||
        snapshots.some((s) => (s.overtimeConfig?.rows.length ?? 0) > 0),
      hasHrComparison:
        Object.keys(hrComparisonsByMonth).length > 0 || Boolean(hrPayslipData),
      hasHistorySnapshots: snapshots.length > 0,
    }),
    [baseSalary, overtimeResult.rows.length, snapshots, hrComparisonsByMonth, hrPayslipData]
  );

  const isEditorView =
    activeTab === 'pemasukan' ||
    activeTab === 'potongan' ||
    activeTab === 'pengaturan';

  const [activeKelolaSection, setActiveKelolaSection] = useState<
    'pemasukan' | 'potongan' | 'thp'
  >('pemasukan');

  useEffect(() => {
    if (!isEditorView) return;
    const handleScroll = () => {
      const thpEl = document.getElementById('kelola-sec-thp');
      const potonganEl = document.getElementById('kelola-sec-potongan');
      if (thpEl && thpEl.getBoundingClientRect().top <= 240) {
        setActiveKelolaSection('thp');
      } else if (potonganEl && potonganEl.getBoundingClientRect().top <= 240) {
        setActiveKelolaSection('potongan');
      } else {
        setActiveKelolaSection('pemasukan');
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isEditorView]);

  const jumpToKelolaSection = (section: 'pemasukan' | 'potongan' | 'thp') => {
    setActiveKelolaSection(section);
    const targetId =
      section === 'thp'
        ? 'kelola-sec-thp'
        : section === 'potongan'
        ? 'kelola-sec-potongan'
        : 'kelola-sec-pemasukan';
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectWorkLocation = (umkId: string) => {
    setSelectedWorkUmkId(umkId);
    if (!umkId) return;
    const dataset = getUmkDatasetForYear(effectiveUmkYear);
    const matched = dataset.find((entry) => entry.id === umkId);
    if (matched) {
      const splitInfo = getCrossYearUmkSplitBreakdown(
        umkId,
        selectedYear,
        selectedMonth,
        appSettings.payrollCutoffDay
      );
      const useSplit =
        Boolean(splitInfo?.umkPrevYear && splitInfo?.umkNewYear) &&
        effectiveUmkYear >= (splitInfo?.newYear ?? effectiveUmkYear);
      const nextAmount =
        useSplit && splitInfo ? splitInfo.blendedTotalAmount : matched.amount;
      const nextNotes =
        useSplit && splitInfo
          ? `Prorata lintas tahun: ${splitInfo.prevYearRangeLabel} (${splitInfo.prevYearDays} hr UMK ${splitInfo.prevYear}) + ${splitInfo.newYearRangeLabel} (${splitInfo.newYearDays} hr UMK ${splitInfo.newYear})`
          : `Diisi otomatis sesuai UMK ${matched.region} (${effectiveUmkYear})`;

      setItems((prev) => {
        const hasBase = prev.some(
          (item) => item.id === 'inc-gaji-pokok' || item.category === 'gaji'
        );
        if (hasBase) {
          let updated = false;
          return prev.map((item) => {
            if (
              !updated &&
              (item.id === 'inc-gaji-pokok' || item.category === 'gaji')
            ) {
              updated = true;
              return { ...item, amount: nextAmount, enabled: true, notes: nextNotes };
            }
            return item;
          });
        }
        return [
          {
            id: 'inc-gaji-pokok',
            name: 'Gaji Pokok',
            category: 'gaji',
            amount: nextAmount,
            enabled: true,
            notes: nextNotes,
          },
          ...prev,
        ];
      });
      showToast(
        useSplit && splitInfo
          ? `Lokasi kerja ${matched.region} · Prorata ${splitInfo.prevYear}/${splitInfo.newYear} otomatis ${formatIDR(nextAmount)}`
          : `Lokasi kerja ${matched.region} · Gaji Pokok otomatis UMK ${effectiveUmkYear} (${formatIDR(nextAmount)})`
      );
    }
  };

  const handleCompleteInitialSetup = (result: InitialSetupResult) => {
    setPayslipProfile(result.profile);
    setSelectedWorkUmkId(result.selectedWorkUmkId);

    // Update Gaji Pokok & Tunjangan Rutin secara otomatis
    setItems((prev) => {
      const next = [...prev];
      const baseIdx = next.findIndex(
        (item) => item.id === 'inc-gaji-pokok' || item.category === 'gaji'
      );
      if (baseIdx >= 0) {
        next[baseIdx] = {
          ...next[baseIdx],
          amount: result.baseSalary,
          enabled: true,
        };
      } else {
        next.unshift({
          id: 'inc-gaji-pokok',
          name: 'Gaji Pokok',
          category: 'gaji',
          amount: result.baseSalary,
          enabled: true,
          notes: 'Gaji pokok bulanan tetap',
        });
      }

      const upsertAllowance = (
        keyword: string,
        defaultName: string,
        amount: number,
        notes: string
      ) => {
        const existingIdx = next.findIndex(
          (item) =>
            item.category === 'tunjangan' &&
            item.name.toLowerCase().includes(keyword)
        );
        if (existingIdx >= 0) {
          next[existingIdx] = {
            ...next[existingIdx],
            amount,
            fullMonthlyAmount: amount,
            enabled: amount > 0,
            ...(keyword === 'transport' ? { autoCutByAbsence: true } : {}),
          };
        } else if (amount > 0) {
          next.push({
            id: `inc-setup-${keyword}-${Date.now()}`,
            name: defaultName,
            category: 'tunjangan',
            amount,
            fullMonthlyAmount: amount,
            ...(keyword === 'transport' ? { autoCutByAbsence: true } : {}),
            enabled: true,
            notes,
          });
        }
      };

      upsertAllowance(
        'makan',
        'Tunjangan Makan',
        result.mealAllowance,
        'Tunjangan makan bulanan'
      );
      upsertAllowance(
        'transport',
        'Tunjangan Transportasi',
        result.transportAllowance,
        'Tunjangan transportasi kerja'
      );
      upsertAllowance(
        'shift',
        'Tunjangan Shift',
        result.shiftAllowance,
        'Tunjangan pergantian shift kerja'
      );
      upsertAllowance(
        'jabatan',
        'Tunjangan Jabatan',
        result.positionAllowance,
        'Tunjangan jabatan bulanan'
      );

      return next;
    });

    // Terapkan pilihan shift saat ini & rotasi mingguan (atau non-shift reguler)
    const currentMondayStr = getMondayStr(new Date());
    setShiftCalendar((prev) => {
      if (result.currentShift === 'reguler') {
        return {
          ...prev,
          isShiftLocked: false,
          rotation: {
            enabled: false,
            anchorMonday: currentMondayStr,
            anchorShift: 'shift_1',
          },
        };
      }
      return {
        ...prev,
        isShiftLocked: result.autoRotateShift,
        rotation: {
          enabled: result.autoRotateShift,
          anchorMonday: currentMondayStr,
          anchorShift: result.currentShift,
        },
      };
    });

    const livePeriod = !editingSnapshotSession
      ? getActiveCutoffPeriodForDate(new Date(), result.payrollCutoffDay)
      : { month: selectedMonth, year: selectedYear };

    // Terapkan PTKP & pola hari kerja untuk absensi tanpa mengubah status aktif potongan
    setDeductions((prev) =>
      prev.map((d) => {
        if (d.type === 'pph21_ptkp') {
          return {
            ...d,
            ptkpStatus: result.ptkpStatus,
          };
        }
        if (d.type === 'absence_daily') {
          const liveMonthKey = `${livePeriod.year}-${String(livePeriod.month + 1).padStart(2, '0')}`;
          const setupCutoffInfo = getPayrollCutoffPeriodInfo(
            livePeriod.year,
            livePeriod.month,
            result.payrollCutoffDay,
            result.workDaysPerWeek,
            {
              overtimeConfig: overtimeByMonth[liveMonthKey],
              holidayDates: holidayDateSet,
              shiftByDate: shiftCalendar.shiftByDate,
            }
          );
          return {
            ...d,
            workDaysPerMonth:
              d.absenceDivisorMode === 'manual'
                ? d.workDaysPerMonth
                : setupCutoffInfo.recommendedWorkDays,
          };
        }
        return d;
      })
    );

    // Reconcile lembur yang belum diarsipkan sesuai tanggal cut-off baru
    const lockedKeys = new Set([
      ...snapshots.map((s) => s.monthKey),
      ...autoClosedMonthKeys,
    ]);
    setOvertimeByMonth((prev) => {
      const { next, changed } = reconcileOvertimeByMonthForCutoff(
        prev,
        result.payrollCutoffDay,
        lockedKeys
      );
      return changed ? next : prev;
    });

    // Terapkan pengaturan kerja & rekomendasi tambahan tanpa mengubah privasi/PIN
    setAppSettings((prev) => ({
      ...prev,
      workDaysPerWeek: result.workDaysPerWeek,
      paydayDay: result.paydayDay,
      payrollCutoffDay: result.payrollCutoffDay,
      overtimeDivisor: result.overtimeDivisor,
      showTodayShiftBanner: result.showTodayShiftBanner,
      compactHistoryNumbers: result.compactHistoryNumbers,
      hasCompletedSetup: true,
    }));
    if (!editingSnapshotSession) {
      manualPastBrowseRef.current = false;
      setSelectedMonth(livePeriod.month);
      setSelectedYear(livePeriod.year);
    }
    setIsSetupModalOpen(false);
    if (appSettings.notificationsEnabled) {
      void getNotificationPermissionStatus().then((status) => {
        if (status === 'prompt') {
          void requestNotificationPermission().then((nextStatus) => {
            if (nextStatus === 'granted') {
              void syncScheduledReminders(appSettings, shiftCalendar);
            }
          });
        }
      });
    }
    showToast('Setup awal berhasil disimpan ke seluruh data gaji & jadwal kerja');
  };

  // Handlers
  const handleToggleIncome = (id: string) => {
    if (id.startsWith('inc-co-bpjs-')) {
      setItems((prev) => {
        const next = [...prev];
        COMPANY_BPJS_INCOME_SPECS.forEach((spec) => {
          if (!next.some((m) => m.id === spec.id || m.autoRule === spec.autoRule)) {
            next.push({
              id: spec.id,
              name: spec.name,
              category: 'tunjangan_perusahaan',
              amount: calculateCompanyBenefitAmount(
                spec.autoRule,
                baseSalary,
                effectiveUmkYear
              ),
              enabled: Boolean(appSettings.includeCompanyBpjsInOut),
              autoRule: spec.autoRule,
              notes: spec.notes,
            });
          }
        });
        return next.map((item) =>
          item.id === id ? { ...item, enabled: !item.enabled } : item
        );
      });
      return;
    }
    const targetItem = items.find((item) => item.id === id);
    if (!targetItem) return;
    if (targetItem.isAutoOvertime) {
      const nextEnabled = !overtimeConfig.enabled;
      handleUpdateOvertimeConfig({ ...overtimeConfig, enabled: nextEnabled });
      setItems((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, enabled: nextEnabled } : item
        )
      );
      return;
    }
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, enabled: !item.enabled } : item
      )
    );
  };

  const handleToggleIncomeGroup = (ids: string[], enabled: boolean) => {
    const idSet = new Set(ids);
    const includesCompanyBpjs = ids.some((id) => id.startsWith('inc-co-bpjs-'));
    if (includesCompanyBpjs) {
      setAppSettings((prev) => ({
        ...prev,
        includeCompanyBpjsInOut: enabled,
        companyBpjsDefaultMigrated: true,
      }));
      setItems((prev) => prev.filter((item) => !item.id.startsWith('inc-co-bpjs-')));
      setDeductions((prev) => prev.filter((d) => !d.id.startsWith('ded-co-bpjs-')));
      showToast(
        enabled
          ? 'Tunjangan & Potongan BPJS Perusahaan diaktifkan'
          : 'Tunjangan & Potongan BPJS Perusahaan dinonaktifkan'
      );
      return;
    }
    setItems((prev) =>
      prev.map((item) => (idSet.has(item.id) ? { ...item, enabled } : item))
    );
  };

  const handleUpdateIncomeAmount = (id: string, amount: number) => {
    const matchedUmk = selectedWorkUmkId
      ? getUmkDatasetForYear(effectiveUmkYear).find(
          (u) => u.id === selectedWorkUmkId
        ) ?? null
      : null;

    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        let nextNotes = item.notes;
        if (item.category === 'gaji') {
          if (matchedUmk && amount === matchedUmk.amount) {
            nextNotes = `Diisi otomatis sesuai UMK ${matchedUmk.region} (${effectiveUmkYear})`;
          } else if (
            crossYearUmkSplit?.umkPrevYear &&
            crossYearUmkSplit?.umkNewYear &&
            amount === crossYearUmkSplit.blendedTotalAmount
          ) {
            nextNotes = `Prorata lintas tahun: ${crossYearUmkSplit.prevYearRangeLabel} (${crossYearUmkSplit.prevYearDays} hr UMK ${crossYearUmkSplit.prevYear}) + ${crossYearUmkSplit.newYearRangeLabel} (${crossYearUmkSplit.newYearDays} hr UMK ${crossYearUmkSplit.newYear})`;
          } else if (
            item.notes?.startsWith('Diisi otomatis sesuai UMK') ||
            item.notes?.startsWith('Prorata lintas tahun:')
          ) {
            nextNotes = 'Penyesuaian manual gaji pokok';
          }
        }
        return {
          ...item,
          amount,
          fullMonthlyAmount: amount,
          notes: nextNotes,
          ...(item.prorateByAttendance ? { prorateByAttendance: false } : {}),
        };
      })
    );
  };

  const handleUpdateIncomeName = (id: string, name: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, name } : item))
    );
  };

  const handleUpdateIncomeProrate = (
    id: string,
    patch: Partial<
      Pick<
        IncomeItem,
        | 'prorateByAttendance'
        | 'autoCutByAbsence'
        | 'extraUnattendedDays'
        | 'fullMonthlyAmount'
        | 'attendedDays'
        | 'prorateDivisorDays'
      >
    >
  ) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextItem = { ...item, ...patch };
        if (nextItem.prorateByAttendance) {
          const fullAmt = nextItem.fullMonthlyAmount ?? item.amount;
          const divDays = nextItem.prorateDivisorDays ?? absenceConfigInfo.divisor;
          const attDays = nextItem.attendedDays ?? divDays;
          return {
            ...nextItem,
            fullMonthlyAmount: fullAmt,
            prorateDivisorDays: divDays,
            attendedDays: attDays,
            amount: calculateProratedAllowance(fullAmt, attDays, divDays),
          };
        }
        if (
          patch.fullMonthlyAmount !== undefined ||
          patch.autoCutByAbsence !== undefined ||
          patch.extraUnattendedDays !== undefined
        ) {
          const fullAmt = nextItem.fullMonthlyAmount ?? item.amount;
          return {
            ...nextItem,
            fullMonthlyAmount: fullAmt,
            amount: fullAmt,
          };
        }
        if (patch.prorateByAttendance === false && item.fullMonthlyAmount !== undefined) {
          return {
            ...nextItem,
            amount: item.fullMonthlyAmount,
          };
        }
        return nextItem;
      })
    );
  };

  const handleDeleteIncome = (id: string) => {
    if (id.startsWith('inc-co-bpjs-')) {
      handleToggleIncomeGroup([id], false);
      return;
    }
    const target = items.find((item) => item.id === id);
    if (!target) return;
    setDeleteConfirm({
      title: 'Hapus Komponen Pendapatan?',
      message:
        'Apakah Anda yakin ingin menghapus komponen pendapatan ini? Perubahan akan langsung memperbarui perhitungan gaji.',
      itemName: target.name,
      onConfirm: () => {
        setItems((prev) => prev.filter((item) => item.id !== id));
        showToast(`"${target.name}" berhasil dihapus`);
      },
    });
  };

  const handleAddIncome = (newItem: Omit<IncomeItem, 'id'>) => {
    const id = `inc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const isTransport =
      newItem.category === 'tunjangan' && /transport/i.test(newItem.name);
    setItems((prev) => [
      ...prev,
      {
        ...newItem,
        id,
        ...(newItem.category !== 'lembur' && newItem.category !== 'tunjangan_perusahaan'
          ? { enabled: true }
          : {}),
        ...(isTransport
          ? {
              autoCutByAbsence: newItem.autoCutByAbsence ?? true,
              fullMonthlyAmount: newItem.fullMonthlyAmount ?? newItem.amount,
            }
          : {}),
      },
    ]);
    showToast(`"${newItem.name}" ditambahkan ke daftar pendapatan`);
  };

  const handleToggleDeduction = (id: string) => {
    if (id.startsWith('ded-co-bpjs-')) {
      setDeductions((prev) => {
        const next = [...prev];
        COMPANY_BPJS_DEDUCTION_SPECS.forEach((spec) => {
          if (!next.some((d) => d.id === spec.id)) {
            next.push({
              ...spec,
              enabled: Boolean(appSettings.includeCompanyBpjsInOut),
            });
          }
        });
        return next.map((d) => (d.id === id ? { ...d, enabled: !d.enabled } : d));
      });
      return;
    }
    setDeductions((prev) =>
      prev.map((d) => (d.id === id ? { ...d, enabled: !d.enabled } : d))
    );
  };

  const handleUpdateDeductionName = (id: string, name: string) => {
    setDeductions((prev) =>
      prev.map((d) => (d.id === id ? { ...d, name } : d))
    );
  };

  const handleUpdateDeductionValue = (id: string, value: number) => {
    setDeductions((prev) =>
      prev.map((d) => (d.id === id ? { ...d, value } : d))
    );
  };

  const handleUpdateDeductionPtkp = (id: string, ptkpStatus: PTKPStatus) => {
    setDeductions((prev) =>
      prev.map((d) => (d.id === id ? { ...d, ptkpStatus } : d))
    );
  };

  const handleUpdateDeductionBasis = (
    id: string,
    basis: DeductionItem['basis']
  ) => {
    setDeductions((prev) =>
      prev.map((d) => (d.id === id ? { ...d, basis } : d))
    );
  };

  const handleSetMandatoryBasisGajiPokok = () => {
    const mandatoryIds = new Set([
      'ded-bpjs-kes',
      'ded-bpjs-jht',
      'ded-bpjs-jp',
    ]);
    setDeductions((prev) =>
      prev.map((d) =>
        mandatoryIds.has(d.id) ? { ...d, basis: 'gaji_pokok' } : d
      )
    );
    showToast('Basis iuran BPJS karyawan disamakan ke Gaji Pokok (standar slip HR)');
  };

  const handleToggleCompanyBpjsGroup = (enabled: boolean) => {
    setAppSettings((prev) => ({
      ...prev,
      includeCompanyBpjsInOut: enabled,
      companyBpjsDefaultMigrated: true,
    }));
    setItems((prev) => prev.filter((item) => !item.id.startsWith('inc-co-bpjs-')));
    setDeductions((prev) => prev.filter((d) => !d.id.startsWith('ded-co-bpjs-')));
    showToast(
      enabled
        ? 'Potongan & Tunjangan BPJS Perusahaan diaktifkan'
        : 'Potongan & Tunjangan BPJS Perusahaan dinonaktifkan'
    );
  };

  const handleUpdateAbsence = (
    id: string,
    patch: Partial<
      Pick<
        DeductionItem,
        | 'absenceDays'
        | 'paidLeaveDays'
        | 'workDaysPerMonth'
        | 'absenceDivisorMode'
        | 'basis'
        | 'enabled'
      >
    >
  ) => {
    setDeductions((prev) =>
      prev.map((d) => (d.id === id ? { ...d, ...patch } : d))
    );
  };

  const handleAddDeduction = (newDed: Omit<DeductionItem, 'id'>) => {
    const id = `ded-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setDeductions((prev) => [...prev, { ...newDed, id }]);
    showToast(`Potongan "${newDed.name}" ditambahkan`);
  };

  const handleDeleteDeduction = (id: string) => {
    const target = deductions.find((d) => d.id === id);
    if (!target) return;
    setDeleteConfirm({
      title: 'Hapus Potongan / Pajak?',
      message:
        'Apakah Anda yakin ingin menghapus komponen potongan ini dari perhitungan?',
      itemName: target.name,
      onConfirm: () => {
        setDeductions((prev) => prev.filter((d) => d.id !== id));
        showToast(`"${target.name}" berhasil dihapus`);
      },
    });
  };

  const handleResetInputData = () => {
    setDeleteConfirm({
      title: 'Reset Semua Data yang Sudah Diinput?',
      message:
        'Apakah Anda yakin ingin menghapus dan mengembalikan seluruh inputan gaji, tunjangan, lembur bulan ini, potongan absensi, dan potongan lainnya ke kondisi awal? Arsip Riwayat Gaji Bulanan & Pengaturan aplikasi tetap aman.',
      confirmLabel: 'Ya, Hapus & Reset',
      tone: 'danger',
      onConfirm: () => {
        setItems(PRESET_EMPLOYEE_ITEMS);
        handleUpdateOvertimeConfig({
          ...DEFAULT_OVERTIME_CONFIG,
          rows: [],
        });
        setDeductions(
          DEFAULT_DEDUCTIONS.map((d) =>
            d.type === 'absence_daily'
              ? {
                  ...d,
                  workDaysPerMonth: appSettings.workDaysPerWeek === 6 ? 25 : 21,
                }
              : d
          )
        );
        showToast('Semua data yang sudah diinput berhasil direset');
      },
    });
  };

  const currentSnapshot: MonthlySnapshot = useMemo(
    () => ({
      id: `snap-${monthKey}`,
      monthKey,
      label: periodLabel,
      bruto: financials.totalBruto,
      taxableBruto: financials.taxableBruto,
      deductions: financials.totalDeductions,
      netto: financials.totalNetto,
      overtimeTotal: financials.byCategory.lembur,
      bonusTotal: financials.byCategory.bonus,
      byCategory: financials.byCategory,
      itemCount: financials.activeCount,
      savedAt: new Date().toISOString(),
      items: resolvedItems,
      deductionItems: resolvedDeductions,
      overtimeConfig,
    }),
    [
      monthKey,
      periodLabel,
      financials,
      resolvedItems,
      resolvedDeductions,
      overtimeConfig,
    ]
  );

  // Beranda-only temporary month preview (not persisted — resets to live month on restart)
  const formatShortMonthKey = useCallback((mk: string): string => {
    const [yStr, mStr] = mk.split('-');
    const y = Number.parseInt(yStr, 10);
    const m = Number.parseInt(mStr, 10) - 1;
    const full = MONTH_NAMES[m] ?? mk;
    return `${full.slice(0, 3)} ${Number.isFinite(y) ? y : ''}`.trim();
  }, []);

  const dashboardMonthsList = useMemo(() => {
    const seen = new Set<string>([monthKey]);
    const archived = [...snapshots]
      .filter((s) => {
        if (!s.monthKey || seen.has(s.monthKey)) return false;
        seen.add(s.monthKey);
        return true;
      })
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
    return [
      {
        monthKey,
        label: periodLabel,
        shortLabel: formatShortMonthKey(monthKey),
        snapshot: null as MonthlySnapshot | null,
      },
      ...archived.map((snap) => ({
        monthKey: snap.monthKey,
        label: snap.label || snap.monthKey,
        shortLabel: formatShortMonthKey(snap.monthKey),
        snapshot: snap,
      })),
    ];
  }, [snapshots, monthKey, periodLabel, formatShortMonthKey]);

  const activeDashboardIndex = useMemo(() => {
    if (!dashboardPreviewMonthKey) return 0;
    const idx = dashboardMonthsList.findIndex(
      (entry) => entry.monthKey === dashboardPreviewMonthKey
    );
    return idx >= 0 ? idx : 0;
  }, [dashboardPreviewMonthKey, dashboardMonthsList]);

  useEffect(() => {
    if (
      dashboardPreviewMonthKey &&
      !snapshots.some((s) => s.monthKey === dashboardPreviewMonthKey)
    ) {
      setDashboardPreviewMonthKey(null);
    }
  }, [dashboardPreviewMonthKey, snapshots]);

  const activeDashboardEntry = dashboardMonthsList[activeDashboardIndex] ?? dashboardMonthsList[0];
  const dashboardPreviewSnapshot = activeDashboardEntry?.snapshot ?? null;
  const isDashboardPreviewMode = Boolean(dashboardPreviewSnapshot);
  const prevDashboardEntry =
    activeDashboardIndex + 1 < dashboardMonthsList.length
      ? dashboardMonthsList[activeDashboardIndex + 1]
      : null;
  const nextDashboardEntry =
    activeDashboardIndex - 1 >= 0
      ? dashboardMonthsList[activeDashboardIndex - 1]
      : null;

  const dashboardViewData = useMemo(() => {
    if (!dashboardPreviewSnapshot) {
      return {
        isPreview: false,
        monthName: MONTH_NAMES[selectedMonth],
        selectedMonth,
        selectedYear,
        periodLabel,
        cutoffRangeLabel:
          appSettings.payrollCutoffDay > 1
            ? cutoffPeriodInfo.rangeLabel
            : undefined,
        snapshot: currentSnapshot,
        byCategory: financials.byCategory,
        items: resolvedItems,
        deductions: resolvedDeductions,
        overtimeConfig,
        baseSalary,
        fixedAllowances,
        totalBruto: financials.totalBruto,
        taxableBruto: financials.taxableBruto,
        overtimePay: financials.overtimePay,
        overtimeHours: overtimeResult.totalDurationHours,
        totalDeductions: financials.totalDeductions,
        totalNetto: financials.totalNetto,
        activeCount: financials.activeCount,
        overtimeSharePct: financials.overtimeSharePct,
        ruleYear: effectiveUmkYear,
        crossYearBaseSalaryByYear: crossYearOvertimeBaseByYear,
      };
    }

    const [yStr, mStr] = dashboardPreviewSnapshot.monthKey.split('-');
    const pYear = Number.parseInt(yStr, 10) || selectedYear;
    const pMonth = Math.max(0, Math.min(11, (Number.parseInt(mStr, 10) || 1) - 1));
    const pItems = dashboardPreviewSnapshot.items ?? [];
    const pDeductions = dashboardPreviewSnapshot.deductionItems ?? [];
    const pOvertimeConfig: OvertimeConfig =
      dashboardPreviewSnapshot.overtimeConfig ??
      overtimeByMonth[dashboardPreviewSnapshot.monthKey] ?? {
        enabled: false,
        useAutoHourlyRate: true,
        includeFixedAllowancesInBase: false,
        customHourlyRate: 0,
        rows: [],
      };
    const pBaseSalary =
      pItems.length > 0
        ? pItems
            .filter((i) => i.enabled && i.category === 'gaji')
            .reduce((s, i) => s + i.amount, 0)
        : dashboardPreviewSnapshot.byCategory?.gaji ?? 0;
    const pFixedAllowances =
      pItems.length > 0
        ? pItems
            .filter((i) => i.enabled && i.category === 'tunjangan')
            .reduce((s, i) => s + i.amount, 0)
        : dashboardPreviewSnapshot.byCategory?.tunjangan ?? 0;
    const pOvertimeCalc = calculateOvertimeBreakdown(
      pBaseSalary,
      pFixedAllowances,
      pOvertimeConfig,
      holidayDateSet,
      appSettings.overtimeDivisor
    );
    const pCutoffInfo = getPayrollCutoffPeriodInfo(
      pYear,
      pMonth,
      appSettings.payrollCutoffDay,
      appSettings.workDaysPerWeek,
      {
        overtimeConfig: pOvertimeConfig,
        holidayDates: holidayDateSet,
        shiftByDate: shiftCalendar.shiftByDate,
      }
    );
    const pRuleYear = getEffectiveUmkYearForPeriod(
      pYear,
      pMonth,
      appSettings.payrollCutoffDay,
      today
    );
    const pBruto = dashboardPreviewSnapshot.bruto;
    const pOvertimePay =
      dashboardPreviewSnapshot.overtimeTotal ??
      dashboardPreviewSnapshot.byCategory?.lembur ??
      0;

    return {
      isPreview: true,
      monthName: MONTH_NAMES[pMonth],
      selectedMonth: pMonth,
      selectedYear: pYear,
      periodLabel:
        dashboardPreviewSnapshot.label || `${MONTH_NAMES[pMonth]} ${pYear}`,
      cutoffRangeLabel:
        appSettings.payrollCutoffDay > 1 ? pCutoffInfo.rangeLabel : undefined,
      snapshot: dashboardPreviewSnapshot,
      byCategory: dashboardPreviewSnapshot.byCategory,
      items: pItems,
      deductions: pDeductions,
      overtimeConfig: pOvertimeConfig,
      baseSalary: pBaseSalary,
      fixedAllowances: pFixedAllowances,
      totalBruto: pBruto,
      taxableBruto: dashboardPreviewSnapshot.taxableBruto ?? pBruto,
      overtimePay: pOvertimePay,
      overtimeHours: pOvertimeCalc.totalDurationHours,
      totalDeductions: dashboardPreviewSnapshot.deductions,
      totalNetto: dashboardPreviewSnapshot.netto,
      activeCount: dashboardPreviewSnapshot.itemCount,
      overtimeSharePct: pBruto > 0 ? (pOvertimePay / pBruto) * 100 : 0,
      ruleYear: pRuleYear,
      crossYearBaseSalaryByYear: undefined,
    };
  }, [
    dashboardPreviewSnapshot,
    selectedMonth,
    selectedYear,
    periodLabel,
    appSettings.payrollCutoffDay,
    appSettings.workDaysPerWeek,
    appSettings.overtimeDivisor,
    cutoffPeriodInfo.rangeLabel,
    currentSnapshot,
    financials,
    resolvedItems,
    resolvedDeductions,
    overtimeConfig,
    overtimeByMonth,
    baseSalary,
    fixedAllowances,
    overtimeResult.totalDurationHours,
    effectiveUmkYear,
    crossYearOvertimeBaseByYear,
    holidayDateSet,
    shiftCalendar.shiftByDate,
    today,
  ]);

  const cloneOvertimeConfigData = (cfg: OvertimeConfig): OvertimeConfig => ({
    ...cfg,
    rows: Array.isArray(cfg.rows) ? cfg.rows.map((r) => ({ ...r })) : [],
  });

  const createClonedSnapshot = (isAutoSaved = false): MonthlySnapshot => ({
    ...currentSnapshot,
    isAutoSaved,
    byCategory: { ...currentSnapshot.byCategory },
    items: resolvedItems.map((item) => ({ ...item })),
    deductionItems: resolvedDeductions.map((d) => ({ ...d })),
    overtimeConfig: cloneOvertimeConfigData(overtimeConfig),
    savedAt: new Date().toISOString(),
  });

  const createRolloverItemsAndDeductions = (
    sourceItems: IncomeItem[],
    sourceDeductions: DeductionItem[]
  ) => {
    const nextItems = sourceItems.map((item) => {
      if (item.category === 'lembur' && !item.isAutoOvertime) {
        return { ...item, amount: 0 };
      }
      if (item.category === 'tunjangan') {
        const fullAmt = item.fullMonthlyAmount ?? item.amount;
        if (
          item.prorateByAttendance ||
          (item.extraUnattendedDays ?? 0) > 0 ||
          typeof item.attendedDays === 'number'
        ) {
          return {
            ...item,
            amount: fullAmt,
            fullMonthlyAmount: fullAmt,
            prorateByAttendance: false,
            attendedDays: undefined,
            extraUnattendedDays: 0,
          };
        }
        return { ...item };
      }
      return { ...item };
    });

    const nextDeductions = sourceDeductions
      .filter(
        (d) =>
          [
            'ded-bpjs-kes',
            'ded-bpjs-jht',
            'ded-bpjs-jp',
            'ded-pph21',
            'ded-absensi',
          ].includes(d.id) ||
          d.roleGroup === 'perusahaan' ||
          d.type === 'pph21_ptkp' ||
          d.type === 'absence_daily'
      )
      .map((d) =>
        d.type === 'absence_daily'
          ? { ...d, absenceDays: 0, paidLeaveDays: 0, enabled: true }
          : { ...d }
      );

    return { nextItems, nextDeductions };
  };

  const handleStartEditSnapshot = (snapshot: MonthlySnapshot) => {
    const snapYear = Number(snapshot.monthKey.slice(0, 4));
    const snapMonth = Number(snapshot.monthKey.slice(5, 7)) - 1;
    if (
      !Number.isFinite(snapYear) ||
      !Number.isFinite(snapMonth) ||
      snapMonth < 0 ||
      snapMonth > 11
    ) {
      return;
    }

    const baseDraft = editingSnapshotSession
      ? editingSnapshotSession.stashedDraft
      : {
          selectedMonth,
          selectedYear,
          items: items.map((item) => ({ ...item })),
          deductions: deductions.map((d) => ({ ...d })),
          overtimeConfig: overtimeByMonth[snapshot.monthKey]
            ? cloneOvertimeConfigData(overtimeByMonth[snapshot.monthKey])
            : undefined,
        };

    const nextStashedDraft = editingSnapshotSession
      ? {
          ...baseDraft,
          overtimeConfig: overtimeByMonth[snapshot.monthKey]
            ? cloneOvertimeConfigData(overtimeByMonth[snapshot.monthKey])
            : undefined,
        }
      : baseDraft;

    const nextItemsToEdit =
      Array.isArray(snapshot.items) && snapshot.items.length > 0
        ? snapshot.items.map((item) => ({ ...item }))
        : items.map((item) => ({ ...item }));

    const nextDeductionsToEdit =
      Array.isArray(snapshot.deductionItems) && snapshot.deductionItems.length > 0
        ? snapshot.deductionItems.map((d) => ({ ...d }))
        : deductions.map((d) => ({ ...d }));

    const prevEditKey = editingSnapshotSession?.monthKey;
    const prevEditOvertime = editingSnapshotSession?.stashedDraft.overtimeConfig;

    setOvertimeByMonth((prev) => {
      const updated = { ...prev };
      if (prevEditKey && prevEditKey !== snapshot.monthKey) {
        if (prevEditOvertime) {
          updated[prevEditKey] = cloneOvertimeConfigData(prevEditOvertime);
        } else {
          delete updated[prevEditKey];
        }
      }
      if (snapshot.overtimeConfig) {
        updated[snapshot.monthKey] = cloneOvertimeConfigData(snapshot.overtimeConfig);
      }
      return updated;
    });

    manualPastBrowseRef.current = false;
    setSelectedYear(snapYear);
    setSelectedMonth(snapMonth);
    setItems(nextItemsToEdit);
    setDeductions(nextDeductionsToEdit);
    setEditingSnapshotSession({
      snapshotId: snapshot.id,
      monthKey: snapshot.monthKey,
      label: snapshot.label,
      isAutoSaved: snapshot.isAutoSaved,
      stashedDraft: nextStashedDraft,
    });
    handleNavigateTab('pemasukan');
    showToast(`Mode edit rekap ${snapshot.label} aktif`);
  };

  const handleCommitEditSnapshot = () => {
    if (!editingSnapshotSession) return;
    const updatedSnapshot: MonthlySnapshot = {
      ...createClonedSnapshot(Boolean(editingSnapshotSession.isAutoSaved)),
      id: editingSnapshotSession.snapshotId,
      monthKey: editingSnapshotSession.monthKey,
      label: editingSnapshotSession.label,
    };

    setSnapshots((prev) => {
      const exists = prev.some(
        (s) =>
          s.id === editingSnapshotSession.snapshotId ||
          s.monthKey === editingSnapshotSession.monthKey
      );
      if (exists) {
        return prev.map((s) =>
          s.id === editingSnapshotSession.snapshotId ||
          s.monthKey === editingSnapshotSession.monthKey
            ? updatedSnapshot
            : s
        );
      }
      return [...prev, updatedSnapshot];
    });

    const draft = editingSnapshotSession.stashedDraft;
    const draftMonthKey = `${draft.selectedYear}-${String(
      draft.selectedMonth + 1
    ).padStart(2, '0')}`;

    if (draftMonthKey !== editingSnapshotSession.monthKey) {
      setSelectedMonth(draft.selectedMonth);
      setSelectedYear(draft.selectedYear);
      setItems(draft.items.map((item) => ({ ...item })));
      setDeductions(draft.deductions.map((d) => ({ ...d })));
    }

    setFocusedHistoryMonthKey(editingSnapshotSession.monthKey);
    const savedLabel = editingSnapshotSession.label;
    setEditingSnapshotSession(null);
    handleNavigateTab('riwayat');
    showToast(`Rekap ${savedLabel} berhasil diperbarui`);
  };

  const handleCancelEditSnapshot = () => {
    if (!editingSnapshotSession) return;
    const draft = editingSnapshotSession.stashedDraft;
    const targetMonthKey = editingSnapshotSession.monthKey;
    const canceledLabel = editingSnapshotSession.label;

    setSelectedMonth(draft.selectedMonth);
    setSelectedYear(draft.selectedYear);
    setItems(draft.items.map((item) => ({ ...item })));
    setDeductions(draft.deductions.map((d) => ({ ...d })));
    setOvertimeByMonth((prev) => {
      const updated = { ...prev };
      if (draft.overtimeConfig) {
        updated[targetMonthKey] = cloneOvertimeConfigData(draft.overtimeConfig);
      } else {
        delete updated[targetMonthKey];
      }
      return updated;
    });

    setFocusedHistoryMonthKey(targetMonthKey);
    setEditingSnapshotSession(null);
    handleNavigateTab('riwayat');
    showToast(`Edit rekap ${canceledLabel} dibatalkan`);
  };

  const latestCutoffAutoContextRef = useRef({
    monthKey,
    periodLabel,
    selectedMonth,
    selectedYear,
    financials,
    overtimeConfig,
    overtimeByMonth,
    snapshots,
    items,
    deductions,
    createClonedSnapshot,
    createRolloverItemsAndDeductions,
  });
  latestCutoffAutoContextRef.current = {
    monthKey,
    periodLabel,
    selectedMonth,
    selectedYear,
    financials,
    overtimeConfig,
    overtimeByMonth,
    snapshots,
    items,
    deductions,
    createClonedSnapshot,
    createRolloverItemsAndDeductions,
  };

  useEffect(() => {
    if (
      editingSnapshotSession ||
      manualPastBrowseRef.current ||
      activeTab === 'app_settings' ||
      isSetupModalOpen ||
      isWelcomeOpen
    ) {
      return;
    }

    const ctx = latestCutoffAutoContextRef.current;
    const lockedKeys = new Set([
      ...ctx.snapshots.map((s) => s.monthKey),
      ...autoClosedMonthKeys,
    ]);
    const reconciled = reconcileOvertimeByMonthForCutoff(
      ctx.overtimeByMonth,
      appSettings.payrollCutoffDay,
      lockedKeys
    );
    if (reconciled.changed) {
      setOvertimeByMonth(reconciled.next);
      return;
    }

    if (
      !hasPeriodPassedCutoff(
        ctx.selectedYear,
        ctx.selectedMonth,
        appSettings.payrollCutoffDay,
        today
      )
    ) {
      return;
    }

    const nextLivePeriod = getActiveCutoffPeriodForDate(
      today,
      appSettings.payrollCutoffDay
    );

    if (autoClosedMonthKeys.includes(ctx.monthKey)) {
      if (
        nextLivePeriod.month !== ctx.selectedMonth ||
        nextLivePeriod.year !== ctx.selectedYear
      ) {
        setSelectedMonth(nextLivePeriod.month);
        setSelectedYear(nextLivePeriod.year);
      }
      return;
    }

    const hasMeaningfulData =
      ctx.financials.totalBruto > 0 || ctx.overtimeConfig.rows.length > 0;

    setAutoClosedMonthKeys((prev) =>
      prev.includes(ctx.monthKey) ? prev : [...prev, ctx.monthKey]
    );

    if (hasMeaningfulData) {
      const autoSnapshot = ctx.createClonedSnapshot(true);
      setSnapshots((prev) => {
        const filtered = prev.filter((s) => s.monthKey !== ctx.monthKey);
        return [...filtered, autoSnapshot];
      });

      const { nextItems, nextDeductions } = ctx.createRolloverItemsAndDeductions(
        ctx.items,
        ctx.deductions
      );
      setItems(nextItems);
      setDeductions(nextDeductions);
      setSelectedMonth(nextLivePeriod.month);
      setSelectedYear(nextLivePeriod.year);
      showToast(
        `Melewati tanggal cutoff — Rekap ${ctx.periodLabel} otomatis tersimpan ke Riwayat Gaji Bulanan`
      );
    } else if (
      nextLivePeriod.month !== ctx.selectedMonth ||
      nextLivePeriod.year !== ctx.selectedYear
    ) {
      setSelectedMonth(nextLivePeriod.month);
      setSelectedYear(nextLivePeriod.year);
    }
  }, [
    today,
    selectedMonth,
    selectedYear,
    appSettings.payrollCutoffDay,
    activeTab,
    isSetupModalOpen,
    isWelcomeOpen,
    editingSnapshotSession,
    autoClosedMonthKeys,
    overtimeByMonth,
  ]);

  const triggerJsonBackupDownload = async (
    payloadSource: StoredState,
    filePrefix = 'kalkulator-gajiku-backup',
    options?: {
      silentNative?: boolean;
      openShareSheet?: boolean;
      overwrite?: boolean;
      exactFileName?: string;
    }
  ) => {
    const nowIso = new Date().toISOString();
    const backupPayload = {
      app: 'Kalkulator GajiKu',
      version: 6,
      exportedAt: nowIso,
      ...payloadSource,
      appSettings: {
        ...(payloadSource.appSettings ?? DEFAULT_APP_SETTINGS),
        lastBackupAt: nowIso,
        backupReminderSnoozedUntil: undefined,
      },
    };
    const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const fileName =
      options?.exactFileName || `${filePrefix}-${nowIso.slice(0, 10)}.json`;
    const shouldShare = Boolean(options?.openShareSheet && !options?.silentNative);
    const res = await downloadBlobFileDetailed(blob, fileName, {
      saveToDocuments: true,
      openShareSheet: shouldShare,
      shareTitle: shouldShare
        ? 'Cadangan Data Kalkulator GajiKu (JSON)'
        : undefined,
      overwrite: Boolean(options?.overwrite),
    });
    setAppSettings((prev) => ({
      ...prev,
      lastBackupAt: nowIso,
      backupReminderSnoozedUntil: undefined,
    }));
    return res;
  };

  const handleSaveAndResetMonth = () => {
    if (editingSnapshotSession) {
      handleCommitEditSnapshot();
      return;
    }
    const snapshot = createClonedSnapshot(false);
    const nextSnapshots = [
      ...snapshots.filter((s) => s.monthKey !== monthKey),
      snapshot,
    ];
    const nextAutoClosed = autoClosedMonthKeys.includes(monthKey)
      ? autoClosedMonthKeys
      : [...autoClosedMonthKeys, monthKey];

    setSnapshots(nextSnapshots);
    setAutoClosedMonthKeys(nextAutoClosed);

    const { nextItems, nextDeductions } = createRolloverItemsAndDeductions(
      items,
      deductions
    );
    setItems(nextItems);
    setDeductions(nextDeductions);

    const nextOvertimeByMonth: Record<string, OvertimeConfig> = {
      ...overtimeByMonth,
      [monthKey]: {
        ...(overtimeByMonth[monthKey] ?? DEFAULT_OVERTIME_CONFIG),
        customHourlyRate: 0,
        rows: [],
      },
    };
    setOvertimeByMonth(nextOvertimeByMonth);

    let nextMonthVal = selectedMonth;
    let nextYearVal = selectedYear;
    if (
      hasPeriodPassedCutoff(
        selectedYear,
        selectedMonth,
        appSettings.payrollCutoffDay,
        today
      )
    ) {
      const nextPeriod = getActiveCutoffPeriodForDate(
        today,
        appSettings.payrollCutoffDay
      );
      manualPastBrowseRef.current = false;
      nextMonthVal = nextPeriod.month;
      nextYearVal = nextPeriod.year;
      setSelectedMonth(nextPeriod.month);
      setSelectedYear(nextPeriod.year);
    }

    const shouldAutoBackup =
      (appSettings.autoBackupToInternalStorage !== false ||
        appSettings.autoBackupOnArchive !== false) &&
      !isDemoMode;
    if (shouldAutoBackup) {
      void triggerJsonBackupDownload(
        {
          ...statePayload,
          selectedMonth: nextMonthVal,
          selectedYear: nextYearVal,
          items: nextItems,
          deductions: nextDeductions,
          overtimeByMonth: nextOvertimeByMonth,
          overtimeConfig:
            nextOvertimeByMonth[
              `${nextYearVal}-${String(nextMonthVal + 1).padStart(2, '0')}`
            ] ?? DEFAULT_OVERTIME_CONFIG,
          snapshots: nextSnapshots,
          autoClosedMonthKeys: nextAutoClosed,
        },
        'kalkulator-gajiku-auto-backup',
        {
          silentNative: true,
          openShareSheet: false,
          overwrite: isCapacitorNative(),
          exactFileName: isCapacitorNative()
            ? 'kalkulator-gajiku-auto-backup.json'
            : undefined,
        }
      ).catch(() => {
        // Abaikan jika penyimpanan atau unduhan otomatis diblokir
      });
    }

    showToast(
      shouldAutoBackup
        ? isCapacitorNative()
          ? `Data ${periodLabel} tersimpan & backup otomatis disimpan ke storage internal HP.`
          : `Data ${periodLabel} diarsipkan & file backup otomatis (.json) berhasil diunduh.`
        : `Data ${periodLabel} tersimpan. Hitungan lembur, potongan absen & potongan lainnya direset (data pribadi, gaji pokok, tunjangan & status pajak tetap).`
    );
  };

  const handleSaveSnapshot = () => {
    handleSaveAndResetMonth();
  };

  const requestSaveMonthWithConfirm = () => {
    if (editingSnapshotSession) {
      setDeleteConfirm({
        title: `Simpan Perubahan ${periodLabel}?`,
        message:
          'Apakah Anda yakin ingin menyimpan pembaruan data arsip bulan ini ke Riwayat Gaji Bulanan?',
        itemName: `${periodLabel} · Netto ${formatIDR(financials.totalNetto)}`,
        confirmLabel: 'Ya, Simpan Perubahan',
        tone: 'primary',
        onConfirm: () => handleSaveAndResetMonth(),
      });
      return;
    }

    setDeleteConfirm({
      title: `Simpan Data ${periodLabel}?`,
      message:
        'Data gaji bulan ini akan diarsipkan ke Riwayat Gaji Bulanan, lalu catatan lembur dan potongan sementara direset untuk periode berikutnya. Yakin ingin menyimpan sekarang?',
      itemName: `${periodLabel} · Take-Home Pay ${formatIDR(financials.totalNetto)}`,
      confirmLabel: 'Ya, Simpan Bulan Ini',
      tone: 'primary',
      onConfirm: () => handleSaveAndResetMonth(),
    });
  };

  const handleDeleteSnapshot = (id: string) => {
    const target = snapshots.find((s) => s.id === id);
    if (!target) return;
    setDeleteConfirm({
      title: 'Hapus Data Bulan?',
      message:
        'Apakah Anda yakin ingin menghapus arsip data bulan ini dari Riwayat Gaji Bulanan?',
      itemName: target.label,
      onConfirm: () => {
        setSnapshots((prev) => prev.filter((s) => s.id !== id));
        if (editingSnapshotSession?.snapshotId === id) {
          const draft = editingSnapshotSession.stashedDraft;
          setSelectedMonth(draft.selectedMonth);
          setSelectedYear(draft.selectedYear);
          setItems(draft.items.map((item) => ({ ...item })));
          setDeductions(draft.deductions.map((d) => ({ ...d })));
          setEditingSnapshotSession(null);
        }
        showToast(`Data ${target.label} dihapus dari Riwayat Gaji Bulanan`);
      },
    });
  };

  const handleExportBackup = async () => {
    if (isExportingBackup) return;
    setIsExportingBackup(true);
    try {
      if (!isCapacitorNative() && linkedBackupFile) {
        const nowIso = new Date().toISOString();
        const jsonContent = JSON.stringify(
          {
            app: 'Kalkulator GajiKu',
            version: 6,
            exportedAt: nowIso,
            ...statePayload,
            appSettings: {
              ...appSettings,
              lastBackupAt: nowIso,
              backupReminderSnoozedUntil: undefined,
            },
          },
          null,
          2
        );
        const linkedRes = await syncLinkedAutoBackupFile(jsonContent, true);
        if (linkedRes === 'written') {
          lastAutoSyncFingerprintRef.current = autoSyncFingerprint;
          setLinkedBackupFile((prev) =>
            prev ? { ...prev, needsReconnect: false } : prev
          );
          setAppSettings((prev) => ({
            ...prev,
            lastBackupAt: nowIso,
            backupReminderSnoozedUntil: undefined,
          }));
          showBottomBackupPopup(
            `Backup JSON diperbarui langsung ke "${linkedBackupFile.name}"`
          );
          return;
        }
      }

      const saveDirectToInternal =
        appSettings.backupSaveToInternalStorage !== false;
      const res = await triggerJsonBackupDownload(
        statePayload,
        'kalkulator-gajiku-backup',
        {
          silentNative: saveDirectToInternal,
          openShareSheet: isCapacitorNative() && !saveDirectToInternal,
          overwrite: true,
          exactFileName: 'kalkulator-gajiku-backup.json',
        }
      );
      if (res?.savedPath && res.status === 'saved') {
        showBottomBackupPopup(`Backup JSON berhasil disimpan di ${res.savedPath}`);
      } else if (res?.status === 'shared') {
        showBottomBackupPopup('File backup JSON siap dibagikan');
      } else {
        showBottomBackupPopup(
          'Backup JSON (kalkulator-gajiku-backup.json) berhasil diunduh'
        );
      }
    } catch {
      showBottomBackupPopup('Gagal menyimpan file backup. Coba lagi.', true);
    } finally {
      setIsExportingBackup(false);
    }
  };

  const handleShareBackup = async () => {
    if (isExportingBackup) return;
    setIsExportingBackup(true);
    try {
      const res = await triggerJsonBackupDownload(
        statePayload,
        'kalkulator-gajiku-backup',
        {
          silentNative: false,
          openShareSheet: true,
          overwrite: true,
          exactFileName: 'kalkulator-gajiku-backup.json',
        }
      );
      if (res?.status === 'shared') {
        showBottomBackupPopup('File backup JSON berhasil dibagikan');
      } else if (res?.savedPath) {
        showBottomBackupPopup(`Backup JSON berhasil disimpan di ${res.savedPath}`);
      }
    } catch {
      showBottomBackupPopup('Gagal membagikan file backup. Coba lagi.', true);
    } finally {
      setIsExportingBackup(false);
    }
  };

  const handleSnoozeBackupReminder = () => {
    const snoozeUntil = new Date(Date.now() + 3 * 86_400_000).toISOString();
    setAppSettings((prev) => ({
      ...prev,
      backupReminderSnoozedUntil: snoozeUntil,
    }));
    showToast('Pengingat backup ditunda selama 3 hari');
  };

  const performFactoryReset = (
    toastMessage = 'Aplikasi dikembalikan ke setelan awal — silakan lengkapi Setup Awal'
  ) => {
    try {
      localStorage.removeItem(STORAGE_KEY);
      PREV_STORAGE_KEYS.forEach((k) => localStorage.removeItem(k));
      localStorage.removeItem(HR_COMPARISON_STORAGE_KEY);
      localStorage.removeItem(STANDALONE_SETUP_PROMPTED_KEY);
      localStorage.removeItem(WELCOME_SEEN_KEY);
    } catch {
      // Ignore storage errors
    }
    setLinkedBackupFile(null);
    lastAutoSyncFingerprintRef.current = '';
    void unlinkAutoBackupFile();
    setNotificationHistory(clearNotificationHistory());
    const resetNow = new Date();
    const resetPeriod = getActiveCutoffPeriodForDate(
      resetNow,
      DEFAULT_APP_SETTINGS.payrollCutoffDay
    );
    const resetMonth = resetPeriod.month;
    const resetYear = resetPeriod.year;
    const resetKey = `${resetYear}-${String(resetMonth + 1).padStart(2, '0')}`;
    setHrPayslipData(null);
    setHrComparisonsByMonth({});
    setIsDemoMode(false);
    setPreDemoStash(null);
    setSelectedMonth(resetMonth);
    setSelectedYear(resetYear);
    setItems(PRESET_EMPLOYEE_ITEMS);
    setOvertimeByMonth({ [resetKey]: DEFAULT_OVERTIME_CONFIG });
    setDeductions(DEFAULT_DEDUCTIONS);
    setSnapshots(INITIAL_HISTORY_SNAPSHOTS);
    setPayslipProfile(DEFAULT_PAYSLIP_PROFILE);
    setShiftCalendar(DEFAULT_SHIFT_CALENDAR);
    setSelectedWorkUmkId('');
    setAppSettings({
      ...DEFAULT_APP_SETTINGS,
      hasCompletedSetup: false,
    });
    setQuickShortcuts(DEFAULT_QUICK_SHORTCUTS_CONFIG);
    setAutoClosedMonthKeys([]);
    setEditingSnapshotSession(null);
    setFocusedHistoryMonthKey(null);
    manualPastBrowseRef.current = false;
    setIsAmountsHidden(false);
    setIsAppLocked(false);
    setIsHistoryUnlocked(false);
    setIsHistoryUnlockPromptOpen(false);
    pendingHistoryUnlockRef.current = null;
    setActiveTab('ringkasan');
    hasPassedWelcomeRef.current = false;
    setIsSetupModalOpen(false);
    setIsWelcomeOpen(true);
    showToast(toastMessage);
  };

  const handleManualCheckForUpdate = async () => {
    if (isCheckingUpdate) return;
    setIsCheckingUpdate(true);
    try {
      const res = await checkForAppUpdate();
      setUpdateCheckResult(res);
      if (res.status === 'update_available' && res.release) {
        if (appSettings.skippedUpdateKey === res.release.releaseKey) {
          setAppSettings((prev) => ({
            ...prev,
            skippedUpdateKey: undefined,
          }));
        }
        setIsUpdateModalOpen(true);
      } else if (res.status === 'up_to_date') {
        showToast('Aplikasi sudah menggunakan versi terbaru');
      } else if (res.status === 'no_repo') {
        showToast('Cek update otomatis aktif pada APK build GitHub');
      } else if (res.status === 'network_error') {
        showToast(res.errorMessage || 'Gagal memeriksa pembaruan aplikasi');
      }
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  const handleLinkAutoBackupFile = async () => {
    const nowIso = new Date().toISOString();
    const jsonContent = JSON.stringify(
      {
        app: 'Kalkulator GajiKu',
        version: 6,
        exportedAt: nowIso,
        ...statePayload,
        appSettings: {
          ...appSettings,
          lastBackupAt: nowIso,
          backupReminderSnoozedUntil: undefined,
        },
      },
      null,
      2
    );
    const result = await pickAndLinkAutoBackupFile(jsonContent);
    if (result.status === 'linked' && result.fileName) {
      lastAutoSyncFingerprintRef.current = autoSyncFingerprint;
      setLinkedBackupFile({ name: result.fileName, needsReconnect: false });
      setAppSettings((prev) => ({
        ...prev,
        lastBackupAt: nowIso,
        backupReminderSnoozedUntil: undefined,
      }));
      showToast(
        `Auto-backup tertaut ke "${result.fileName}". Perubahan data akan otomatis disimpan ke file ini.`
      );
    } else if (result.status === 'unsupported') {
      showToast(
        'Browser ini belum mendukung penulisan file otomatis. Gunakan pengingat berkala atau auto-backup saat arsip bulan.'
      );
    } else if (result.status === 'error') {
      showToast('Gagal menautkan file auto-backup. Silakan coba lagi.');
    }
  };

  const handleSyncAutoBackupFileNow = async () => {
    const nowIso = new Date().toISOString();
    const jsonContent = JSON.stringify(
      {
        app: 'Kalkulator GajiKu',
        version: 6,
        exportedAt: nowIso,
        ...statePayload,
        appSettings: {
          ...appSettings,
          lastBackupAt: nowIso,
          backupReminderSnoozedUntil: undefined,
        },
      },
      null,
      2
    );
    const res = await syncLinkedAutoBackupFile(jsonContent, true);
    if (res === 'written') {
      lastAutoSyncFingerprintRef.current = autoSyncFingerprint;
      setLinkedBackupFile((prev) =>
        prev ? { ...prev, needsReconnect: false } : prev
      );
      setAppSettings((prev) => ({
        ...prev,
        lastBackupAt: nowIso,
        backupReminderSnoozedUntil: undefined,
      }));
      showToast('File auto-backup JSON berhasil diperbarui');
    } else if (res === 'permission_needed') {
      showToast('Izin tulis file belum diberikan oleh browser');
    } else if (res === 'unlinked') {
      setLinkedBackupFile(null);
      showToast('Tautan file auto-backup tidak ditemukan');
    } else {
      showToast('Gagal menyinkronkan file auto-backup');
    }
  };

  const handleUnlinkAutoBackupFile = async () => {
    await unlinkAutoBackupFile();
    setLinkedBackupFile(null);
    showToast('Tautan file auto-backup diputuskan');
  };

  const backupReminderStatus = useMemo(
    () =>
      getBackupReminderStatus({
        intervalDays: appSettings.backupReminderIntervalDays ?? 14,
        lastBackupAt: appSettings.lastBackupAt,
        snoozedUntil: appSettings.backupReminderSnoozedUntil,
        baselineAt: appSettings.backupReminderBaselineAt,
        snapshotCount: snapshots.length,
        hasActiveUserData:
          Boolean(appSettings.hasCompletedSetup) &&
          (baseSalary > 0 || overtimeResult.rows.length > 0),
        nowMs: today.getTime(),
      }),
    [
      appSettings.backupReminderIntervalDays,
      appSettings.lastBackupAt,
      appSettings.backupReminderSnoozedUntil,
      appSettings.backupReminderBaselineAt,
      appSettings.hasCompletedSetup,
      snapshots.length,
      baseSalary,
      overtimeResult.rows.length,
      today,
    ]
  );

  const handleRequestRestoreBackup = (rawData: unknown, fileName: string) => {
    if (!rawData || typeof rawData !== 'object') {
      showToast('Format file backup tidak dikenali');
      return;
    }

    const parsed = rawData as Partial<StoredState>;
    if (
      !Array.isArray(parsed.items) ||
      !Array.isArray(parsed.deductions) ||
      !Array.isArray(parsed.snapshots) ||
      (!parsed.overtimeConfig && !parsed.overtimeByMonth)
    ) {
      showToast('Isi file backup tidak lengkap atau tidak sesuai format');
      return;
    }

    const restoredMonth =
      typeof parsed.selectedMonth === 'number' &&
      parsed.selectedMonth >= 0 &&
      parsed.selectedMonth <= 11
        ? parsed.selectedMonth
        : selectedMonth;
    const restoredYear =
      typeof parsed.selectedYear === 'number' && parsed.selectedYear >= 2000
        ? parsed.selectedYear
        : selectedYear;
    const restoredMonthKey = `${restoredYear}-${String(restoredMonth + 1).padStart(
      2,
      '0'
    )}`;

    const restoredOvertimeByMonth: Record<string, OvertimeConfig> = {};
    if (parsed.overtimeByMonth && typeof parsed.overtimeByMonth === 'object') {
      Object.entries(parsed.overtimeByMonth).forEach(([k, v]) => {
        if (v && typeof v === 'object') {
          restoredOvertimeByMonth[k] = sanitizeOvertimeConfig(v);
        }
      });
    }
    if (!restoredOvertimeByMonth[restoredMonthKey]) {
      restoredOvertimeByMonth[restoredMonthKey] = sanitizeOvertimeConfig(
        parsed.overtimeConfig
      );
    }

    const restoredAppSettings: AppSettings =
      parsed.appSettings && typeof parsed.appSettings === 'object'
        ? sanitizeAppSettings(parsed.appSettings)
        : appSettings;

    const restoredItems = parsed.items;
    const restoredDeductions = [...parsed.deductions];
    const defaultAbsence = DEFAULT_DEDUCTIONS.find(
      (d) => d.type === 'absence_daily'
    );
    if (
      defaultAbsence &&
      !restoredDeductions.some((d) => d.type === 'absence_daily')
    ) {
      restoredDeductions.push({
        ...defaultAbsence,
        workDaysPerMonth: restoredAppSettings.workDaysPerWeek === 6 ? 25 : 21,
      });
    }
    const restoredSnapshots = parsed.snapshots;
    const restoredProfile: PayslipProfile = parsed.payslipProfile
      ? { ...DEFAULT_PAYSLIP_PROFILE, ...parsed.payslipProfile }
      : payslipProfile;
    const restoredShiftCalendar: ShiftCalendarConfig =
      parsed.shiftCalendar &&
      typeof parsed.shiftCalendar === 'object' &&
      Array.isArray(parsed.shiftCalendar.holidays)
        ? (() => {
            const existingHolidays = parsed.shiftCalendar.holidays;
            const existingDates = new Set(existingHolidays.map((h) => h.date));
            let mergedHolidays = [...existingHolidays];
            if (!existingHolidays.some((h) => h.date.startsWith('2028-') && h.isNational)) {
              const missing2028 = OFFICIAL_HOLIDAYS_2028.filter(
                (h) => !existingDates.has(h.date)
              );
              if (missing2028.length > 0) {
                mergedHolidays = [...mergedHolidays, ...missing2028];
              }
            }
            return {
              shiftByDate: parsed.shiftCalendar.shiftByDate ?? {},
              holidays: mergedHolidays,
              rotation:
                parsed.shiftCalendar.rotation ?? DEFAULT_SHIFT_CALENDAR.rotation,
              isShiftLocked: Boolean(parsed.shiftCalendar.isShiftLocked),
            };
          })()
        : shiftCalendar;
    const restoredWorkUmkId =
      typeof parsed.selectedWorkUmkId === 'string'
        ? parsed.selectedWorkUmkId
        : selectedWorkUmkId;
    const restoredQuickShortcuts = parsed.quickShortcuts
      ? sanitizeQuickShortcutsConfig(parsed.quickShortcuts)
      : quickShortcuts;

    setDeleteConfirm({
      title: 'Pulihkan Data dari Backup?',
      message:
        'Seluruh data gaji, lembur, potongan, dan arsip bulanan saat ini akan diganti dengan isi file backup berikut:',
      itemName: fileName,
      confirmLabel: 'Ya, Pulihkan Data',
      tone: 'primary',
      onConfirm: () => {
        setSelectedMonth(restoredMonth);
        setSelectedYear(restoredYear);
        setItems(restoredItems);
        setOvertimeByMonth(restoredOvertimeByMonth);
        setDeductions(restoredDeductions);
        setSnapshots(restoredSnapshots);
        setPayslipProfile(restoredProfile);
        setShiftCalendar(restoredShiftCalendar);
        setSelectedWorkUmkId(restoredWorkUmkId);
        setAppSettings(restoredAppSettings);
        setQuickShortcuts(restoredQuickShortcuts);
        setAutoClosedMonthKeys(
          Array.isArray(parsed.autoClosedMonthKeys)
            ? parsed.autoClosedMonthKeys
            : []
        );
        const restoredHrMap = sanitizeHrComparisonsMap(
          parsed.hrComparisonsByMonth
        );
        const restoredDemoMode = Boolean(parsed.isDemoMode);
        const restoredStash =
          parsed.preDemoStash && typeof parsed.preDemoStash === 'object'
            ? parsed.preDemoStash
            : null;
        setHrComparisonsByMonth(restoredHrMap);
        setIsDemoMode(restoredDemoMode);
        setPreDemoStash(restoredStash);
        setHrPayslipData(restoredHrMap[restoredMonthKey]?.hrData ?? null);
        setEditingSnapshotSession(null);
        manualPastBrowseRef.current = false;
        persistState({
          selectedMonth: restoredMonth,
          selectedYear: restoredYear,
          items: restoredItems,
          overtimeConfig:
            restoredOvertimeByMonth[restoredMonthKey] ?? DEFAULT_OVERTIME_CONFIG,
          overtimeByMonth: restoredOvertimeByMonth,
          deductions: restoredDeductions,
          snapshots: restoredSnapshots,
          payslipProfile: restoredProfile,
          shiftCalendar: restoredShiftCalendar,
          selectedWorkUmkId: restoredWorkUmkId,
          appSettings: restoredAppSettings,
          quickShortcuts: restoredQuickShortcuts,
          autoClosedMonthKeys: Array.isArray(parsed.autoClosedMonthKeys)
            ? parsed.autoClosedMonthKeys
            : [],
          editingSnapshotSession: null,
          hrComparisonsByMonth: restoredHrMap,
          isDemoMode: restoredDemoMode,
          preDemoStash: restoredStash,
        });
        showToast(`Data berhasil dipulihkan dari "${fileName}"`);
      },
    });
  };

  const handleSaveMonthComparison = useCallback(
    (record: HrComparisonHistoryRecord) => {
      const reconciledHrData = reconcileHrPayslipItems(record.hrData);
      setHrComparisonsByMonth((prev) => {
        const existing = prev[record.monthKey];
        if (
          existing &&
          existing.sourceType === record.sourceType &&
          existing.snapshotId === record.snapshotId &&
          existing.appBruto === record.appBruto &&
          existing.appDeductions === record.appDeductions &&
          existing.appNetto === record.appNetto &&
          existing.hrBruto === record.hrBruto &&
          existing.hrDeductions === record.hrDeductions &&
          existing.hrNetto === record.hrNetto &&
          existing.matchedCount === record.matchedCount &&
          existing.discrepancyCount === record.discrepancyCount &&
          existing.hrData.uploadedAt === reconciledHrData.uploadedAt &&
          JSON.stringify(existing.hrData.items) ===
            JSON.stringify(reconciledHrData.items) &&
          existing.hrData.useManualSummaryOverride ===
            reconciledHrData.useManualSummaryOverride &&
          existing.hrData.manualBrutoOverride ===
            reconciledHrData.manualBrutoOverride &&
          existing.hrData.manualDeductionsOverride ===
            reconciledHrData.manualDeductionsOverride &&
          existing.hrData.manualNettoOverride ===
            reconciledHrData.manualNettoOverride &&
          existing.hrData.manualOvertimeHoursOverride ===
            reconciledHrData.manualOvertimeHoursOverride &&
          existing.hrData.manualOvertimeConversionOverride ===
            reconciledHrData.manualOvertimeConversionOverride &&
          existing.hrData.manualOvertimeRateOverride ===
            reconciledHrData.manualOvertimeRateOverride
        ) {
          return prev;
        }
        return {
          ...prev,
          [record.monthKey]: {
            ...record,
            hrData: reconciledHrData,
          },
        };
      });
    },
    []
  );

  const handleDeleteMonthComparison = useCallback((targetMonthKey: string) => {
    setHrComparisonsByMonth((prev) => {
      if (!prev[targetMonthKey]) return prev;
      const next = { ...prev };
      delete next[targetMonthKey];
      return next;
    });
  }, []);

  const handleConsumedInitialMonth = useCallback(() => {}, []);

  const handleLoadDemoSample = () => {
    const stash: PreDemoBackupStash =
      isDemoMode && preDemoStash
        ? preDemoStash
        : {
            selectedMonth,
            selectedYear,
            items: items.map((i) => ({ ...i })),
            overtimeByMonth,
            deductions: deductions.map((d) => ({ ...d })),
            snapshots: [...snapshots],
            payslipProfile: { ...payslipProfile },
            hrComparisonsByMonth: { ...hrComparisonsByMonth },
            autoClosedMonthKeys: [...autoClosedMonthKeys],
          };

    const livePeriod = getActiveCutoffPeriodForDate(
      today,
      appSettings.payrollCutoffDay
    );
    const demo = createDemoSampleDataset({
      selectedYear: livePeriod.year,
      selectedMonth: livePeriod.month,
      appSettings,
      holidayDates: holidayDateSet,
    });

    manualPastBrowseRef.current = false;
    setEditingSnapshotSession(null);
    setPreDemoStash(stash);
    setIsDemoMode(true);
    setSelectedMonth(livePeriod.month);
    setSelectedYear(livePeriod.year);
    setItems(demo.items);
    setOvertimeByMonth(demo.overtimeByMonth);
    setDeductions(demo.deductions);
    setSnapshots(demo.snapshots);
    setPayslipProfile(demo.payslipProfile);
    setHrComparisonsByMonth(demo.hrComparisonsByMonth);
    setAutoClosedMonthKeys(demo.snapshots.map((s) => s.monthKey));
    const firstDemoKey = demo.snapshots[0]?.monthKey ?? null;
    const firstDemoComp = firstDemoKey
      ? demo.hrComparisonsByMonth[firstDemoKey]
      : undefined;
    setHrPayslipData(firstDemoComp?.hrData ?? null);
    setFocusedHistoryMonthKey(firstDemoKey);
    showToast(
      'Contoh data uji coba berhasil dimuat — Anda bisa menghapusnya kapan saja'
    );
  };

  const handleClearDemoSample = () => {
    if (preDemoStash) {
      setSelectedMonth(preDemoStash.selectedMonth);
      setSelectedYear(preDemoStash.selectedYear);
      setItems(preDemoStash.items);
      setOvertimeByMonth(preDemoStash.overtimeByMonth);
      setDeductions(preDemoStash.deductions);
      setSnapshots(preDemoStash.snapshots);
      setPayslipProfile(preDemoStash.payslipProfile);
      setHrComparisonsByMonth(preDemoStash.hrComparisonsByMonth);
      setAutoClosedMonthKeys(preDemoStash.autoClosedMonthKeys);
      const liveKey = `${preDemoStash.selectedYear}-${String(
        preDemoStash.selectedMonth + 1
      ).padStart(2, '0')}`;
      setHrPayslipData(
        preDemoStash.hrComparisonsByMonth[liveKey]?.hrData ?? null
      );
    } else {
      const livePeriod = getActiveCutoffPeriodForDate(
        today,
        appSettings.payrollCutoffDay
      );
      const liveKey = `${livePeriod.year}-${String(
        livePeriod.month + 1
      ).padStart(2, '0')}`;
      setSelectedMonth(livePeriod.month);
      setSelectedYear(livePeriod.year);
      setItems(PRESET_EMPLOYEE_ITEMS);
      setOvertimeByMonth({ [liveKey]: DEFAULT_OVERTIME_CONFIG });
      setDeductions(DEFAULT_DEDUCTIONS);
      setSnapshots([]);
      setPayslipProfile(DEFAULT_PAYSLIP_PROFILE);
      setHrComparisonsByMonth({});
      setAutoClosedMonthKeys([]);
      setHrPayslipData(null);
    }
    setPreDemoStash(null);
    setIsDemoMode(false);
    setEditingSnapshotSession(null);
    setFocusedHistoryMonthKey(null);
    manualPastBrowseRef.current = false;
    showToast('Contoh data uji coba telah dihapus');
  };

  const handleResetSystemFlags = useCallback(() => {
    try {
      localStorage.removeItem(NOTIF_STARTUP_PROMPTED_KEY);
      localStorage.removeItem(WELCOME_SEEN_KEY);
      localStorage.removeItem(STANDALONE_SETUP_PROMPTED_KEY);
    } catch {
      // Ignore storage errors
    }
    setAppSettings((prev) => ({
      ...prev,
      backupReminderSnoozedUntil: undefined,
      skippedUpdateKey: undefined,
    }));
    showToast(
      'Flag pengingat & popup sistem direset (data gaji tetap aman)'
    );
  }, [showToast]);

  const getDeveloperStorageInfo = useCallback(() => {
    const entries: { key: string; bytes: number }[] = [];
    let totalBytes = 0;
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (!key) continue;
        const val = localStorage.getItem(key) ?? '';
        const bytes = key.length + val.length;
        totalBytes += bytes;
        entries.push({ key, bytes });
      }
    } catch {
      // Ignore storage read errors
    }
    entries.sort((a, b) => b.bytes - a.bytes);
    return {
      totalBytes,
      keyCount: entries.length,
      entries,
    };
  }, []);

  const getRawDebugJson = useCallback(() => {
    const safeSettings = {
      ...statePayload.appSettings,
      pinCode: statePayload.appSettings?.pinCode ? '••••••' : '',
      pinSecurityAnswerHash: statePayload.appSettings?.pinSecurityAnswerHash
        ? '[disembunyikan]'
        : '',
      pinRecoveryCode: statePayload.appSettings?.pinRecoveryCode
        ? '[disembunyikan]'
        : '',
    };
    return JSON.stringify(
      {
        ...statePayload,
        appSettings: safeSettings,
      },
      null,
      2
    );
  }, [statePayload]);

  const previewUpdateRelease: RemoteReleaseInfo = useMemo(
    () => ({
      version: `${APP_CURRENT_VERSION}-preview`,
      buildNumber: APP_CURRENT_BUILD + 1,
      releaseKey: 'dev-preview-release',
      title: `Pratinjau Update v${APP_CURRENT_VERSION}-preview`,
      changelog: [
        '• Ini contoh tampilan popup pembaruan dari Opsi Pengembang.',
        '• Tombol Lewati tidak mengubah status versi rilis asli.',
        '• Tidak ada file APK yang diunduh pada mode pratinjau.',
      ].join('\n'),
      publishedAt: today.toISOString(),
      htmlUrl: '',
      apkDownloadUrl: '',
      apkFileName: 'kasgaji-preview.apk',
      apkSizeBytes: 12_450_000,
      isSignedRelease: true,
    }),
    [today]
  );

  useEffect(() => {
    if (!isMobileMenuOpen && !isOtherMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMobileMenuOpen(false);
        setIsOtherMenuOpen(false);
      }
    };
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        isOtherMenuOpen &&
        otherMenuRef.current &&
        !otherMenuRef.current.contains(e.target as Node)
      ) {
        setIsOtherMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isMobileMenuOpen, isOtherMenuOpen]);

  const topNavItems: {
    label: string;
    headerLabel?: string;
    subtitle: string;
    isActive: boolean;
    target: AppTab;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      label: 'Ringkasan',
      subtitle: `Ringkasan pendapatan bulanan periode ${periodLabel}`,
      isActive: activeTab === 'ringkasan',
      target: 'ringkasan',
      icon: LayoutDashboard,
    },
    {
      label: 'Kelola Data',
      headerLabel: 'Kelola Data',
      subtitle: `Atur gaji, pemasukan, potongan, absensi, pajak, dan periode · ${periodLabel}`,
      isActive: isEditorView,
      target: 'pemasukan',
      icon: SlidersHorizontal,
    },
    {
      label: 'Input Data Lemburan',
      headerLabel: 'Lembur',
      subtitle: `Input dan kelola catatan lembur periode ${periodLabel}`,
      isActive: activeTab === 'lembur',
      target: 'lembur',
      icon: Clock,
    },
    {
      label: 'Riwayat Gaji Bulanan',
      headerLabel: 'Riwayat Gaji',
      subtitle: 'Rekap mutasi pendapatan bersih bulanan dan detail rinciannya',
      isActive: activeTab === 'riwayat',
      target: 'riwayat',
      icon: CalendarRange,
    },
  ];

  const otherNavItems: {
    label: string;
    headerLabel?: string;
    sidebarLabel?: string;
    subtitle: string;
    shortDesc: string;
    isActive: boolean;
    target: AppTab;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      label: 'Simulasi',
      headerLabel: 'Simulasi',
      subtitle: 'Simulasikan gaji, tunjangan, lembur, potongan, THR, dan bonus PKWT tanpa mengubah data utama',
      shortDesc: 'Simulasi gaji, tunjangan, lembur, potongan, THR & PKWT',
      isActive: activeTab === 'simulasi',
      target: 'simulasi',
      icon: Calculator,
    },
    {
      label: 'Kalender Shift & Tanggal Merah',
      headerLabel: 'Kalender Shift',
      sidebarLabel: 'Kalender Shift & Libur',
      subtitle: 'Atur jadwal shift & libur nasional agar lembur otomatis mendeteksi tanggal merah',
      shortDesc: 'Jadwal shift & libur nasional SKB 3 Menteri',
      isActive: activeTab === 'kalender',
      target: 'kalender',
      icon: Calendar,
    },
    {
      label: 'Tabel UMK',
      headerLabel: 'Tabel UMK',
      subtitle: 'Daftar acuan resmi UMK & UMP Indonesia serta lokasi kerja saat ini',
      shortDesc: 'Acuan UMK/UMP kota & kabupaten Indonesia',
      isActive: activeTab === 'umk',
      target: 'umk',
      icon: TableProperties,
    },
    {
      label: 'Bandingkan Slip',
      headerLabel: 'Bandingkan Slip',
      subtitle: 'Bandingkan slip gaji aplikasi dengan file PDF slip gaji dari HR',
      shortDesc: 'Cek selisih slip aplikasi vs PDF slip gaji HR',
      isActive: activeTab === 'bandingkan',
      target: 'bandingkan',
      icon: Scale,
    },
    {
      label: 'Pengaturan',
      headerLabel: 'Pengaturan',
      subtitle: 'Atur privasi nominal, rumus lembur, PTKP, slip gaji, PIN, dan cadangan data',
      shortDesc: 'Privasi, tarif lembur, PIN & cadangan data',
      isActive: activeTab === 'app_settings',
      target: 'app_settings',
      icon: Settings,
    },
  ];

  const isOtherFeatureActive = otherNavItems.some((item) => item.isActive);
  const activeNav =
    [...topNavItems, ...otherNavItems].find((item) => item.isActive) ??
    topNavItems[0];
  const ActiveNavIcon = activeNav.icon;
  const headerTitle = activeNav.headerLabel ?? activeNav.label;
  const activePTKP =
    deductions.find((d) => d.type === 'pph21_ptkp')?.ptkpStatus ?? 'TK/0';

  const bottomNavItems: {
    label: string;
    ariaLabel: string;
    target: AppTab;
    isActive: boolean;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      label: 'Beranda',
      ariaLabel: 'Beranda',
      target: 'ringkasan',
      isActive: activeTab === 'ringkasan',
      icon: LayoutDashboard,
    },
    {
      label: 'Kelola',
      ariaLabel: 'Kelola Data',
      target: 'pemasukan',
      isActive: isEditorView,
      icon: SlidersHorizontal,
    },
    {
      label: 'Lembur',
      ariaLabel: 'Lembur',
      target: 'lembur',
      isActive: activeTab === 'lembur',
      icon: Clock,
    },
    {
      label: 'Riwayat',
      ariaLabel: 'Riwayat Gaji',
      target: 'riwayat',
      isActive: activeTab === 'riwayat',
      icon: CalendarRange,
    },
  ];

  const canQuickLock =
    appSettings.pinCode.length === 6 &&
    (appSettings.pinLockEnabled || appSettings.pinLockHistory);

  return (
    <div className="min-h-screen flex print:block bg-[#F2F6FB] text-slate-900">
      {/* Desktop Internet Banking Left Sidebar (lg+) */}
      <aside
        aria-label="Sidebar Internet Banking"
        className="relative overflow-hidden hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white text-slate-900 shadow-[2px_0_18px_-4px_rgba(15,23,42,0.06)] no-print"
      >
        <BlueCardBackdrop variant="sidebar" tone="light" />

        <div className="relative px-3 pt-3.5 pb-2 shrink-0">
          <button
            type="button"
            onClick={() => handleNavigateTab('ringkasan')}
            className="w-full px-3.5 py-2.5 rounded-xl bg-sky-50/65 hover:bg-sky-50 transition-colors flex items-center text-left focus:outline-none whitespace-nowrap cursor-pointer"
          >
            <BrandLogo size="sm" />
          </button>
        </div>

        <nav
          aria-label="Navigasi Sidebar Desktop"
          className="relative flex-1 px-2.5 py-2.5 space-y-2.5 overflow-y-auto"
        >
          <div className="space-y-0.5">
            <p className="px-2.5 pb-1 text-[11.5px] font-extrabold uppercase tracking-[0.08em] text-sky-700">
              Menu Utama
            </p>
            {topNavItems.map((nav) => {
              const Icon = nav.icon;
              return (
                <button
                  key={nav.target}
                  type="button"
                  onClick={() => handleNavigateTab(nav.target)}
                  aria-current={nav.isActive ? 'page' : undefined}
                  className={`group w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13.5px] transition-all text-left whitespace-nowrap cursor-pointer ${
                    nav.isActive
                      ? 'bg-gradient-to-r from-[#3EA1FC]/14 via-sky-50 to-[#40D5FF]/15 text-sky-900 font-bold ring-1 ring-sky-200/90 shadow-[0_2px_8px_-3px_rgba(2,132,199,0.2)]'
                      : 'text-slate-700 hover:bg-sky-50/85 hover:text-sky-900 font-semibold'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors ${
                      nav.isActive
                        ? 'text-sky-600'
                        : 'text-slate-500 group-hover:text-sky-600'
                    }`}
                  />
                  <span className="truncate">{nav.label}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-0.5">
            <p className="px-2.5 pb-1 text-[11.5px] font-extrabold uppercase tracking-[0.08em] text-sky-700">
              Fitur Lainnya
            </p>
            {otherNavItems.map((nav) => {
              const Icon = nav.icon;
              return (
                <button
                  key={nav.target}
                  type="button"
                  onClick={() => handleNavigateTab(nav.target)}
                  aria-current={nav.isActive ? 'page' : undefined}
                  className={`group w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13.5px] transition-all text-left whitespace-nowrap cursor-pointer ${
                    nav.isActive
                      ? 'bg-gradient-to-r from-[#3EA1FC]/14 via-sky-50 to-[#40D5FF]/15 text-sky-900 font-bold ring-1 ring-sky-200/90 shadow-[0_2px_8px_-3px_rgba(2,132,199,0.2)]'
                      : 'text-slate-700 hover:bg-sky-50/85 hover:text-sky-900 font-semibold'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors ${
                      nav.isActive
                        ? 'text-sky-600'
                        : 'text-slate-500 group-hover:text-sky-600'
                    }`}
                  />
                  <span className="truncate">{nav.sidebarLabel ?? nav.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Bottom Active Period Take-Home Pay Card */}
        <SidebarTakeHomeCard
          periodLabel={periodLabel}
          totalNetto={financials.totalNetto}
          isAmountsHidden={isAmountsHidden}
          onToggleHideAmounts={() => setIsAmountsHidden((prev) => !prev)}
        />
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Minimalist Top Bar */}
        <header className="sticky top-0 z-30 pt-[var(--app-safe-top)] bg-white/90 backdrop-blur-md shadow-[0_1px_2px_rgba(15,23,42,0.04)] no-print">
          <div className="max-w-[1180px] mx-auto h-14 md:h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 lg:gap-6">
            {/* Zone 1: Brand Logo on Beranda (< lg), Page Title on other tabs (< lg), Workspace Header on lg+ */}
            {activeTab === 'ringkasan' ? (
              <button
                type="button"
                onClick={() => handleNavigateTab('ringkasan')}
                className="lg:hidden text-left focus:outline-none whitespace-nowrap shrink-0"
              >
                <BrandLogo size="sm" />
              </button>
            ) : (
              <div className="lg:hidden flex items-center gap-2.5 min-w-0 flex-1">
                <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                  <ActiveNavIcon className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0">
                  <h1 className="font-display text-[17px] sm:text-[18px] font-bold tracking-tight text-slate-900 leading-tight truncate">
                    {headerTitle}
                  </h1>
                  {activeTab !== 'app_settings' && (
                    <p className="text-[11px] font-medium text-sky-700 leading-tight truncate">
                      {periodLabel}
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="hidden lg:flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                <ActiveNavIcon className="w-[18px] h-[18px]" />
              </span>
              <h1 className="font-display text-[17px] xl:text-[18px] font-bold tracking-tight text-slate-900 leading-tight truncate">
                {activeNav.label}
              </h1>
              {activeTab !== 'app_settings' && (
                <>
                  <span className="text-slate-300 select-none">·</span>
                  <span className="text-xs font-medium text-sky-700 bg-sky-50/90 rounded-lg px-2.5 py-0.5 whitespace-nowrap shrink-0">
                    {periodLabel}
                  </span>
                </>
              )}
            </div>

            {/* Zone 2: Clean Text Navigation Links (Tablet md-to-lg) */}
            <nav
              aria-label="Navigasi Utama"
              className="hidden md:flex lg:hidden md:ml-auto items-center gap-4 h-full"
            >
              {topNavItems.map((nav) => (
                <button
                  key={nav.label}
                  type="button"
                  onClick={() => handleNavigateTab(nav.target)}
                  className={`relative h-full inline-flex items-center text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    nav.isActive
                      ? 'text-sky-700'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <span>{nav.label}</span>
                  {nav.isActive && (
                    <span
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-sky-600 rounded-full"
                      aria-hidden="true"
                    />
                  )}
                </button>
              ))}

              {/* Fitur Lainnya Dropdown (Tablet) */}
              <div ref={otherMenuRef} className="relative h-full flex items-center">
                <button
                  type="button"
                  aria-expanded={isOtherMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => setIsOtherMenuOpen((prev) => !prev)}
                  className={`relative h-full inline-flex items-center gap-1 text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isOtherFeatureActive
                      ? 'text-sky-700'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <span>Fitur Lainnya</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      isOtherMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                  {isOtherFeatureActive && (
                    <span
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-sky-600 rounded-full"
                      aria-hidden="true"
                    />
                  )}
                </button>

                {isOtherMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Menu Fitur Lainnya"
                    className="absolute right-0 top-[calc(100%+6px)] w-72 bg-white shadow-[0_12px_32px_-8px_rgba(15,23,42,0.16)] rounded-2xl p-1.5 z-50"
                  >
                    <p className="px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.08em] text-slate-700">
                      Fitur Lainnya
                    </p>
                    {otherNavItems.map((nav) => {
                      const Icon = nav.icon;
                      return (
                        <button
                          key={nav.target}
                          type="button"
                          role="menuitem"
                          onClick={() => handleNavigateTab(nav.target)}
                          className={`w-full flex items-start gap-2.5 px-3 py-2.5 rounded-lg text-left transition-colors ${
                            nav.isActive
                              ? 'bg-sky-50 text-sky-900'
                              : 'text-slate-700 hover:bg-sky-50/60'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 mt-0.5 shrink-0 ${
                              nav.isActive ? 'text-sky-600' : 'text-slate-400'
                            }`}
                          />
                          <div className="min-w-0">
                            <p
                              className={`text-xs font-semibold ${
                                nav.isActive ? 'text-sky-800' : 'text-slate-800'
                              }`}
                            >
                              {nav.label}
                            </p>
                            <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                              {nav.shortDesc}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </nav>

            {/* Zone 3: Quick Actions (Lock, Notification History, Install PWA, Settings, Mobile Drawer) */}
            <div className="flex items-center gap-1.5 shrink-0">
              {canQuickLock && (
                <button
                  type="button"
                  onClick={handleQuickLock}
                  aria-label="Kunci aplikasi dengan PIN"
                  title="Kunci PIN sekarang"
                  className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-sky-900 bg-slate-100/75 hover:bg-sky-50 rounded-xl transition-colors"
                >
                  <Lock className="w-4 h-4" />
                </button>
              )}

              {(() => {
                const unreadNotifCount = notificationHistory.filter(
                  (item) => !item.isRead
                ).length;
                return (
                  <button
                    type="button"
                    id="header-notif-history-btn"
                    onClick={() => setIsNotifHistoryOpen(true)}
                    aria-label={
                      unreadNotifCount > 0
                        ? `Riwayat notifikasi (${unreadNotifCount} belum dibaca)`
                        : 'Riwayat notifikasi'
                    }
                    title="Riwayat Notifikasi"
                    className={`relative min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                      isNotifHistoryOpen
                        ? 'bg-sky-100 text-sky-700'
                        : 'text-sky-900 bg-slate-100/75 hover:bg-sky-50'
                    }`}
                  >
                    <Bell className="w-4 h-4" />
                    {unreadNotifCount > 0 && (
                      <span
                        aria-hidden="true"
                        className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold leading-none flex items-center justify-center tabular-nums shadow-xs ring-2 ring-white"
                      >
                        {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                      </span>
                    )}
                  </button>
                );
              })()}

              <PWAInstallButton compact />

              <button
                type="button"
                onClick={() => handleNavigateTab('app_settings')}
                aria-label="Pengaturan aplikasi"
                aria-current={activeTab === 'app_settings' ? 'page' : undefined}
                title="Pengaturan"
                className={`lg:hidden min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl transition-colors ${
                  activeTab === 'app_settings'
                    ? 'bg-sky-100 text-sky-700'
                    : 'text-sky-900 bg-slate-100/75 hover:bg-sky-50'
                }`}
              >
                <Settings className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setIsMobileMenuOpen((prev) => !prev)}
                aria-label="Buka menu navigasi"
                aria-expanded={isMobileMenuOpen}
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-sky-900 bg-slate-100/75 hover:bg-sky-50 rounded-xl transition-colors md:hidden"
              >
                <Menu className="w-5 h-5" />
              </button>
            </div>
          </div>
        </header>

        {/* Full-Height White Side Drawer Popup (Mobile) */}
        {isMobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 md:hidden no-print overscroll-none"
            role="dialog"
            aria-modal="true"
            aria-label="Menu Navigasi"
          >
            {/* Dimmed Backdrop */}
            <div
              className="fixed inset-0 bg-slate-900/35 backdrop-blur-xs touch-none overscroll-none"
              onClick={() => setIsMobileMenuOpen(false)}
              aria-hidden="true"
            />

            {/* White Side Panel with Pattern stretching top-to-bottom */}
            <aside className="fixed inset-y-0 right-0 w-72 max-w-[82vw] overflow-hidden bg-white shadow-2xl text-slate-900 flex flex-col animate-slide-in-right overscroll-contain">
              <BlueCardBackdrop variant="sidebar" tone="light" />

              {/* Drawer Header */}
              <div className="relative px-3 pt-[max(0.875rem,var(--app-safe-top))] pb-2 flex items-center justify-between gap-2 shrink-0 touch-none select-none">
                <div className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-sky-50/65 flex items-center">
                  <BrandLogo size="sm" />
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  aria-label="Tutup menu navigasi"
                  className="p-2.5 bg-slate-100/80 text-slate-500 hover:text-slate-900 hover:bg-sky-50 rounded-xl transition-colors shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Navigation List */}
              <nav
                aria-label="Navigasi Menu Samping"
                className="relative flex-1 px-3 py-3 space-y-3 overflow-y-auto overscroll-contain touch-pan-y"
              >
                <div className="space-y-0.5">
                  <p className="px-3 pb-1 text-[11.5px] font-extrabold uppercase tracking-[0.08em] text-sky-700">
                    Menu Utama
                  </p>
                  {topNavItems.map((nav) => {
                    const Icon = nav.icon;
                    return (
                      <button
                        key={nav.label}
                        type="button"
                        onClick={() => handleNavigateTab(nav.target)}
                        className={`group w-full flex items-center gap-2.5 px-3 py-2 text-[14px] rounded-xl transition-all text-left whitespace-nowrap ${
                          nav.isActive
                            ? 'bg-gradient-to-r from-[#3EA1FC]/14 via-sky-50 to-[#40D5FF]/15 text-sky-900 font-bold ring-1 ring-sky-200/90 shadow-[0_2px_8px_-3px_rgba(2,132,199,0.2)]'
                            : 'text-slate-700 hover:bg-sky-50/85 hover:text-sky-900 font-semibold'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 transition-colors ${
                            nav.isActive
                              ? 'text-sky-600'
                              : 'text-slate-500 group-hover:text-sky-600'
                          }`}
                        />
                        <span className="truncate">{nav.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-0.5">
                  <p className="px-3 pb-1 text-[11.5px] font-extrabold uppercase tracking-[0.08em] text-sky-700">
                    Fitur Lainnya
                  </p>
                  {otherNavItems.map((nav) => {
                    const Icon = nav.icon;
                    return (
                      <button
                        key={nav.target}
                        type="button"
                        onClick={() => handleNavigateTab(nav.target)}
                        className={`group w-full flex items-center gap-2.5 px-3 py-2 text-[14px] rounded-xl transition-all text-left whitespace-nowrap ${
                          nav.isActive
                            ? 'bg-gradient-to-r from-[#3EA1FC]/14 via-sky-50 to-[#40D5FF]/15 text-sky-900 font-bold ring-1 ring-sky-200/90 shadow-[0_2px_8px_-3px_rgba(2,132,199,0.2)]'
                            : 'text-slate-700 hover:bg-sky-50/85 hover:text-sky-900 font-semibold'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 transition-colors ${
                            nav.isActive
                              ? 'text-sky-600'
                              : 'text-slate-500 group-hover:text-sky-600'
                          }`}
                        />
                        <span className="truncate">
                          {nav.sidebarLabel ?? nav.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </nav>

              {/* Drawer Bottom Active Period Take-Home Pay Card */}
              <div className="pb-[var(--app-safe-bottom)] shrink-0">
                <SidebarTakeHomeCard
                  periodLabel={periodLabel}
                  totalNetto={financials.totalNetto}
                  isAmountsHidden={isAmountsHidden}
                  onToggleHideAmounts={() => setIsAmountsHidden((prev) => !prev)}
                />
              </div>
            </aside>
          </div>
        )}

        {/* Main Centered Content Viewport */}
        <main
          className={
            activeTab === 'app_settings'
              ? 'flex-1 w-full min-w-0 bg-white pb-[calc(7.75rem+var(--app-safe-bottom))] md:pb-[calc(2rem+var(--app-safe-bottom))] no-print'
              : 'flex-1 w-full min-w-0 max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8 py-3.5 sm:py-6 pb-[calc(7.75rem+var(--app-safe-bottom))] md:pb-[calc(2rem+var(--app-safe-bottom))] space-y-4 sm:space-y-5 no-print'
          }
        >

          {/* Active Menu Title Header — hanya tampil di Beranda pada layar < lg (logo tetap di header) */}
          {activeTab === 'ringkasan' && (
            <div className="flex lg:hidden items-center justify-between gap-2 pb-1">
              <div className="flex items-center gap-2 min-w-0">
                <ActiveNavIcon className="w-4 h-4 text-sky-600 shrink-0" />
                <h1 className="font-display text-sm sm:text-base font-bold text-slate-900 leading-tight">
                  {activeNav.label}
                </h1>
              </div>
              <span className="text-[11px] font-semibold text-sky-700 bg-sky-100/75 rounded-lg px-2.5 py-0.5 whitespace-nowrap shrink-0">
                {periodLabel}
              </span>
            </div>
          )}

          {/* Banner Contoh Data Uji Coba Aktif */}
          {isDemoMode && (
            <section
              aria-label="Mode Data Uji Coba"
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3.5 bg-sky-50/95 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] no-print"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-sky-950">
                  Sedang Menampilkan Contoh Data Uji Coba
                </p>
                <p className="text-[11.5px] text-sky-900/80 mt-0.5 leading-snug">
                  Data gaji, lembur, riwayat 2 bulan, dan perbandingan slip HR berikut bersifat simulasi. Data asli Anda tetap tersimpan aman dan bisa dipulihkan kapan saja.
                </p>
              </div>
              <button
                type="button"
                onClick={handleClearDemoSample}
                className="self-start sm:self-center px-3.5 py-2 text-xs font-semibold text-rose-700 bg-white hover:bg-rose-50 rounded-xl transition-colors whitespace-nowrap shrink-0 shadow-xs"
              >
                Hapus Data Uji Coba
              </button>
            </section>
          )}

          {/* Banner Pengingat Backup Berkala */}
          {!isDemoMode &&
            !isSetupModalOpen &&
            !isWelcomeOpen &&
            !isAppLocked &&
            backupReminderStatus.shouldRemind && (
              <section
                aria-label="Pengingat Backup Data Berkala"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 bg-amber-50/95 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] no-print"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                    <Bell className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-amber-950">
                      {backupReminderStatus.reason === 'never_with_archive'
                        ? `Waktunya Cadangkan ${snapshots.length} Arsip Gaji Anda`
                        : 'Pengingat Cadangan Data Berkala'}
                    </p>
                    <p className="text-[11.5px] text-amber-900/85 mt-0.5 leading-snug">
                      {backupReminderStatus.reason === 'overdue'
                        ? `Terakhir dicadangkan: ${formatLastBackupSummary(
                            appSettings.lastBackupAt
                          )}. Unduh file backup (.json) agar seluruh data tetap aman meski data browser dibersihkan.`
                        : 'Simpan file cadangan (.json) ke memori perangkat atau Drive agar riwayat gaji, lembur, dan perbandingan slip HR tetap aman.'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0 pl-10 sm:pl-0">
                  <button
                    type="button"
                    disabled={isExportingBackup}
                    onClick={handleExportBackup}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 disabled:cursor-not-allowed rounded-xl transition-colors whitespace-nowrap shadow-xs cursor-pointer"
                  >
                    <HardDriveDownload className="w-3.5 h-3.5 shrink-0" />
                    <span>{isExportingBackup ? 'Menyimpan...' : 'Cadangkan JSON'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSnoozeBackupReminder}
                    className="px-3 py-2 text-xs font-semibold text-amber-900 bg-white/90 hover:bg-white rounded-xl transition-colors whitespace-nowrap"
                  >
                    Ingatkan Nanti
                  </button>
                  {activeTab !== 'app_settings' && (
                    <button
                      type="button"
                      onClick={() => handleNavigateTab('app_settings')}
                      className="px-2.5 py-2 text-xs font-medium text-amber-800 hover:text-amber-950 hover:underline whitespace-nowrap"
                    >
                      Atur Jadwal
                    </button>
                  )}
                </div>
              </section>
            )}

          {/* Banner Reconnect Auto-Backup File (khusus jika file lokal sudah ditautkan) */}
          {!isDemoMode &&
            !isSetupModalOpen &&
            !isWelcomeOpen &&
            !isAppLocked &&
            linkedBackupFile?.needsReconnect && (
              <section
                aria-label="Aktifkan Ulang Sinkronisasi File Auto-Backup"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3.5 bg-sky-50/95 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] no-print"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-sky-950">
                    Lanjutkan Auto-Backup ke “{linkedBackupFile.name}”
                  </p>
                  <p className="text-[11.5px] text-sky-900/80 mt-0.5 leading-snug">
                    Klik satu kali untuk mengizinkan browser melanjutkan penulisan otomatis ke file backup JSON Anda.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSyncAutoBackupFileNow()}
                  className="self-start sm:self-center inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <HardDriveDownload className="w-3.5 h-3.5 shrink-0" />
                  <span>Izinkan &amp; Sinkronkan</span>
                </button>
              </section>
            )}

          {/* Inline Notification Banner */}
          {feedbackMessage && (
            <div
              role="status"
              className={
                activeTab === 'app_settings'
                  ? 'fixed bottom-[calc(5.5rem+var(--app-safe-bottom))] md:bottom-[calc(1.5rem+var(--app-safe-bottom))] left-1/2 -translate-x-1/2 z-[80] w-[calc(100%-2rem)] max-w-md animate-toast-in flex items-center gap-2 px-4 py-2.5 bg-slate-900/92 backdrop-blur-md shadow-lg text-white text-xs font-medium rounded-xl no-print'
                  : 'animate-toast-in flex items-center gap-2 px-4 py-2.5 bg-white shadow-[0_2px_10px_-2px_rgba(15,23,42,0.08)] text-sky-900 text-xs font-medium rounded-xl no-print'
              }
            >
              <Check
                className={`w-4 h-4 shrink-0 ${
                  activeTab === 'app_settings' ? 'text-sky-300' : 'text-sky-600'
                }`}
              />
              <span>{feedbackMessage}</span>
            </div>
          )}

          {/* Banner Mode Edit Rekap Bulanan */}
          {editingSnapshotSession && (
            <section
              aria-label="Mode Edit Rekap Bulanan"
              className="bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-2xl p-3.5 sm:p-4 space-y-3 no-print"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Pencil className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-xs sm:text-sm font-bold text-sky-950 leading-snug">
                      Mode Edit Rekap Bulanan · {editingSnapshotSession.label}
                    </p>
                    <p className="text-[11.5px] text-sky-900/80 mt-0.5 leading-snug">
                      Silakan ubah gaji, potongan, absensi, atau lemburan lalu tekan Simpan Perubahan. Bulan aktif Anda tetap aman.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCancelEditSnapshot}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100/80 hover:bg-slate-200/70 rounded-xl transition-colors whitespace-nowrap"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleCommitEditSnapshot}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap shadow-xs"
                  >
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>Simpan Perubahan</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-slate-100">
                <span className="text-[11px] font-medium text-sky-900/75 mr-1">
                  Bagian yang diedit:
                </span>
                <button
                  type="button"
                  onClick={() => handleNavigateTab('pemasukan', 'kelola-sec-pemasukan')}
                  className={`px-2.5 py-1 text-[11.5px] font-semibold rounded-lg transition-colors ${
                    isEditorView && activeKelolaSection === 'pemasukan'
                      ? 'bg-sky-600 text-white'
                      : 'bg-sky-50/80 text-sky-900 hover:bg-sky-100/80'
                  }`}
                >
                  Gaji &amp; Pemasukan
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigateTab('potongan', 'kelola-sec-potongan')}
                  className={`px-2.5 py-1 text-[11.5px] font-semibold rounded-lg transition-colors ${
                    isEditorView && activeKelolaSection === 'potongan'
                      ? 'bg-sky-600 text-white'
                      : 'bg-sky-50/80 text-sky-900 hover:bg-sky-100/80'
                  }`}
                >
                  Potongan &amp; Absen
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigateTab('lembur')}
                  className={`px-2.5 py-1 text-[11.5px] font-semibold rounded-lg transition-colors ${
                    activeTab === 'lembur'
                      ? 'bg-sky-600 text-white'
                      : 'bg-sky-50/80 text-sky-900 hover:bg-sky-100/80'
                  }`}
                >
                  Data Lemburan
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigateTab('ringkasan')}
                  className={`px-2.5 py-1 text-[11.5px] font-semibold rounded-lg transition-colors ${
                    activeTab === 'ringkasan'
                      ? 'bg-sky-600 text-white'
                      : 'bg-sky-50/80 text-sky-900 hover:bg-sky-100/80'
                  }`}
                >
                  Ringkasan
                </button>
              </div>
            </section>
          )}

          <div
            key={isEditorView ? 'kelola-view' : activeTab}
            className={
              tabMotionDir === 'next'
                ? 'animate-tab-enter-next'
                : tabMotionDir === 'prev'
                ? 'animate-tab-enter-prev'
                : 'animate-tab-fade'
            }
          >
          {/* Tampilan Utama: Beranda Digital Payroll Card & Menu Cepat */}
          {activeTab === 'ringkasan' && (
            <div className="space-y-6">
              <SummaryStrip
                periodLabel={dashboardViewData.periodLabel}
                cutoffRangeLabel={dashboardViewData.cutoffRangeLabel}
                totalBruto={dashboardViewData.totalBruto}
                overtimePay={dashboardViewData.overtimePay}
                overtimeHours={dashboardViewData.overtimeHours}
                totalDeductions={dashboardViewData.totalDeductions}
                totalNetto={dashboardViewData.totalNetto}
                activeCount={dashboardViewData.activeCount}
                overtimeSharePct={dashboardViewData.overtimeSharePct}
                defaultHideAmounts={appSettings.hideAmountsByDefault}
                compactNumbers={appSettings.compactHistoryNumbers}
                hideAmounts={isAmountsHidden}
                onToggleHideAmounts={() => setIsAmountsHidden((prev) => !prev)}
                onSaveMonth={requestSaveMonthWithConfirm}
                onOpenPayslipModal={() => setIsPayslipModalOpen(true)}
                isPreviewMode={isDashboardPreviewMode}
                monthOptions={dashboardMonthsList.map((entry, idx) => ({
                  monthKey: entry.monthKey,
                  label: entry.label,
                  shortLabel: entry.shortLabel,
                  isCurrent: idx === 0,
                }))}
                selectedMonthKey={activeDashboardEntry?.monthKey ?? monthKey}
                onSelectMonthKey={(targetKey) => {
                  if (targetKey === monthKey) {
                    setDashboardPreviewMonthKey(null);
                  } else {
                    setDashboardPreviewMonthKey(targetKey);
                  }
                }}
                canGoPrevMonth={Boolean(prevDashboardEntry)}
                canGoNextMonth={Boolean(nextDashboardEntry)}
                prevMonthLabel={prevDashboardEntry?.shortLabel}
                nextMonthLabel={
                  nextDashboardEntry
                    ? activeDashboardIndex === 1
                      ? 'Bulan Ini'
                      : nextDashboardEntry.shortLabel
                    : undefined
                }
                onGoPrevMonth={() => {
                  if (prevDashboardEntry) {
                    setDashboardPreviewMonthKey(prevDashboardEntry.monthKey);
                  }
                }}
                onGoNextMonth={() => {
                  if (!nextDashboardEntry) return;
                  if (activeDashboardIndex <= 1) {
                    setDashboardPreviewMonthKey(null);
                  } else {
                    setDashboardPreviewMonthKey(nextDashboardEntry.monthKey);
                  }
                }}
                onResetToCurrentMonth={() => setDashboardPreviewMonthKey(null)}
                onOpenInHistory={
                  dashboardPreviewSnapshot
                    ? () => {
                        setFocusedHistoryMonthKey(
                          dashboardPreviewSnapshot.monthKey
                        );
                        handleNavigateTab('riwayat');
                      }
                    : undefined
                }
              />

              <DashboardOverview
                monthName={dashboardViewData.monthName}
                selectedMonth={dashboardViewData.selectedMonth}
                selectedYear={dashboardViewData.selectedYear}
                snapshots={snapshots}
                currentSnapshot={dashboardViewData.snapshot}
                byCategory={dashboardViewData.byCategory}
                items={dashboardViewData.items}
                deductions={dashboardViewData.deductions}
                overtimeConfig={dashboardViewData.overtimeConfig}
                overtimeByMonth={overtimeByMonth}
                shiftCalendar={shiftCalendar}
                baseSalary={dashboardViewData.baseSalary}
                fixedAllowances={dashboardViewData.fixedAllowances}
                totalBruto={dashboardViewData.totalBruto}
                taxableBruto={dashboardViewData.taxableBruto}
                totalDeductions={dashboardViewData.totalDeductions}
                totalNetto={dashboardViewData.totalNetto}
                ruleYear={dashboardViewData.ruleYear}
                crossYearBaseSalaryByYear={
                  dashboardViewData.crossYearBaseSalaryByYear
                }
                holidayDates={holidayDateSet}
                showTodayShiftBanner={appSettings.showTodayShiftBanner}
                hourlyDivisor={appSettings.overtimeDivisor}
                payrollCutoffDay={appSettings.payrollCutoffDay}
                quickShortcuts={quickShortcuts}
                onExecuteShortcut={handleExecuteShortcut}
                onOpenEditShortcuts={() => setIsShortcutsModalOpen(true)}
                onNavigateTab={handleNavigateTab}
                isDemoMode={isDemoMode}
                isPreviewMode={isDashboardPreviewMode}
                hasHrComparisons={Object.keys(hrComparisonsByMonth).length > 0}
                onLoadDemoSample={handleLoadDemoSample}
                onClearDemoSample={handleClearDemoSample}
              />
            </div>
          )}

        {/* Kelola Data Terpadu (Periode di Atas + Quick-Jump & Live Summary Bar) */}
        {isEditorView && (
          <div className="space-y-6">
            {/* Paling Atas: Periode Perhitungan Ringkas */}
            <section
              id="kelola-sec-periode"
              aria-label="Periode Perhitungan"
              className="scroll-mt-20"
            >
              <EditorSettingsPanel
                selectedMonth={selectedMonth}
                selectedYear={selectedYear}
                onChangeMonth={handleManualChangeMonth}
                onChangeYear={handleManualChangeYear}
                cutoffRangeLabel={
                  appSettings.payrollCutoffDay > 1
                    ? cutoffPeriodInfo.rangeLabel
                    : undefined
                }
                isPeriodLocked={Boolean(editingSnapshotSession)}
              />
            </section>

            {/* 2 Kolom Terpadu: Kolom 1 (Gaji & Pemasukan) & Kolom 2 (Potongan, Absensi & Pajak) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {/* Kolom 1: Gaji & Pemasukan */}
              <section
                id="kelola-sec-pemasukan"
                aria-labelledby="kelola-sec-pemasukan-title"
                className="scroll-mt-20 min-w-0"
              >
                <IncomeLedgerTable
                  header={
                    <div className="px-4 sm:px-5 py-3.5 sm:py-4 sm:min-h-[68px] bg-white flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span className="w-8 h-8 rounded-xl bg-sky-100/90 flex items-center justify-center text-sky-700 shrink-0">
                          <Wallet className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h2
                            id="kelola-sec-pemasukan-title"
                            className="font-display text-[15px] sm:text-base font-bold text-slate-900 truncate leading-tight"
                          >
                            1. Gaji &amp; Pemasukan
                          </h2>
                          <p className="text-[11.5px] sm:text-xs text-slate-500 leading-snug mt-0.5 truncate">
                            Lokasi UMK, gaji pokok, tunjangan, dan bonus
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setIsAddModalOpen(true)}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span>Tambah</span>
                      </button>
                    </div>
                  }
                  items={nonOvertimeItems}
                  totalBruto={financials.totalBruto}
                  selectedYear={effectiveUmkYear}
                  liveCalendarYear={today.getFullYear()}
                  crossYearUmkSplit={crossYearUmkSplit}
                  selectedWorkUmkId={selectedWorkUmkId}
                  defaultWorkDaysDivisor={cutoffPeriodInfo.recommendedWorkDays}
                  absenceDays={absenceConfigInfo.days}
                  paidLeaveDays={absenceConfigInfo.paidLeaveDays}
                  absenceDivisorDays={absenceConfigInfo.divisor}
                  onChangeWorkUmkId={handleSelectWorkLocation}
                  onShowToast={showToast}
                  onToggleItem={handleToggleIncome}
                  onToggleGroup={handleToggleIncomeGroup}
                  onUpdateAmount={handleUpdateIncomeAmount}
                  onUpdateName={handleUpdateIncomeName}
                  onUpdateProrate={handleUpdateIncomeProrate}
                  onDeleteItem={handleDeleteIncome}
                  onAddItem={handleAddIncome}
                  onOpenAddModal={() => setIsAddModalOpen(true)}
                />
              </section>

              {/* Kolom 2: Potongan, Absensi & Pajak */}
              <section
                id="kelola-sec-potongan"
                aria-labelledby="kelola-sec-potongan-title"
                className="scroll-mt-20 min-w-0"
              >
                <DeductionsPanel
                  header={
                    <div className="px-4 sm:px-5 py-3.5 sm:py-4 sm:min-h-[68px] bg-white flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-sky-100/90 flex items-center justify-center text-sky-700 shrink-0">
                        <Receipt className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h2
                          id="kelola-sec-potongan-title"
                          className="font-display text-[15px] sm:text-base font-bold text-slate-900 truncate leading-tight"
                        >
                          2. Potongan, Absensi &amp; Pajak
                        </h2>
                        <p className="text-[11.5px] sm:text-xs text-slate-500 leading-snug mt-0.5 truncate">
                          BPJS, PPh 21, cuti/absensi, dan potongan lainnya
                        </p>
                      </div>
                    </div>
                  }
                  deductions={resolvedDeductions}
                  selectedYear={effectiveUmkYear}
                  baseSalary={baseSalary}
                  fixedBase={financials.fixedBase}
                  taxableBruto={financials.taxableBruto}
                  totalDeductions={financials.totalDeductions}
                  cutoffPeriodInfo={cutoffPeriodInfo}
                  workDaysPerWeek={appSettings.workDaysPerWeek}
                  onToggleCompanyBpjsGroup={handleToggleCompanyBpjsGroup}
                  onUpdateBasis={handleUpdateDeductionBasis}
                  onSetMandatoryBasisGajiPokok={
                    handleSetMandatoryBasisGajiPokok
                  }
                  onToggle={handleToggleDeduction}
                  onUpdateName={handleUpdateDeductionName}
                  onUpdateValue={handleUpdateDeductionValue}
                  onUpdatePtkp={handleUpdateDeductionPtkp}
                  onUpdateAbsence={handleUpdateAbsence}
                  onAddDeduction={handleAddDeduction}
                  onDeleteDeduction={handleDeleteDeduction}
                  onRequestConfirm={setDeleteConfirm}
                  onShowToast={showToast}
                />
              </section>
            </div>

            {/* Ringkasan Dampak ke Take-Home Pay */}
            <section
              id="kelola-sec-thp"
              className="scroll-mt-20 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <div>
                <h3 className="font-display text-[15px] sm:text-base font-bold tracking-tight text-slate-900">
                  Dampak ke Take-Home Pay
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Perhitungan otomatis pendapatan bersih periode {periodLabel}
                </p>
              </div>

              <div className="divide-y divide-slate-100 text-xs sm:text-[13.5px]">
                <div className="py-3 flex items-center justify-between gap-4">
                  <span className="text-slate-600">Total Pendapatan Bruto</span>
                  <span className="font-mono text-sm sm:text-[15px] font-bold text-emerald-600 tabular-nums whitespace-nowrap shrink-0">
                    {formatIDR(financials.totalBruto)}
                  </span>
                </div>
                <div className="py-3 flex items-center justify-between gap-4">
                  <span className="text-slate-600">Total Potongan &amp; Pajak</span>
                  <span className="font-mono text-sm sm:text-[15px] font-bold text-rose-600 tabular-nums whitespace-nowrap shrink-0">
                    {financials.totalDeductions > 0
                      ? `-${formatIDR(financials.totalDeductions)}`
                      : formatIDR(0)}
                  </span>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4 font-semibold text-sky-900">
                  <span className="text-sm">Pendapatan Bersih (Netto)</span>
                  <span className="font-mono text-base sm:text-lg font-bold text-sky-700 tabular-nums whitespace-nowrap shrink-0">
                    {formatIDR(financials.totalNetto)}
                  </span>
                </div>
              </div>
            </section>

            {/* Bagian Paling Bawah: Reset Data Inputan (Ringkas & Aman) */}
            <section
              aria-labelledby="kelola-sec-reset"
              className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white/60 rounded-2xl px-4 py-3.5"
            >
              <p
                id="kelola-sec-reset"
                className="text-xs text-slate-500 leading-relaxed"
              >
                Ingin mulai ulang hitungan? Reset hanya menghapus inputan aktif, arsip Riwayat Gaji tetap aman.
              </p>
              <button
                type="button"
                onClick={handleResetInputData}
                className="self-start sm:self-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50/90 hover:bg-rose-100 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Data Inputan</span>
              </button>
            </section>
          </div>
        )}

        {/* Halaman Khusus: Data Lembur per Bulan */}
        {activeTab === 'lembur' && (
          <OvertimeCalculatorPanel
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
            onChangeMonth={handleManualChangeMonth}
            onChangeYear={handleManualChangeYear}
            onChangePeriod={handleManualChangePeriod}
            config={overtimeConfig}
            onChange={handleUpdateOvertimeConfig}
            overtimeByMonth={overtimeByMonth}
            baseSalary={baseSalary}
            fixedAllowances={fixedAllowances}
            monthName={MONTH_NAMES[selectedMonth]}
            manualOvertimeItems={manualOvertimeItems}
            onAddManualOvertime={(name, amount, notes) =>
              handleAddIncome({
                name,
                category: 'lembur',
                amount,
                enabled: true,
                notes,
              })
            }
            onToggleManualOvertime={handleToggleIncome}
            onUpdateManualOvertimeAmount={handleUpdateIncomeAmount}
            onDeleteManualOvertime={handleDeleteIncome}
            onAddOvertimeFromCalendar={(row) => {
              const targetPeriod =
                row.date && /^\d{4}-\d{2}-\d{2}$/.test(row.date)
                  ? getCutoffPeriodForDateStr(row.date, appSettings.payrollCutoffDay)
                  : null;
              const targetKey = targetPeriod?.monthKey ?? monthKey;
              const yr = targetPeriod?.year ?? selectedYear;
              const moIdx = targetPeriod?.month ?? selectedMonth;
              const targetMonthLabel = targetPeriod?.label ?? periodLabel;

              setOvertimeByMonth((prev) => {
                const existing = prev[targetKey] ?? DEFAULT_OVERTIME_CONFIG;
                return {
                  ...prev,
                  [targetKey]: {
                    ...existing,
                    enabled: true,
                    rows: [...existing.rows, row].sort((a, b) =>
                      (a.date || '').localeCompare(b.date || '')
                    ),
                  },
                };
              });

              if (
                !editingSnapshotSession &&
                Number.isFinite(moIdx) &&
                moIdx >= 0 &&
                moIdx <= 11 &&
                Number.isFinite(yr) &&
                (moIdx !== selectedMonth || yr !== selectedYear)
              ) {
                handleManualChangePeriod(moIdx, yr);
              }

              const presetShort =
                (row.type && OVERTIME_SHIFT_PRESETS[row.type]?.shortCode) ||
                'Lembur';
              const dateLabel = row.date ? formatShortExcelDate(row.date) : '';
              showBottomBackupPopup(
                dateLabel
                  ? `Data lembur ${dateLabel} (${presetShort}) berhasil disimpan ke ${targetMonthLabel}`
                  : `Data lembur (${presetShort}) berhasil disimpan ke ${targetMonthLabel}`
              );
            }}
            onDeleteOvertimeFromCalendar={(targetKey, rowIds) => {
              const idSet = new Set(rowIds);
              setOvertimeByMonth((prev) => {
                const existing = prev[targetKey];
                if (!existing) return prev;
                return {
                  ...prev,
                  [targetKey]: {
                    ...existing,
                    rows: existing.rows.filter((r) => !idSet.has(r.id)),
                  },
                };
              });
              showToast(
                rowIds.length > 1
                  ? `${rowIds.length} catatan lembur pada tanggal tersebut dihapus`
                  : 'Catatan lembur pada tanggal tersebut dihapus'
              );
            }}
            holidayMap={holidayMap}
            shiftCalendar={shiftCalendar}
            hourlyDivisor={appSettings.overtimeDivisor}
            payrollCutoffDay={appSettings.payrollCutoffDay}
            cutoffRangeLabel={
              appSettings.payrollCutoffDay > 1
                ? cutoffPeriodInfo.rangeLabel
                : undefined
            }
            crossYearBaseSalaryByYear={crossYearOvertimeBaseByYear}
            isPeriodLocked={Boolean(editingSnapshotSession)}
            onShowBottomPopup={showBottomBackupPopup}
            onRequestConfirm={setDeleteConfirm}
          />
        )}

        {/* Riwayat Gaji Bulanan */}
        {activeTab === 'riwayat' && (
          <HistoryView
            snapshots={snapshots}
            currentSnapshot={currentSnapshot}
            payslipProfile={payslipProfile}
            payrollCutoffDay={appSettings.payrollCutoffDay}
            focusMonthKey={focusedHistoryMonthKey}
            compactNumbers={appSettings.compactHistoryNumbers}
            isDetailLockActive={
              appSettings.pinLockHistory && appSettings.pinCode.length === 6
            }
            isDetailLocked={
              appSettings.pinLockHistory &&
              appSettings.pinCode.length === 6 &&
              !isHistoryUnlocked
            }
            onRequestUnlockDetail={(onSuccess) => {
              pendingHistoryUnlockRef.current = onSuccess ?? null;
              setIsHistoryUnlockPromptOpen(true);
            }}
            onLockDetail={() => setIsHistoryUnlocked(false)}
            onSaveCurrentSnapshot={handleSaveSnapshot}
            onEditSnapshot={handleStartEditSnapshot}
            onEditUnsavedActive={() => handleNavigateTab('pemasukan')}
            onDeleteSnapshot={handleDeleteSnapshot}
            onExportBackup={handleExportBackup}
            isExportingBackup={isExportingBackup}
            onRequestRestoreBackup={handleRequestRestoreBackup}
            lastBackupAt={appSettings.lastBackupAt}
            autoBackupOnArchive={Boolean(appSettings.autoBackupOnArchive)}
            linkedBackupFileName={linkedBackupFile?.name ?? null}
            onDownloadedPDF={(label) =>
              showToast(`Slip gaji PDF ${label} berhasil diunduh`)
            }
            onSharedImage={(label, mode) =>
              showToast(
                mode === 'shared'
                  ? `Gambar slip gaji ${label} siap dibagikan`
                  : `Gambar slip gaji ${label} (.png) berhasil diunduh`
              )
            }
            onNavigateTab={handleNavigateTab}
            isDemoMode={isDemoMode}
            onLoadDemoSample={handleLoadDemoSample}
            onClearDemoSample={handleClearDemoSample}
            workflowCompletion={workflowCompletion}
          />
        )}

        {/* Fitur Lainnya: Simulasi Gaji, THR & Bonus PKWT */}
        {activeTab === 'simulasi' && (
          <SalarySimulatorPanel
            currentBaseSalary={baseSalary}
            currentFixedAllowances={fixedAllowances}
            currentCompanyBenefits={financials.byCategory.tunjangan_perusahaan}
            currentOvertimePay={financials.overtimePay}
            currentOvertimeConversionHours={overtimeResult.totalConversionHours}
            currentNetto={financials.totalNetto}
            activePTKP={activePTKP}
            hourlyDivisor={appSettings.overtimeDivisor}
            workDaysPerMonth={activeAbsenceDivisor}
            holidayMap={holidayMap}
          />
        )}

        {/* Fitur Lainnya: Kalender Shift & Tanggal Merah */}
        {activeTab === 'kalender' && (
          <ShiftHolidayCalendarPanel
            config={shiftCalendar}
            onChange={setShiftCalendar}
            overtimeByMonth={overtimeByMonth}
            payrollCutoffDay={appSettings.payrollCutoffDay}
            onRequestConfirm={setDeleteConfirm}
          />
        )}

        {/* Fitur Lainnya: Tabel UMK Realtime */}
        {activeTab === 'umk' && (
          <UmkTablePanel
            selectedWorkUmkId={selectedWorkUmkId}
            onChangeWorkUmkId={handleSelectWorkLocation}
            baseSalary={baseSalary}
          />
        )}

        {/* Fitur Lainnya: Perbandingan Slip Gaji Aplikasi vs HR (PDF) */}
        {activeTab === 'bandingkan' && (
          <PayslipComparisonPanel
            activeAppSource={activeAppSource}
            activePeriodLabel={periodLabel}
            snapshots={snapshots}
            payslipProfile={payslipProfile}
            holidayDates={holidayDateSet}
            hourlyDivisor={appSettings.overtimeDivisor}
            hrData={hrPayslipData}
            onChangeHrData={setHrPayslipData}
            hrComparisonsByMonth={hrComparisonsByMonth}
            onSaveMonthComparison={handleSaveMonthComparison}
            onDeleteMonthComparison={handleDeleteMonthComparison}
            initialSourceMonthKey={null}
            onConsumedInitialMonth={handleConsumedInitialMonth}
            isDemoMode={isDemoMode}
            onLoadDemoSample={handleLoadDemoSample}
            onClearDemoSample={handleClearDemoSample}
            onNavigateTab={handleNavigateTab}
            workflowCompletion={workflowCompletion}
            hideAmounts={isAmountsHidden}
            onShowToast={showToast}
          />
        )}

        {/* Fitur Lainnya: Pengaturan Aplikasi */}
        {activeTab === 'app_settings' && (
          <AppSettingsPanel
            settings={appSettings}
            onChangeSettings={setAppSettings}
            payslipProfile={payslipProfile}
            onChangePayslipProfile={setPayslipProfile}
            activePTKP={activePTKP}
            onChangePTKP={(nextPtkp) => {
              setDeductions((prev) =>
                prev.map((d) =>
                  d.type === 'pph21_ptkp' ? { ...d, ptkpStatus: nextPtkp } : d
                )
              );
              showToast(`Status PTKP diubah menjadi ${nextPtkp}`);
            }}
            selectedYear={effectiveUmkYear}
            selectedWorkUmkId={selectedWorkUmkId}
            onChangeWorkUmkId={handleSelectWorkLocation}
            baseSalary={baseSalary}
            onLockNow={() => {
              setIsHistoryUnlocked(false);
              setIsHistoryUnlockPromptOpen(false);
              pendingHistoryUnlockRef.current = null;
              if (appSettings.pinLockEnabled && appSettings.pinCode.length === 6) {
                setIsAppLocked(true);
              } else if (
                appSettings.pinLockHistory &&
                appSettings.pinCode.length === 6
              ) {
                setActiveTab('riwayat');
                showToast('Detail riwayat gaji bulanan dikunci dengan PIN');
              }
            }}
            onRequestDeletePin={() =>
              setDeleteConfirm({
                title: 'Hapus PIN Keamanan?',
                message:
                  'PIN 6 digit akan dihapus dan seluruh kunci PIN (pembukaan aplikasi & detail data per bulan) akan dinonaktifkan.',
                confirmLabel: 'Ya, Hapus PIN',
                tone: 'danger',
                onConfirm: () => {
                  setAppSettings((prev) => ({
                    ...prev,
                    pinCode: '',
                    pinLockEnabled: false,
                    pinLockHistory: false,
                    pinSecurityQuestion: '',
                    pinSecurityAnswerHash: '',
                    pinRecoveryCode: '',
                    biometricEnabled: false,
                    biometricCredentialId: '',
                  }));
                  setIsAppLocked(false);
                  setIsHistoryUnlocked(false);
                  setIsHistoryUnlockPromptOpen(false);
                  pendingHistoryUnlockRef.current = null;
                  showToast('PIN berhasil dihapus dan kunci dinonaktifkan');
                },
              })
            }
            onExportBackup={handleExportBackup}
            onShareBackup={handleShareBackup}
            isExportingBackup={isExportingBackup}
            onRequestRestoreBackup={handleRequestRestoreBackup}
            linkedBackupFile={linkedBackupFile}
            isAutoBackupFileSupported={isAutoBackupFileSupported}
            onLinkAutoBackupFile={handleLinkAutoBackupFile}
            onSyncAutoBackupFileNow={handleSyncAutoBackupFileNow}
            onUnlinkAutoBackupFile={handleUnlinkAutoBackupFile}
            isCheckingUpdate={isCheckingUpdate}
            updateCheckResult={updateCheckResult}
            onCheckForUpdate={handleManualCheckForUpdate}
            onOpenUpdateModal={() => setIsUpdateModalOpen(true)}
            onOpenNotificationHistory={() => setIsNotifHistoryOpen(true)}
            dataSummary={{
              archivedMonthsCount: snapshots.length,
              scheduledShiftsCount: Object.keys(shiftCalendar.shiftByDate || {}).length,
              overtimeLogsCount: Object.values(overtimeByMonth).reduce(
                (sum, cfg) => sum + (cfg.rows?.length || 0),
                0
              ),
            }}
            onRequestFactoryReset={() =>
              setDeleteConfirm({
                title: 'Reset Semua Pengaturan & Data?',
                message:
                  'Seluruh data gaji, lembur, riwayat bulanan, jadwal shift, dan pengaturan akan dikembalikan ke setelan awal, lalu Setup Awal akan ditampilkan.',
                confirmLabel: 'Ya, Reset Semua',
                tone: 'danger',
                onConfirm: () => performFactoryReset(),
              })
            }
            onOpenSetupWizard={() => setIsSetupModalOpen(true)}
            onOpenWelcomeScreen={() => setIsWelcomeOpen(true)}
            onReplaySplashScreen={() => setShowSplashScreen(true)}
            onOpenUpdatePreview={() => {
              if (updateCheckResult?.release) {
                setIsUpdatePreviewMode(false);
              } else {
                setIsUpdatePreviewMode(true);
              }
              setIsUpdateModalOpen(true);
            }}
            isDemoMode={isDemoMode}
            onLoadDemoSample={handleLoadDemoSample}
            onClearDemoSample={handleClearDemoSample}
            onResetSystemFlags={handleResetSystemFlags}
            isSimulatedDateActive={isSimulatedDateActive}
            activeDateLabel={activeDateLabel}
            effectiveUmkYear={effectiveUmkYear}
            getDeveloperStorageInfo={getDeveloperStorageInfo}
            getRawDebugJson={getRawDebugJson}
            onShowToast={showToast}
            focusedGroupRequest={settingsGroupRequest}
            onRegisterBackHandler={registerSettingsBackHandler}
          />
        )}
          </div>
        </main>
      </div>

      {/* Minimalist Expanding Active Pill Mobile Bottom Dock (Gaya 4 + Geser/Slide) */}
      <nav
        aria-label="Navigasi Cepat Bawah"
        className="fixed bottom-0 left-0 right-0 z-40 md:hidden px-3 pb-[calc(1rem+var(--app-safe-bottom))] pointer-events-none no-print"
      >
        <div
          onTouchStart={handleDockTouchStart}
          onTouchMove={handleDockTouchMove}
          onTouchEnd={handleDockTouchEnd}
          onTouchCancel={() => {
            dockTouchRef.current = null;
          }}
          className="pointer-events-auto mx-auto max-w-[400px] bg-white/15 backdrop-blur-lg backdrop-saturate-150 border border-white/45 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,0.65)] rounded-full p-1.5 flex items-center justify-between gap-1 touch-pan-y select-none"
        >
          {bottomNavItems.map((item) => {
            const Icon = item.icon;
            if (item.isActive) {
              return (
                <button
                  key={item.target}
                  type="button"
                  data-bottom-tab={item.target}
                  onClick={() => handleNavigateTab(item.target)}
                  aria-current="page"
                  aria-label={item.ariaLabel}
                  className="animate-pill-pop min-h-[46px] pl-1.5 pr-4 py-1.5 rounded-full bg-sky-600/75 backdrop-blur-sm text-white shadow-[0_4px_12px_-2px_rgba(2,132,199,0.4)] inline-flex items-center justify-center gap-2 transition-transform duration-150 active:scale-[0.97] shrink-0 cursor-pointer"
                >
                  <span className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-white" />
                  </span>
                  <span className="text-[13px] font-bold tracking-tight whitespace-nowrap">
                    {item.label}
                  </span>
                </button>
              );
            }

            return (
              <button
                key={item.target}
                type="button"
                data-bottom-tab={item.target}
                onClick={() => handleNavigateTab(item.target)}
                aria-label={item.ariaLabel}
                className="flex-1 min-w-[54px] min-h-[46px] px-1.5 py-1 rounded-full text-slate-900 hover:text-sky-700 hover:bg-white/30 active:scale-[0.95] flex flex-col items-center justify-center gap-0.5 transition-all duration-150 cursor-pointer"
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span className="text-[10px] font-medium leading-none tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Dedicated A4 Payslip Layout for Browser Print / Save as PDF */}
      <div className="hidden print:block">
        <PayslipDocument
          periodLabel={periodLabel}
          monthKey={monthKey}
          profile={payslipProfile}
          items={resolvedItems}
          deductions={resolvedDeductions}
          overtimeConfig={overtimeConfig}
          byCategory={financials.byCategory}
          baseSalary={baseSalary}
          fixedAllowances={fixedAllowances}
          fixedBase={financials.fixedBase}
          totalBruto={financials.totalBruto}
          taxableBruto={financials.taxableBruto}
          totalDeductions={financials.totalDeductions}
          totalNetto={financials.totalNetto}
          holidayDates={holidayDateSet}
        />
      </div>

      <PayslipPreviewModal
        isOpen={isPayslipModalOpen}
        onClose={() => setIsPayslipModalOpen(false)}
        onDownloaded={() =>
          showToast(`Slip gaji PDF ${periodLabel} berhasil diunduh`)
        }
        onSharedImage={(mode) =>
          showToast(
            mode === 'shared'
              ? `Gambar slip gaji ${periodLabel} siap dibagikan`
              : `Gambar slip gaji ${periodLabel} (.png) berhasil diunduh`
          )
        }
        onCompareWithHr={() => {
          setIsPayslipModalOpen(false);
          handleNavigateTab('bandingkan');
        }}
        periodLabel={periodLabel}
        monthKey={monthKey}
        profile={payslipProfile}
        items={resolvedItems}
        deductions={resolvedDeductions}
        overtimeConfig={overtimeConfig}
        byCategory={financials.byCategory}
        baseSalary={baseSalary}
        fixedAllowances={fixedAllowances}
        fixedBase={financials.fixedBase}
        totalBruto={financials.totalBruto}
        taxableBruto={financials.taxableBruto}
        totalDeductions={financials.totalDeductions}
        totalNetto={financials.totalNetto}
        holidayDates={holidayDateSet}
      />

      <AddIncomeModal
        isOpen={isAddModalOpen}
        selectedYear={effectiveUmkYear}
        selectedWorkUmkId={selectedWorkUmkId}
        baseSalary={baseSalary}
        onChangeWorkUmkId={handleSelectWorkLocation}
        onClose={() => setIsAddModalOpen(false)}
        onAdd={handleAddIncome}
      />

      <QuickShortcutsModal
        isOpen={isShortcutsModalOpen}
        config={quickShortcuts}
        onClose={() => setIsShortcutsModalOpen(false)}
        onSave={(next) => {
          setQuickShortcuts(next);
          showToast('Tata letak & kartu pintasan cepat berhasil disimpan');
        }}
      />

      <WelcomeScreenModal
        isOpen={!showSplashScreen && isWelcomeOpen && !isAppLocked}
        needsSetup={!appSettings.hasCompletedSetup}
        onContinueToSetup={() => {
          markWelcomeScreenSeen();
          hasPassedWelcomeRef.current = true;
          setIsWelcomeOpen(false);
          if (!appSettings.hasCompletedSetup) {
            setIsSetupModalOpen(true);
          }
        }}
      />

      {!showSplashScreen && isSetupModalOpen && (
        <InitialSetupModal
          isOpen={isSetupModalOpen}
          selectedYear={effectiveUmkYear}
          initialProfile={payslipProfile}
          initialWorkUmkId={selectedWorkUmkId}
          initialBaseSalary={baseSalary}
          initialItems={items}
          initialDeductions={deductions}
          initialShiftCalendar={shiftCalendar}
          initialSettings={appSettings}
          onSkip={() => {
            setAppSettings((prev) => ({ ...prev, hasCompletedSetup: true }));
            setIsSetupModalOpen(false);
            if (appSettings.notificationsEnabled) {
              void getNotificationPermissionStatus().then((status) => {
                if (status === 'prompt') {
                  void requestNotificationPermission().then((nextStatus) => {
                    if (nextStatus === 'granted') {
                      void syncScheduledReminders(appSettings, shiftCalendar);
                    }
                  });
                }
              });
            }
          }}
          onComplete={handleCompleteInitialSetup}
        />
      )}

      <ConfirmDeleteModal
        isOpen={Boolean(deleteConfirm)}
        title={deleteConfirm?.title ?? ''}
        message={deleteConfirm?.message ?? ''}
        itemName={deleteConfirm?.itemName}
        confirmLabel={deleteConfirm?.confirmLabel}
        tone={deleteConfirm?.tone}
        onCancel={() => setDeleteConfirm(null)}
        onConfirm={() => deleteConfirm?.onConfirm()}
      />

      <AppUpdateModal
        isOpen={isUpdateModalOpen}
        release={
          isUpdatePreviewMode
            ? previewUpdateRelease
            : updateCheckResult?.release ?? null
        }
        onClose={() => {
          setIsUpdateModalOpen(false);
          setIsUpdatePreviewMode(false);
        }}
        onSkipVersion={(releaseKey) => {
          if (isUpdatePreviewMode || releaseKey === 'dev-preview-release') {
            setIsUpdateModalOpen(false);
            setIsUpdatePreviewMode(false);
            showToast('Pratinjau popup update ditutup');
            return;
          }
          setAppSettings((prev) => ({
            ...prev,
            skippedUpdateKey: releaseKey,
          }));
          setIsUpdateModalOpen(false);
          showToast('Notifikasi untuk versi ini dilewati');
        }}
        onDownloadStarted={() =>
          showToast('Memulai unduhan pembaruan di dalam aplikasi...')
        }
      />

      <NotificationHistoryPage
        isOpen={isNotifHistoryOpen}
        history={notificationHistory}
        onClose={() => setIsNotifHistoryOpen(false)}
        onNavigateTab={(tab) => handleNavigateTab(tab)}
        onMarkRead={(id) =>
          setNotificationHistory(markNotificationHistoryRead(id))
        }
        onMarkAllRead={() =>
          setNotificationHistory(markAllNotificationHistoryRead())
        }
        onDeleteEntry={(id) =>
          setNotificationHistory(deleteNotificationHistoryEntry(id))
        }
        onClearAll={() => {
          setNotificationHistory(clearNotificationHistory());
          showToast('Riwayat notifikasi berhasil dibersihkan');
        }}
      />

      {(() => {
        const showAppLock =
          !showSplashScreen &&
          isAppLocked &&
          appSettings.pinLockEnabled &&
          appSettings.pinCode.length === 6;
        const showHistoryDetailPrompt =
          !showSplashScreen &&
          !showAppLock &&
          isHistoryUnlockPromptOpen &&
          activeTab === 'riwayat' &&
          appSettings.pinLockHistory &&
          appSettings.pinCode.length === 6 &&
          !isHistoryUnlocked;

        return (
          <PinLockOverlay
            key={showHistoryDetailPrompt ? 'history-detail-pin' : 'app-pin-lock'}
            isLocked={showAppLock || showHistoryDetailPrompt}
            expectedPin={appSettings.pinCode}
            biometricEnabled={Boolean(appSettings.biometricEnabled)}
            biometricCredentialId={appSettings.biometricCredentialId ?? ''}
            biometricIconMode={appSettings.biometricIconMode ?? 'auto'}
            securityQuestion={appSettings.pinSecurityQuestion}
            securityAnswerHash={appSettings.pinSecurityAnswerHash}
            recoveryCode={appSettings.pinRecoveryCode}
            title={
              showHistoryDetailPrompt
                ? 'Detail Riwayat Gaji Bulanan'
                : 'Masukkan Kode Sandi'
            }
            subtitle={
              showHistoryDetailPrompt
                ? 'Masukkan 6 digit PIN untuk melihat rincian mutasi bulan ini'
                : 'Masukkan 6 digit PIN untuk membuka Kalkulator GajiKu'
            }
            onUnlock={() => {
              if (showHistoryDetailPrompt) {
                setIsHistoryUnlocked(true);
                setIsHistoryUnlockPromptOpen(false);
                const cb = pendingHistoryUnlockRef.current;
                pendingHistoryUnlockRef.current = null;
                cb?.();
              } else {
                setIsAppLocked(false);
              }
            }}
            onCancel={
              showHistoryDetailPrompt
                ? () => {
                    pendingHistoryUnlockRef.current = null;
                    setIsHistoryUnlockPromptOpen(false);
                  }
                : undefined
            }
            onResetPinWithNewPin={(newPin, nextRecoveryCode) => {
              setAppSettings((prev) => ({
                ...prev,
                pinCode: newPin,
                pinRecoveryCode:
                  nextRecoveryCode ||
                  prev.pinRecoveryCode ||
                  generateRecoveryCode(),
              }));
              if (showHistoryDetailPrompt) {
                setIsHistoryUnlocked(true);
                setIsHistoryUnlockPromptOpen(false);
                const cb = pendingHistoryUnlockRef.current;
                pendingHistoryUnlockRef.current = null;
                cb?.();
              } else {
                setIsAppLocked(false);
              }
              showToast('PIN baru berhasil disimpan dan kunci dibuka');
            }}
            onWipeDataAndResetPin={() =>
              performFactoryReset(
                'Kunci PIN & data lokal direset. Pulihkan backup JSON jika diperlukan.'
              )
            }
          />
        );
      })()}

      {showSplashScreen && (
        <AppSplashScreen onFinish={() => setShowSplashScreen(false)} />
      )}

      {bottomBackupPopup && (
        <div
          id="manual-backup-bottom-popup"
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(5.75rem+var(--app-safe-bottom))] md:bottom-[calc(1.5rem+var(--app-safe-bottom))] left-1/2 -translate-x-1/2 z-[65] w-[calc(100%-2rem)] max-w-md no-print animate-toast-in"
        >
          <div
            className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl backdrop-blur-md text-xs font-medium ${
              bottomBackupPopup.isError
                ? 'bg-rose-50/95 text-rose-900 shadow-[0_12px_30px_-8px_rgba(225,29,72,0.22)]'
                : 'bg-white/95 text-slate-800 shadow-[0_12px_30px_-8px_rgba(15,23,42,0.18)]'
            }`}
          >
            <span
              className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                bottomBackupPopup.isError
                  ? 'bg-white text-rose-600'
                  : 'bg-sky-50 text-sky-600'
              }`}
              aria-hidden="true"
            >
              {bottomBackupPopup.isError ? (
                <AlertCircle className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
            </span>
            <span className="flex-1 leading-snug">{bottomBackupPopup.message}</span>
            <button
              type="button"
              onClick={() => setBottomBackupPopup(null)}
              aria-label="Tutup pemberitahuan"
              className={`p-1.5 -mr-1 rounded-lg transition-colors shrink-0 cursor-pointer ${
                bottomBackupPopup.isError
                  ? 'text-rose-500 hover:text-rose-800 hover:bg-rose-100/70'
                  : 'text-slate-400 hover:text-sky-800 hover:bg-sky-50'
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {showExitPopup && (
        <div
          id="double-back-exit-popup"
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(6rem+var(--app-safe-bottom))] md:bottom-[calc(1.75rem+var(--app-safe-bottom))] left-1/2 -translate-x-1/2 z-[95] w-[calc(100%-2.5rem)] max-w-xs no-print animate-toast-in"
        >
          <div className="flex items-center justify-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900/92 backdrop-blur-md text-white text-xs font-semibold shadow-[0_14px_34px_-10px_rgba(15,23,42,0.45)] border border-white/10">
            <LogOut className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
            <span className="leading-snug text-center">
              Tekan sekali lagi untuk keluar
            </span>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
