export type IncomeCategory =
  | 'gaji'
  | 'tunjangan'
  | 'tunjangan_perusahaan'
  | 'lembur'
  | 'bonus'
  | 'lainnya';

export type AppTab =
  | 'ringkasan'
  | 'pemasukan'
  | 'lembur'
  | 'potongan'
  | 'pengaturan'
  | 'riwayat'
  | 'simulasi'
  | 'kalender'
  | 'umk'
  | 'bandingkan'
  | 'app_settings';

export type ShiftCode = '' | 'shift_1' | 'shift_2' | 'shift_3' | 'ls_1' | 'ls_2' | 'off';

export type WorkingShiftCode = 'shift_1' | 'shift_2' | 'shift_3';

export interface ShiftRotationConfig {
  enabled: boolean;
  anchorMonday: string; // YYYY-MM-DD (Senin minggu acuan)
  anchorShift: WorkingShiftCode;
}

export interface HolidayEntry {
  date: string; // YYYY-MM-DD
  name: string;
  isNational?: boolean;
}

export interface ShiftCalendarConfig {
  shiftByDate: Record<string, Exclude<ShiftCode, ''>>;
  holidays: HolidayEntry[];
  rotation?: ShiftRotationConfig;
  isShiftLocked?: boolean;
}

export type OvertimeShiftType =
  | ''
  | 'longshift_day'
  | 'longshift_night'
  | 'overtime_shift_1'
  | 'overtime_shift_2'
  | 'overtime_shift_3'
  | 'backup_man_power'
  | 'overtime_holiday';

export type CompanyBenefitRule =
  | 'bpjs_jht_company'
  | 'bpjs_jkk_company'
  | 'bpjs_jkm_company'
  | 'bpjs_jp_company'
  | 'bpjs_kes_company';

export interface OvertimeRow {
  id: string;
  date: string; // YYYY-MM-DD or ''
  isHolidayOverride?: boolean;
  type: OvertimeShiftType;
  backupPersonName?: string;
  startTime: string; // HH:mm or ''
  endTime: string; // HH:mm or ''
  manualDuration?: number | null;
}

export interface IncomeItem {
  id: string;
  name: string;
  category: IncomeCategory;
  amount: number;
  enabled: boolean;
  isAutoOvertime?: boolean;
  autoRule?: CompanyBenefitRule;
  prorateByAttendance?: boolean;
  fullMonthlyAmount?: number;
  attendedDays?: number;
  prorateDivisorDays?: number;
  autoCutByAbsence?: boolean;
  extraUnattendedDays?: number;
  notes?: string;
}

export type PTKPStatus =
  | 'TK/0'
  | 'TK/1'
  | 'TK/2'
  | 'TK/3'
  | 'K/0'
  | 'K/1'
  | 'K/2'
  | 'K/3';

export interface DeductionItem {
  id: string;
  name: string;
  type: 'percentage' | 'fixed' | 'pph21_ptkp' | 'absence_daily';
  value: number;
  basis: 'gaji_pokok' | 'gaji_dan_transport' | 'gaji_tetap' | 'bruto';
  roleGroup?: 'perusahaan' | 'karyawan';
  maxWageCap?: number;
  ptkpStatus?: PTKPStatus;
  absenceDays?: number; // Cuti tidak dibayar (Unpaid Leave): memotong gaji & transport
  paidLeaveDays?: number; // Cuti dibayar (Annual Leave): tidak memotong gaji, hanya memotong transport
  workDaysPerMonth?: number;
  absenceDivisorMode?: 'cutoff_workdays' | 'cutoff_calendar' | 'manual';
  absenceBasisAmount?: number;
  enabled: boolean;
  notes?: string;
}

export interface OvertimeConfig {
  enabled: boolean;
  useAutoHourlyRate: boolean;
  includeFixedAllowancesInBase: boolean;
  customHourlyRate: number;
  rows: OvertimeRow[];
}

export interface MonthlySnapshot {
  id: string;
  monthKey: string; // YYYY-MM
  label: string;
  bruto: number;
  taxableBruto?: number;
  deductions: number;
  netto: number;
  overtimeTotal: number;
  bonusTotal: number;
  byCategory: Record<IncomeCategory, number>;
  itemCount: number;
  savedAt: string;
  isAutoSaved?: boolean;
  items?: IncomeItem[];
  deductionItems?: DeductionItem[];
  overtimeConfig?: OvertimeConfig;
}

export interface SnapshotEditSession {
  snapshotId: string;
  monthKey: string;
  label: string;
  isAutoSaved?: boolean;
  stashedDraft: {
    selectedMonth: number;
    selectedYear: number;
    items: IncomeItem[];
    deductions: DeductionItem[];
    overtimeConfig?: OvertimeConfig;
  };
}

export interface AllocationRule {
  needsPct: number;
  savingsPct: number;
  lifestylePct: number;
}

export interface PayslipProfile {
  companyName: string;
  employeeName: string;
  employeeId: string;
  jobTitle: string;
  department: string;
}

export interface AppSettings {
  hideAmountsByDefault: boolean;
  compactHistoryNumbers: boolean;
  showTodayShiftBanner: boolean;
  overtimeDivisor: number;
  paydayDay?: number;
  payrollCutoffDay: number;
  workDaysPerWeek: 5 | 6;
  pinLockEnabled: boolean;
  pinLockHistory: boolean;
  pinCode: string;
  pinSecurityQuestion?: string;
  pinSecurityAnswerHash?: string;
  pinRecoveryCode?: string;
  biometricEnabled?: boolean;
  biometricCredentialId?: string;
  biometricIconMode?: 'auto' | 'fingerprint' | 'face';
  autoLockMinutes?: 0 | 3 | 5 | 10;
  hasCompletedSetup?: boolean;
  includeCompanyBpjsInOut?: boolean;
  companyBpjsDefaultMigrated?: boolean;
  absenceTransportFormulaMigrated?: boolean;
  transportLeaveAutoMigrated?: boolean;
  quickShortcutsDefaultV2Migrated?: boolean;
  backupReminderIntervalDays?: 0 | 7 | 14 | 30;
  autoBackupOnArchive?: boolean;
  backupSaveToInternalStorage?: boolean;
  autoBackupToInternalStorage?: boolean;
  lastBackupAt?: string;
  backupReminderSnoozedUntil?: string;
  backupReminderBaselineAt?: string;
  autoCheckUpdates?: boolean;
  skippedUpdateKey?: string;
  notificationsEnabled?: boolean;
  notifyHolidayOvertime?: boolean;
  notifyWeekendOvertime?: boolean;
  notifyCutoffReminder?: boolean;
  cutoffReminderDaysBefore?: 1 | 2 | 3 | 5;
  reminderTimeMode?: 'follow_shift' | 'custom';
  reminderTimeHour?: number;
  developerOptionsEnabled?: boolean;
  developerSimulatedDate?: string;
}

export type ComparisonBucketKey =
  | 'gaji_pokok'
  | 'tunjangan'
  | 'lembur'
  | 'bonus'
  | 'tunjangan_perusahaan'
  | 'potongan_bpjs_karyawan'
  | 'potongan_bpjs_kes'
  | 'potongan_bpjs_jht'
  | 'potongan_bpjs_jp'
  | 'potongan_pph21'
  | 'potongan_perusahaan'
  | 'potongan_absensi_lainnya';

export interface HrPayslipLineItem {
  id: string;
  label: string;
  amount: number;
  bucket: ComparisonBucketKey;
  side: 'income' | 'deduction';
  rawLine?: string;
}

export interface HrOvertimeLineItem {
  id: string;
  dateText: string;
  normalizedDate?: string;
  label: string;
  workHours?: string;
  durationHours: number | null;
  conversionHours: number | null;
  amount: number;
}

export interface HrPayslipData {
  fileName: string;
  pageCount: number;
  uploadedAt: string;
  detectedPeriod?: string;
  detectedEmployeeName?: string;
  detectedEmployeeId?: string;
  detectedCompanyName?: string;
  detectedOvertimeHours?: number;
  detectedOvertimeConversionHours?: number;
  detectedOvertimeHourlyRate?: number;
  overtimeRows?: HrOvertimeLineItem[];
  manualOvertimeHoursOverride?: number | null;
  manualOvertimeConversionOverride?: number | null;
  manualOvertimeRateOverride?: number | null;
  items: HrPayslipLineItem[];
  parsedSummaryBruto: number | null;
  parsedSummaryDeductions: number | null;
  parsedSummaryNetto: number | null;
  useManualSummaryOverride?: boolean;
  manualBrutoOverride?: number | null;
  manualDeductionsOverride?: number | null;
  manualNettoOverride?: number | null;
  rawLines: string[];
}

export interface HrComparisonHistoryRecord {
  monthKey: string;
  periodLabel: string;
  sourceType: 'active' | 'snapshot';
  snapshotId?: string;
  hrData: HrPayslipData;
  appBruto: number;
  appDeductions: number;
  appNetto: number;
  hrBruto: number;
  hrDeductions: number;
  hrNetto: number;
  brutoDiff: number;
  deductionsDiff: number;
  nettoDiff: number;
  matchedCount: number;
  discrepancyCount: number;
  updatedAt: string;
}

export type QuickShortcutActionType =
  | 'navigate'
  | 'open_payslip'
  | 'save_month'
  | 'toggle_privacy'
  | 'open_setup';

export type QuickShortcutIconKey =
  | 'clock'
  | 'calculator'
  | 'gift'
  | 'calendar'
  | 'table'
  | 'history'
  | 'sliders'
  | 'settings'
  | 'scale'
  | 'file_text'
  | 'bookmark'
  | 'wallet'
  | 'receipt'
  | 'eye'
  | 'user_check'
  | 'briefcase'
  | 'shield'
  | 'trending_up'
  | 'star';

export type QuickShortcutLayout = 'grid_4' | 'grid_3' | 'cards_2' | 'list';

export interface QuickShortcutItem {
  id: string;
  label: string;
  description?: string;
  icon: QuickShortcutIconKey;
  actionType: QuickShortcutActionType;
  tab?: AppTab;
  targetId?: string;
  isCustom?: boolean;
}

export interface QuickShortcutsConfig {
  layout: QuickShortcutLayout;
  items: QuickShortcutItem[];
}


