import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  MapPin,
  Plus,
  Scale,
  SlidersHorizontal,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppSettings,
  DeductionItem,
  IncomeItem,
  PTKPStatus,
  PayslipProfile,
  ShiftCalendarConfig,
  WorkingShiftCode,
} from '../types/income';
import { UMK_DATA_2026, getUmkDatasetForYear } from '../data/umkData';
import {
  PTKP_OPTIONS,
  formatIDR,
  formatNumberID,
  parseCurrencyDigits,
} from '../utils/formatters';
import { useScrollLock } from '../hooks/useScrollLock';
import { BrandLogo } from './BrandLogo';
import { BlueCardBackdrop } from './BlueCardBackdrop';
import { ThemedSelect } from './ThemedSelect';

export type SetupShiftSelection = WorkingShiftCode | 'reguler';

export interface InitialSetupResult {
  profile: PayslipProfile;
  selectedWorkUmkId: string;
  baseSalary: number;
  mealAllowance: number;
  transportAllowance: number;
  shiftAllowance: number;
  positionAllowance: number;
  ptkpStatus: PTKPStatus;
  workDaysPerWeek: 5 | 6;
  paydayDay?: number;
  payrollCutoffDay: number;
  currentShift: SetupShiftSelection;
  autoRotateShift: boolean;
  overtimeDivisor: number;
  showTodayShiftBanner: boolean;
  compactHistoryNumbers: boolean;
}

interface InitialSetupModalProps {
  isOpen: boolean;
  selectedYear: number;
  initialProfile: PayslipProfile;
  initialWorkUmkId: string;
  initialBaseSalary: number;
  initialItems: IncomeItem[];
  initialDeductions: DeductionItem[];
  initialShiftCalendar: ShiftCalendarConfig;
  initialSettings: AppSettings;
  onSkip: () => void;
  onComplete: (result: InitialSetupResult) => void;
}

type AllowanceKey = 'meal' | 'transport' | 'shift' | 'position';

const ALLOWANCE_DEFS: {
  key: AllowanceKey;
  label: string;
  shortLabel: string;
  placeholder: string;
}[] = [
  { key: 'meal', label: 'Tunjangan Makan', shortLabel: 'Makan', placeholder: '500.000' },
  {
    key: 'transport',
    label: 'Tunjangan Transportasi',
    shortLabel: 'Transport',
    placeholder: '400.000',
  },
  { key: 'shift', label: 'Tunjangan Shift', shortLabel: 'Shift', placeholder: '300.000' },
  {
    key: 'position',
    label: 'Tunjangan Jabatan',
    shortLabel: 'Jabatan',
    placeholder: '750.000',
  },
];

const SHIFT_OPTIONS: {
  code: SetupShiftSelection;
  title: string;
  hours: string;
}[] = [
  { code: 'shift_1', title: 'Shift 1 (Pagi)', hours: '06.00 – 14.00' },
  { code: 'shift_2', title: 'Shift 2 (Siang)', hours: '14.00 – 22.00' },
  { code: 'shift_3', title: 'Shift 3 (Malam)', hours: '22.00 – 06.00' },
  { code: 'reguler', title: 'Non-Shift (Reguler)', hours: 'Jam kerja normal' },
];

const DIVISOR_OPTIONS = [173, 160, 184, 200];

const WIZARD_STEPS = [
  {
    id: 'profil',
    shortTitle: 'Profil Karyawan',
    heading: 'Profil Karyawan',
    subtitle: 'Digunakan sebagai identitas otomatis saat mencetak slip gaji PDF.',
    icon: UserCheck,
  },
  {
    id: 'gaji',
    shortTitle: 'Lokasi & Gaji Pokok',
    heading: 'Lokasi Kerja & Gaji Pokok',
    subtitle: 'Pilih kota kerja agar gaji pokok terisi otomatis sesuai UMK/UMP.',
    icon: MapPin,
  },
  {
    id: 'tunjangan',
    shortTitle: 'Tunjangan Rutin',
    heading: 'Tunjangan Rutin',
    subtitle: 'Pilih tunjangan tetap yang Anda terima setiap bulan (opsional).',
    icon: Wallet,
  },
  {
    id: 'ptkp',
    shortTitle: 'PTKP & Hari Kerja',
    heading: 'Pajak PTKP & Hari Kerja',
    subtitle: 'Menentukan tarif potongan PPh 21 TER dan pembagi hari absensi.',
    icon: Scale,
  },
  {
    id: 'shift',
    shortTitle: 'Shift & Cut-Off',
    heading: 'Shift & Tanggal Cut-Off',
    subtitle: 'Atur jadwal shift aktif minggu ini dan tanggal tutup periode gaji.',
    icon: CalendarClock,
  },
  {
    id: 'preferensi',
    shortTitle: 'Preferensi & Simpan',
    heading: 'Preferensi & Konfirmasi',
    subtitle: 'Sesuaikan opsi tambahan dan periksa ringkasan sebelum menyimpan.',
    icon: SlidersHorizontal,
  },
] as const;

function findExistingAllowanceAmount(items: IncomeItem[], keyword: string): number {
  const found = items.find(
    (item) =>
      item.enabled &&
      item.category === 'tunjangan' &&
      item.name.toLowerCase().includes(keyword.toLowerCase())
  );
  return found ? found.amount : 0;
}

interface QuickToggleRowProps {
  id: string;
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

const QuickToggleRow: React.FC<QuickToggleRowProps> = ({
  id,
  title,
  description,
  checked,
  onChange,
}) => (
  <div className="py-3.5 flex items-start justify-between gap-4">
    <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
      <p className="text-[13.5px] font-semibold text-slate-900">{title}</p>
      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
        {description}
      </p>
    </label>
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/30 ${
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

export const InitialSetupModal: React.FC<InitialSetupModalProps> = ({
  isOpen,
  selectedYear,
  initialProfile,
  initialWorkUmkId,
  initialBaseSalary,
  initialItems,
  initialDeductions,
  initialShiftCalendar,
  initialSettings,
  onSkip,
  onComplete,
}) => {
  useScrollLock(isOpen);

  const [stepIndex, setStepIndex] = useState(0);

  // 1. Profil Karyawan
  const [employeeName, setEmployeeName] = useState(initialProfile.employeeName);
  const [companyName, setCompanyName] = useState(initialProfile.companyName);
  const [employeeId, setEmployeeId] = useState(initialProfile.employeeId);
  const [jobTitle, setJobTitle] = useState(initialProfile.jobTitle);

  // 2. Lokasi Kerja -> Gaji Pokok Otomatis
  const [workUmkId, setWorkUmkId] = useState(initialWorkUmkId);
  const [baseSalary, setBaseSalary] = useState<number>(initialBaseSalary);

  // 3. Jenis Tunjangan Simpel
  const initialAllowances: Record<AllowanceKey, number> = {
    meal: findExistingAllowanceAmount(initialItems, 'makan'),
    transport: findExistingAllowanceAmount(initialItems, 'transport'),
    shift: findExistingAllowanceAmount(initialItems, 'shift'),
    position: findExistingAllowanceAmount(initialItems, 'jabatan'),
  };
  const [allowanceAmounts, setAllowanceAmounts] =
    useState<Record<AllowanceKey, number>>(initialAllowances);
  const [enabledAllowances, setEnabledAllowances] = useState<
    Record<AllowanceKey, boolean>
  >({
    meal: initialAllowances.meal > 0,
    transport: initialAllowances.transport > 0,
    shift: initialAllowances.shift > 0,
    position: initialAllowances.position > 0,
  });

  // 4. Jenis PTKP & Pola Hari Kerja
  const [ptkpStatus, setPtkpStatus] = useState<PTKPStatus>(
    initialDeductions.find((d) => d.type === 'pph21_ptkp')?.ptkpStatus ?? 'TK/0'
  );
  const [workDaysPerWeek, setWorkDaysPerWeek] = useState<5 | 6>(
    initialSettings.workDaysPerWeek
  );

  // 5. Shift & Tanggal Cut Off
  const [currentShift, setCurrentShift] = useState<SetupShiftSelection>(
    initialShiftCalendar.rotation?.enabled === false
      ? 'reguler'
      : initialShiftCalendar.rotation?.anchorShift ?? 'shift_1'
  );
  const [paydayDay, setPaydayDay] = useState<number | undefined>(
    initialSettings.paydayDay
  );
  const [payrollCutoffDay, setPayrollCutoffDay] = useState<number>(
    initialSettings.payrollCutoffDay || 1
  );
  const [cutoffMode, setCutoffMode] = useState<'1' | '16' | 'custom'>(
    initialSettings.payrollCutoffDay === 16
      ? '16'
      : initialSettings.payrollCutoffDay === 1 || !initialSettings.payrollCutoffDay
      ? '1'
      : 'custom'
  );
  const [customCutoffDraft, setCustomCutoffDraft] = useState<string>(
    String(
      initialSettings.payrollCutoffDay &&
        initialSettings.payrollCutoffDay !== 1 &&
        initialSettings.payrollCutoffDay !== 16
        ? initialSettings.payrollCutoffDay
        : 25
    )
  );

  // 6. Preferensi Tambahan
  const [overtimeDivisor, setOvertimeDivisor] = useState<number>(
    initialSettings.overtimeDivisor || 173
  );
  const [autoRotateShift, setAutoRotateShift] = useState<boolean>(
    initialShiftCalendar.rotation?.enabled ?? true
  );
  const [showTodayShiftBanner, setShowTodayShiftBanner] = useState<boolean>(
    initialSettings.showTodayShiftBanner
  );
  const [compactHistoryNumbers, setCompactHistoryNumbers] = useState<boolean>(
    initialSettings.compactHistoryNumbers
  );

  useEffect(() => {
    if (!isOpen) return;
    setStepIndex(0);
    setEmployeeName(initialProfile.employeeName);
    setCompanyName(initialProfile.companyName);
    setEmployeeId(initialProfile.employeeId);
    setJobTitle(initialProfile.jobTitle);
    setWorkUmkId(initialWorkUmkId);
    setBaseSalary(initialBaseSalary);

    const nextAllowances: Record<AllowanceKey, number> = {
      meal: findExistingAllowanceAmount(initialItems, 'makan'),
      transport: findExistingAllowanceAmount(initialItems, 'transport'),
      shift: findExistingAllowanceAmount(initialItems, 'shift'),
      position: findExistingAllowanceAmount(initialItems, 'jabatan'),
    };
    setAllowanceAmounts(nextAllowances);
    setEnabledAllowances({
      meal: nextAllowances.meal > 0,
      transport: nextAllowances.transport > 0,
      shift: nextAllowances.shift > 0,
      position: nextAllowances.position > 0,
    });

    setPtkpStatus(
      initialDeductions.find((d) => d.type === 'pph21_ptkp')?.ptkpStatus ?? 'TK/0'
    );
    setWorkDaysPerWeek(initialSettings.workDaysPerWeek);
    setCurrentShift(
      initialShiftCalendar.rotation?.enabled === false
        ? 'reguler'
        : initialShiftCalendar.rotation?.anchorShift ?? 'shift_1'
    );
    setPaydayDay(initialSettings.paydayDay);
    const cutoffDay = initialSettings.payrollCutoffDay || 1;
    setPayrollCutoffDay(cutoffDay);
    setCutoffMode(cutoffDay === 16 ? '16' : cutoffDay === 1 ? '1' : 'custom');
    setCustomCutoffDraft(
      String(cutoffDay !== 1 && cutoffDay !== 16 ? cutoffDay : 25)
    );
    setOvertimeDivisor(initialSettings.overtimeDivisor || 173);
    setAutoRotateShift(initialShiftCalendar.rotation?.enabled ?? true);
    setShowTodayShiftBanner(initialSettings.showTodayShiftBanner);
    setCompactHistoryNumbers(initialSettings.compactHistoryNumbers);
  }, [
    isOpen,
    initialProfile,
    initialWorkUmkId,
    initialBaseSalary,
    initialItems,
    initialDeductions,
    initialShiftCalendar,
    initialSettings,
  ]);

  const umkDataset = useMemo(
    () => getUmkDatasetForYear(selectedYear),
    [selectedYear]
  );

  const selectedUmkEntry = useMemo(
    () => umkDataset.find((u) => u.id === workUmkId) ?? null,
    [umkDataset, workUmkId]
  );

  const umkSelectOptions = useMemo(
    () => [
      { value: '', label: 'Pilih kota / kabupaten lokasi kerja...' },
      ...umkDataset.map((u) => ({
        value: u.id,
        label: `${u.region} (${u.province})`,
      })),
    ],
    [umkDataset]
  );

  const activeStep = WIZARD_STEPS[stepIndex];
  const StepIcon = activeStep.icon;
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === WIZARD_STEPS.length - 1;

  const handleSelectWorkLocation = (nextId: string) => {
    setWorkUmkId(nextId);
    const matched = umkDataset.find((u) => u.id === nextId);
    if (matched) {
      setBaseSalary(matched.amount);
    }
  };

  const toggleAllowance = (key: AllowanceKey) => {
    setEnabledAllowances((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCutoffMode = (mode: '1' | '16' | 'custom') => {
    setCutoffMode(mode);
    if (mode === '1') {
      setPayrollCutoffDay(1);
    } else if (mode === '16') {
      setPayrollCutoffDay(16);
    } else {
      const parsed = Math.max(1, Math.min(31, parseInt(customCutoffDraft, 10) || 25));
      setPayrollCutoffDay(parsed);
    }
  };

  const activeMeal = enabledAllowances.meal ? allowanceAmounts.meal : 0;
  const activeTransport = enabledAllowances.transport ? allowanceAmounts.transport : 0;
  const activeShiftAllow = enabledAllowances.shift ? allowanceAmounts.shift : 0;
  const activePosition = enabledAllowances.position ? allowanceAmounts.position : 0;
  const totalAllowances =
    activeMeal + activeTransport + activeShiftAllow + activePosition;
  const totalFixedPreview = baseSalary + totalAllowances;
  const activeAllowanceCount = ALLOWANCE_DEFS.filter(
    (d) => enabledAllowances[d.key]
  ).length;

  const submitFinalSetup = () => {
    onComplete({
      profile: {
        employeeName: employeeName.trim(),
        employeeId: employeeId.trim(),
        companyName: companyName.trim(),
        jobTitle: jobTitle.trim(),
        department: initialProfile.department,
      },
      selectedWorkUmkId: workUmkId,
      baseSalary: Math.max(0, baseSalary),
      mealAllowance: Math.max(0, activeMeal),
      transportAllowance: Math.max(0, activeTransport),
      shiftAllowance: Math.max(0, activeShiftAllow),
      positionAllowance: Math.max(0, activePosition),
      ptkpStatus,
      workDaysPerWeek,
      paydayDay:
        paydayDay && paydayDay >= 1 && paydayDay <= 31 ? paydayDay : undefined,
      payrollCutoffDay: Math.max(1, Math.min(31, payrollCutoffDay || 1)),
      currentShift,
      autoRotateShift: currentShift === 'reguler' ? false : autoRotateShift,
      overtimeDivisor: Math.max(1, Math.min(400, overtimeDivisor || 173)),
      showTodayShiftBanner,
      compactHistoryNumbers,
    });
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLastStep) {
      setStepIndex((prev) => Math.min(WIZARD_STEPS.length - 1, prev + 1));
      return;
    }
    submitFinalSetup();
  };

  const selectedShiftLabel =
    SHIFT_OPTIONS.find((opt) => opt.code === currentShift)?.title ?? 'Shift 1 (Pagi)';

  const cutoffSummaryLabel =
    (paydayDay ? `Gajian Tgl ${paydayDay} · ` : '') +
    (payrollCutoffDay <= 1
      ? 'Cut-Off Tgl 1 – Akhir Bulan'
      : `Cut-Off Tgl ${payrollCutoffDay} – ${payrollCutoffDay - 1}`);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-white flex flex-col overflow-hidden no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="initial-setup-title"
    >
      {/* Corak ringan terpusat di tengah dengan gradasi putih dalam di atas & bawah */}
      <div
        className="pointer-events-none fixed inset-x-0 top-20 bottom-20 overflow-hidden z-0"
        aria-hidden="true"
      >
        <BlueCardBackdrop variant="hero" tone="light" />
        <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-white via-white/95 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-white via-white/95 to-transparent" />
      </div>

      {/* Top m-Banking Stepper Header */}
      <header className="relative z-20 bg-white shrink-0">
        <div className="max-w-xl mx-auto px-5 sm:px-6 pt-[max(1.125rem,var(--app-safe-top))] pb-3.5">
          <div className="flex items-center justify-between gap-3">
            <BrandLogo size="sm" />
            <button
              type="button"
              onClick={onSkip}
              aria-label="Lewati pengaturan awal"
              title="Lewati"
              className="w-10 h-10 rounded-full bg-sky-50/90 hover:bg-sky-100 border border-sky-200/80 text-sky-700 shadow-xs inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between gap-3 text-xs">
            <p className="font-semibold text-slate-800 truncate">
              <span className="text-sky-700 tabular-nums">
                Langkah {stepIndex + 1} dari {WIZARD_STEPS.length}
              </span>
              <span className="mx-1.5 text-slate-300" aria-hidden="true">
                —
              </span>
              <span>{activeStep.shortTitle}</span>
            </p>
            <span className="text-[11px] font-medium text-slate-500 tabular-nums shrink-0">
              {Math.round(((stepIndex + 1) / WIZARD_STEPS.length) * 100)}%
            </span>
          </div>

          {/* Segmented Clickable Progress Bar */}
          <div
            className="grid grid-cols-6 gap-1.5 mt-2"
            role="tablist"
            aria-label="Langkah pengaturan awal"
          >
            {WIZARD_STEPS.map((step, idx) => {
              const isActive = idx === stepIndex;
              const isPassed = idx < stepIndex;
              return (
                <button
                  key={step.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Langkah ${idx + 1}: ${step.shortTitle}`}
                  onClick={() => setStepIndex(idx)}
                  className="py-1 group focus:outline-none cursor-pointer"
                >
                  <span
                    className={`block h-1.5 w-full rounded-full transition-colors duration-150 ${
                      isActive
                        ? 'bg-sky-600'
                        : isPassed
                          ? 'bg-sky-400'
                          : 'bg-sky-200/80 group-hover:bg-sky-300'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>
        {/* Deep white fade blending header smoothly into wizard body & status bar */}
        <div
          className="pointer-events-none select-none absolute left-0 right-0 -bottom-10 h-10 bg-gradient-to-b from-white via-white/90 to-transparent"
          aria-hidden="true"
        />
      </header>

      {/* Scrollable Single-Category Body */}
      <form onSubmit={handleFormSubmit} className="relative z-10 flex-1 flex flex-col min-h-0">
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-5 sm:px-6 py-7 sm:py-8">
          <div className="max-w-xl mx-auto min-h-full flex flex-col justify-center">
            <section className="bg-white rounded-3xl ring-1 ring-sky-100/90 shadow-[0_28px_64px_-12px_rgba(2,132,199,0.28),0_14px_30px_-8px_rgba(29,99,255,0.16),0_4px_12px_-2px_rgba(14,165,233,0.1)] p-5 sm:p-7">
              {/* Category Header */}
              <div className="pb-5 border-b border-sky-100 flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-sky-50 border border-sky-200/75 flex items-center justify-center text-sky-600 shrink-0">
                  <StepIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h1
                    id="initial-setup-title"
                    className="font-display text-lg sm:text-xl font-bold text-slate-900 tracking-tight text-balance"
                  >
                    {activeStep.heading}
                  </h1>
                  <p className="text-xs sm:text-[13px] text-slate-500 mt-1 leading-relaxed">
                    {activeStep.subtitle}
                  </p>
                </div>
              </div>

              {/* Step 1: Profil Karyawan */}
              {stepIndex === 0 && (
                <div className="pt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="setup-emp-name"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Nama Lengkap
                    </label>
                    <input
                      id="setup-emp-name"
                      type="text"
                      value={employeeName}
                      onChange={(e) => setEmployeeName(e.target.value)}
                      placeholder="Misal: Budi Santoso"
                      className="w-full h-11 px-3.5 text-sm bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-sky-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="setup-company"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Perusahaan / Instansi
                    </label>
                    <input
                      id="setup-company"
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Misal: PT Maju Bersama"
                      className="w-full h-11 px-3.5 text-sm bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-sky-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="setup-emp-id"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      NIK / ID Karyawan (Opsional)
                    </label>
                    <input
                      id="setup-emp-id"
                      type="text"
                      value={employeeId}
                      onChange={(e) => setEmployeeId(e.target.value)}
                      placeholder="Misal: EMP-2026042"
                      className="w-full h-11 px-3.5 text-sm font-mono bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-sky-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="setup-job"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Jabatan (Opsional)
                    </label>
                    <input
                      id="setup-job"
                      type="text"
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      placeholder="Misal: Operator Produksi"
                      className="w-full h-11 px-3.5 text-sm bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-sky-600"
                    />
                  </div>
                </div>
              )}

              {/* Step 2: Lokasi Kerja & Gaji Pokok */}
              {stepIndex === 1 && (
                <div className="pt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="setup-umk"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Kota / Kabupaten Kerja (Acuan UMK {Math.max(2026, selectedYear)})
                    </label>
                    <ThemedSelect
                      id="setup-umk"
                      popupTitle="Pilih Lokasi Kerja (Acuan UMK)"
                      ariaLabel="Lokasi kerja acuan UMK"
                      searchable
                      leadingSearchIcon
                      searchPlaceholder="Ketik kota, kabupaten, atau provinsi..."
                      emptySearchText="Lokasi tidak ditemukan."
                      value={workUmkId}
                      onChange={handleSelectWorkLocation}
                      options={umkSelectOptions}
                      className="w-full min-h-11 py-2.5 px-3.5 text-sm font-medium bg-sky-50/40 hover:bg-sky-50 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor="setup-base-salary"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Gaji Pokok Bulanan
                      </label>
                      {selectedUmkEntry && baseSalary !== selectedUmkEntry.amount && (
                        <button
                          type="button"
                          onClick={() => setBaseSalary(selectedUmkEntry.amount)}
                          className="text-xs font-semibold text-sky-700 hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Ikuti UMK ({formatIDR(selectedUmkEntry.amount)})
                        </button>
                      )}
                    </div>
                    <div className="relative flex items-center">
                      <span className="absolute left-3.5 text-sm font-semibold text-slate-400 pointer-events-none">
                        Rp
                      </span>
                      <input
                        id="setup-base-salary"
                        type="text"
                        inputMode="numeric"
                        value={formatNumberID(baseSalary)}
                        onChange={(e) =>
                          setBaseSalary(parseCurrencyDigits(e.target.value))
                        }
                        className="w-full h-12 pl-10 pr-4 text-right font-mono text-base sm:text-lg font-bold tabular-nums bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:border-sky-600"
                      />
                    </div>
                  </div>

                  {selectedUmkEntry && (
                    <p className="text-xs text-sky-800 bg-sky-50/80 border border-sky-200/70 rounded-xl px-3.5 py-2.5">
                      Acuan {selectedUmkEntry.type} {selectedUmkEntry.region}:{' '}
                      <strong className="font-mono tabular-nums">
                        {formatIDR(selectedUmkEntry.amount)}
                      </strong>{' '}
                      (dapat diubah manual kapan saja).
                    </p>
                  )}
                </div>
              )}

              {/* Step 3: Tunjangan Rutin */}
              {stepIndex === 2 && (
                <div className="pt-5 space-y-5">
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-2.5">
                      Pilih Jenis Tunjangan Aktif
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      {ALLOWANCE_DEFS.map((def) => {
                        const active = enabledAllowances[def.key];
                        return (
                          <button
                            key={def.key}
                            type="button"
                            onClick={() => toggleAllowance(def.key)}
                            aria-pressed={active}
                            className={`flex items-center gap-2.5 min-h-[46px] px-3.5 py-2 text-sm font-semibold rounded-2xl border transition-colors cursor-pointer ${
                              active
                                ? 'bg-sky-50 text-sky-900 border-sky-500'
                                : 'bg-white text-slate-700 border-sky-200/80 hover:bg-sky-50/50'
                            }`}
                          >
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                                active
                                  ? 'bg-sky-600 border-sky-600 text-white'
                                  : 'bg-white border-slate-300 text-slate-400'
                              }`}
                            >
                              {active ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <Plus className="w-3 h-3" />
                              )}
                            </span>
                            <span className="truncate">{def.shortLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {ALLOWANCE_DEFS.some((d) => enabledAllowances[d.key]) ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1 border-t border-sky-100">
                      {ALLOWANCE_DEFS.filter((d) => enabledAllowances[d.key]).map(
                        (def) => (
                          <div key={def.key} className="pt-2 sm:pt-3">
                            <label
                              htmlFor={`setup-allow-${def.key}`}
                              className="block text-xs font-semibold text-slate-700 mb-1.5"
                            >
                              {def.label}
                            </label>
                            <div className="relative flex items-center">
                              <span className="absolute left-3.5 text-xs font-semibold text-slate-400 pointer-events-none">
                                Rp
                              </span>
                              <input
                                id={`setup-allow-${def.key}`}
                                type="text"
                                inputMode="numeric"
                                placeholder={def.placeholder}
                                value={
                                  allowanceAmounts[def.key] > 0
                                    ? formatNumberID(allowanceAmounts[def.key])
                                    : ''
                                }
                                onChange={(e) =>
                                  setAllowanceAmounts((prev) => ({
                                    ...prev,
                                    [def.key]: parseCurrencyDigits(e.target.value),
                                  }))
                                }
                                className="w-full h-11 pl-10 pr-3.5 text-right font-mono text-sm font-bold tabular-nums bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-sky-600"
                              />
                            </div>
                          </div>
                        )
                      )}
                    </div>
                  ) : (
                    <p className="text-xs sm:text-[13px] text-slate-500 pt-1">
                      Belum ada tunjangan dipilih. Anda bisa memilih di atas atau langsung tekan Lanjut.
                    </p>
                  )}
                </div>
              )}

              {/* Step 4: PTKP & Pola Hari Kerja */}
              {stepIndex === 3 && (
                <div className="pt-5 space-y-5">
                  <div>
                    <label
                      htmlFor="setup-ptkp"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Status PTKP (Penghasilan Tidak Kena Pajak)
                    </label>
                    <ThemedSelect
                      id="setup-ptkp"
                      popupTitle="Pilih Status PTKP"
                      ariaLabel="Jenis PTKP"
                      value={ptkpStatus}
                      onChange={(val) => setPtkpStatus(val as PTKPStatus)}
                      options={PTKP_OPTIONS.map((opt) => ({
                        value: opt.code,
                        label: opt.label,
                      }))}
                      className="w-full min-h-11 py-2.5 px-3.5 text-sm font-medium bg-sky-50/40 hover:bg-sky-50 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-slate-700 mb-2">
                      Pola Hari Kerja per Minggu
                    </span>
                    <div className="grid grid-cols-2 gap-3">
                      {([
                        {
                          days: 5 as const,
                          title: '5 Hari Kerja',
                          desc: 'Senin – Jumat (21 hari/bln)',
                        },
                        {
                          days: 6 as const,
                          title: '6 Hari Kerja',
                          desc: 'Senin – Sabtu (25 hari/bln)',
                        },
                      ]).map((opt) => {
                        const active = workDaysPerWeek === opt.days;
                        return (
                          <button
                            key={opt.days}
                            type="button"
                            onClick={() => setWorkDaysPerWeek(opt.days)}
                            aria-pressed={active}
                            className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-sky-50 border-sky-500 text-sky-950'
                                : 'bg-white border-sky-200/80 hover:bg-sky-50/40 text-slate-800'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold">{opt.title}</span>
                              {active && (
                                <Check className="w-4 h-4 text-sky-600 shrink-0" />
                              )}
                            </div>
                            <p className="text-[11.5px] text-slate-500 mt-1">
                              {opt.desc}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Step 5: Shift & Tanggal Cut-Off */}
              {stepIndex === 4 && (
                <div className="pt-5 space-y-5">
                  <div>
                    <span className="block text-xs font-semibold text-slate-700 mb-2">
                      Pilihan Shift Saat Ini
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      {SHIFT_OPTIONS.map((opt) => {
                        const active = currentShift === opt.code;
                        return (
                          <button
                            key={opt.code}
                            type="button"
                            onClick={() => setCurrentShift(opt.code)}
                            aria-pressed={active}
                            className={`p-3.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-sky-50 border-sky-500 text-sky-950'
                                : 'bg-white border-sky-200/80 hover:bg-sky-50/40 text-slate-800'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs sm:text-sm font-bold leading-snug">
                                {opt.title}
                              </span>
                              {active && (
                                <Check className="w-4 h-4 text-sky-600 shrink-0" />
                              )}
                            </div>
                            <p className="mt-1 font-mono text-[11px] text-slate-500">
                              {opt.hours}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-1 border-t border-sky-100">
                    <label
                      htmlFor="setup-payday-day"
                      className="block text-xs font-semibold text-slate-700 mt-3 mb-2"
                    >
                      Tanggal Gajian
                    </label>
                    <ThemedSelect
                      id="setup-payday-day"
                      popupTitle="Pilih Tanggal Gajian"
                      ariaLabel="Tanggal gajian bulanan"
                      searchable
                      searchPlaceholder="Cari tanggal (1–31)..."
                      value={paydayDay ? String(paydayDay) : 'auto'}
                      onChange={(val) => {
                        if (val === 'auto') {
                          setPaydayDay(undefined);
                        } else {
                          const p = parseInt(val, 10);
                          setPaydayDay(
                            !Number.isNaN(p) && p >= 1 && p <= 31 ? p : undefined
                          );
                        }
                      }}
                      options={[
                        { value: 'auto', label: 'Mengikuti akhir tanggal cut-off' },
                        ...Array.from({ length: 31 }, (_, i) => {
                          const d = i + 1;
                          return {
                            value: String(d),
                            label:
                              d >= 29
                                ? `Tanggal ${d} (akhir bulan jika lebih pendek)`
                                : `Tanggal ${d}`,
                          };
                        }),
                      ]}
                      className="w-full min-h-11 py-2 px-3 text-xs font-medium bg-sky-50/40 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                    />

                    <span className="block text-xs font-semibold text-slate-700 mt-4 mb-2">
                      Tanggal Cut-Off Gaji
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { key: '1' as const, label: 'Tgl 1 – Akhir Bln' },
                        { key: '16' as const, label: 'Tgl 16 – 15' },
                        { key: 'custom' as const, label: 'Tanggal Lain' },
                      ].map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => handleCutoffMode(opt.key)}
                          className={`min-h-[44px] px-2.5 py-2 text-xs font-semibold rounded-xl border transition-colors text-center cursor-pointer ${
                            cutoffMode === opt.key
                              ? 'bg-sky-600 text-white border-sky-600'
                              : 'bg-sky-50/40 text-slate-700 border-sky-200 hover:bg-sky-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {cutoffMode === 'custom' && (
                      <div className="flex items-center gap-3 mt-3">
                        <label
                          htmlFor="setup-cutoff-day"
                          className="text-xs font-medium text-slate-600 shrink-0"
                        >
                          Mulai periode setiap tanggal:
                        </label>
                        <input
                          id="setup-cutoff-day"
                          type="number"
                          min={1}
                          max={31}
                          value={customCutoffDraft}
                          onChange={(e) => {
                            setCustomCutoffDraft(e.target.value);
                            const p = parseInt(e.target.value, 10);
                            if (!Number.isNaN(p) && p >= 1 && p <= 31) {
                              setPayrollCutoffDay(p);
                            }
                          }}
                          className="w-20 h-10 px-2 text-center font-mono text-sm font-bold bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Step 6: Preferensi Tambahan & Ringkasan Konfirmasi */}
              {stepIndex === 5 && (
                <div className="pt-5 space-y-5">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-semibold text-slate-700">
                        Pembagi Tarif Lembur Per Jam
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Standar Depnaker: 1/173
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {DIVISOR_OPTIONS.map((div) => (
                        <button
                          key={div}
                          type="button"
                          onClick={() => setOvertimeDivisor(div)}
                          className={`min-h-[42px] text-xs font-mono font-semibold rounded-xl border transition-colors cursor-pointer ${
                            overtimeDivisor === div
                              ? 'bg-sky-600 text-white border-sky-600'
                              : 'bg-sky-50/40 text-slate-700 hover:bg-sky-50 border-sky-200'
                          }`}
                        >
                          1/{div}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-y border-sky-100 divide-y divide-sky-100">
                    {currentShift !== 'reguler' && (
                      <QuickToggleRow
                        id="setup-rotate-shift"
                        title="Putar Rotasi Shift Mingguan Otomatis"
                        description="Setiap hari Senin jadwal shift otomatis berganti (Shift 1 → Shift 3 → Shift 2)."
                        checked={autoRotateShift}
                        onChange={setAutoRotateShift}
                      />
                    )}

                    <QuickToggleRow
                      id="setup-shift-banner"
                      title="Tampilkan Pengingat Shift Hari Ini"
                      description="Menampilkan kartu jadwal shift dan estimasi lembur hari ini di beranda."
                      checked={showTodayShiftBanner}
                      onChange={setShowTodayShiftBanner}
                    />

                    <QuickToggleRow
                      id="setup-compact-history"
                      title="Ringkas Nominal (Format Singkat)"
                      description="Menampilkan angka singkat seperti 7,6 Jt pada kartu utama & riwayat gaji."
                      checked={compactHistoryNumbers}
                      onChange={setCompactHistoryNumbers}
                    />
                  </div>

                  {/* Ringkasan Cepat Sebelum Simpan */}
                  <div className="divide-y divide-sky-100 text-xs sm:text-[13px]">
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <span className="text-slate-500">Karyawan &amp; Wilayah</span>
                      <span className="font-semibold text-slate-900 text-right truncate">
                        {employeeName.trim() || 'Belum diisi'}
                        {selectedUmkEntry ? ` · ${selectedUmkEntry.region}` : ''}
                      </span>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <span className="text-slate-500">Total Gaji Tetap</span>
                      <span className="font-semibold text-sky-800 tabular-nums">
                        {formatIDR(totalFixedPreview)}
                      </span>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <span className="text-slate-500">PTKP &amp; Hari Kerja</span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {ptkpStatus} · {workDaysPerWeek} Hari/Minggu
                      </span>
                    </div>
                    <div className="pt-2.5 flex items-center justify-between gap-3">
                      <span className="text-slate-500">Shift &amp; Cut-Off</span>
                      <span className="font-semibold text-slate-900 text-right">
                        {selectedShiftLabel} · {cutoffSummaryLabel}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Sticky m-Banking Bottom Footer */}
        <footer className="relative z-20 bg-white shrink-0 pb-[max(1rem,var(--app-safe-bottom))]">
          {/* Deep white fade blending body smoothly into footer & navigation bar */}
          <div
            className="pointer-events-none select-none absolute left-0 right-0 -top-10 h-10 bg-gradient-to-t from-white via-white/90 to-transparent"
            aria-hidden="true"
          />
          <div className="max-w-xl mx-auto px-5 sm:px-6 pt-3 space-y-3">
            {/* Live Fixed Salary Summary Strip — tampil khusus di langkah setup gaji */}
            {(stepIndex === 1 || stepIndex === 2) && (
              <div className="bg-sky-50/90 border border-sky-200/80 rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-xs font-medium text-slate-600">
                    Total Gaji Tetap
                  </span>
                  {activeAllowanceCount > 0 && (
                    <span className="text-[11px] text-slate-500 ml-1.5">
                      ({activeAllowanceCount} tunjangan)
                    </span>
                  )}
                </div>
                <span className="font-display text-sm sm:text-base font-bold text-sky-900 tabular-nums whitespace-nowrap shrink-0">
                  {formatIDR(totalFixedPreview)}
                </span>
              </div>
            )}

            {/* Step Navigation Buttons */}
            <div className="grid grid-cols-2 gap-3">
              {isFirstStep ? (
                <button
                  type="button"
                  onClick={onSkip}
                  className="min-h-[46px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-600 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Isi nanti
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span>Kembali</span>
                </button>
              )}

              {isLastStep ? (
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-sky-600 hover:bg-sky-700 active:bg-sky-800 text-white text-sm font-semibold shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Simpan &amp; Mulai</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setStepIndex((prev) => Math.min(WIZARD_STEPS.length - 1, prev + 1))
                  }
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-sky-600 hover:bg-sky-700 active:bg-sky-800 text-white text-sm font-semibold shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>Lanjut</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              )}
            </div>
          </div>
        </footer>
      </form>
    </div>,
    document.body
  );
};
