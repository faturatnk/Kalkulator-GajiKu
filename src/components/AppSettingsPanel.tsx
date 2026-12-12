import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Calculator,
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  EyeOff,
  FileText,
  Fingerprint,
  FolderSync,
  HardDriveDownload,
  HardDriveUpload,
  Lock,
  RefreshCw,
  RotateCcw,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
  Unlink,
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
  APP_CURRENT_BUILD,
  APP_CURRENT_VERSION,
  AppUpdateCheckResult,
  GITHUB_REPO_SLUG,
  getGithubReleasesPageUrl,
} from '../utils/appUpdateChecker';
import { isCapacitorNative } from '../utils/nativeFileDownload';
import { UMK_DATA_2026 } from '../data/umkData';
import { ThemedSelect } from './ThemedSelect';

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
}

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
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  id,
  title,
  description,
  checked,
  onChange,
}) => (
  <div className="py-3.5 flex items-start justify-between gap-4">
    <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
      <p className="text-[13.5px] font-semibold text-slate-900">{title}</p>
      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{description}</p>
    </label>
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-sky-500/30 ${
        checked
          ? 'bg-sky-600 border-sky-600'
          : 'bg-slate-200 border-slate-300'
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
}) => {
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
  const pinInputRef = useRef<HTMLInputElement | null>(null);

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

  const handleResetPinCode = () => {
    setPinDraft('');
    setBiometricStatusMsg(null);
    if (
      settings.pinCode.length > 0 ||
      settings.pinLockEnabled ||
      settings.pinLockHistory ||
      settings.biometricEnabled
    ) {
      onChangeSettings({
        ...settings,
        pinCode: '',
        pinLockEnabled: false,
        pinLockHistory: false,
        biometricEnabled: false,
        biometricCredentialId: '',
      });
    }
    window.setTimeout(() => pinInputRef.current?.focus(), 0);
    onShowToast('PIN direset. Masukkan 6 digit PIN baru lalu tekan Simpan PIN');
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

  return (
    <div className="space-y-6">
      {/* Baris 1: Tampilan & Privasi + Aturan Gaji & Lembur */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* 1. Tampilan & Privasi */}
        <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-sky-100/80 bg-sky-50/35 flex items-center gap-2.5">
            <EyeOff className="w-4 h-4 text-sky-700 shrink-0" />
            <div>
              <h2 className="font-display text-[15px] font-semibold text-slate-900">
                Tampilan &amp; Privasi
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Atur kenyamanan visual dan sensor nominal gaji saat dibuka
              </p>
            </div>
          </div>

          <div className="px-4 sm:px-6 py-2 divide-y divide-sky-100/80">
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
        </section>

        {/* 2. Aturan Gaji, Lembur & Pajak */}
        <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-sky-100/80 bg-sky-50/35 flex items-center gap-2.5">
            <Calculator className="w-4 h-4 text-sky-700 shrink-0" />
            <div>
              <h2 className="font-display text-[15px] font-semibold text-slate-900">
                Aturan Gaji, Lembur &amp; Pajak
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Standar perhitungan tarif lembur, periode cut-off, PTKP, dan lokasi UMK
              </p>
            </div>
          </div>

          <div className="p-4 sm:p-6 space-y-4">
            {/* Pembagi Tarif Lembur */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="set-overtime-divisor"
                  className="text-xs font-semibold text-slate-700"
                >
                  Pembagi Upah Lembur per Jam
                </label>
                <span className="font-mono text-[11px] text-sky-700 font-medium tabular-nums">
                  Tarif aktif: {formatIDR(estimatedHourlyRate)}/jam
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mb-2">
                {DIVISOR_PRESETS.map((preset) => {
                  const active = settings.overtimeDivisor === preset.value;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => updateSetting('overtimeDivisor', preset.value)}
                      className={`py-2 px-2 text-xs font-mono font-semibold rounded-xl border transition-colors ${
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
                  className="w-24 h-9 px-3 text-right font-mono text-xs font-semibold tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                />
                <span className="text-[11px] text-slate-400">
                  (Standar Kepmenaker RI: 173)
                </span>
              </div>
            </div>

            {/* Tanggal Cut-off & Pola Hari Kerja */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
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
                  className="w-full min-h-9.5 py-1.5 px-3 text-xs font-medium bg-sky-50/40 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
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
                      className="w-20 h-9 px-2.5 text-center font-mono text-xs font-semibold tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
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
                      className={`py-1.5 px-2 text-xs font-semibold rounded-lg transition-colors ${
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                  className="w-full min-h-9.5 py-1.5 px-3 text-xs font-medium bg-sky-50/40 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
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
                  className="w-full min-h-9.5 py-1.5 px-3 text-xs font-medium bg-sky-50/40 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Klik untuk mencari &amp; memilih kota/kabupaten acuan UMK
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Baris 2: Identitas Slip Gaji PDF */}
      <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-sky-100/80 bg-sky-50/35 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-4 h-4 text-sky-700 shrink-0" />
            <div>
              <h2 className="font-display text-[15px] font-semibold text-slate-900">
                Identitas Slip Gaji PDF
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Otomatis muncul pada header dokumen saat mencetak atau mengunduh slip gaji PDF
              </p>
            </div>
          </div>

          {(onOpenWelcomeScreen || onOpenSetupWizard) && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onOpenWelcomeScreen && (
                <button
                  type="button"
                  onClick={onOpenWelcomeScreen}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-sky-50 border border-sky-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Lihat Layar Sambutan</span>
                </button>
              )}
              {onOpenSetupWizard && (
                <button
                  type="button"
                  onClick={onOpenSetupWizard}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-100/80 hover:bg-sky-200/70 border border-sky-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span>Buka Setup Awal</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
              className="w-full h-9.5 px-3 text-xs sm:text-sm bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
            />
          </div>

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
              className="w-full h-9.5 px-3 text-xs sm:text-sm bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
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
              className="w-full h-9.5 px-3 text-xs sm:text-sm font-mono bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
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
              className="w-full h-9.5 px-3 text-xs sm:text-sm bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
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
              className="w-full h-9.5 px-3 text-xs sm:text-sm bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
            />
          </div>
        </div>
      </section>

      {/* Baris 3: Keamanan PIN 6 Digit & Pengelolaan Data */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Kunci PIN Lokal */}
        <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-sky-100/80 bg-sky-50/35 flex items-center gap-2.5">
            <Shield className="w-4 h-4 text-sky-700 shrink-0" />
            <div>
              <h2 className="font-display text-[15px] font-semibold text-slate-900">
                Keamanan Kunci PIN 6 Digit
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Lindungi aplikasi atau riwayat mutasi gaji dengan kode sandi 6 digit
              </p>
            </div>
          </div>

          <div className="px-4 sm:px-6 pt-2 pb-5 divide-y divide-sky-100/80">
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

            {/* Buka Kunci Biometrik (Sidik Jari / Face ID) */}
            <div className="py-3.5 space-y-2">
              <div className="flex items-start justify-between gap-4">
                <label htmlFor="set-biometric-lock" className="min-w-0 flex-1 cursor-pointer">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Fingerprint className="w-4 h-4 text-sky-600 shrink-0" />
                    <p className="text-[13.5px] font-semibold text-slate-900">
                      Buka Kunci Biometrik (Sidik Jari / Wajah)
                    </p>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Gunakan sensor sidik jari, Face ID, atau kunci perangkat untuk membuka layar PIN lebih cepat. PIN 6 digit tetap menjadi cadangan aman.
                  </p>
                </label>

                <button
                  id="set-biometric-lock"
                  type="button"
                  role="switch"
                  aria-checked={Boolean(
                    settings.biometricEnabled && settings.biometricCredentialId
                  )}
                  disabled={
                    isRegisteringBiometric ||
                    (biometricSupport !== null && !biometricSupport.supported)
                  }
                  onClick={() =>
                    handleToggleBiometric(
                      !(settings.biometricEnabled && settings.biometricCredentialId)
                    )
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-sky-500/30 disabled:opacity-50 disabled:cursor-not-allowed ${
                    settings.biometricEnabled && settings.biometricCredentialId
                      ? 'bg-sky-600 border-sky-600'
                      : 'bg-slate-200 border-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                      settings.biometricEnabled && settings.biometricCredentialId
                        ? 'translate-x-5.5'
                        : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {isRegisteringBiometric && (
                <p className="text-[11px] font-medium text-sky-700">
                  Menunggu konfirmasi sensor sidik jari / wajah perangkat...
                </p>
              )}

              {settings.biometricEnabled && settings.biometricCredentialId && (
                <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  Kunci biometrik aktif pada perangkat &amp; browser ini
                </p>
              )}

              {biometricSupport && !biometricSupport.supported && (
                <p className="text-[11px] text-amber-700 leading-relaxed">
                  {biometricSupport.reason}
                </p>
              )}

              {biometricStatusMsg && (
                <p role="alert" className="text-[11px] text-rose-700 leading-relaxed">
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
                  Otomatis mengunci layar PIN jika aplikasi tidak digunakan (memerlukan PIN 6 digit tersimpan).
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
                  className="w-full min-h-9 py-1.5 px-3 text-xs font-semibold bg-sky-50/50 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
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
                {settings.pinCode.length === 6 ? (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-emerald-500"
                      aria-hidden="true"
                    />
                    PIN 6 digit tersimpan
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400">
                    Belum ada PIN tersimpan
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={pinInputRef}
                  id="set-pin-code"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinDraft}
                  onChange={(e) =>
                    setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="••••••"
                  className="w-36 h-9.5 px-3 text-center font-mono text-sm font-bold tracking-[0.35em] bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                />
                <button
                  type="button"
                  onClick={handleSavePinCode}
                  className="px-4 h-9.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors"
                >
                  Simpan PIN
                </button>
                {(settings.pinLockEnabled || settings.pinLockHistory) &&
                  settings.pinCode.length === 6 && (
                    <button
                      type="button"
                      onClick={onLockNow}
                      className="inline-flex items-center gap-1.5 px-3.5 h-9.5 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Kunci Sekarang</span>
                    </button>
                  )}
              </div>

              {/* Opsi Reset PIN & Hapus PIN */}
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetPinCode}
                  disabled={settings.pinCode.length !== 6 && pinDraft.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-sky-800 bg-sky-50/80 hover:bg-sky-100 border border-sky-200/80 rounded-xl transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                  <span>Reset PIN</span>
                </button>

                <button
                  type="button"
                  onClick={onRequestDeletePin}
                  disabled={settings.pinCode.length !== 6}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50/70 hover:bg-rose-100/70 border border-rose-200/80 rounded-xl transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Hapus PIN</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Pengelolaan Data, Pengingat Backup & Reset */}
        <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-sky-100/80 bg-sky-50/35 flex items-center gap-2.5">
            <Sliders className="w-4 h-4 text-sky-700 shrink-0" />
            <div>
              <h2 className="font-display text-[15px] font-semibold text-slate-900">
                Cadangan Otomatis, Pengingat &amp; Reset
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Atur pengingat backup berkala, auto-backup JSON saat arsip bulan, atau pulihkan data
              </p>
            </div>
          </div>

          <div className="p-4 sm:p-6 space-y-4">
            {/* Status Terakhir Dicadangkan */}
            <div className="px-3.5 py-2.5 bg-sky-50/70 border border-sky-200/70 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <CheckCircle2
                  className={`w-3.5 h-3.5 shrink-0 ${
                    settings.lastBackupAt ? 'text-emerald-600' : 'text-amber-500'
                  }`}
                />
                <span>Terakhir dicadangkan:</span>
              </span>
              <span className="font-semibold text-slate-900">
                {formatLastBackupSummary(settings.lastBackupAt)}
              </span>
            </div>

            {/* Pengingat Backup Berkala & Auto-Backup Saat Arsip */}
            <div className="divide-y divide-sky-100 border border-sky-100/90 rounded-xl px-3.5 sm:px-4 bg-white">
              <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-semibold text-slate-900 flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    <span>Pengingat Backup Berkala</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Menampilkan pengingat lembut untuk mengunduh file cadangan JSON sesuai jadwal pilihan Anda.
                  </p>
                </div>
                <div className="w-full sm:w-52 shrink-0">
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
                  />
                </div>
              </div>

              <ToggleRow
                id="toggle-auto-backup-archive"
                title="Backup JSON Otomatis Saat Arsip Bulan"
                description="Otomatis mengunduh file cadangan (.json) terbaru setiap kali Anda menyimpan/mengarsipkan rekap gaji bulanan."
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

            {/* Sinkronisasi File JSON Otomatis (Desktop Chrome/Edge) */}
            <div className="p-3.5 sm:p-4 bg-sky-50/45 border border-sky-200/75 rounded-xl space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-slate-900 flex items-center gap-1.5">
                    <FolderSync className="w-4 h-4 text-sky-600 shrink-0" />
                    <span>Auto-Backup Langsung ke File Perangkat</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    {isAutoBackupFileSupported
                      ? 'Pilih 1 file .json di folder laptop/PC Anda. Setiap perubahan data akan otomatis tersimpan ke file tersebut tanpa mengunduh file berulang.'
                      : 'Browser HP/Safari tidak mengizinkan penulisan file diam-diam ke memori perangkat. Gunakan Pengingat Berkala dan Auto-Backup Saat Arsip Bulan di atas agar data selalu aman.'}
                  </p>
                </div>
              </div>

              {isAutoBackupFileSupported && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {linkedBackupFile ? (
                    <>
                      <span className="text-xs font-medium text-sky-900 bg-white border border-sky-200 rounded-lg px-2.5 py-1.5 truncate max-w-full">
                        File tertaut: <strong className="font-semibold">{linkedBackupFile.name}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => void onSyncAutoBackupFileNow?.()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap"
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
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 bg-white hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Unlink className="w-3.5 h-3.5 shrink-0" />
                        <span>Putuskan</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void onLinkAutoBackupFile?.()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-sky-800 bg-white hover:bg-sky-50 border border-sky-200 rounded-xl transition-colors whitespace-nowrap"
                    >
                      <FolderSync className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>Pilih File Auto-Backup (.json)</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onExportBackup}
                className="flex items-center justify-center gap-2 px-4 py-3 text-xs font-semibold text-sky-800 bg-sky-50/80 hover:bg-sky-100 border border-sky-200/80 rounded-xl transition-colors whitespace-nowrap"
              >
                <HardDriveDownload className="w-4 h-4 text-sky-600 shrink-0" />
                <span>Cadangkan Data (.json)</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 px-4 py-3 text-xs font-semibold text-slate-800 bg-white hover:bg-sky-50/60 border border-sky-200/80 rounded-xl transition-colors whitespace-nowrap"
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

            <div className="pt-2 border-t border-sky-100">
              <button
                type="button"
                onClick={onRequestFactoryReset}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-rose-700 bg-rose-50/70 hover:bg-rose-100/70 border border-rose-200/80 rounded-xl transition-colors"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>Reset Semua Pengaturan &amp; Data ke Bawaan</span>
              </button>
            </div>

            <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>
                Penyimpanan persisten browser diaktifkan otomatis untuk membantu melindungi data lokal Anda.
              </span>
            </p>
          </div>
        </section>

        {/* 6. Pembaruan Aplikasi (APK) */}
        <section className="bg-white border border-sky-200/80 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 border-b border-sky-100 bg-sky-50/40 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <RefreshCw className="w-4 h-4 text-sky-600 shrink-0" />
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Pembaruan Aplikasi
                </h3>
                <p className="text-xs text-slate-500">
                  {isCapacitorNative()
                    ? `APK v${APP_CURRENT_VERSION}${APP_CURRENT_BUILD > 0 ? ` · Build #${APP_CURRENT_BUILD}` : ''}`
                    : `Versi Web v${APP_CURRENT_VERSION}`}
                </p>
              </div>
            </div>
            <span className="text-[11px] font-semibold text-sky-700 bg-sky-50 border border-sky-200/80 rounded-lg px-2.5 py-1 whitespace-nowrap shrink-0">
              v{APP_CURRENT_VERSION}
            </span>
          </div>

          <div className="px-5 py-4 space-y-3.5">
            <ToggleRow
              id="toggle-auto-check-updates"
              title="Notifikasi Popup Update Otomatis"
              description="Otomatis memeriksa rilis APK terbaru saat aplikasi dibuka di Android dan menampilkan popup jika ada versi baru."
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

            {updateCheckResult?.status === 'update_available' &&
              updateCheckResult.release && (
                <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-sky-900">
                      Tersedia v{updateCheckResult.release.version}
                      {updateCheckResult.release.buildNumber > 0
                        ? ` (Build #${updateCheckResult.release.buildNumber})`
                        : ''}
                    </p>
                    <p className="text-[11px] text-sky-700 mt-0.5 truncate">
                      {updateCheckResult.release.changelog ||
                        'Pembaruan fitur dan perbaikan terbaru siap diunduh.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenUpdateModal?.()}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>Unduh Update</span>
                  </button>
                </div>
              )}

            {updateCheckResult?.status === 'up_to_date' && (
              <p className="text-xs font-medium text-emerald-700 bg-emerald-50/70 border border-emerald-200/80 rounded-xl px-3.5 py-2.5 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Aplikasi Anda sudah menggunakan versi terbaru.</span>
              </p>
            )}

            {updateCheckResult?.status === 'private_or_not_found' && (
              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-2">
                <p className="text-xs text-amber-900 leading-relaxed">
                  Repositori GitHub saat ini berstatus <strong>Private</strong> sehingga pengecekan otomatis belum dapat membaca rilis tanpa login. Anda tetap bisa membuka halaman Rilis langsung lewat Chrome untuk mengunduh APK terbaru, atau ubah repositori ke <strong>Public</strong> setelah artifact kunci rahasia dihapus agar popup update berjalan otomatis.
                </p>
                {updateCheckResult.releasesPageUrl && (
                  <a
                    href={updateCheckResult.releasesPageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-900 bg-white hover:bg-amber-50 border border-amber-300 rounded-lg transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span>Buka Halaman Rilis GitHub</span>
                  </a>
                )}
              </div>
            )}

            {updateCheckResult?.status === 'no_repo' && (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                Pengecekan pembaruan otomatis aktif pada aplikasi Android (APK) yang di-build melalui GitHub Actions.
              </p>
            )}

            {updateCheckResult?.status === 'network_error' && (
              <p role="alert" className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                {updateCheckResult.errorMessage ||
                  'Gagal memeriksa pembaruan aplikasi.'}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={isCheckingUpdate}
                onClick={() => void onCheckForUpdate?.()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-sky-800 bg-sky-50/80 hover:bg-sky-100 disabled:opacity-60 border border-sky-200/80 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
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

              {GITHUB_REPO_SLUG && (
                <a
                  href={getGithubReleasesPageUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Halaman Rilis APK</span>
                </a>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
