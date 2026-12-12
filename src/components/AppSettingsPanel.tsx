import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronDown,
  Compass,
  Database,
  Download,
  ExternalLink,
  EyeOff,
  Fingerprint,
  FolderSync,
  HardDriveDownload,
  HardDriveUpload,
  Lock,
  RefreshCw,
  RotateCcw,
  Shield,
  Trash2,
  Unlink,
  UserRound,
} from 'lucide-react';
import { AppSettings, PTKPStatus, PayslipProfile } from '../types/income';
import { PTKP_OPTIONS, formatIDR } from '../utils/formatters';
import {
  BiometricSupportStatus,
  checkBiometricSupport,
  registerBiometricCredential,
} from '../utils/biometricAuth';
import {
  LinkedAutoBackupFileInfo,
  formatLastBackupSummary,
} from '../utils/autoBackupFile';
import {
  APP_CURRENT_VERSION,
  AppUpdateCheckResult,
} from '../utils/appUpdateChecker';
import { UMK_DATA_2026 } from '../data/umkData';
import { ThemedSelect } from './ThemedSelect';

export interface SettingsDataSummary {
  archivedMonthsCount: number;
  scheduledShiftsCount: number;
  overtimeLogsCount: number;
}

interface AppSettingsPanelProps {
  settings: AppSettings;
  onChangeSettings: (next: AppSettings) => void;
  payslipProfile: PayslipProfile;
  onChangePayslipProfile: (next: PayslipProfile) => void;
  activePTKP: PTKPStatus;
  onChangePTKP: (ptkp: PTKPStatus) => void;
  selectedWorkUmkId: string;
  onChangeWorkUmkId: (id: string) => void;
  baseSalary: number;
  onLockNow: () => void;
  onRequestDeletePin: () => void;
  onExportBackup: () => void;
  onRequestRestoreBackup: (rawData: unknown, fileName: string) => void;
  onRequestFactoryReset: () => void;
  onOpenSetupWizard?: () => void;
  onOpenWelcomeScreen?: () => void;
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
}

type SettingsGroupId =
  | 'profile'
  | 'payroll'
  | 'display'
  | 'security'
  | 'backup'
  | 'app';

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

interface AccordionGroupProps {
  id: SettingsGroupId;
  title: string;
  summary: string;
  summaryHighlight?: boolean;
  icon: React.ReactNode;
  isOpen: boolean;
  onToggle: (id: SettingsGroupId) => void;
  children: React.ReactNode;
}

const AccordionGroup: React.FC<AccordionGroupProps> = ({
  id,
  title,
  summary,
  summaryHighlight = false,
  icon,
  isOpen,
  onToggle,
  children,
}) => {
  const panelId = `settings-group-panel-${id}`;
  const buttonId = `settings-group-btn-${id}`;

  return (
    <section aria-labelledby={buttonId} className="bg-white">
      <button
        id={buttonId}
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => onToggle(id)}
        className={`w-full min-h-[68px] px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-500/40 ${
          isOpen ? 'bg-sky-50/45' : 'hover:bg-sky-50/30 active:bg-sky-50/60'
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
              isOpen
                ? 'bg-sky-600 text-white shadow-xs shadow-sky-600/20'
                : 'bg-sky-50 text-sky-700 border border-sky-200/70'
            }`}
          >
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

        <ChevronDown
          className={`w-4.5 h-4.5 text-slate-400 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-sky-600' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          id={panelId}
          role="region"
          aria-labelledby={buttonId}
          className="px-4 sm:px-6 pb-5 pt-4 border-t border-sky-100/80 bg-white"
        >
          {children}
        </div>
      )}
    </section>
  );
};

export const AppSettingsPanel: React.FC<AppSettingsPanelProps> = ({
  settings,
  onChangeSettings,
  payslipProfile,
  onChangePayslipProfile,
  activePTKP,
  onChangePTKP,
  selectedWorkUmkId,
  onChangeWorkUmkId,
  baseSalary,
  onLockNow,
  onRequestDeletePin,
  onExportBackup,
  onRequestRestoreBackup,
  onRequestFactoryReset,
  onOpenSetupWizard,
  onOpenWelcomeScreen,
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
}) => {
  const [openGroups, setOpenGroups] = useState<Record<SettingsGroupId, boolean>>({
    profile: false,
    payroll: false,
    display: false,
    security: false,
    backup: false,
    app: false,
  });

  const [pinDraft, setPinDraft] = useState(
    settings.pinCode?.length === 6 ? settings.pinCode : ''
  );
  const [isCustomCutoff, setIsCustomCutoff] = useState<boolean>(
    settings.payrollCutoffDay !== 1 && settings.payrollCutoffDay !== 16
  );
  const [customCutoffDraft, setCustomCutoffDraft] = useState<string>(
    String(settings.payrollCutoffDay || 25)
  );
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [biometricSupport, setBiometricSupport] =
    useState<BiometricSupportStatus | null>(null);
  const [isRegisteringBiometric, setIsRegisteringBiometric] = useState(false);
  const [biometricStatusMsg, setBiometricStatusMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setPinDraft(settings.pinCode?.length === 6 ? settings.pinCode : '');
  }, [settings.pinCode]);

  useEffect(() => {
    const isCustom =
      settings.payrollCutoffDay !== 1 && settings.payrollCutoffDay !== 16;
    setIsCustomCutoff(isCustom);
    setCustomCutoffDraft(String(settings.payrollCutoffDay || 25));
  }, [settings.payrollCutoffDay]);

  useEffect(() => {
    let active = true;
    checkBiometricSupport().then((res) => {
      if (active) setBiometricSupport(res);
    });
    return () => {
      active = false;
    };
  }, []);

  const toggleGroup = (id: SettingsGroupId) => {
    setOpenGroups((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const anyGroupOpen = Object.values(openGroups).some(Boolean);
  const toggleAllGroups = () => {
    const nextState = !anyGroupOpen;
    setOpenGroups({
      profile: nextState,
      payroll: nextState,
      display: nextState,
      security: nextState,
      backup: nextState,
      app: nextState,
    });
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
    onChangeSettings({
      ...settings,
      pinCode: cleaned,
      pinLockEnabled: enableAppByDefault,
    });
    onShowToast('PIN 6 digit berhasil disimpan');
  };

  const handleToggleBiometric = async (enabled: boolean) => {
    setBiometricStatusMsg(null);
    if (!enabled) {
      onChangeSettings({
        ...settings,
        biometricEnabled: false,
        biometricCredentialId: '',
      });
      onShowToast('Buka kunci biometrik dinonaktifkan');
      return;
    }

    const cleanedPin = (settings.pinCode || pinDraft).replace(/\D/g, '').slice(0, 6);
    if (cleanedPin.length !== 6) {
      onShowToast(
        'Simpan PIN 6 digit terlebih dahulu sebagai cadangan sebelum mengaktifkan biometrik'
      );
      return;
    }

    if (isRegisteringBiometric) return;
    setIsRegisteringBiometric(true);
    try {
      const result = await registerBiometricCredential(
        payslipProfile.employeeName.trim() || undefined
      );
      if (!result.ok || !result.credentialId) {
        const msg =
          result.errorMessage ||
          'Gagal mendaftarkan kunci biometrik pada perangkat ini.';
        setBiometricStatusMsg(msg);
        onShowToast('Pendaftaran biometrik belum berhasil');
        return;
      }

      onChangeSettings({
        ...settings,
        pinCode: cleanedPin,
        pinLockEnabled:
          !settings.pinLockEnabled && !settings.pinLockHistory
            ? true
            : settings.pinLockEnabled,
        biometricEnabled: true,
        biometricCredentialId: result.credentialId,
      });
      onShowToast('Buka kunci Sidik Jari / Face ID berhasil diaktifkan');
    } catch {
      setBiometricStatusMsg(
        'Terjadi kendala saat menghubungkan Sidik Jari / Face ID pada perangkat ini.'
      );
      onShowToast('Pendaftaran biometrik belum berhasil');
    } finally {
      setIsRegisteringBiometric(false);
    }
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

  const umkOptions = [
    { value: '', label: 'Belum ditentukan' },
    ...UMK_DATA_2026.map((u) => ({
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

  const selectedUmk = UMK_DATA_2026.find((u) => u.id === selectedWorkUmkId);
  const payrollSummaryParts = [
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

  const isBiometricActive = Boolean(
    settings.biometricEnabled && settings.biometricCredentialId
  );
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
    if (isBiometricActive) securitySummaryParts.push('Biometrik Aktif');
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
    <div className="space-y-3">
      {/* Bar kontrol ringkas di atas daftar kelompok */}
      <div className="flex items-center justify-between gap-3 px-1">
        <p className="text-xs text-slate-500">
          Ketuk salah satu kategori untuk melihat dan mengubah setelan.
        </p>
        <button
          type="button"
          onClick={toggleAllGroups}
          className="text-xs font-semibold text-sky-700 hover:text-sky-800 whitespace-nowrap shrink-0 py-1 px-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 rounded-md"
        >
          {anyGroupOpen ? 'Tutup semua' : 'Buka semua'}
        </button>
      </div>

      {/* Daftar 6 Kelompok Pengaturan Ringkas */}
      <div className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden divide-y divide-sky-100">
        {/* 1. Profil & Slip Gaji */}
        <AccordionGroup
          id="profile"
          title="Profil & Slip Gaji"
          summary={profileSummary}
          icon={<UserRound className="w-4.5 h-4.5" />}
          isOpen={openGroups.profile}
          onToggle={toggleGroup}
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
        </AccordionGroup>

        {/* 2. Gaji, Lembur & Pajak */}
        <AccordionGroup
          id="payroll"
          title="Gaji, Lembur & Pajak"
          summary={payrollSummary}
          icon={<Calculator className="w-4.5 h-4.5" />}
          isOpen={openGroups.payroll}
          onToggle={toggleGroup}
        >
          <div className="space-y-5">
            {/* Pembagi Tarif Lembur */}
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

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2.5">
                {DIVISOR_PRESETS.map((preset) => {
                  const active = settings.overtimeDivisor === preset.value;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => updateSetting('overtimeDivisor', preset.value)}
                      className={`min-h-[44px] py-2 px-3 text-xs font-mono font-semibold rounded-xl border transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-sky-50/70 text-slate-700 hover:bg-sky-100/70 border-sky-200/80'
                      }`}
                    >
                      1/{preset.value}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 shrink-0">Kustom: 1 /</span>
                <input
                  id="set-overtime-divisor"
                  type="number"
                  min={1}
                  max={400}
                  value={settings.overtimeDivisor}
                  onChange={(e) => {
                    const val = Math.max(1, Math.min(400, Number(e.target.value) || 173));
                    updateSetting('overtimeDivisor', val);
                  }}
                  className="w-24 h-10 px-3 text-right font-mono text-xs font-semibold tabular-nums bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                />
                <span className="text-[11px] text-slate-400">
                  (Standar Kepmenaker RI: 173)
                </span>
              </div>
            </div>

            {/* Tanggal Cut-off & Pola Hari Kerja */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start pt-4 border-t border-sky-100">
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
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-sky-50/90 border border-sky-200/70 rounded-xl">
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-sky-100">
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
        </AccordionGroup>

        {/* 3. Tampilan & Privasi */}
        <AccordionGroup
          id="display"
          title="Tampilan & Privasi"
          summary={displaySummary}
          icon={<EyeOff className="w-4.5 h-4.5" />}
          isOpen={openGroups.display}
          onToggle={toggleGroup}
        >
          <div className="-my-2 divide-y divide-sky-100">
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
        </AccordionGroup>

        {/* 4. Keamanan */}
        <AccordionGroup
          id="security"
          title="Keamanan"
          summary={securitySummary}
          icon={<Shield className="w-4.5 h-4.5" />}
          isOpen={openGroups.security}
          onToggle={toggleGroup}
        >
          <div className="-mt-2 divide-y divide-sky-100">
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

            <div className="py-1">
              <ToggleRow
                id="set-biometric-lock"
                icon={<Fingerprint className="w-4 h-4 text-sky-600 shrink-0" />}
                title="Buka Kunci Biometrik (Sidik Jari / Wajah)"
                description="Gunakan sensor sidik jari atau Face ID untuk membuka layar PIN lebih cepat. PIN 6 digit tetap menjadi cadangan aman."
                checked={isBiometricActive}
                disabled={
                  isRegisteringBiometric ||
                  (biometricSupport !== null && !biometricSupport.supported)
                }
                onChange={() => handleToggleBiometric(!isBiometricActive)}
              />

              {isRegisteringBiometric && (
                <p className="pb-2.5 text-[11px] font-medium text-sky-700">
                  Menunggu konfirmasi sensor sidik jari / wajah perangkat...
                </p>
              )}

              {isBiometricActive && (
                <p className="pb-2.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Kunci biometrik aktif pada perangkat ini</span>
                </p>
              )}

              {biometricSupport && !biometricSupport.supported && (
                <p className="pb-2.5 text-[11px] text-amber-700 leading-relaxed">
                  {biometricSupport.reason}
                </p>
              )}

              {biometricStatusMsg && (
                <p role="alert" className="pb-2.5 text-[11px] text-rose-700 leading-relaxed">
                  {biometricStatusMsg}
                </p>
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
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>Kunci Sekarang</span>
                    </button>
                  )}
                {hasSavedPin && (
                  <button
                    type="button"
                    onClick={onRequestDeletePin}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 text-xs font-semibold text-rose-700 bg-rose-50/70 hover:bg-rose-100/70 border border-rose-200/80 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Hapus PIN</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </AccordionGroup>

        {/* 5. Cadangan & Data */}
        <AccordionGroup
          id="backup"
          title="Cadangan & Data"
          summary={backupSummary}
          icon={<Database className="w-4.5 h-4.5" />}
          isOpen={openGroups.backup}
          onToggle={toggleGroup}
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
            <div className="divide-y divide-sky-100">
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
                id="toggle-auto-backup-archive"
                title="Backup JSON Otomatis Saat Arsip Bulan"
                description="Otomatis mengunduh file cadangan (.json) terbaru setiap kali Anda menyimpan atau mengarsipkan rekap gaji bulanan."
                checked={settings.autoBackupOnArchive !== false}
                onChange={(checked) => {
                  onChangeSettings({
                    ...settings,
                    autoBackupOnArchive: checked,
                  });
                  onShowToast(
                    checked
                      ? 'Backup JSON otomatis saat arsip bulan diaktifkan'
                      : 'Backup JSON otomatis saat arsip bulan dinonaktifkan'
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
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-medium text-rose-700 bg-white hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Unlink className="w-3.5 h-3.5 shrink-0" />
                        <span>Putuskan</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void onLinkAutoBackupFile?.()}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-semibold text-sky-800 bg-white hover:bg-sky-50 border border-sky-200 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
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
                onClick={onExportBackup}
                className="flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-xs font-semibold text-sky-800 bg-sky-50/80 hover:bg-sky-100 border border-sky-200/80 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                <HardDriveDownload className="w-4 h-4 text-sky-600 shrink-0" />
                <span>Cadangkan Data (.json)</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-xs font-semibold text-slate-800 bg-white hover:bg-sky-50/60 border border-sky-200/80 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                <HardDriveUpload className="w-4 h-4 text-sky-600 shrink-0" />
                <span>Pulihkan Backup (.json)</span>
              </button>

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
            <div className="pt-4 border-t border-sky-100 space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-slate-500 leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>
                  Tindakan reset akan menghapus seluruh catatan gaji, lembur, riwayat bulanan, jadwal shift, dan mengembalikan pengaturan ke setelan awal. Pastikan Anda sudah mencadangkan data terlebih dahulu.
                </span>
              </div>
              <button
                type="button"
                onClick={onRequestFactoryReset}
                className="w-full sm:w-auto flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-xs font-semibold text-rose-700 bg-rose-50/70 hover:bg-rose-100/70 border border-rose-200/80 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>Reset Semua Pengaturan &amp; Data ke Bawaan</span>
              </button>
            </div>
          </div>
        </AccordionGroup>

        {/* 6. Aplikasi & Pembaruan */}
        <AccordionGroup
          id="app"
          title="Aplikasi & Pembaruan"
          summary={appSummary}
          summaryHighlight={hasAvailableUpdate}
          icon={<RefreshCw className="w-4.5 h-4.5" />}
          isOpen={openGroups.app}
          onToggle={toggleGroup}
        >
          <div className="space-y-4">
            <div className="-mt-2 divide-y divide-sky-100">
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
              <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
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
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold text-amber-900 bg-white hover:bg-amber-50 border border-amber-300 rounded-lg transition-colors whitespace-nowrap"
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
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-xs font-semibold text-sky-800 bg-sky-50/80 hover:bg-sky-100 disabled:opacity-60 border border-sky-200/80 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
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

              <span className="text-xs text-slate-500 font-mono tabular-nums">
                Versi terpasang: v{APP_CURRENT_VERSION}
              </span>
            </div>

            {(onOpenWelcomeScreen || onOpenSetupWizard) && (
              <div className="pt-4 border-t border-sky-100 space-y-2.5">
                <p className="text-xs font-semibold text-slate-700">
                  Panduan &amp; Pengaturan Awal
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  {onOpenWelcomeScreen && (
                    <button
                      type="button"
                      onClick={onOpenWelcomeScreen}
                      className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-sky-50 border border-sky-200 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>Lihat Layar Sambutan</span>
                    </button>
                  )}
                  {onOpenSetupWizard && (
                    <button
                      type="button"
                      onClick={onOpenSetupWizard}
                      className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 text-xs font-semibold text-sky-800 bg-sky-50/90 hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Compass className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>Buka Setup Awal</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </AccordionGroup>
      </div>
    </div>
  );
};
