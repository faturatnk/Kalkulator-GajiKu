import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BellRing,
  BookOpen,
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Code2,
  Compass,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  Fingerprint,
  FlaskConical,
  FolderSync,
  HardDrive,
  HardDriveDownload,
  HardDriveUpload,
  HelpCircle,
  KeyRound,
  Lock,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  ScanFace,
  Send,
  Share2,
  Shield,
  Sparkles,
  Trash2,
  Unlink,
  UserRound,
} from 'lucide-react';
import { useScrollLock } from '../hooks/useScrollLock';
import {
  AppSettings,
  AppTab,
  PTKPStatus,
  PayslipProfile,
} from '../types/income';
import { PTKP_OPTIONS, formatIDR } from '../utils/formatters';
import {
  LinkedAutoBackupFileInfo,
  formatLastBackupSummary,
} from '../utils/autoBackupFile';
import { isCapacitorNative } from '../utils/nativeFileDownload';
import {
  PRESET_SECURITY_QUESTIONS,
  generateRecoveryCode,
  hashSecurityAnswer,
} from '../utils/pinRecovery';
import {
  APP_CURRENT_VERSION,
  AppUpdateCheckResult,
} from '../utils/appUpdateChecker';
import {
  NotificationHistoryCategory,
  NotificationPermissionState,
  appendNotificationHistoryEntry,
  getNotificationPermissionStatus,
  readNotificationHistory,
  requestNotificationPermission,
  showSystemNotification,
  supportsNativeReminderNotifications,
  syncNativeNotificationHistory,
} from '../utils/reminderNotifications';
import { getUmkDatasetForYear } from '../data/umkData';
import {
  BiometricIconMode,
  BiometricSupportStatus,
  checkBiometricSupport,
  detectBiometricModalityWeb,
  getBiometricLabel,
  registerBiometricCredential,
  resolveBiometricModality,
} from '../utils/biometricAuth';
import { ThemedSelect } from './ThemedSelect';

export interface SettingsDataSummary {
  archivedMonthsCount: number;
  scheduledShiftsCount: number;
  overtimeLogsCount: number;
}

export interface DeveloperStorageEntry {
  key: string;
  bytes: number;
}

export interface DeveloperStorageInfo {
  totalBytes: number;
  keyCount: number;
  entries: DeveloperStorageEntry[];
}

function formatBytesReadable(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function maskRecoveryCode(code: string): string {
  return code
    .split('-')
    .map((part, idx) => (idx === 0 ? part : '•'.repeat(part.length)))
    .join('-');
}

interface AppSettingsPanelProps {
  settings: AppSettings;
  onChangeSettings: (next: AppSettings) => void;
  payslipProfile: PayslipProfile;
  onChangePayslipProfile: (next: PayslipProfile) => void;
  activePTKP: PTKPStatus;
  onChangePTKP: (ptkp: PTKPStatus) => void;
  selectedYear?: number;
  selectedWorkUmkId: string;
  onChangeWorkUmkId: (id: string) => void;
  baseSalary: number;
  onLockNow: () => void;
  onRequestDeletePin: () => void;
  onExportBackup: () => void;
  onShareBackup?: () => void;
  isExportingBackup?: boolean;
  onRequestRestoreBackup: (rawData: unknown, fileName: string) => void;
  onRequestFactoryReset: () => void;
  onOpenSetupWizard?: () => void;
  onOpenWelcomeScreen?: () => void;
  onReplaySplashScreen?: () => void;
  onOpenUpdatePreview?: () => void;
  isDemoMode?: boolean;
  onLoadDemoSample?: () => void;
  onClearDemoSample?: () => void;
  onResetSystemFlags?: () => void;
  isSimulatedDateActive?: boolean;
  activeDateLabel?: string;
  effectiveUmkYear?: number;
  getDeveloperStorageInfo?: () => DeveloperStorageInfo;
  getRawDebugJson?: () => string;
  onOpenNotificationHistory?: () => void;
  onShowToast: (msg: string) => void;
  linkedBackupFile?: LinkedAutoBackupFileInfo | null;
  isAutoBackupFileSupported?: boolean;
  onLinkAutoBackupFile?: () => Promise<void> | void;
  onSyncAutoBackupFileNow?: () => Promise<void> | void;
  onUnlinkAutoBackupFile?: () => Promise<void> | void;
  isCheckingUpdate?: boolean;
  updateCheckResult?: AppUpdateCheckResult | null;
  onCheckForUpdate?: () => Promise<void> | void;
  onOpenUpdateModal?: () => void;
  dataSummary?: SettingsDataSummary;
  focusedGroupRequest?: { groupId: SettingsGroupId; nonce: number } | null;
  onRegisterBackHandler?: (handler: (() => boolean) | null) => void;
}

export type SettingsGroupId =
  | 'profile'
  | 'payroll'
  | 'display'
  | 'notifications'
  | 'security'
  | 'backup'
  | 'app'
  | 'developer';

interface TestNotificationPreset {
  key: string;
  label: string;
  badgeLabel: string;
  badgeClass: string;
  category: NotificationHistoryCategory;
  title: string;
  body: string;
  targetTab: AppTab;
  targetTabLabel: string;
  shiftShort?: string;
}

const PAYDAY_OPTIONS = [
  { value: 'auto', label: 'Mengikuti akhir tanggal cut-off' },
  ...Array.from({ length: 31 }, (_, i) => {
    const d = i + 1;
    return {
      value: String(d),
      label: d >= 29 ? `Tanggal ${d} (akhir bulan jika lebih pendek)` : `Tanggal ${d}`,
    };
  }),
];

const CUTOFF_OPTIONS = [
  {
    value: '1',
    label: 'Tanggal 1 – Akhir Bulan (contoh: 1 Nov – 30 Nov)',
  },
  {
    value: '16',
    label: 'Tanggal 16 – 15 (contoh: 16 Okt – 15 Nov)',
  },
  {
    value: 'custom',
    label: 'Lainnya (input manual)',
  },
];

function getCutoffExampleText(day: number): string {
  if (day <= 1) {
    return 'Periode aktif: Tgl 1 – Akhir Bulan (contoh: 1 Nov – 30 Nov)';
  }
  const endDay = day - 1;
  return `Periode aktif: Tgl ${day} – ${endDay} (contoh: ${day} Okt – ${endDay} Nov)`;
}

const DIVISOR_PRESETS = [
  { value: 173, label: '1/173 (Standar Depnaker)' },
  { value: 160, label: '1/160' },
  { value: 184, label: '1/184' },
  { value: 200, label: '1/200' },
];

interface ToggleRowProps {
  id: string;
  title: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  icon?: React.ReactNode;
  disabled?: boolean;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  id,
  title,
  description,
  checked,
  onChange,
  icon,
  disabled = false,
}) => (
  <div className="py-3.5 flex items-start justify-between gap-4">
    <label
      htmlFor={id}
      className={`min-w-0 flex-1 ${disabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
    >
      <div className="flex items-center gap-1.5">
        {icon}
        <p className="text-[13.5px] font-semibold text-slate-900">{title}</p>
      </div>
      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{description}</p>
    </label>
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 disabled:opacity-50 disabled:cursor-not-allowed mt-0.5 ${
        checked ? 'bg-sky-600 border-sky-600' : 'bg-slate-200 border-slate-300'
      }`}
    >
      <span
        className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-5.5' : 'translate-x-0.5'
        }`}
      />
    </button>
  </div>
);

interface SettingsGroupProps {
  id: SettingsGroupId;
  title: string;
  summary: string;
  summaryHighlight?: boolean;
  icon: React.ReactNode;
  activeGroupId: SettingsGroupId | null;
  onOpen: (id: SettingsGroupId) => void;
  onClose: () => void;
  children: React.ReactNode;
}

const SettingsGroup: React.FC<SettingsGroupProps> = ({
  id,
  title,
  summary,
  summaryHighlight = false,
  icon,
  activeGroupId,
  onOpen,
  onClose,
  children,
}) => {
  const buttonId = `settings-group-btn-${id}`;
  const isListView = activeGroupId === null;
  const isSelected = activeGroupId === id;

  if (isListView) {
    return (
      <section aria-labelledby={buttonId} className="bg-white">
        <button
          id={buttonId}
          type="button"
          onClick={() => onOpen(id)}
          className="w-full min-h-[72px] px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-3.5 text-left transition-colors cursor-pointer hover:bg-sky-50/40 active:bg-sky-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-500/40"
        >
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              {icon}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-[14.5px] sm:text-[15px] font-semibold text-slate-900 leading-snug">
                {title}
              </h2>
              <p
                className={`text-xs mt-0.5 truncate tabular-nums ${
                  summaryHighlight ? 'font-semibold text-sky-700' : 'text-slate-500'
                }`}
              >
                {summary}
              </p>
            </div>
          </div>
        </button>
      </section>
    );
  }

  if (!isSelected || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      id={`settings-page-${id}`}
      role="dialog"
      aria-modal="true"
      aria-label={`Pengaturan ${title}`}
      className="fixed inset-0 z-[45] bg-white flex flex-col overflow-hidden no-print"
    >
      <header className="sticky top-0 z-10 shrink-0 bg-white pt-[var(--app-safe-top)] border-b border-slate-100">
        <div className="min-h-[56px] sm:min-h-[60px] px-2 sm:px-5 lg:px-8 flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Kembali ke Pengaturan"
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl text-slate-700 hover:text-sky-700 hover:bg-sky-50/80 active:bg-sky-100/70 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span className="w-8 h-8 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              {icon}
            </span>
            <h1 className="font-display text-[15px] sm:text-base font-bold text-slate-900 truncate leading-tight">
              {title}
            </h1>
          </div>
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-white">
        <div className="w-full px-4 sm:px-6 lg:px-8 py-5 pb-[calc(3rem+var(--app-safe-bottom))]">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
};

export const AppSettingsPanel: React.FC<AppSettingsPanelProps> = ({
  settings,
  onChangeSettings,
  payslipProfile,
  onChangePayslipProfile,
  activePTKP,
  onChangePTKP,
  selectedYear = 2026,
  selectedWorkUmkId,
  onChangeWorkUmkId,
  baseSalary,
  onLockNow,
  onRequestDeletePin,
  onExportBackup,
  onShareBackup,
  isExportingBackup = false,
  onRequestRestoreBackup,
  onRequestFactoryReset,
  onOpenSetupWizard,
  onOpenWelcomeScreen,
  onReplaySplashScreen,
  onOpenUpdatePreview,
  isDemoMode = false,
  onLoadDemoSample,
  onClearDemoSample,
  onResetSystemFlags,
  isSimulatedDateActive = false,
  activeDateLabel,
  effectiveUmkYear,
  getDeveloperStorageInfo,
  getRawDebugJson,
  onOpenNotificationHistory,
  onShowToast,
  linkedBackupFile,
  isAutoBackupFileSupported,
  onLinkAutoBackupFile,
  onSyncAutoBackupFileNow,
  onUnlinkAutoBackupFile,
  isCheckingUpdate = false,
  updateCheckResult = null,
  onCheckForUpdate,
  onOpenUpdateModal,
  dataSummary,
  focusedGroupRequest = null,
  onRegisterBackHandler,
}) => {
  const [activeGroupId, setActiveGroupId] = useState<SettingsGroupId | null>(
    () => focusedGroupRequest?.groupId ?? null
  );
  useScrollLock(activeGroupId !== null);

  const [pinDraft, setPinDraft] = useState(
    settings.pinCode?.length === 6 ? settings.pinCode : ''
  );
  const initialQuestion = settings.pinSecurityQuestion?.trim() || '';
  const isPresetInitial = (PRESET_SECURITY_QUESTIONS as readonly string[]).includes(
    initialQuestion
  );
  const [selectedSecurityQuestion, setSelectedSecurityQuestion] =
    useState<string>(() =>
      initialQuestion
        ? isPresetInitial
          ? initialQuestion
          : 'custom'
        : PRESET_SECURITY_QUESTIONS[0]
    );
  const [customSecurityQuestion, setCustomSecurityQuestion] = useState<string>(
    () => (initialQuestion && !isPresetInitial ? initialQuestion : '')
  );
  const [securityAnswerDraft, setSecurityAnswerDraft] = useState('');
  const [showSecurityAnswer, setShowSecurityAnswer] = useState(false);
  const [isPinRecoveryOpen, setIsPinRecoveryOpen] = useState(false);
  const [showRecoveryCode, setShowRecoveryCode] = useState(false);
  const [copiedRecoveryCode, setCopiedRecoveryCode] = useState(false);
  const [isCustomCutoff, setIsCustomCutoff] = useState<boolean>(
    settings.payrollCutoffDay !== 1 && settings.payrollCutoffDay !== 16
  );
  const [customCutoffDraft, setCustomCutoffDraft] = useState<string>(
    String(settings.payrollCutoffDay || 25)
  );
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [notifPermStatus, setNotifPermStatus] =
    useState<NotificationPermissionState>('prompt');
  const [testingNotifKey, setTestingNotifKey] = useState<string | null>(null);
  const [sentNotifKeys, setSentNotifKeys] = useState<Record<string, boolean>>({});
  const [storageInfo, setStorageInfo] = useState<DeveloperStorageInfo | null>(null);
  const [copiedDiag, setCopiedDiag] = useState(false);
  const [showRawJson, setShowRawJson] = useState(false);
  const [rawJsonText, setRawJsonText] = useState('');
  const [copiedRawJson, setCopiedRawJson] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const devTapCountRef = useRef<number>(0);
  const devTapResetTimerRef = useRef<number | null>(null);
  const hasPushedGroupHistoryRef = useRef<boolean>(false);
  const isNativeApp = isCapacitorNative();

  useEffect(() => {
    return () => {
      if (devTapResetTimerRef.current !== null) {
        window.clearTimeout(devTapResetTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    const refreshPerm = () => {
      void getNotificationPermissionStatus().then((status) => {
        if (active) setNotifPermStatus(status);
      });
    };
    refreshPerm();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshPerm();
      }
    };
    window.addEventListener('focus', refreshPerm);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshPerm);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const [biometricStatus, setBiometricStatus] = useState<BiometricSupportStatus>(
    () => ({
      supported: false,
      modality: detectBiometricModalityWeb(),
      source: 'web',
    })
  );
  const [isUpdatingBiometric, setIsUpdatingBiometric] = useState(false);

  useEffect(() => {
    setPinDraft(settings.pinCode?.length === 6 ? settings.pinCode : '');
  }, [settings.pinCode]);

  useEffect(() => {
    let active = true;
    void checkBiometricSupport().then((status) => {
      if (active) setBiometricStatus(status);
    });
    return () => {
      active = false;
    };
  }, [activeGroupId]);

  useEffect(() => {
    if (activeGroupId !== 'developer' || !settings.developerOptionsEnabled) return;
    if (getDeveloperStorageInfo) {
      setStorageInfo(getDeveloperStorageInfo());
    }
    if (showRawJson && getRawDebugJson) {
      setRawJsonText(getRawDebugJson());
    }
  }, [
    activeGroupId,
    settings.developerOptionsEnabled,
    showRawJson,
    getDeveloperStorageInfo,
    getRawDebugJson,
  ]);

  useEffect(() => {
    if (!focusedGroupRequest?.groupId) return;
    setActiveGroupId(focusedGroupRequest.groupId);
  }, [focusedGroupRequest]);

  useEffect(() => {
    if (!activeGroupId) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const hasSelectOpen = Boolean(
          document.querySelector('[data-themed-select-portal="true"]')
        );
        if (!hasSelectOpen) {
          closeGroup();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeGroupId]);

  useEffect(() => {
    if (isNativeApp) return;
    if (activeGroupId && !hasPushedGroupHistoryRef.current) {
      window.history.pushState(
        { ...(window.history.state || {}), kgSettingsGroup: activeGroupId },
        ''
      );
      hasPushedGroupHistoryRef.current = true;
    }
  }, [activeGroupId, isNativeApp]);

  useEffect(() => {
    if (isNativeApp) return;
    const handlePopState = () => {
      if (hasPushedGroupHistoryRef.current) {
        hasPushedGroupHistoryRef.current = false;
        setActiveGroupId(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isNativeApp]);

  useEffect(() => {
    if (!onRegisterBackHandler) return;
    onRegisterBackHandler(() => {
      const hasSelectOpen = Boolean(
        document.querySelector('[data-themed-select-portal="true"]')
      );
      if (hasSelectOpen) {
        window.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
        );
        return true;
      }
      if (activeGroupId !== null) {
        setActiveGroupId(null);
        return true;
      }
      return false;
    });
    return () => {
      onRegisterBackHandler(null);
    };
  }, [activeGroupId, onRegisterBackHandler]);

  useEffect(() => {
    const q = settings.pinSecurityQuestion?.trim() || '';
    if (!q) return;
    if ((PRESET_SECURITY_QUESTIONS as readonly string[]).includes(q)) {
      setSelectedSecurityQuestion(q);
    } else {
      setSelectedSecurityQuestion('custom');
      setCustomSecurityQuestion(q);
    }
  }, [settings.pinSecurityQuestion]);

  useEffect(() => {
    const isCustom =
      settings.payrollCutoffDay !== 1 && settings.payrollCutoffDay !== 16;
    setIsCustomCutoff(isCustom);
    setCustomCutoffDraft(String(settings.payrollCutoffDay || 25));
  }, [settings.payrollCutoffDay]);

  const openGroup = (id: SettingsGroupId) => {
    setActiveGroupId(id);
  };

  const closeGroup = () => {
    setActiveGroupId(null);
    if (!isNativeApp && hasPushedGroupHistoryRef.current) {
      hasPushedGroupHistoryRef.current = false;
      window.history.back();
    }
  };

  const handleVersionTap = () => {
    if (settings.developerOptionsEnabled) {
      setActiveGroupId('developer');
      onShowToast('Opsi Pengembang sudah aktif');
      return;
    }

    if (devTapResetTimerRef.current !== null) {
      window.clearTimeout(devTapResetTimerRef.current);
    }

    const nextCount = devTapCountRef.current + 1;
    devTapCountRef.current = nextCount;
    const remaining = 7 - nextCount;

    if (remaining <= 0) {
      devTapCountRef.current = 0;
      devTapResetTimerRef.current = null;
      onChangeSettings({
        ...settings,
        developerOptionsEnabled: true,
      });
      setActiveGroupId('developer');
      onShowToast('Opsi Pengembang berhasil dibuka');
      return;
    }

    if (remaining <= 4) {
      onShowToast(`Ketuk ${remaining} kali lagi untuk membuka Opsi Pengembang`);
    }

    devTapResetTimerRef.current = window.setTimeout(() => {
      devTapCountRef.current = 0;
      devTapResetTimerRef.current = null;
    }, 3500);
  };

  const updateSetting = <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K]
  ) => {
    onChangeSettings({
      ...settings,
      [key]: value,
    });
  };

  const updateProfileField = (field: keyof PayslipProfile, value: string) => {
    onChangePayslipProfile({
      ...payslipProfile,
      [field]: value,
    });
  };

  const resolveEffectiveQuestion = (): string => {
    if (selectedSecurityQuestion === 'custom') {
      return customSecurityQuestion.trim();
    }
    return selectedSecurityQuestion.trim();
  };

  const handleToggleAppPinLock = (enabled: boolean) => {
    if (enabled) {
      const cleaned = pinDraft.replace(/\D/g, '').slice(0, 6);
      if (cleaned.length !== 6) {
        onShowToast(
          'Masukkan 6 digit angka PIN terlebih dahulu sebelum mengaktifkan kunci aplikasi'
        );
        return;
      }
      onChangeSettings({
        ...settings,
        pinLockEnabled: true,
        pinCode: cleaned,
        pinRecoveryCode: settings.pinRecoveryCode || generateRecoveryCode(),
      });
      onShowToast('Kunci PIN aplikasi 6 digit diaktifkan');
    } else {
      onChangeSettings({
        ...settings,
        pinLockEnabled: false,
      });
      onShowToast('Kunci PIN pembukaan aplikasi dinonaktifkan');
    }
  };

  const handleToggleHistoryPinLock = (enabled: boolean) => {
    if (enabled) {
      const cleaned = pinDraft.replace(/\D/g, '').slice(0, 6);
      if (cleaned.length !== 6) {
        onShowToast(
          'Masukkan 6 digit angka PIN terlebih dahulu sebelum mengunci detail data per bulan'
        );
        return;
      }
      onChangeSettings({
        ...settings,
        pinLockHistory: true,
        pinCode: cleaned,
        pinRecoveryCode: settings.pinRecoveryCode || generateRecoveryCode(),
      });
      onShowToast('Kunci PIN untuk detail data per bulan diaktifkan');
    } else {
      onChangeSettings({
        ...settings,
        pinLockHistory: false,
      });
      onShowToast('Kunci PIN untuk detail data per bulan dinonaktifkan');
    }
  };

  const handleToggleBiometric = async (enabled: boolean) => {
    if (isUpdatingBiometric) return;
    if (!enabled) {
      onChangeSettings({
        ...settings,
        biometricEnabled: false,
        biometricCredentialId: '',
      });
      onShowToast('Buka kunci biometrik dinonaktifkan');
      return;
    }

    const cleanedPin =
      settings.pinCode?.length === 6
        ? settings.pinCode
        : pinDraft.replace(/\D/g, '').slice(0, 6);
    if (cleanedPin.length !== 6) {
      onShowToast(
        'Simpan PIN 6 digit terlebih dahulu sebelum mengaktifkan buka kunci biometrik'
      );
      return;
    }

    setIsUpdatingBiometric(true);
    try {
      const res = await registerBiometricCredential(
        payslipProfile.employeeName || 'Pengguna Kalkulator GajiKu',
        settings.biometricIconMode ?? 'auto'
      );
      if (!res.ok || !res.credentialId) {
        onShowToast(
          res.errorMessage ||
            'Gagal mengaktifkan biometrik pada perangkat ini'
        );
        return;
      }
      const nextModality = resolveBiometricModality(
        res.modality ?? biometricStatus.modality,
        settings.biometricIconMode ?? 'auto'
      );
      setBiometricStatus((prev) => ({
        ...prev,
        supported: true,
        modality: res.modality ?? prev.modality,
      }));
      onChangeSettings({
        ...settings,
        pinCode: cleanedPin,
        pinRecoveryCode: settings.pinRecoveryCode || generateRecoveryCode(),
        biometricEnabled: true,
        biometricCredentialId: res.credentialId,
        biometricIconMode: settings.biometricIconMode ?? 'auto',
      });
      onShowToast(
        `Buka kunci dengan ${getBiometricLabel(nextModality)} berhasil diaktifkan`
      );
    } finally {
      setIsUpdatingBiometric(false);
    }
  };

  const handleSavePinCode = () => {
    const cleaned = pinDraft.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      onShowToast('PIN harus terdiri dari tepat 6 digit angka');
      return;
    }
    const enableAppByDefault =
      !settings.pinLockEnabled && !settings.pinLockHistory
        ? true
        : settings.pinLockEnabled;
    const nextRecoveryCode = settings.pinRecoveryCode || generateRecoveryCode();
    const effectiveQuestion = resolveEffectiveQuestion();
    const trimmedAnswerHash = securityAnswerDraft.trim()
      ? hashSecurityAnswer(securityAnswerDraft)
      : '';

    onChangeSettings({
      ...settings,
      pinCode: cleaned,
      pinLockEnabled: enableAppByDefault,
      pinRecoveryCode: nextRecoveryCode,
      ...(effectiveQuestion && trimmedAnswerHash
        ? {
            pinSecurityQuestion: effectiveQuestion,
            pinSecurityAnswerHash: trimmedAnswerHash,
          }
        : {}),
    });
    if (trimmedAnswerHash) {
      setSecurityAnswerDraft('');
    }
    onShowToast(
      settings.pinRecoveryCode
        ? 'PIN 6 digit berhasil disimpan'
        : 'PIN 6 digit & kode pemulihan berhasil disimpan — catat kode pemulihan di bawah'
    );
  };

  const handleSaveSecurityQuestion = () => {
    const effectiveQuestion = resolveEffectiveQuestion();
    if (!effectiveQuestion) {
      onShowToast('Pilih atau tuliskan pertanyaan keamanan terlebih dahulu');
      return;
    }
    const answerHash = hashSecurityAnswer(securityAnswerDraft);
    if (!answerHash) {
      onShowToast('Masukkan jawaban pertanyaan keamanan terlebih dahulu');
      return;
    }
    onChangeSettings({
      ...settings,
      pinSecurityQuestion: effectiveQuestion,
      pinSecurityAnswerHash: answerHash,
      pinRecoveryCode: settings.pinRecoveryCode || generateRecoveryCode(),
    });
    setSecurityAnswerDraft('');
    onShowToast('Pertanyaan keamanan untuk pemulihan PIN berhasil disimpan');
  };

  const handleCopyRecoveryCode = () => {
    if (!settings.pinRecoveryCode) return;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(settings.pinRecoveryCode);
    }
    setCopiedRecoveryCode(true);
    onShowToast('Kode pemulihan PIN berhasil disalin');
    window.setTimeout(() => setCopiedRecoveryCode(false), 2000);
  };

  const handleRegenerateRecoveryCode = () => {
    const nextCode = generateRecoveryCode();
    onChangeSettings({
      ...settings,
      pinRecoveryCode: nextCode,
    });
    setCopiedRecoveryCode(false);
    onShowToast('Kode pemulihan baru dibuat — pastikan Anda menyimpannya');
  };

  const handleRestoreFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setRestoreError(null);
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      onRequestRestoreBackup(parsed, file.name);
    } catch {
      setRestoreError(
        'File backup tidak valid. Pastikan Anda memilih file .json hasil backup dari Kalkulator GajiKu.'
      );
    }
  };

  const umkDatasetForYear = getUmkDatasetForYear(selectedYear);

  const umkOptions = [
    { value: '', label: 'Belum ditentukan' },
    ...umkDatasetForYear.map((u) => ({
      value: u.id,
      label: `${u.region} (${u.province})`,
    })),
  ];

  const estimatedHourlyRate =
    baseSalary > 0 && settings.overtimeDivisor > 0
      ? Math.round(baseSalary / settings.overtimeDivisor)
      : 0;

  const cutoffSelectValue = isCustomCutoff
    ? 'custom'
    : settings.payrollCutoffDay === 16
    ? '16'
    : '1';

  const handleCutoffSelectChange = (val: string) => {
    if (val === 'custom') {
      setIsCustomCutoff(true);
      const nextManual =
        settings.payrollCutoffDay !== 1 && settings.payrollCutoffDay !== 16
          ? settings.payrollCutoffDay
          : 25;
      setCustomCutoffDraft(String(nextManual));
      updateSetting('payrollCutoffDay', nextManual);
    } else {
      setIsCustomCutoff(false);
      const numVal = Number(val);
      setCustomCutoffDraft(String(numVal));
      updateSetting('payrollCutoffDay', numVal);
    }
  };

  // Ringkasan status 1 baris untuk setiap kelompok (tanpa pill, menggunakan pemisah '·')
  const profileParts = [
    payslipProfile.employeeName.trim(),
    payslipProfile.companyName.trim(),
    payslipProfile.jobTitle.trim(),
  ].filter(Boolean);
  const profileSummary =
    profileParts.length > 0
      ? profileParts.join(' · ')
      : 'Belum diisi · Digunakan pada header slip gaji PDF';

  const selectedUmk = umkDatasetForYear.find((u) => u.id === selectedWorkUmkId);
  const payrollSummaryParts = [
    settings.paydayDay ? `Gajian Tgl ${settings.paydayDay}` : null,
    `Cut-Off Tgl ${settings.payrollCutoffDay}`,
    `1/${settings.overtimeDivisor}`,
    `${settings.workDaysPerWeek} Hari Kerja`,
    activePTKP,
    selectedUmk ? selectedUmk.region : null,
  ].filter(Boolean);
  const payrollSummary = payrollSummaryParts.join(' · ');

  const displaySummary = [
    settings.hideAmountsByDefault ? 'Privasi Aktif' : 'Nominal Terbuka',
    settings.compactHistoryNumbers ? 'Format Singkat' : 'Format Lengkap',
    settings.showTodayShiftBanner ? 'Banner Shift Aktif' : 'Banner Shift Nonaktif',
  ].join(' · ');

  const activeNotifTypes: string[] = [];
  if (settings.notifyHolidayOvertime !== false) activeNotifTypes.push('Libur Nasional');
  if (settings.notifyWeekendOvertime !== false) activeNotifTypes.push('Akhir Pekan');
  if (settings.notifyCutoffReminder !== false) {
    activeNotifTypes.push(`Cut-Off H-${settings.cutoffReminderDaysBefore ?? 3}`);
  }
  const isFollowShiftReminder = settings.reminderTimeMode !== 'custom';
  const reminderHourLabel = isFollowShiftReminder
    ? 'Sesuai Jam Shift'
    : `${String(settings.reminderTimeHour ?? 8).padStart(2, '0')}.00`;
  const notificationsSummary = settings.notificationsEnabled
    ? activeNotifTypes.length > 0
      ? `Aktif (${reminderHourLabel}) · ${activeNotifTypes.join(', ')}`
      : `Aktif (${reminderHourLabel}) · Pilih jenis pengingat`
    : 'Nonaktif · Pengingat libur nasional, akhir pekan & cut-off';

  const handleToggleMasterNotifications = async (checked: boolean) => {
    if (!checked) {
      updateSetting('notificationsEnabled', false);
      onShowToast('Notifikasi pengingat dinonaktifkan');
      return;
    }

    const currentStatus = await getNotificationPermissionStatus();
    let finalStatus: NotificationPermissionState = currentStatus;
    if (currentStatus === 'prompt') {
      finalStatus = await requestNotificationPermission();
    }
    setNotifPermStatus(finalStatus);

    onChangeSettings({
      ...settings,
      notificationsEnabled: true,
      notifyHolidayOvertime: settings.notifyHolidayOvertime ?? true,
      notifyWeekendOvertime: settings.notifyWeekendOvertime ?? true,
      notifyCutoffReminder: settings.notifyCutoffReminder ?? true,
      cutoffReminderDaysBefore: settings.cutoffReminderDaysBefore ?? 3,
      reminderTimeMode: settings.reminderTimeMode ?? 'follow_shift',
      reminderTimeHour: settings.reminderTimeHour ?? 8,
    });

    if (finalStatus === 'granted') {
      onShowToast('Notifikasi pengingat aktif');
    } else if (finalStatus === 'denied') {
      onShowToast(
        'Pengingat aktif dalam mode aplikasi (izin notifikasi sistem browser belum aktif)'
      );
    } else {
      onShowToast('Pengingat jadwal diaktifkan di dalam aplikasi');
    }
  };

  const handleRequestPermissionOnly = async () => {
    const status = await requestNotificationPermission();
    setNotifPermStatus(status);
    if (status === 'granted') {
      onChangeSettings({
        ...settings,
        notificationsEnabled: true,
        notifyHolidayOvertime: settings.notifyHolidayOvertime ?? true,
        notifyWeekendOvertime: settings.notifyWeekendOvertime ?? true,
        notifyCutoffReminder: settings.notifyCutoffReminder ?? true,
        cutoffReminderDaysBefore: settings.cutoffReminderDaysBefore ?? 3,
        reminderTimeMode: settings.reminderTimeMode ?? 'follow_shift',
        reminderTimeHour: settings.reminderTimeHour ?? 8,
      });
      onShowToast('Izin notifikasi disetujui dan pengingat diaktifkan');
    } else if (status === 'denied') {
      onShowToast('Izin sistem ditolak — aktifkan izin notifikasi di setelan HP atau browser Anda.');
    } else if (status === 'unsupported') {
      onShowToast('Browser ini menggunakan mode pengingat langsung di dalam aplikasi.');
    }
  };

  const cutoffLeadDays = settings.cutoffReminderDaysBefore ?? 3;
  const testNotificationPresets: TestNotificationPreset[] = [
    {
      key: 'holiday',
      label: 'Lembur Libur Nasional (OT Holiday)',
      badgeLabel: 'Libur Nasional',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      category: 'holiday',
      title: 'Libur Nasional: Hari Buruh Internasional',
      body: 'Hari ini tanggal merah (Hari Buruh Internasional). Jika Anda masuk kerja, segera catat jam lembur OT Holiday.',
      targetTab: 'lembur',
      targetTabLabel: 'Data Lemburan',
    },
    {
      key: 'weekend',
      label: 'Lembur Akhir Pekan (Sabtu/Minggu)',
      badgeLabel: 'Akhir Pekan',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      category: 'weekend',
      title: 'Pengingat Lembur Akhir Pekan (Sabtu)',
      body: 'Akhir pekan (Sabtu). Jangan lupa isi catatan lembur Anda jika ada lembur atau backup shift.',
      targetTab: 'lembur',
      targetTabLabel: 'Data Lemburan',
    },
    {
      key: 'weekend_ls',
      label: 'Lembur Akhir Pekan Longshift (LS1 / LS2)',
      badgeLabel: 'Akhir Pekan · LS1',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      category: 'weekend',
      title: 'Pengingat Lembur Akhir Pekan (Minggu)',
      body: 'Akhir pekan (Minggu) dengan jadwal LS1 (06.00 – 18.00). Jangan lupa isi catatan lembur hari ini.',
      targetTab: 'lembur',
      targetTabLabel: 'Data Lemburan',
      shiftShort: 'LS1',
    },
    {
      key: 'cutoff_lead',
      label: `Pengingat Menjelang Cut-Off (H-${cutoffLeadDays})`,
      badgeLabel: `Cut-Off H-${cutoffLeadDays}`,
      badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
      category: 'cutoff',
      title: `${cutoffLeadDays} Hari Menjelang Cut-Off (Periode Aktif)`,
      body: `Periode penggajian ditutup ${cutoffLeadDays} hari lagi. Cek dan lengkapi data gaji, lembur, dan potongan bulan ini agar akurat.`,
      targetTab: 'pemasukan',
      targetTabLabel: 'Pemasukan',
    },
    {
      key: 'cutoff_final',
      label: 'Batas Akhir Periode Cut-Off (H-0)',
      badgeLabel: 'Batas Cut-Off',
      badgeClass: 'bg-sky-100 text-sky-800 border-sky-300',
      category: 'cutoff',
      title: 'Hari Terakhir Periode Cut-Off (Periode Aktif)',
      body: 'Periode penggajian berakhir hari ini. Segera lengkapi data gaji, lembur, dan potongan bulan ini.',
      targetTab: 'pemasukan',
      targetTabLabel: 'Pemasukan',
    },
    {
      key: 'general_test',
      label: 'Tes Pengingat Sistem Umum',
      badgeLabel: 'Tes Sistem',
      badgeClass: 'bg-slate-50 text-slate-700 border-slate-200',
      category: 'test',
      title: 'Tes Pengingat Kalkulator GajiKu',
      body: 'Pengingat lembur libur nasional, akhir pekan, dan batas cut-off siap bekerja di perangkat Anda.',
      targetTab: 'ringkasan',
      targetTabLabel: 'Ringkasan',
    },
  ];

  const dispatchSingleTestNotification = async (
    preset: TestNotificationPreset,
    permStatus: NotificationPermissionState
  ): Promise<'system' | 'in_app'> => {
    const beforeIds = new Set(readNotificationHistory().map((item) => item.id));
    const shown =
      permStatus === 'granted'
        ? await showSystemNotification(preset.title, preset.body, preset.targetTab)
        : false;

    if (shown && supportsNativeReminderNotifications()) {
      const synced = await syncNativeNotificationHistory();
      const recordedByNative = synced.some(
        (item) => !beforeIds.has(item.id) && item.title === preset.title
      );
      if (!recordedByNative) {
        appendNotificationHistoryEntry({
          category: preset.category,
          title: preset.title,
          body: preset.body,
          targetTab: preset.targetTab,
          triggeredAtMs: Date.now(),
          deliveredVia: 'system',
          shiftShort: preset.shiftShort,
          isRead: false,
        });
      }
      return 'system';
    }

    appendNotificationHistoryEntry({
      category: preset.category,
      title: preset.title,
      body: preset.body,
      targetTab: preset.targetTab,
      triggeredAtMs: Date.now(),
      deliveredVia: shown ? 'system' : 'in_app',
      shiftShort: preset.shiftShort,
      isRead: false,
    });

    return shown ? 'system' : 'in_app';
  };

  const resolvePermissionForTest = async (): Promise<NotificationPermissionState> => {
    let status = await getNotificationPermissionStatus();
    if (status === 'prompt') {
      status = await requestNotificationPermission();
    }
    setNotifPermStatus(status);
    return status;
  };

  const handleSendPresetTestNotification = async (
    preset: TestNotificationPreset
  ) => {
    setTestingNotifKey(preset.key);
    try {
      const status = await resolvePermissionForTest();
      const via = await dispatchSingleTestNotification(preset, status);
      setSentNotifKeys((prev) => ({ ...prev, [preset.key]: true }));
      onShowToast(
        via === 'system'
          ? `Test "${preset.badgeLabel}" dikirim sebagai notifikasi perangkat & masuk riwayat`
          : `Test "${preset.badgeLabel}" dicatat ke riwayat notifikasi aplikasi`
      );
    } finally {
      setTestingNotifKey(null);
    }
  };

  const handleSendAllTestNotifications = async () => {
    setTestingNotifKey('all');
    try {
      const status = await resolvePermissionForTest();
      let systemCount = 0;
      const sentMap: Record<string, boolean> = {};

      for (let idx = 0; idx < testNotificationPresets.length; idx += 1) {
        const preset = testNotificationPresets[idx];
        const via = await dispatchSingleTestNotification(preset, status);
        if (via === 'system') systemCount += 1;
        sentMap[preset.key] = true;
        if (idx < testNotificationPresets.length - 1) {
          await new Promise((resolve) => window.setTimeout(resolve, 420));
        }
      }

      setSentNotifKeys((prev) => ({ ...prev, ...sentMap }));
      onShowToast(
        systemCount > 0
          ? `${testNotificationPresets.length} test notifikasi berhasil dikirim (${systemCount} sistem) — buka Riwayat Notifikasi untuk review`
          : `${testNotificationPresets.length} test notifikasi ditambahkan ke Riwayat Notifikasi untuk direview`
      );
    } finally {
      setTestingNotifKey(null);
    }
  };

  const hasSavedPin = settings.pinCode.length === 6;
  const securitySummaryParts: string[] = [];
  if (!hasSavedPin || (!settings.pinLockEnabled && !settings.pinLockHistory)) {
    securitySummaryParts.push(
      hasSavedPin ? 'PIN Tersimpan (Kunci Nonaktif)' : 'Belum Dilindungi PIN'
    );
  } else {
    const scopeLabels: string[] = [];
    if (settings.pinLockEnabled) scopeLabels.push('Aplikasi');
    if (settings.pinLockHistory) scopeLabels.push('Riwayat');
    securitySummaryParts.push(`PIN Aktif (${scopeLabels.join(' & ')})`);
    if (settings.biometricEnabled) {
      const bioMod = resolveBiometricModality(
        biometricStatus.modality,
        settings.biometricIconMode ?? 'auto'
      );
      securitySummaryParts.push(getBiometricLabel(bioMod));
    }
    if ((settings.autoLockMinutes ?? 0) > 0) {
      securitySummaryParts.push(`Otomatis ${settings.autoLockMinutes} mnt`);
    }
  }
  const securitySummary = securitySummaryParts.join(' · ');

  const backupSummaryParts = [
    `Terakhir: ${formatLastBackupSummary(settings.lastBackupAt)}`,
  ];
  if (dataSummary) {
    backupSummaryParts.push(`${dataSummary.archivedMonthsCount} arsip`);
    if (dataSummary.scheduledShiftsCount > 0) {
      backupSummaryParts.push(`${dataSummary.scheduledShiftsCount} jadwal`);
    }
  }
  const backupSummary = backupSummaryParts.join(' · ');

  const hasAvailableUpdate =
    updateCheckResult?.status === 'update_available' &&
    Boolean(updateCheckResult.release);
  const appSummary = hasAvailableUpdate && updateCheckResult?.release
    ? `v${APP_CURRENT_VERSION} · Tersedia pembaruan v${updateCheckResult.release.version}`
    : [
        `v${APP_CURRENT_VERSION}`,
        settings.autoCheckUpdates !== false
          ? 'Cek Update Otomatis Aktif'
          : 'Cek Update Manual',
      ].join(' · ');

  return (
    <div className="bg-white min-h-[calc(100dvh-4rem)] w-full">
      {/* Daftar Kategori Pengaturan — Fullscreen tanpa border */}
      <div className="bg-white divide-y divide-slate-100">
        {/* 1. Profil */}
        <SettingsGroup
          id="profile"
          title="Profil"
          summary={profileSummary}
          icon={<UserRound className="w-4.5 h-4.5" />}
          activeGroupId={activeGroupId}
          onOpen={openGroup}
          onClose={closeGroup}
        >
          <p className="text-xs text-slate-500 mb-4 leading-relaxed">
            Identitas ini otomatis muncul pada header dokumen saat Anda mencetak atau mengunduh slip gaji PDF.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="set-slip-emp-name"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Nama Karyawan
              </label>
              <input
                id="set-slip-emp-name"
                type="text"
                value={payslipProfile.employeeName}
                onChange={(e) => updateProfileField('employeeName', e.target.value)}
                placeholder="Misal: Budi Santoso"
                className="w-full h-11 px-3 text-xs sm:text-sm bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
              />
            </div>

            <div>
              <label
                htmlFor="set-slip-company"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Nama Perusahaan / Instansi
              </label>
              <input
                id="set-slip-company"
                type="text"
                value={payslipProfile.companyName}
                onChange={(e) => updateProfileField('companyName', e.target.value)}
                placeholder="Misal: PT Maju Bersama"
                className="w-full h-11 px-3 text-xs sm:text-sm bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
              />
            </div>

            <div>
              <label
                htmlFor="set-slip-emp-id"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                NIK / ID Karyawan
              </label>
              <input
                id="set-slip-emp-id"
                type="text"
                value={payslipProfile.employeeId}
                onChange={(e) => updateProfileField('employeeId', e.target.value)}
                placeholder="Misal: EMP-2026042"
                className="w-full h-11 px-3 text-xs sm:text-sm font-mono bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
              />
            </div>

            <div>
              <label
                htmlFor="set-slip-job"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Jabatan
              </label>
              <input
                id="set-slip-job"
                type="text"
                value={payslipProfile.jobTitle}
                onChange={(e) => updateProfileField('jobTitle', e.target.value)}
                placeholder="Misal: Staff Operasional"
                className="w-full h-11 px-3 text-xs sm:text-sm bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
              />
            </div>

            <div>
              <label
                htmlFor="set-slip-dept"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Departemen / Divisi
              </label>
              <input
                id="set-slip-dept"
                type="text"
                value={payslipProfile.department}
                onChange={(e) => updateProfileField('department', e.target.value)}
                placeholder="Misal: Produksi & Logistik"
                className="w-full h-11 px-3 text-xs sm:text-sm bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
              />
            </div>
          </div>
        </SettingsGroup>

        {/* 2. Gaji, Lembur & Pajak */}
        <SettingsGroup
          id="payroll"
          title="Gaji, Lembur & Pajak"
          summary={payrollSummary}
          icon={<Calculator className="w-4.5 h-4.5" />}
          activeGroupId={activeGroupId}
          onOpen={openGroup}
          onClose={closeGroup}
        >
          <div className="space-y-5">
            {/* Pembagi Tarif Lembur (Ringkas) */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <label
                  htmlFor="set-overtime-divisor"
                  className="text-xs font-semibold text-slate-700"
                >
                  Pembagi Upah Lembur per Jam
                </label>
                <span className="font-mono text-[11px] text-sky-700 font-semibold tabular-nums">
                  Tarif aktif: {formatIDR(estimatedHourlyRate)}/jam
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {DIVISOR_PRESETS.map((preset) => {
                  const active = settings.overtimeDivisor === preset.value;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => updateSetting('overtimeDivisor', preset.value)}
                      className={`h-8 px-2.5 text-[11.5px] font-mono font-semibold rounded-lg transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-100/80 text-slate-700 hover:bg-sky-100/70'
                      }`}
                    >
                      1/{preset.value}
                    </button>
                  );
                })}

                <div className="inline-flex items-center gap-1.5 pl-1">
                  <span className="text-[11.5px] text-slate-500 shrink-0">1 /</span>
                  <input
                    id="set-overtime-divisor"
                    type="number"
                    min={1}
                    max={400}
                    aria-label="Pembagi upah lembur per jam kustom"
                    value={settings.overtimeDivisor}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(400, Number(e.target.value) || 173));
                      updateSetting('overtimeDivisor', val);
                    }}
                    className="w-16 h-8 px-2 text-center font-mono text-[11.5px] font-semibold tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                  />
                </div>
              </div>
            </div>

            {/* Tanggal Gajian */}
            <div className="pt-4 border-t border-slate-100">
              <label
                htmlFor="set-payday"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Tanggal Gajian
              </label>
              <ThemedSelect
                id="set-payday"
                popupTitle="Pilih Tanggal Gajian"
                ariaLabel="Tanggal gajian bulanan"
                searchable
                searchPlaceholder="Cari tanggal (1–31)..."
                value={settings.paydayDay ? String(settings.paydayDay) : 'auto'}
                onChange={(val) => {
                  if (val === 'auto') {
                    updateSetting('paydayDay', undefined);
                  } else {
                    const parsed = parseInt(val, 10);
                    updateSetting(
                      'paydayDay',
                      !Number.isNaN(parsed) && parsed >= 1 && parsed <= 31
                        ? parsed
                        : undefined
                    );
                  }
                }}
                options={PAYDAY_OPTIONS}
                className="w-full sm:max-w-sm min-h-11 py-2 px-3 text-xs font-medium bg-sky-50/40 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
              />
              <p className="mt-1.5 text-[11px] text-slate-500 leading-relaxed">
                {settings.paydayDay
                  ? `Gajian rutin setiap tanggal ${settings.paydayDay}${
                      settings.paydayDay >= 29
                        ? ' (menyesuaikan akhir bulan jika lebih pendek)'
                        : ''
                    }. Dipakai untuk hitung mundur gajian di widget.`
                  : 'Saat ini mengikuti tanggal akhir periode cut-off untuk hitung mundur gajian di widget.'}
              </p>
            </div>

            {/* Tanggal Cut-off & Pola Hari Kerja */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start pt-4 border-t border-slate-100">
              <div>
                <label
                  htmlFor="set-cutoff"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Tanggal Cut-Off Penggajian
                </label>
                <ThemedSelect
                  id="set-cutoff"
                  popupTitle="Pilih Tanggal Cut-Off Penggajian"
                  ariaLabel="Tanggal cut-off penggajian"
                  value={cutoffSelectValue}
                  onChange={handleCutoffSelectChange}
                  options={CUTOFF_OPTIONS}
                  className="w-full min-h-11 py-2 px-3 text-xs font-medium bg-sky-50/40 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                />

                {isCustomCutoff && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="set-cutoff-manual"
                      className="text-xs text-slate-600 shrink-0"
                    >
                      Mulai tgl:
                    </label>
                    <input
                      id="set-cutoff-manual"
                      type="number"
                      min={1}
                      max={31}
                      value={customCutoffDraft}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setCustomCutoffDraft(raw);
                        const parsed = parseInt(raw, 10);
                        if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 31) {
                          updateSetting('payrollCutoffDay', parsed);
                        }
                      }}
                      onBlur={() => {
                        const parsed = parseInt(customCutoffDraft, 10);
                        const valid =
                          !Number.isNaN(parsed) && parsed >= 1 && parsed <= 31
                            ? parsed
                            : 25;
                        setCustomCutoffDraft(String(valid));
                        updateSetting('payrollCutoffDay', valid);
                      }}
                      className="w-20 h-10 px-2.5 text-center font-mono text-xs font-semibold tabular-nums bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                    />
                    <span className="text-xs text-slate-500">
                      s/d{' '}
                      <span className="font-semibold text-slate-700">
                        {settings.payrollCutoffDay <= 1
                          ? 'Akhir Bulan'
                          : `tgl ${settings.payrollCutoffDay - 1}`}
                      </span>
                    </span>
                  </div>
                )}

                <p className="mt-1.5 text-[11px] text-slate-500 leading-relaxed">
                  {getCutoffExampleText(settings.payrollCutoffDay)}
                </p>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Pola Hari Kerja Mingguan
                </span>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100/80 rounded-xl">
                  {([5, 6] as const).map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => updateSetting('workDaysPerWeek', days)}
                      className={`min-h-[38px] py-2 px-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        settings.workDaysPerWeek === days
                          ? 'bg-sky-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-sky-900'
                      }`}
                    >
                      {days} Hari Kerja
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Status PTKP & Lokasi UMK */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
              <div>
                <label
                  htmlFor="set-ptkp"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Status PTKP Default (PPh 21)
                </label>
                <ThemedSelect
                  id="set-ptkp"
                  popupTitle="Pilih Status PTKP Default"
                  ariaLabel="Status PTKP Default"
                  value={activePTKP}
                  onChange={(val) => onChangePTKP(val as PTKPStatus)}
                  options={PTKP_OPTIONS.map((opt) => ({
                    value: opt.code,
                    label: opt.label,
                  }))}
                  className="w-full min-h-11 py-2 px-3 text-xs font-medium bg-sky-50/40 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <label
                  htmlFor="set-work-umk"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Lokasi Kerja (Acuan UMK)
                </label>
                <ThemedSelect
                  id="set-work-umk"
                  popupTitle="Cari & Pilih Lokasi Kerja (UMK)"
                  ariaLabel="Lokasi kerja acuan UMK"
                  searchable
                  leadingSearchIcon
                  searchPlaceholder="Cari nama kota / kabupaten atau provinsi..."
                  emptySearchText="Kota atau kabupaten tidak ditemukan."
                  value={selectedWorkUmkId}
                  onChange={onChangeWorkUmkId}
                  options={umkOptions}
                  className="w-full min-h-11 py-2 px-3 text-xs font-medium bg-sky-50/40 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Digunakan sebagai acuan perbandingan UMK di Ringkasan &amp; Cek UMK.
                </p>
              </div>
            </div>
          </div>
        </SettingsGroup>

        {/* 3. Tampilan & Privasi */}
        <SettingsGroup
          id="display"
          title="Tampilan & Privasi"
          summary={displaySummary}
          icon={<EyeOff className="w-4.5 h-4.5" />}
          activeGroupId={activeGroupId}
          onOpen={openGroup}
          onClose={closeGroup}
        >
          <div className="-my-2 divide-y divide-slate-100">
            <ToggleRow
              id="set-hide-amounts"
              title="Mode Privasi Nominal Otomatis"
              description="Sembunyikan angka Take-Home Pay, Bruto, Lembur & Potongan (Rp ••••••••) secara default di halaman Ringkasan."
              checked={settings.hideAmountsByDefault}
              onChange={(val) => updateSetting('hideAmountsByDefault', val)}
            />

            <ToggleRow
              id="set-compact-history"
              title="Ringkas Nominal (Format Singkat)"
              description="Tampilkan Bruto & Potongan di kartu Take-Home Pay serta nominal bersih di Riwayat Gaji dalam format singkat (misal Rp 7,6 Jt)."
              checked={settings.compactHistoryNumbers}
              onChange={(val) => updateSetting('compactHistoryNumbers', val)}
            />

            <ToggleRow
              id="set-shift-banner"
              title="Tampilkan Banner Jadwal Shift Hari Ini"
              description="Menampilkan kartu pengingat jadwal shift dan estimasi lembur hari ini di bagian atas Ringkasan."
              checked={settings.showTodayShiftBanner}
              onChange={(val) => updateSetting('showTodayShiftBanner', val)}
            />
          </div>
        </SettingsGroup>

        {/* 4. Notifikasi & Pengingat */}
        <SettingsGroup
          id="notifications"
          title="Notifikasi & Pengingat"
          summary={notificationsSummary}
          summaryHighlight={Boolean(settings.notificationsEnabled)}
          icon={<BellRing className="w-4.5 h-4.5" />}
          activeGroupId={activeGroupId}
          onOpen={openGroup}
          onClose={closeGroup}
        >
          <div className="space-y-4">
            {/* Status Izin Perangkat */}
            <div className="p-3.5 bg-sky-50/80 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      notifPermStatus === 'granted'
                        ? 'bg-emerald-500'
                        : notifPermStatus === 'denied' || notifPermStatus === 'unsupported'
                        ? 'bg-rose-500'
                        : 'bg-amber-500'
                    }`}
                  />
                  <span>
                    {notifPermStatus === 'granted'
                      ? 'Izin notifikasi perangkat sudah aktif'
                      : notifPermStatus === 'denied'
                      ? 'Izin notifikasi sistem belum aktif — pengingat tampil di aplikasi'
                      : notifPermStatus === 'unsupported'
                      ? 'Mode pengingat di dalam aplikasi aktif'
                      : 'Izin notifikasi perangkat belum diaktifkan'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {isNativeApp
                    ? 'Pengingat dijadwalkan langsung di sistem Android agar tetap muncul tepat waktu meskipun aplikasi ditutup.'
                    : 'Di web/PWA, pengingat muncul saat aplikasi dibuka pada hari pengingat. Untuk jadwal latar belakang penuh, gunakan aplikasi APK Android.'}
                </p>
              </div>

              {(notifPermStatus === 'prompt' || (isNativeApp && notifPermStatus === 'denied')) && (
                <button
                  type="button"
                  onClick={() => void handleRequestPermissionOnly()}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5 shrink-0" />
                  <span>Izinkan Notifikasi</span>
                </button>
              )}
            </div>

            <div className="-my-2 divide-y divide-slate-100">
              <ToggleRow
                id="set-notif-master"
                title="Aktifkan Pengingat Push Notifikasi"
                description="Menyalakan pengingat otomatis untuk jadwal lembur hari libur nasional, akhir pekan, dan batas cut-off gaji."
                checked={Boolean(settings.notificationsEnabled)}
                onChange={(val) => void handleToggleMasterNotifications(val)}
              />

              <ToggleRow
                id="set-notif-holiday"
                title="Pengingat Lembur Libur Nasional"
                description="Mengingatkan pada tanggal merah libur nasional agar Anda tidak lupa menginput jam lembur OT Holiday jika masuk kerja."
                checked={settings.notifyHolidayOvertime !== false}
                disabled={!settings.notificationsEnabled}
                onChange={(val) => updateSetting('notifyHolidayOvertime', val)}
              />

              <ToggleRow
                id="set-notif-weekend"
                title="Pengingat Lembur Akhir Pekan"
                description="Mengingatkan setiap hari Sabtu & Minggu untuk mengisi data lembur akhir pekan atau jadwal longshift."
                checked={settings.notifyWeekendOvertime !== false}
                disabled={!settings.notificationsEnabled}
                onChange={(val) => updateSetting('notifyWeekendOvertime', val)}
              />

              <ToggleRow
                id="set-notif-cutoff"
                title="Pengingat Mendekati Tanggal Cut-Off"
                description="Mengingatkan menjelang akhir periode gaji sesuai tanggal cut-off Anda agar segera melengkapi seluruh data bulan tersebut."
                checked={settings.notifyCutoffReminder !== false}
                disabled={!settings.notificationsEnabled}
                onChange={(val) => updateSetting('notifyCutoffReminder', val)}
              />
            </div>

            {/* Waktu Kirim & Jarak Hari Cut-Off */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
              <div>
                <label
                  htmlFor="set-notif-hour"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Jam Kirim Pengingat
                </label>
                <ThemedSelect
                  id="set-notif-hour"
                  popupTitle="Pilih Jam Kirim Notifikasi"
                  ariaLabel="Jam kirim pengingat"
                  value={
                    settings.reminderTimeMode === 'custom'
                      ? String(settings.reminderTimeHour ?? 8)
                      : 'auto_shift'
                  }
                  onChange={(val) => {
                    if (val === 'auto_shift') {
                      onChangeSettings({
                        ...settings,
                        reminderTimeMode: 'follow_shift',
                      });
                      return;
                    }
                    const nextHour = Number(val);
                    onChangeSettings({
                      ...settings,
                      reminderTimeMode: 'custom',
                      reminderTimeHour: Number.isFinite(nextHour)
                        ? nextHour
                        : 8,
                    });
                  }}
                  options={[
                    {
                      value: 'auto_shift',
                      label: 'Otomatis Sesuai Jadwal Shift (Disarankan)',
                    },
                    { value: '6', label: '06.00 Pagi (Tetap)' },
                    { value: '7', label: '07.00 Pagi (Tetap)' },
                    { value: '8', label: '08.00 Pagi (Tetap)' },
                    { value: '12', label: '12.00 Siang (Tetap)' },
                    { value: '14', label: '14.00 Siang (Tetap)' },
                    { value: '18', label: '18.00 Sore (Tetap)' },
                    { value: '20', label: '20.00 Malam (Tetap)' },
                    { value: '22', label: '22.00 Malam (Tetap)' },
                  ]}
                  className="w-full min-h-11 py-2 px-3 text-xs font-medium bg-sky-50/40 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                />
                <p className="mt-1 text-[11px] text-slate-500 leading-relaxed">
                  {isFollowShiftReminder
                    ? `Shift 1 & LS1: 06.00 · Shift 2: 14.00 · LS2: 18.00 · Shift 3: 22.00 · Libur: ${String(settings.reminderTimeHour ?? 8).padStart(2, '0')}.00`
                    : `Menggunakan jam tetap ${String(settings.reminderTimeHour ?? 8).padStart(2, '0')}.00 setiap hari pengingat.`}
                </p>
              </div>

              <div>
                <label
                  htmlFor="set-notif-cutoff-days"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Mulai Ingatkan Sebelum Cut-Off
                </label>
                <ThemedSelect
                  id="set-notif-cutoff-days"
                  popupTitle="Jarak Pengingat Cut-Off"
                  ariaLabel="Mulai ingatkan sebelum cut-off"
                  value={String(settings.cutoffReminderDaysBefore ?? 3)}
                  onChange={(val) => {
                    const num = Number(val);
                    const days: 1 | 2 | 3 | 5 =
                      num === 1 || num === 2 || num === 3 || num === 5
                        ? num
                        : 3;
                    updateSetting('cutoffReminderDaysBefore', days);
                  }}
                  options={[
                    { value: '1', label: 'H-1 (1 hari sebelum cut-off)' },
                    { value: '2', label: 'H-2 (2 hari sebelum cut-off)' },
                    { value: '3', label: 'H-3 (3 hari sebelum cut-off)' },
                    { value: '5', label: 'H-5 (5 hari sebelum cut-off)' },
                  ]}
                  className="w-full min-h-11 py-2 px-3 text-xs font-medium bg-sky-50/40 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Juga mengirim pengingat final tepat pada hari penutupan periode.
                </p>
              </div>
            </div>

            {settings.developerOptionsEnabled && (
              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  Ingin menguji notifikasi lembur libur, akhir pekan, LS, dan cut-off satu per satu?
                </p>

                <button
                  type="button"
                  onClick={() => {
                    openGroup('developer');
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FlaskConical className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span>Buka Test Notifikasi</span>
                </button>
              </div>
            )}
          </div>
        </SettingsGroup>

        {/* 4. Keamanan */}
        <SettingsGroup
          id="security"
          title="Keamanan"
          summary={securitySummary}
          icon={<Shield className="w-4.5 h-4.5" />}
          activeGroupId={activeGroupId}
          onOpen={openGroup}
          onClose={closeGroup}
        >
          <div className="-mt-2 divide-y divide-slate-100">
            <ToggleRow
              id="set-pin-lock"
              title="Kunci Pembukaan Aplikasi"
              description="Meminta PIN 6 digit setiap kali membuka aplikasi agar data gaji aman."
              checked={settings.pinLockEnabled}
              onChange={handleToggleAppPinLock}
            />

            <ToggleRow
              id="set-pin-history"
              title="Kunci Detail Riwayat Gaji Bulanan"
              description="Meminta PIN 6 digit saat membuka rincian mutasi atau detail data di menu Riwayat Gaji Bulanan."
              checked={settings.pinLockHistory}
              onChange={handleToggleHistoryPinLock}
            />

            <div className="py-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="set-biometric-unlock"
                    className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-slate-900"
                  >
                    {resolveBiometricModality(
                      biometricStatus.modality,
                      settings.biometricIconMode ?? 'auto'
                    ) === 'face' ? (
                      <ScanFace className="w-4 h-4 text-sky-600 shrink-0" />
                    ) : (
                      <Fingerprint className="w-4 h-4 text-sky-600 shrink-0" />
                    )}
                    <span>
                      Buka Kunci dengan{' '}
                      {getBiometricLabel(
                        resolveBiometricModality(
                          biometricStatus.modality,
                          settings.biometricIconMode ?? 'auto'
                        )
                      )}
                    </span>
                  </label>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    {biometricStatus.supported
                      ? `Perangkat terdeteksi mendukung ${getBiometricLabel(
                          biometricStatus.modality
                        )}. Ikon di layar kunci akan menyesuaikan otomatis dengan sensor perangkat.`
                      : biometricStatus.reason ||
                        'Aktifkan sidik jari atau Face ID pada perangkat untuk membuka aplikasi lebih cepat.'}
                  </p>
                </div>
                <button
                  id="set-biometric-unlock"
                  type="button"
                  role="switch"
                  aria-checked={Boolean(settings.biometricEnabled)}
                  disabled={isUpdatingBiometric}
                  onClick={() =>
                    void handleToggleBiometric(!settings.biometricEnabled)
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/35 disabled:opacity-50 ${
                    settings.biometricEnabled ? 'bg-sky-600' : 'bg-slate-200'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-150 ${
                      settings.biometricEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {settings.biometricEnabled && (
                <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <label
                      htmlFor="set-biometric-icon-mode"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Ikon Biometrik di Layar Kunci
                    </label>
                    <p className="text-[11px] text-slate-500">
                      Pilih otomatis mengikuti sensor perangkat atau tentukan manual.
                    </p>
                  </div>
                  <div className="sm:w-52 shrink-0">
                    <ThemedSelect
                      id="set-biometric-icon-mode"
                      popupTitle="Pilih Ikon Biometrik"
                      ariaLabel="Ikon biometrik di layar kunci"
                      value={settings.biometricIconMode ?? 'auto'}
                      onChange={(val) => {
                        const mode = val as BiometricIconMode;
                        updateSetting('biometricIconMode', mode);
                        onShowToast(
                          mode === 'auto'
                            ? 'Ikon layar kunci mengikuti sensor perangkat secara otomatis'
                            : `Ikon layar kunci diubah ke ${getBiometricLabel(mode)}`
                        );
                      }}
                      options={[
                        {
                          value: 'auto',
                          label: `Otomatis (${getBiometricLabel(biometricStatus.modality)})`,
                        },
                        { value: 'fingerprint', label: 'Sidik Jari' },
                        { value: 'face', label: 'Face ID' },
                      ]}
                      className="w-full min-h-10 py-1.5 px-3 text-xs font-semibold bg-sky-50/50 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <label
                  htmlFor="set-auto-lock"
                  className="block text-[13.5px] font-semibold text-slate-900"
                >
                  Kunci Otomatis saat Tidak Aktif
                </label>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  Otomatis mengunci layar PIN jika aplikasi tidak digunakan.
                </p>
              </div>
              <div className="sm:w-44 shrink-0">
                <ThemedSelect
                  id="set-auto-lock"
                  popupTitle="Pilih Waktu Kunci Otomatis"
                  ariaLabel="Waktu kunci otomatis"
                  value={String(settings.autoLockMinutes ?? 0)}
                  onChange={(val) => {
                    const nextMins = Number(val) as 0 | 3 | 5 | 10;
                    updateSetting('autoLockMinutes', nextMins);
                    onShowToast(
                      nextMins > 0
                        ? `Kunci otomatis diatur ke ${nextMins} menit`
                        : 'Kunci otomatis dinonaktifkan'
                    );
                  }}
                  options={[
                    { value: '0', label: 'Nonaktif' },
                    { value: '3', label: 'Setelah 3 menit' },
                    { value: '5', label: 'Setelah 5 menit' },
                    { value: '10', label: 'Setelah 10 menit' },
                  ]}
                  className="w-full min-h-10 py-1.5 px-3 text-xs font-semibold bg-sky-50/50 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                />
              </div>
            </div>

            <div className="pt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="set-pin-code"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Atur / Ubah PIN (6 Angka)
                </label>
                {hasSavedPin ? (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>PIN 6 digit tersimpan</span>
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400">
                    Belum ada PIN tersimpan
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="set-pin-code"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinDraft}
                  onChange={(e) =>
                    setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="••••••"
                  className="w-36 h-11 px-3 text-center font-mono text-sm font-bold tracking-[0.35em] bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                />
                <button
                  type="button"
                  onClick={handleSavePinCode}
                  className="min-h-[44px] px-4 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Simpan PIN
                </button>
                {(settings.pinLockEnabled || settings.pinLockHistory) &&
                  hasSavedPin && (
                    <button
                      type="button"
                      onClick={onLockNow}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>Kunci Sekarang</span>
                    </button>
                  )}
                {hasSavedPin && (
                  <button
                    type="button"
                    onClick={onRequestDeletePin}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 text-xs font-semibold text-rose-700 bg-rose-50/80 hover:bg-rose-100 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Hapus PIN</span>
                  </button>
                )}
              </div>
            </div>

            {/* Pemulihan Lupa PIN: Collapsible (Pertanyaan Keamanan #1 & Kode Pemulihan #2) */}
            <div className="pt-4">
              <div className="rounded-xl overflow-hidden bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => {
                    setIsPinRecoveryOpen((prev) => {
                      if (prev) setShowRecoveryCode(false);
                      return !prev;
                    });
                  }}
                  aria-expanded={isPinRecoveryOpen}
                  className={`w-full px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    isPinRecoveryOpen
                      ? 'bg-sky-50/70 border-b border-slate-200/70'
                      : 'bg-slate-50/80 hover:bg-sky-50/60'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <KeyRound className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] font-semibold text-slate-900">
                        Pemulihan Lupa PIN
                      </p>
                      <p className="text-[11.5px] text-slate-500 mt-0.5 leading-snug truncate tabular-nums">
                        {settings.pinSecurityQuestion && settings.pinSecurityAnswerHash
                          ? 'Pertanyaan keamanan aktif'
                          : 'Pertanyaan belum diatur'}{' '}
                        ·{' '}
                        {settings.pinRecoveryCode
                          ? 'Kode pemulihan siap'
                          : 'Belum ada kode'}
                      </p>
                    </div>
                  </div>

                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 transition-transform duration-200 shrink-0 ${
                      isPinRecoveryOpen ? 'rotate-180 text-sky-600' : ''
                    }`}
                  />
                </button>

                {isPinRecoveryOpen && (
                  <div className="p-3.5 sm:p-4 space-y-4">
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Digunakan untuk verifikasi jika Anda lupa PIN 6 digit tanpa kehilangan data.
                    </p>

                    {/* #1 Pertanyaan Keamanan */}
                    <div className="p-3.5 sm:p-4 bg-white rounded-xl space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                          <HelpCircle className="w-4 h-4 text-sky-600 shrink-0" />
                          <span>1. Pertanyaan Keamanan</span>
                        </div>
                        {settings.pinSecurityQuestion && settings.pinSecurityAnswerHash ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Aktif</span>
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-amber-700">
                            Belum diatur
                          </span>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="set-pin-security-question"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Pilih Pertanyaan
                        </label>
                        <ThemedSelect
                          id="set-pin-security-question"
                          popupTitle="Pilih Pertanyaan Keamanan"
                          ariaLabel="Pilih pertanyaan keamanan"
                          value={selectedSecurityQuestion}
                          onChange={(val) => setSelectedSecurityQuestion(val)}
                          options={[
                            ...PRESET_SECURITY_QUESTIONS.map((q) => ({
                              value: q,
                              label: q,
                            })),
                            { value: 'custom', label: 'Tulis pertanyaan sendiri...' },
                          ]}
                          className="w-full min-h-11 py-2 px-3 text-xs font-medium bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                        />
                      </div>

                      {selectedSecurityQuestion === 'custom' && (
                        <div>
                          <label
                            htmlFor="set-pin-custom-question"
                            className="block text-xs font-medium text-slate-700 mb-1.5"
                          >
                            Pertanyaan Keamanan Kustom
                          </label>
                          <input
                            id="set-pin-custom-question"
                            type="text"
                            value={customSecurityQuestion}
                            onChange={(e) => setCustomSecurityQuestion(e.target.value)}
                            placeholder="Contoh: Nama jalan rumah pertama saya?"
                            className="w-full h-11 px-3 text-xs bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                          />
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="set-pin-security-answer"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Jawaban Keamanan
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <div className="relative flex-1">
                            <input
                              id="set-pin-security-answer"
                              type={showSecurityAnswer ? 'text' : 'password'}
                              value={securityAnswerDraft}
                              onChange={(e) => setSecurityAnswerDraft(e.target.value)}
                              placeholder={
                                settings.pinSecurityAnswerHash
                                  ? 'Ketik jawaban baru untuk mengganti...'
                                  : 'Ketik jawaban rahasia Anda...'
                              }
                              autoComplete="off"
                              className="w-full h-11 pl-3 pr-10 text-xs bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                            />
                            <button
                              type="button"
                              onClick={() => setShowSecurityAnswer((prev) => !prev)}
                              aria-label={
                                showSecurityAnswer
                                  ? 'Sembunyikan jawaban'
                                  : 'Tampilkan jawaban'
                              }
                              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
                            >
                              {showSecurityAnswer ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={handleSaveSecurityQuestion}
                            className="min-h-[44px] px-4 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Simpan Pertanyaan
                          </button>
                        </div>
                        <p className="mt-1.5 text-[11px] text-slate-500">
                          Tidak membedakan huruf besar/kecil.
                        </p>
                      </div>
                    </div>

                    {/* #2 Kode Pemulihan (Tersensor secara default + tombol Lihat) */}
                    <div className="p-3.5 sm:p-4 bg-white rounded-xl space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                          <KeyRound className="w-4 h-4 text-sky-600 shrink-0" />
                          <span>2. Kode Pemulihan (Recovery Code)</span>
                        </div>
                        {settings.pinRecoveryCode && (
                          <span className="text-[11px] font-medium text-emerald-700">
                            Siap digunakan
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-500 leading-relaxed">
                        Catat kode ini di tempat aman (misal catatan pribadi). Berlaku satu kali pakai untuk mereset PIN jika Anda lupa PIN dan pertanyaan keamanan.
                      </p>

                      {settings.pinRecoveryCode ? (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 bg-slate-50/90 rounded-xl">
                          <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
                            <code
                              aria-label={
                                showRecoveryCode
                                  ? 'Kode pemulihan terlihat'
                                  : 'Kode pemulihan disensor'
                              }
                              className="font-mono text-sm font-bold tracking-wider text-slate-900 select-all"
                            >
                              {showRecoveryCode
                                ? settings.pinRecoveryCode
                                : maskRecoveryCode(settings.pinRecoveryCode)}
                            </code>
                            <button
                              type="button"
                              onClick={() => setShowRecoveryCode((prev) => !prev)}
                              aria-label={
                                showRecoveryCode
                                  ? 'Sembunyikan kode pemulihan'
                                  : 'Lihat kode pemulihan'
                              }
                              className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white/95 hover:bg-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {showRecoveryCode ? (
                                <>
                                  <EyeOff className="w-3.5 h-3.5 shrink-0" />
                                  <span>Sembunyikan</span>
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3.5 h-3.5 shrink-0" />
                                  <span>Lihat</span>
                                </>
                              )}
                            </button>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={handleCopyRecoveryCode}
                              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                            >
                              {copiedRecoveryCode ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>Tersalin</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5 shrink-0" />
                                  <span>Salin</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={handleRegenerateRecoveryCode}
                              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-200/70 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                              <span>Buat Baru</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <button
                            type="button"
                            onClick={handleRegenerateRecoveryCode}
                            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                            <span>Buat Kode Pemulihan Sekarang</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </SettingsGroup>

        {/* 5. Cadangan & Data */}
        <SettingsGroup
          id="backup"
          title="Cadangan & Data"
          summary={backupSummary}
          icon={<Database className="w-4.5 h-4.5" />}
          activeGroupId={activeGroupId}
          onOpen={openGroup}
          onClose={closeGroup}
        >
          <div className="space-y-4">
            {/* Ringkasan Status Backup & Jumlah Data Tersimpan */}
            <div className="px-3.5 py-3 bg-sky-50/70 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 ${
                    settings.lastBackupAt ? 'text-emerald-600' : 'text-amber-500'
                  }`}
                />
                <span>
                  Terakhir dicadangkan:{' '}
                  <strong className="font-semibold text-slate-900">
                    {formatLastBackupSummary(settings.lastBackupAt)}
                  </strong>
                </span>
              </span>

              {dataSummary && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium text-slate-600 tabular-nums">
                  <span>{dataSummary.archivedMonthsCount} arsip bulan</span>
                  <span aria-hidden="true">·</span>
                  <span>{dataSummary.scheduledShiftsCount} jadwal shift</span>
                  <span aria-hidden="true">·</span>
                  <span>{dataSummary.overtimeLogsCount} catatan lembur</span>
                </div>
              )}
            </div>

            {/* Pengingat Backup Berkala & Auto-Backup Saat Arsip */}
            <div className="divide-y divide-slate-100">
              <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-semibold text-slate-900 flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    <span>Pengingat Backup Berkala</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Menampilkan pengingat untuk mengunduh file cadangan JSON sesuai jadwal pilihan Anda.
                  </p>
                </div>
                <div className="w-full sm:w-56 shrink-0">
                  <ThemedSelect
                    value={String(settings.backupReminderIntervalDays ?? 14)}
                    onChange={(val) => {
                      const num = Number(val);
                      const interval: 0 | 7 | 14 | 30 =
                        num === 0 || num === 7 || num === 14 || num === 30
                          ? num
                          : 14;
                      onChangeSettings({
                        ...settings,
                        backupReminderIntervalDays: interval,
                        backupReminderSnoozedUntil: undefined,
                      });
                      onShowToast(
                        interval === 0
                          ? 'Pengingat backup berkala dinonaktifkan'
                          : `Pengingat backup diatur setiap ${interval} hari`
                      );
                    }}
                    ariaLabel="Jadwal pengingat backup berkala"
                    popupTitle="Jadwal Pengingat Backup"
                    options={[
                      { value: '7', label: 'Setiap 7 hari (Mingguan)' },
                      { value: '14', label: 'Setiap 14 hari (2 Mingguan)' },
                      { value: '30', label: 'Setiap 30 hari (Bulanan)' },
                      { value: '0', label: 'Nonaktif' },
                    ]}
                    className="w-full min-h-10 py-1.5 px-3 text-xs font-medium bg-sky-50/40 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <ToggleRow
                id="toggle-auto-backup-internal"
                title="Otomatis Backup ke Storage Internal HP"
                description="Otomatis menyimpan file backup JSON terbaru (kalkulator-gajiku-auto-backup.json) langsung ke folder Download/KalkulatorGajiKu di penyimpanan internal HP saat data diperbarui maupun saat menyimpan data bulanan."
                checked={
                  settings.autoBackupToInternalStorage !== false &&
                  settings.autoBackupOnArchive !== false
                }
                onChange={(checked) => {
                  onChangeSettings({
                    ...settings,
                    autoBackupToInternalStorage: checked,
                    autoBackupOnArchive: checked,
                  });
                  onShowToast(
                    checked
                      ? 'Backup otomatis ke storage internal HP diaktifkan'
                      : 'Backup otomatis ke storage internal HP dinonaktifkan'
                  );
                }}
              />

              <ToggleRow
                id="toggle-save-backup-internal"
                title="Simpan Backup JSON ke Storage Internal HP"
                description="Saat mencadangkan data manual (.json), simpan langsung ke satu file tetap (kalkulator-gajiku-backup.json) di folder Download/KalkulatorGajiKu dan menimpa file backup manual sebelumnya tanpa membuka menu bagikan."
                checked={settings.backupSaveToInternalStorage !== false}
                onChange={(checked) => {
                  onChangeSettings({
                    ...settings,
                    backupSaveToInternalStorage: checked,
                  });
                  onShowToast(
                    checked
                      ? 'Backup JSON manual akan langsung disimpan ke storage internal HP'
                      : 'Backup JSON manual akan membuka menu bagikan di HP'
                  );
                }}
              />
            </div>

            {/* Sinkronisasi File JSON Otomatis — hanya tampil jika perangkat mendukung (Desktop Chrome/Edge) */}
            {isAutoBackupFileSupported && (
              <div className="p-3.5 sm:p-4 bg-sky-50/55 rounded-xl space-y-2.5">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-slate-900 flex items-center gap-1.5">
                    <FolderSync className="w-4 h-4 text-sky-600 shrink-0" />
                    <span>Auto-Backup Langsung ke File Perangkat</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Pilih 1 file .json di folder PC Anda agar setiap perubahan data otomatis tersimpan ke file tersebut tanpa mengunduh berulang.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {linkedBackupFile ? (
                    <>
                      <span className="text-xs font-medium text-sky-900 bg-white px-2.5 py-1.5 rounded-lg truncate max-w-full">
                        File tertaut:{' '}
                        <strong className="font-semibold">{linkedBackupFile.name}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => void onSyncAutoBackupFileNow?.()}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <FolderSync className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {linkedBackupFile.needsReconnect
                            ? 'Izinkan & Sinkronkan'
                            : 'Sinkronkan Sekarang'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onUnlinkAutoBackupFile?.()}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Unlink className="w-3.5 h-3.5 shrink-0" />
                        <span>Putuskan</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void onLinkAutoBackupFile?.()}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-semibold text-sky-800 bg-white/95 hover:bg-white rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <FolderSync className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>Pilih File Auto-Backup (.json)</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Ekspor & Pulihkan Manual */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={isExportingBackup}
                onClick={onExportBackup}
                className="flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-xs font-semibold text-sky-800 bg-sky-50/90 hover:bg-sky-100 disabled:opacity-60 disabled:cursor-not-allowed rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                <HardDriveDownload className="w-4 h-4 text-sky-600 shrink-0" />
                <span>
                  {isExportingBackup
                    ? 'Menyimpan backup...'
                    : settings.backupSaveToInternalStorage !== false
                    ? 'Simpan Backup ke Storage (.json)'
                    : 'Cadangkan Data (.json)'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-xs font-semibold text-slate-800 bg-slate-100/80 hover:bg-sky-50/80 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                <HardDriveUpload className="w-4 h-4 text-sky-600 shrink-0" />
                <span>Pulihkan Backup (.json)</span>
              </button>

              {isNativeApp && onShareBackup && (
                <button
                  type="button"
                  disabled={isExportingBackup}
                  onClick={onShareBackup}
                  className="sm:col-span-2 flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100/80 hover:bg-sky-50/80 disabled:opacity-60 disabled:cursor-not-allowed rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span>Bagikan File Backup (.json) ke Aplikasi Lain</span>
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleRestoreFileChange}
                className="hidden"
                aria-label="Pilih file backup JSON"
              />
            </div>

            {restoreError && (
              <p role="alert" className="text-xs font-medium text-rose-700">
                {restoreError}
              </p>
            )}

            {/* Zona Reset dengan Konfirmasi Jelas */}
            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-slate-500 leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>
                  Tindakan reset akan menghapus seluruh catatan gaji, lembur, riwayat bulanan, jadwal shift, dan mengembalikan pengaturan ke setelan awal. Pastikan Anda sudah mencadangkan data terlebih dahulu.
                </span>
              </div>
              <button
                type="button"
                onClick={onRequestFactoryReset}
                className="w-full sm:w-auto flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-xs font-semibold text-rose-700 bg-rose-50/80 hover:bg-rose-100 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>Reset Semua Pengaturan &amp; Data ke Bawaan</span>
              </button>
            </div>
          </div>
        </SettingsGroup>

        {/* 6. Aplikasi & Pembaruan */}
        <SettingsGroup
          id="app"
          title="Aplikasi & Pembaruan"
          summary={appSummary}
          summaryHighlight={hasAvailableUpdate}
          icon={<RefreshCw className="w-4.5 h-4.5" />}
          activeGroupId={activeGroupId}
          onOpen={openGroup}
          onClose={closeGroup}
        >
          <div className="space-y-4">
            <div className="-mt-2 divide-y divide-slate-100">
              <ToggleRow
                id="toggle-auto-check-updates"
                title="Notifikasi Popup Update Otomatis"
                description="Otomatis memeriksa pembaruan terbaru saat aplikasi dibuka di Android dan menampilkan popup jika ada versi baru."
                checked={settings.autoCheckUpdates !== false}
                onChange={(checked) => {
                  onChangeSettings({
                    ...settings,
                    autoCheckUpdates: checked,
                  });
                  onShowToast(
                    checked
                      ? 'Pengecekan update otomatis diaktifkan'
                      : 'Pengecekan update otomatis dinonaktifkan'
                  );
                }}
              />
            </div>

            {hasAvailableUpdate && updateCheckResult?.release && (
              <div className="p-3.5 rounded-xl bg-sky-50/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-sky-900">
                    Tersedia versi v{updateCheckResult.release.version}
                  </p>
                  <p className="text-[11px] text-sky-700 mt-0.5 truncate">
                    {updateCheckResult.release.changelog ||
                      'Pembaruan fitur dan perbaikan terbaru siap diunduh.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenUpdateModal?.()}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>Unduh Update</span>
                </button>
              </div>
            )}

            {updateCheckResult?.status === 'up_to_date' && (
              <p className="text-xs font-medium text-emerald-700 bg-emerald-50/70 rounded-xl px-3.5 py-2.5 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Aplikasi Anda sudah menggunakan versi terbaru (v{APP_CURRENT_VERSION}).</span>
              </p>
            )}

            {updateCheckResult?.status === 'private_or_not_found' && (
              <div className="p-3.5 rounded-xl bg-amber-50/70 space-y-2">
                <p className="text-xs text-amber-900 leading-relaxed">
                  Pengecekan otomatis belum tersedia untuk rilis ini. Anda dapat memeriksa pembaruan secara manual melalui tautan rilis.
                </p>
                {updateCheckResult.releasesPageUrl && (
                  <a
                    href={updateCheckResult.releasesPageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold text-amber-900 bg-white/95 hover:bg-white rounded-lg transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span>Buka Halaman Rilis</span>
                  </a>
                )}
              </div>
            )}

            {updateCheckResult?.status === 'no_repo' && (
              <p className="text-xs text-slate-600 bg-slate-50 rounded-xl px-3.5 py-2.5">
                Pengecekan pembaruan otomatis aktif pada aplikasi Android yang terpasang di perangkat.
              </p>
            )}

            {updateCheckResult?.status === 'network_error' && (
              <p role="alert" className="text-xs font-medium text-rose-700 bg-rose-50 rounded-xl px-3.5 py-2.5">
                {updateCheckResult.errorMessage ||
                  'Gagal memeriksa pembaruan aplikasi. Periksa koneksi internet Anda.'}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={isCheckingUpdate}
                onClick={() => void onCheckForUpdate?.()}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-xs font-semibold text-sky-800 bg-sky-50/90 hover:bg-sky-100 disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-sky-600 shrink-0 ${
                    isCheckingUpdate ? 'animate-spin' : ''
                  }`}
                />
                <span>
                  {isCheckingUpdate
                    ? 'Memeriksa Update...'
                    : 'Cek Update Sekarang'}
                </span>
              </button>

              <button
                type="button"
                id="app-version-tap-trigger"
                onClick={handleVersionTap}
                className="text-xs text-slate-500 hover:text-slate-700 font-mono tabular-nums py-1.5 px-2 -mr-2 rounded-lg transition-colors select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
              >
                Versi terpasang: v{APP_CURRENT_VERSION}
              </button>
            </div>
          </div>
        </SettingsGroup>

        {/* 7. Opsi Pengembang (tersembunyi — buka lewat ketuk 7x Versi terpasang) */}
        {settings.developerOptionsEnabled && (
          <SettingsGroup
            id="developer"
            title="Opsi Pengembang"
            summary="Simulasi tanggal, data uji, diagnostik & test notifikasi"
            icon={<Code2 className="w-4.5 h-4.5" />}
            activeGroupId={activeGroupId}
            onOpen={openGroup}
            onClose={closeGroup}
          >
            <div className="space-y-5">
              <div className="-mt-2 divide-y divide-slate-100">
                <ToggleRow
                  id="set-developer-options"
                  title="Tampilkan Opsi Pengembang"
                  description="Matikan untuk menyembunyikan kembali menu ini dari daftar Pengaturan. Ketuk 7 kali Versi terpasang untuk membukanya lagi."
                  checked={Boolean(settings.developerOptionsEnabled)}
                  onChange={(checked) => {
                    if (!checked) {
                      onChangeSettings({
                        ...settings,
                        developerOptionsEnabled: false,
                      });
                      closeGroup();
                      onShowToast('Opsi Pengembang disembunyikan');
                    }
                  }}
                />
              </div>

              {/* 1. Simulasi Tanggal & Tahun */}
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>Simulasi Tanggal &amp; Tahun</span>
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                      Uji aturan UMK lintas tahun, pergantian cut-off, dan pengingat tanpa mengubah jam perangkat.
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 text-[10px] font-bold rounded-md shrink-0 ${
                      isSimulatedDateActive
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {isSimulatedDateActive ? 'Simulasi Aktif' : 'Tanggal Asli'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    id="dev-simulated-date"
                    type="date"
                    value={settings.developerSimulatedDate ?? ''}
                    onChange={(e) => {
                      const val = e.target.value.trim();
                      onChangeSettings({
                        ...settings,
                        developerSimulatedDate: val || undefined,
                      });
                      onShowToast(
                        val
                          ? `Simulasi tanggal diatur ke ${val}`
                          : 'Kembali ke tanggal perangkat asli'
                      );
                    }}
                    className="min-h-[42px] px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-400"
                  />

                  <button
                    type="button"
                    onClick={() => {
                      onChangeSettings({
                        ...settings,
                        developerSimulatedDate: undefined,
                      });
                      onShowToast('Kembali ke tanggal perangkat asli');
                    }}
                    disabled={!settings.developerSimulatedDate}
                    className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100/85 hover:bg-slate-200/80 disabled:opacity-45 rounded-xl transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>Hari Ini / Matikan</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { label: '15 Des 2026', value: '2026-12-15' },
                    { label: '2 Jan 2027', value: '2027-01-02' },
                    { label: '16 Jan 2027', value: '2027-01-16' },
                  ].map((preset) => {
                    const isActive = settings.developerSimulatedDate === preset.value;
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => {
                          onChangeSettings({
                            ...settings,
                            developerSimulatedDate: preset.value,
                          });
                          onShowToast(`Simulasi tanggal diatur ke ${preset.label}`);
                        }}
                        className={`inline-flex items-center min-h-[34px] px-3 py-1 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                          isActive
                            ? 'bg-sky-600 text-white'
                            : 'bg-sky-50/90 text-sky-800 hover:bg-sky-100'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="px-3.5 py-2.5 rounded-xl bg-slate-50/80 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Tanggal aktif:{' '}
                    <strong className="text-slate-800">
                      {activeDateLabel || settings.developerSimulatedDate || 'Waktu perangkat'}
                    </strong>
                  </span>
                  <span>
                    Aturan UMK aktif:{' '}
                    <strong className="text-sky-700">
                      {effectiveUmkYear ?? selectedYear}
                    </strong>
                  </span>
                </div>
              </div>

              {/* 2. Contoh Data Uji Coba */}
              {(onLoadDemoSample || onClearDemoSample) && (
                <div className="pt-4 border-t border-slate-100 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Database className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span>Contoh Data Uji Coba</span>
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                        Isi data gaji, lembur, dan riwayat sementara untuk pengujian. Data asli disimpan aman sampai contoh data dihapus.
                      </p>
                    </div>
                    {isDemoMode && (
                      <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold rounded-md bg-amber-100 text-amber-800 shrink-0">
                        Mode Contoh Aktif
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {onLoadDemoSample && (
                      <button
                        type="button"
                        onClick={onLoadDemoSample}
                        className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-sky-800 bg-sky-50/90 hover:bg-sky-100 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span>{isDemoMode ? 'Muat Ulang Data Contoh' : 'Muat Data Contoh'}</span>
                      </button>
                    )}
                    {onClearDemoSample && isDemoMode && (
                      <button
                        type="button"
                        onClick={onClearDemoSample}
                        className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-rose-700 bg-rose-50/90 hover:bg-rose-100 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        <span>Hapus Data Contoh</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* 3. Panduan, Tampilan Awal & Popup */}
              {(onOpenWelcomeScreen ||
                onOpenSetupWizard ||
                onReplaySplashScreen ||
                onOpenUpdatePreview) && (
                <div className="pt-4 border-t border-slate-100 space-y-2.5">
                  <div>
                    <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <PlayCircle className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>Panduan, Tampilan Awal &amp; Popup</span>
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                      Putar ulang layar pembuka, panduan awal, setup wizard, atau pratinjau popup pembaruan aplikasi.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {onOpenWelcomeScreen && (
                      <button
                        type="button"
                        onClick={onOpenWelcomeScreen}
                        className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100/80 hover:bg-sky-50 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span>Lihat Layar Sambutan</span>
                      </button>
                    )}
                    {onOpenSetupWizard && (
                      <button
                        type="button"
                        onClick={onOpenSetupWizard}
                        className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 text-xs font-semibold text-sky-800 bg-sky-50/90 hover:bg-sky-100 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Compass className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span>Buka Setup Awal</span>
                      </button>
                    )}
                    {onReplaySplashScreen && (
                      <button
                        type="button"
                        onClick={onReplaySplashScreen}
                        className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100/80 hover:bg-sky-50 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <PlayCircle className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span>Putar Ulang Splash Screen</span>
                      </button>
                    )}
                    {onOpenUpdatePreview && (
                      <button
                        type="button"
                        onClick={onOpenUpdatePreview}
                        className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100/80 hover:bg-sky-50 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span>Buka Popup Update</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* 4. Reset Pengingat & Flag Sistem */}
              {onResetSystemFlags && (
                <div className="pt-4 border-t border-slate-100 space-y-2.5">
                  <div>
                    <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <RotateCcw className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>Reset Pengingat &amp; Flag Sistem</span>
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                      Hapus status lewati update, tunda pengingat cadangan, dan penanda popup awal/notifikasi. Seluruh data gaji, lembur, dan riwayat tetap aman.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onResetSystemFlags();
                        if (getDeveloperStorageInfo) {
                          setStorageInfo(getDeveloperStorageInfo());
                        }
                      }}
                      className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-amber-800 bg-amber-50/90 hover:bg-amber-100 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>Reset Flag Sistem</span>
                    </button>
                    <span className="text-[11px] text-slate-500">
                      Update dilewati: {settings.skippedUpdateKey ? 'Ada' : 'Tidak'} · Tunda backup: {settings.backupReminderSnoozedUntil ? 'Aktif' : 'Tidak'}
                    </span>
                  </div>
                </div>
              )}

              {/* 5. Info Penyimpanan & Diagnostik */}
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <HardDrive className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>Info Penyimpanan &amp; Diagnostik</span>
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                      Ringkasan ukuran penyimpanan lokal, jumlah catatan, dan info lingkungan untuk membantu pelacakan masalah.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (getDeveloperStorageInfo) {
                          setStorageInfo(getDeveloperStorageInfo());
                        }
                        if (showRawJson && getRawDebugJson) {
                          setRawJsonText(getRawDebugJson());
                        }
                        onShowToast('Info penyimpanan diperbarui');
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100/85 hover:bg-slate-200/80 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>Muat Ulang</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const info = getDeveloperStorageInfo?.() ?? storageInfo;
                        const diagLines = [
                          `KasGaji Diagnostik`,
                          `Versi: v${APP_CURRENT_VERSION}`,
                          `Platform: ${isNativeApp ? 'Android Native' : 'Web / PWA'}`,
                          `Tanggal aktif: ${activeDateLabel || '-'} (${isSimulatedDateActive ? 'Simulasi' : 'Asli'})`,
                          `Tahun aturan UMK: ${effectiveUmkYear ?? selectedYear}`,
                          `Gajian: ${settings.paydayDay ? `Tgl ${settings.paydayDay}` : 'Ikuti akhir cut-off'}`,
                          `Cut-off: Tgl ${settings.payrollCutoffDay}`,
                          `Mode data contoh: ${isDemoMode ? 'Aktif' : 'Tidak'}`,
                          `Izin notifikasi: ${notifPermStatus}`,
                          `Cadangan terakhir: ${formatLastBackupSummary(settings.lastBackupAt)}`,
                          `Flag skip update: ${settings.skippedUpdateKey || '-'}`,
                          `Flag tunda backup: ${settings.backupReminderSnoozedUntil || '-'}`,
                          `Penyimpanan lokal: ${info ? `${formatBytesReadable(info.totalBytes)} (${info.keyCount} kunci)` : '-'}`,
                          `Arsip bulan: ${dataSummary?.archivedMonthsCount ?? 0}`,
                          `Baris lembur: ${dataSummary?.overtimeLogsCount ?? 0}`,
                          `Jadwal shift: ${dataSummary?.scheduledShiftsCount ?? 0}`,
                        ].join('\n');
                        try {
                          await navigator.clipboard.writeText(diagLines);
                          setCopiedDiag(true);
                          onShowToast('Ringkasan diagnostik disalin');
                          window.setTimeout(() => setCopiedDiag(false), 1800);
                        } catch {
                          onShowToast('Gagal menyalin ke clipboard');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50/90 hover:bg-sky-100 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {copiedDiag ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      )}
                      <span>{copiedDiag ? 'Tersalin' : 'Salin Diagnostik'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="p-3 rounded-xl bg-slate-50/80">
                    <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                      Ukuran Lokal
                    </p>
                    <p className="text-sm font-bold text-slate-900 mt-0.5 tabular-nums">
                      {storageInfo ? formatBytesReadable(storageInfo.totalBytes) : '—'}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {storageInfo ? `${storageInfo.keyCount} kunci` : 'Belum dimuat'}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50/80">
                    <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                      Arsip Bulan
                    </p>
                    <p className="text-sm font-bold text-slate-900 mt-0.5 tabular-nums">
                      {dataSummary?.archivedMonthsCount ?? 0}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">riwayat</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50/80">
                    <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                      Baris Lembur
                    </p>
                    <p className="text-sm font-bold text-slate-900 mt-0.5 tabular-nums">
                      {dataSummary?.overtimeLogsCount ?? 0}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">entri</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50/80">
                    <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                      Jadwal Shift
                    </p>
                    <p className="text-sm font-bold text-slate-900 mt-0.5 tabular-nums">
                      {dataSummary?.scheduledShiftsCount ?? 0}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">tanggal</p>
                  </div>
                </div>

                {storageInfo && storageInfo.entries.length > 0 && (
                  <div className="rounded-xl bg-slate-50/60 divide-y divide-slate-100 overflow-hidden">
                    {storageInfo.entries.slice(0, 6).map((entry) => (
                      <div
                        key={entry.key}
                        className="px-3.5 py-2 flex items-center justify-between gap-3 text-[11px]"
                      >
                        <span className="font-mono text-slate-600 truncate">
                          {entry.key}
                        </span>
                        <span className="font-semibold text-slate-800 tabular-nums shrink-0">
                          {formatBytesReadable(entry.bytes)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 6. Inspeksi Data Mentah (JSON) */}
              {getRawDebugJson && (
                <div className="pt-4 border-t border-slate-100 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <FileCode2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span>Inspeksi Data Mentah (JSON)</span>
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                        Pratinjau hanya-baca dari data aplikasi yang tersimpan. PIN dan kode pemulihan disembunyikan otomatis.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const next = !showRawJson;
                          setShowRawJson(next);
                          if (next) {
                            setRawJsonText(getRawDebugJson());
                          }
                        }}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100/85 hover:bg-slate-200/80 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {showRawJson ? (
                          <EyeOff className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        ) : (
                          <Eye className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        )}
                        <span>{showRawJson ? 'Sembunyikan' : 'Tampilkan'}</span>
                      </button>

                      {showRawJson && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(
                                rawJsonText || getRawDebugJson()
                              );
                              setCopiedRawJson(true);
                              onShowToast('JSON data mentah disalin');
                              window.setTimeout(() => setCopiedRawJson(false), 1800);
                            } catch {
                              onShowToast('Gagal menyalin JSON');
                            }
                          }}
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50/90 hover:bg-sky-100 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {copiedRawJson ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                          )}
                          <span>{copiedRawJson ? 'Tersalin' : 'Salin JSON'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {showRawJson && (
                    <pre className="p-3.5 rounded-xl bg-slate-900 text-slate-100 text-[11px] font-mono leading-relaxed overflow-auto max-h-72 whitespace-pre-wrap break-all select-text">
                      {rawJsonText}
                    </pre>
                  )}
                </div>
              )}

              {/* Test Notifikasi di dalam Opsi Pengembang */}
              <div className="pt-4 border-t border-slate-100 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-sky-50/80">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <FlaskConical className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>Test Notifikasi ({testNotificationPresets.length})</span>
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                      Kirim semua atau pilih satu per satu untuk meninjau teks, bunyi/banner perangkat, dan tampilannya di Riwayat Notifikasi.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onOpenNotificationHistory && (
                      <button
                        type="button"
                        onClick={onOpenNotificationHistory}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-sky-800 bg-white/95 hover:bg-white rounded-xl shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Bell className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span>Riwayat Notifikasi</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={testingNotifKey !== null}
                      onClick={() => void handleSendAllTestNotifications()}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap cursor-pointer shadow-sm"
                    >
                      <Send className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {testingNotifKey === 'all'
                          ? 'Mengirim Semua...'
                          : `Kirim Semua (${testNotificationPresets.length})`}
                      </span>
                    </button>
                  </div>
                </div>

                {notifPermStatus !== 'granted' && (
                  <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-amber-50/85 text-[11px] text-amber-800">
                    <span>
                      {notifPermStatus === 'denied'
                        ? 'Izin notifikasi perangkat ditolak — hasil test tetap masuk ke Riwayat Notifikasi di dalam aplikasi.'
                        : 'Izin notifikasi belum diaktifkan — klik Kirim Test untuk meminta izin atau izinkan terlebih dahulu.'}
                    </span>
                    {notifPermStatus === 'prompt' && (
                      <button
                        type="button"
                        onClick={() => void handleRequestPermissionOnly()}
                        className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 text-[11px] font-semibold bg-white/95 text-amber-900 rounded-lg hover:bg-white transition-colors cursor-pointer"
                      >
                        <BellRing className="w-3 h-3 shrink-0" />
                        <span>Izinkan</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {testNotificationPresets.map((preset) => {
                    const isSendingThis =
                      testingNotifKey === preset.key || testingNotifKey === 'all';
                    const wasSent = Boolean(sentNotifKeys[preset.key]);
                    return (
                      <div
                        key={preset.key}
                        className="flex flex-col justify-between gap-3 p-3.5 rounded-xl bg-slate-50/80 hover:bg-sky-50/50 transition-colors"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 text-[10px] font-bold rounded-md ${preset.badgeClass}`}
                              >
                                {preset.badgeLabel}
                              </span>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium text-slate-600 bg-white/90 rounded-md">
                                {preset.category === 'cutoff' ? (
                                  <Calendar className="w-2.5 h-2.5 text-sky-600" />
                                ) : (
                                  <Clock className="w-2.5 h-2.5 text-sky-600" />
                                )}
                                <span>Arah: {preset.targetTabLabel}</span>
                              </span>
                            </div>
                          </div>

                          <div>
                            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                              {preset.label}
                            </p>
                            <p className="text-xs font-bold text-slate-900 mt-1">
                              {preset.title}
                            </p>
                            <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                              {preset.body}
                            </p>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-400">
                            {wasSent ? 'Sudah dikirim ke tes' : 'Siap diuji'}
                          </span>
                          <button
                            type="button"
                            disabled={testingNotifKey !== null}
                            onClick={() => void handleSendPresetTestNotification(preset)}
                            className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                              wasSent
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-sky-50 text-sky-800 hover:bg-sky-100'
                            }`}
                          >
                            {wasSent ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <Send className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                            )}
                            <span>
                              {isSendingThis
                                ? 'Mengirim...'
                                : wasSent
                                  ? 'Kirim Ulang'
                                  : 'Kirim Test'}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </SettingsGroup>
        )}
      </div>
    </div>
  );
};
