import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarX2,
  Check,
  ChevronDown,
  Landmark,
  Pencil,
  Plus,
  Receipt,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { DeductionItem, PTKPStatus } from '../types/income';
import {
  PTKP_OPTIONS,
  PayrollCutoffPeriodInfo,
  calculateDailyWage,
  calculateDeductionAmount,
  formatIDR,
  formatNumberID,
  getPPh21TERInfo,
  parseCurrencyDigits,
} from '../utils/formatters';
import { ThemedSelect } from './ThemedSelect';
import { CompactCheckbox } from './CompactCheckbox';

interface DeductionsPanelProps {
  deductions: DeductionItem[];
  selectedYear?: number;
  baseSalary: number;
  fixedBase: number;
  taxableBruto: number;
  totalDeductions: number;
  cutoffPeriodInfo: PayrollCutoffPeriodInfo;
  workDaysPerWeek: 5 | 6;
  onToggleCompanyBpjsGroup?: (enabled: boolean) => void;
  onUpdateBasis?: (id: string, basis: DeductionItem['basis']) => void;
  onSetMandatoryBasisGajiPokok?: () => void;
  onToggle: (id: string) => void;
  onUpdateName?: (id: string, name: string) => void;
  onUpdateValue: (id: string, value: number) => void;
  onUpdatePtkp: (id: string, ptkpStatus: PTKPStatus) => void;
  onUpdateAbsence: (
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
  ) => void;
  onAddDeduction: (item: Omit<DeductionItem, 'id'>) => void;
  onDeleteDeduction: (id: string) => void;
  onRequestConfirm?: (confirm: {
    title: string;
    message: string;
    itemName?: string;
    confirmLabel?: string;
    tone?: 'danger' | 'primary';
    onConfirm: () => void;
  }) => void;
  onShowToast?: (msg: string) => void;
}

const MANDATORY_IDS = new Set([
  'ded-bpjs-kes',
  'ded-bpjs-jht',
  'ded-bpjs-jp',
]);

export const DeductionsPanel: React.FC<DeductionsPanelProps> = ({
  deductions,
  selectedYear = 2026,
  baseSalary,
  fixedBase,
  taxableBruto,
  cutoffPeriodInfo,
  workDaysPerWeek,
  onToggleCompanyBpjsGroup,
  onUpdateBasis,
  onSetMandatoryBasisGajiPokok,
  onToggle,
  onUpdateName,
  onUpdateValue,
  onUpdatePtkp,
  onUpdateAbsence,
  onAddDeduction,
  onDeleteDeduction,
  onRequestConfirm,
  onShowToast,
}) => {
  const [editingDedId, setEditingDedId] = useState<string | null>(null);
  const [isMandatoryOpen, setIsMandatoryOpen] = useState(false);
  const [isCompanyBpjsOpen, setIsCompanyBpjsOpen] = useState(false);
  const [isTaxOpen, setIsTaxOpen] = useState(false);
  const [isAbsenceOpen, setIsAbsenceOpen] = useState(false);
  const [isOtherOpen, setIsOtherOpen] = useState(false);

  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<'percentage' | 'fixed'>('fixed');
  const [newBasis, setNewBasis] = useState<'gaji_pokok' | 'gaji_tetap' | 'bruto'>('gaji_tetap');
  const [newValue, setNewValue] = useState('');

  const {
    mandatoryDeductions,
    companyDeductions,
    taxDeductions,
    absenceDeduction,
    otherDeductions,
  } = useMemo(() => {
    const mandatory: DeductionItem[] = [];
    const company: DeductionItem[] = [];
    const taxes: DeductionItem[] = [];
    let absence: DeductionItem | null = null;
    const others: DeductionItem[] = [];

    deductions.forEach((d) => {
      if (d.type === 'absence_daily') {
        absence = d;
      } else if (d.type === 'pph21_ptkp' || d.id === 'ded-pph21') {
        taxes.push(d);
      } else if (d.roleGroup === 'perusahaan') {
        company.push(d);
      } else if (MANDATORY_IDS.has(d.id)) {
        mandatory.push(d);
      } else {
        others.push(d);
      }
    });

    return {
      mandatoryDeductions: mandatory,
      companyDeductions: company,
      taxDeductions: taxes,
      absenceDeduction: absence as DeductionItem | null,
      otherDeductions: others,
    };
  }, [deductions]);

  const [paidLeaveDaysInput, setPaidLeaveDaysInput] = useState<string>(
    String(absenceDeduction?.paidLeaveDays ?? 0)
  );
  const [absenceDaysInput, setAbsenceDaysInput] = useState<string>(
    String(absenceDeduction?.absenceDays ?? 0)
  );

  const savedDivisorSelectValue = useMemo(() => {
    const mode = absenceDeduction?.absenceDivisorMode ?? 'cutoff_workdays';
    if (mode === 'cutoff_workdays') return 'cutoff_workdays';
    if (mode === 'cutoff_calendar') return 'cutoff_calendar';
    return String(absenceDeduction?.workDaysPerMonth ?? 21);
  }, [absenceDeduction?.absenceDivisorMode, absenceDeduction?.workDaysPerMonth]);

  const [draftDivisorSelect, setDraftDivisorSelect] = useState<string>(
    savedDivisorSelectValue
  );

  useEffect(() => {
    setAbsenceDaysInput(String(absenceDeduction?.absenceDays ?? 0));
  }, [absenceDeduction?.absenceDays]);

  useEffect(() => {
    setPaidLeaveDaysInput(String(absenceDeduction?.paidLeaveDays ?? 0));
  }, [absenceDeduction?.paidLeaveDays]);

  useEffect(() => {
    setDraftDivisorSelect(savedDivisorSelectValue);
  }, [savedDivisorSelectValue]);

  const mandatoryTotal = useMemo(
    () =>
      mandatoryDeductions.reduce(
        (sum, d) =>
          sum +
          calculateDeductionAmount(
            d,
            baseSalary,
            fixedBase,
            taxableBruto,
            selectedYear
          ),
        0
      ),
    [mandatoryDeductions, baseSalary, fixedBase, taxableBruto, selectedYear]
  );

  const companyBpjsTotal = useMemo(
    () =>
      companyDeductions.reduce(
        (sum, d) =>
          sum +
          calculateDeductionAmount(
            d,
            baseSalary,
            fixedBase,
            taxableBruto,
            selectedYear
          ),
        0
      ),
    [companyDeductions, baseSalary, fixedBase, taxableBruto, selectedYear]
  );

  const activeCompanyCount = useMemo(
    () => companyDeductions.filter((d) => d.enabled).length,
    [companyDeductions]
  );

  const allCompanyBpjsEnabled =
    companyDeductions.length > 0 &&
    activeCompanyCount === companyDeductions.length;

  const hasNonBaseSalaryMandatory = useMemo(
    () => mandatoryDeductions.some((d) => d.enabled && d.basis !== 'gaji_pokok'),
    [mandatoryDeductions]
  );

  const taxTotal = useMemo(
    () =>
      taxDeductions.reduce(
        (sum, d) =>
          sum +
          calculateDeductionAmount(
            d,
            baseSalary,
            fixedBase,
            taxableBruto,
            selectedYear
          ),
        0
      ),
    [taxDeductions, baseSalary, fixedBase, taxableBruto, selectedYear]
  );

  const taxSummaryText = useMemo(() => {
    if (taxDeductions.length === 0) return '';
    if (taxDeductions.length === 1) {
      const ded = taxDeductions[0];
      const info = getPPh21TERInfo(
        ded.ptkpStatus ?? 'TK/0',
        taxableBruto,
        selectedYear
      );
      const rateLabel = String(info.ratePct).replace('.', ',');
      return ded.enabled
        ? `Aktif · Status ${ded.ptkpStatus ?? 'TK/0'} · TER ${info.terCategory} (${rateLabel}%)`
        : `Nonaktif · Status ${ded.ptkpStatus ?? 'TK/0'}`;
    }
    const activeTaxCount = taxDeductions.filter((d) => d.enabled).length;
    return `${activeTaxCount} dari ${taxDeductions.length} pajak aktif`;
  }, [taxDeductions, taxableBruto, selectedYear]);

  const absenceTotal = useMemo(
    () =>
      absenceDeduction
        ? calculateDeductionAmount(
            absenceDeduction,
            baseSalary,
            fixedBase,
            taxableBruto,
            selectedYear
          )
        : 0,
    [absenceDeduction, baseSalary, fixedBase, taxableBruto, selectedYear]
  );

  const otherTotal = useMemo(
    () =>
      otherDeductions.reduce(
        (sum, d) =>
          sum +
          calculateDeductionAmount(
            d,
            baseSalary,
            fixedBase,
            taxableBruto,
            selectedYear
          ),
        0
      ),
    [otherDeductions, baseSalary, fixedBase, taxableBruto, selectedYear]
  );

  const activeMandatoryCount = useMemo(
    () => mandatoryDeductions.filter((d) => d.enabled).length,
    [mandatoryDeductions]
  );

  const activeOtherCount = useMemo(
    () => otherDeductions.filter((d) => d.enabled).length,
    [otherDeductions]
  );

  const otherSummaryDetailText = useMemo(() => {
    if (otherDeductions.length === 0) {
      return 'Kasbon, EWA/Wagely, koperasi, atau cicilan';
    }
    const itemsText = otherDeductions
      .map((d) => {
        const amt = calculateDeductionAmount(
          d,
          baseSalary,
          fixedBase,
          taxableBruto,
          selectedYear
        );
        const amtLabel = d.enabled && amt > 0 ? `-${formatIDR(amt)}` : formatIDR(0);
        return `${d.name}${d.enabled ? '' : ' (Nonaktif)'} (${amtLabel})`;
      })
      .join(' · ');
    return `${activeOtherCount} dari ${otherDeductions.length} aktif: ${itemsText}`;
  }, [otherDeductions, activeOtherCount, baseSalary, fixedBase, taxableBruto, selectedYear]);

  const activeAbsenceDivisor =
    absenceDeduction?.workDaysPerMonth ?? cutoffPeriodInfo.recommendedWorkDays;

  const draftPaidLeaveDays = useMemo(() => {
    const n = Number(paidLeaveDaysInput.trim());
    return Number.isFinite(n) ? Math.min(31, Math.max(0, n)) : 0;
  }, [paidLeaveDaysInput]);

  const draftAbsenceDays = useMemo(() => {
    const n = Number(absenceDaysInput.trim());
    return Number.isFinite(n) ? Math.min(31, Math.max(0, n)) : 0;
  }, [absenceDaysInput]);

  const draftDivisorInfo = useMemo(() => {
    if (draftDivisorSelect === 'cutoff_workdays') {
      return {
        mode: 'cutoff_workdays' as const,
        days: cutoffPeriodInfo.recommendedWorkDays,
      };
    }
    if (draftDivisorSelect === 'cutoff_calendar') {
      return {
        mode: 'cutoff_calendar' as const,
        days: cutoffPeriodInfo.calendarDays,
      };
    }
    const numeric = Math.max(1, Math.min(31, Number(draftDivisorSelect) || 21));
    return {
      mode: 'manual' as const,
      days: numeric,
    };
  }, [
    draftDivisorSelect,
    cutoffPeriodInfo.recommendedWorkDays,
    cutoffPeriodInfo.calendarDays,
  ]);

  const previewDailyWage = useMemo(
    () =>
      calculateDailyWage(
        baseSalary,
        fixedBase,
        absenceDeduction?.basis ?? 'gaji_dan_transport',
        draftDivisorInfo.days,
        absenceDeduction?.absenceBasisAmount
      ),
    [
      baseSalary,
      fixedBase,
      absenceDeduction?.basis,
      draftDivisorInfo.days,
      absenceDeduction?.absenceBasisAmount,
    ]
  );

  const previewAbsenceTotal = useMemo(
    () =>
      absenceDeduction
        ? calculateDeductionAmount(
            {
              ...absenceDeduction,
              enabled: true,
              absenceDays: draftAbsenceDays,
              workDaysPerMonth: draftDivisorInfo.days,
            },
            baseSalary,
            fixedBase,
            taxableBruto
          )
        : 0,
    [
      absenceDeduction,
      draftAbsenceDays,
      draftDivisorInfo.days,
      baseSalary,
      fixedBase,
      taxableBruto,
    ]
  );

  const hasUnsavedAbsenceChanges = useMemo(() => {
    if (!absenceDeduction) return false;
    return (
      draftPaidLeaveDays !== (absenceDeduction.paidLeaveDays ?? 0) ||
      draftAbsenceDays !== (absenceDeduction.absenceDays ?? 0) ||
      draftDivisorSelect !== savedDivisorSelectValue
    );
  }, [
    absenceDeduction,
    draftPaidLeaveDays,
    draftAbsenceDays,
    draftDivisorSelect,
    savedDivisorSelectValue,
  ]);

  const hasAnyAbsenceData =
    (absenceDeduction?.paidLeaveDays ?? 0) > 0 ||
    (absenceDeduction?.absenceDays ?? 0) > 0 ||
    draftPaidLeaveDays > 0 ||
    draftAbsenceDays > 0;

  const handleSaveAbsence = () => {
    if (!absenceDeduction) return;
    const validPaid = Math.min(31, Math.max(0, Number(paidLeaveDaysInput.trim()) || 0));
    const validUnpaid = Math.min(31, Math.max(0, Number(absenceDaysInput.trim()) || 0));
    setPaidLeaveDaysInput(String(validPaid));
    setAbsenceDaysInput(String(validUnpaid));
    onUpdateAbsence(absenceDeduction.id, {
      paidLeaveDays: validPaid,
      absenceDays: validUnpaid,
      absenceDivisorMode: draftDivisorInfo.mode,
      workDaysPerMonth: draftDivisorInfo.days,
      enabled: true,
    });
    setIsAbsenceOpen(false);
    onShowToast?.('Data potongan absensi disimpan');
  };

  const handleDeleteAbsence = () => {
    if (!absenceDeduction || !hasAnyAbsenceData) return;
    const displayPaid = Math.max(
      absenceDeduction.paidLeaveDays ?? 0,
      draftPaidLeaveDays
    );
    const displayUnpaid = Math.max(
      absenceDeduction.absenceDays ?? 0,
      draftAbsenceDays
    );
    const executeDelete = () => {
      setPaidLeaveDaysInput('0');
      setAbsenceDaysInput('0');
      onUpdateAbsence(absenceDeduction.id, {
        paidLeaveDays: 0,
        absenceDays: 0,
        enabled: true,
      });
      onShowToast?.('Data potongan absensi berhasil dihapus');
    };

    if (onRequestConfirm) {
      onRequestConfirm({
        title: 'Hapus Data Potongan Absensi?',
        message:
          'Apakah Anda yakin ingin menghapus data potongan absensi ini? Nilai Cuti Dibayar (Annual Leave) dan Cuti Tidak Dibayar (Unpaid Leave) akan dikembalikan ke 0 hari.',
        itemName: `Annual Leave ${displayPaid} hr · Unpaid ${displayUnpaid} hr`,
        confirmLabel: 'Ya, Hapus',
        tone: 'danger',
        onConfirm: executeDelete,
      });
    } else {
      executeDelete();
    }
  };

  const handleSubmitOther = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;

    const numericVal =
      newType === 'percentage'
        ? Math.min(100, Math.max(0, Number(newValue.replace(',', '.')) || 0))
        : parseCurrencyDigits(newValue);

    onAddDeduction({
      name: trimmed,
      type: newType,
      basis: newBasis,
      roleGroup: 'karyawan',
      value: numericVal,
      enabled: true,
      notes: 'Potongan lainnya',
    });

    setNewName('');
    setNewValue('');
    setNewType('fixed');
    setIsOtherOpen(true);
  };

  const renderDeductionRow = (ded: DeductionItem, isOtherItem = false) => {
    const computedAmount = calculateDeductionAmount(
      ded,
      baseSalary,
      fixedBase,
      taxableBruto,
      selectedYear
    );

    const basisLabel =
      ded.basis === 'gaji_pokok'
        ? 'Gaji Pokok'
        : ded.basis === 'gaji_tetap'
        ? 'Gaji + Tunjangan'
        : 'Bruto Pajak';

    const isEditing = editingDedId === ded.id;

    const subtitleText =
      ded.type === 'percentage'
        ? `${ded.value}% dari ${basisLabel}${
            ded.maxWageCap ? ` · Plafon maks. ${formatIDR(ded.maxWageCap)}` : ''
          }`
        : ded.notes && ded.notes !== 'Potongan lainnya'
        ? ded.notes
        : 'Potongan manual bulan ini';

    return (
      <div
        key={ded.id}
        className={`px-4 sm:px-5 py-3.5 space-y-2.5 ${
          !ded.enabled ? 'opacity-55 bg-sky-50/20' : ''
        }`}
      >
        {/* Baris Atas: Checkbox + Teks Lengkap Tanpa Terpotong */}
        <div className="flex items-start gap-2">
          <CompactCheckbox
            checked={ded.enabled}
            onChange={() => onToggle(ded.id)}
            ariaLabel={`Aktifkan ${ded.name}`}
            className="mt-0.5"
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            {isEditing && isOtherItem && onUpdateName ? (
              <input
                type="text"
                value={ded.name}
                onChange={(e) => onUpdateName(ded.id, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'Escape') {
                    e.preventDefault();
                    setEditingDedId(null);
                  }
                }}
                aria-label={`Ubah nama ${ded.name}`}
                className="w-full h-9 px-2.5 text-sm font-semibold text-slate-900 bg-white border border-sky-400 rounded-lg focus:outline-none focus:border-sky-600"
              />
            ) : (
              <p className="text-sm sm:text-[15px] font-semibold text-slate-900 leading-snug break-words">
                {ded.name}
              </p>
            )}
            <p className="text-xs text-slate-500 leading-relaxed break-words tabular-nums">
              {subtitleText}
            </p>
          </div>
        </div>

        {/* Baris Bawah: Nominal Lebih Besar + Edit / Hapus */}
        <div className="pl-5.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {isEditing && ded.type === 'percentage' && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.01}
                    autoFocus={!isOtherItem}
                    value={ded.value}
                    onChange={(e) =>
                      onUpdateValue(
                        ded.id,
                        Math.min(100, Math.max(0, Number(e.target.value) || 0))
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === 'Escape') {
                        e.preventDefault();
                        setEditingDedId(null);
                      }
                    }}
                    aria-label={`Persentase ${ded.name}`}
                    className="w-16 h-9 px-2 text-right font-mono text-xs sm:text-sm font-semibold tabular-nums border border-sky-500 rounded-lg bg-white text-slate-800 focus:outline-none"
                  />
                  <span className="text-xs text-slate-600 font-medium">%</span>
                </div>

                {onUpdateBasis && (
                  <ThemedSelect
                    ariaLabel={`Basis hitung ${ded.name}`}
                    popupTitle={`Basis Hitung · ${ded.name}`}
                    value={ded.basis}
                    onChange={(val) =>
                      onUpdateBasis(ded.id, val as DeductionItem['basis'])
                    }
                    options={[
                      { value: 'gaji_pokok', label: 'Gaji Pokok' },
                      { value: 'gaji_tetap', label: 'Gaji + Tunjangan' },
                      { value: 'bruto', label: 'Bruto Pajak' },
                    ]}
                    className="min-h-9 py-1 px-2.5 text-xs font-medium bg-white hover:bg-sky-50/40 border border-sky-300 rounded-lg text-slate-800"
                  />
                )}
              </div>
            )}

            {isEditing && ded.type === 'fixed' && (
              <div className="relative flex items-center">
                <span className="absolute left-2.5 text-xs font-mono text-slate-400 pointer-events-none">
                  Rp
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoFocus={!isOtherItem}
                  value={formatNumberID(ded.value)}
                  onChange={(e) =>
                    onUpdateValue(ded.id, parseCurrencyDigits(e.target.value))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === 'Escape') {
                      e.preventDefault();
                      setEditingDedId(null);
                    }
                  }}
                  aria-label={`Nominal ${ded.name}`}
                  className="w-32 h-9 pl-8 pr-2.5 text-right font-mono text-xs sm:text-sm font-bold tabular-nums border border-sky-500 rounded-lg bg-white text-slate-800 focus:outline-none"
                />
              </div>
            )}

            <span
              className={`font-mono font-bold text-rose-600 tabular-nums whitespace-nowrap ${
                isOtherItem ? 'text-base sm:text-lg' : 'text-sm sm:text-base'
              }`}
            >
              {ded.enabled && computedAmount > 0
                ? `-${formatIDR(computedAmount)}`
                : formatIDR(0)}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                setEditingDedId((curr) => (curr === ded.id ? null : ded.id))
              }
              aria-label={isEditing ? `Simpan ${ded.name}` : `Edit ${ded.name}`}
              className={`w-9 h-9 flex items-center justify-center rounded-xl transition-colors shrink-0 ${
                isEditing
                  ? 'bg-sky-600 text-white hover:bg-sky-700'
                  : 'text-slate-400 hover:text-sky-700 hover:bg-sky-50'
              }`}
            >
              {isEditing ? (
                <Check className="w-4 h-4" />
              ) : (
                <Pencil className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onDeleteDeduction(ded.id)}
              aria-label={`Hapus ${ded.name}`}
              className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors shrink-0"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* 1. Potongan Wajib (BPJS Karyawan) — Default Aktif Tanpa Opsi In/Out */}
      <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setIsMandatoryOpen((prev) => !prev)}
          aria-expanded={isMandatoryOpen}
          className="w-full px-4 sm:px-5 py-3.5 bg-sky-50/40 hover:bg-sky-50/70 transition-colors flex items-center justify-between gap-3 text-left"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <ShieldCheck className="w-4.5 h-4.5 text-sky-700 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-sm sm:text-[15px] font-bold tracking-tight text-slate-900">
                Potongan Wajib (BPJS)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-snug break-words">
                {activeMandatoryCount} dari {mandatoryDeductions.length} iuran karyawan aktif
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="font-mono text-base sm:text-lg font-bold text-rose-600 tabular-nums whitespace-nowrap">
              {mandatoryTotal > 0 ? `-${formatIDR(mandatoryTotal)}` : formatIDR(0)}
            </span>
            <ChevronDown
              className={`w-4.5 h-4.5 text-slate-500 transition-transform duration-200 shrink-0 ${
                isMandatoryOpen ? 'rotate-180' : ''
              }`}
            />
          </div>
        </button>

        {isMandatoryOpen && (
          <div className="border-t border-sky-100 divide-y divide-sky-100">
            {hasNonBaseSalaryMandatory && onSetMandatoryBasisGajiPokok && (
              <div className="px-4 sm:px-5 py-3 bg-sky-50/30 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-amber-700">
                  Basis BPJS karyawan saat ini bukan Gaji Pokok.
                </span>
                <button
                  type="button"
                  onClick={onSetMandatoryBasisGajiPokok}
                  className="px-2.5 py-1 text-[11px] font-semibold text-sky-800 bg-sky-100/80 hover:bg-sky-200/70 border border-sky-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  Samakan Basis BPJS ke Gaji Pokok (Slip HR)
                </button>
              </div>
            )}

            {mandatoryDeductions.length === 0 ? (
              <p className="px-5 py-4 text-xs sm:text-[13px] text-slate-500">
                Belum ada komponen potongan wajib aktif.
              </p>
            ) : (
              mandatoryDeductions.map((d) => renderDeductionRow(d, false))
            )}
          </div>
        )}
      </section>

      {/* 1b. Potongan BPJS Perusahaan — Ter-collapse seperti Potongan Wajib dengan Ceklis di Dalam */}
      {companyDeductions.length > 0 && (
        <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setIsCompanyBpjsOpen((prev) => !prev)}
            aria-expanded={isCompanyBpjsOpen}
            className="w-full px-4 sm:px-5 py-3.5 bg-sky-50/40 hover:bg-sky-50/70 transition-colors flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Building2 className="w-4.5 h-4.5 text-sky-700 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-sm sm:text-[15px] font-bold tracking-tight text-slate-900">
                  Potongan BPJS Perusahaan
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 leading-snug break-words tabular-nums">
                  {activeCompanyCount} dari {companyDeductions.length} komponen aktif · Penyeimbang tunjangan perusahaan
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <span className="font-mono text-base sm:text-lg font-bold text-rose-600 tabular-nums whitespace-nowrap">
                {companyBpjsTotal > 0 ? `-${formatIDR(companyBpjsTotal)}` : formatIDR(0)}
              </span>
              <ChevronDown
                className={`w-4.5 h-4.5 text-slate-500 transition-transform duration-200 shrink-0 ${
                  isCompanyBpjsOpen ? 'rotate-180' : ''
                }`}
              />
            </div>
          </button>

          {isCompanyBpjsOpen && (
            <div className="border-t border-sky-100 divide-y divide-sky-100">
              <div className="px-4 sm:px-5 py-3 bg-sky-50/30 flex items-start gap-2.5">
                <CompactCheckbox
                  checked={allCompanyBpjsEnabled}
                  onChange={() => onToggleCompanyBpjsGroup?.(!allCompanyBpjsEnabled)}
                  ariaLabel="Aktifkan seluruh Potongan BPJS Perusahaan"
                  className="mt-0.5"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-[13px] font-semibold text-slate-800 leading-snug">
                    Aktifkan seluruh Potongan BPJS Perusahaan
                  </p>
                  <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                    Menyeimbangkan nilai tunjangan BPJS perusahaan pada slip gaji
                  </p>
                </div>
              </div>

              {companyDeductions.map((ded) => {
                const amount = calculateDeductionAmount(
                  ded,
                  baseSalary,
                  fixedBase,
                  taxableBruto,
                  selectedYear
                );
                return (
                  <div
                    key={ded.id}
                    className={`px-4 sm:px-5 py-3 flex items-center justify-between gap-2.5 ${
                      !ded.enabled ? 'opacity-55 bg-sky-50/20' : ''
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <CompactCheckbox
                        checked={ded.enabled}
                        onChange={() => onToggle(ded.id)}
                        ariaLabel={`Aktifkan ${ded.name}`}
                        className="mt-0.5"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-[13px] font-semibold text-slate-800 leading-snug break-words">
                          {ded.name}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {ded.value}% dari Gaji Pokok
                          {ded.maxWageCap
                            ? ` · Plafon maks. ${formatIDR(ded.maxWageCap)}`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs sm:text-sm font-bold text-rose-600 tabular-nums whitespace-nowrap shrink-0">
                      {ded.enabled && amount > 0
                        ? `-${formatIDR(amount)}`
                        : formatIDR(0)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 2. Pajak Penghasilan (PPh 21) — Ter-collapse seperti Potongan Wajib dengan Ceklis & PTKP di Dalam */}
      {taxDeductions.length > 0 && (
        <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setIsTaxOpen((prev) => !prev)}
            aria-expanded={isTaxOpen}
            className="w-full px-4 sm:px-5 py-3.5 bg-sky-50/40 hover:bg-sky-50/70 transition-colors flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Landmark className="w-4.5 h-4.5 text-sky-700 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-sm sm:text-[15px] font-bold tracking-tight text-slate-900">
                  Pajak Penghasilan (PPh 21)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 leading-snug break-words tabular-nums">
                  {taxSummaryText}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <span className="font-mono text-base sm:text-lg font-bold text-rose-600 tabular-nums whitespace-nowrap">
                {taxTotal > 0 ? `-${formatIDR(taxTotal)}` : formatIDR(0)}
              </span>
              <ChevronDown
                className={`w-4.5 h-4.5 text-slate-500 transition-transform duration-200 shrink-0 ${
                  isTaxOpen ? 'rotate-180' : ''
                }`}
              />
            </div>
          </button>

          {isTaxOpen && (
            <div className="border-t border-sky-100 divide-y divide-sky-100">
              {taxDeductions.map((ded) => {
                const pphInfo = getPPh21TERInfo(
                  ded.ptkpStatus ?? 'TK/0',
                  taxableBruto,
                  selectedYear
                );
                const computedTax = calculateDeductionAmount(
                  ded,
                  baseSalary,
                  fixedBase,
                  taxableBruto,
                  selectedYear
                );
                const rateText = String(pphInfo.ratePct).replace('.', ',');

                return (
                  <div
                    key={ded.id}
                    className={`px-4 sm:px-5 py-3.5 space-y-3 ${
                      !ded.enabled ? 'opacity-55 bg-sky-50/20' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <CompactCheckbox
                          checked={ded.enabled}
                          onChange={() => onToggle(ded.id)}
                          ariaLabel={`Aktifkan ${ded.name}`}
                          className="mt-0.5"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-sm sm:text-[15px] font-semibold text-slate-900 leading-snug break-words">
                            {ded.name}
                          </p>
                          <p className="text-xs text-slate-500 leading-relaxed break-words tabular-nums">
                            TER Kategori {pphInfo.terCategory} · Tarif {rateText}%
                            {pphInfo.ratePct === 0 && taxableBruto > 0
                              ? ` (0% selama Bruto Pajak ≤ ${formatIDR(pphInfo.zeroTaxLimit)})`
                              : ` × Bruto Pajak ${formatIDR(taxableBruto)}`}
                            {absenceTotal > 0
                              ? ` (sudah dikurangi Absensi ${formatIDR(absenceTotal)})`
                              : ''}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteDeduction(ded.id)}
                        aria-label={`Hapus ${ded.name}`}
                        className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Opsi PTKP Langsung Tersedia di Dalam */}
                    <div className="pl-5.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex-1 min-w-0 space-y-1">
                        <label
                          htmlFor={`ptkp-direct-${ded.id}`}
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Status PTKP (PP 58/2023)
                        </label>
                        <ThemedSelect
                          id={`ptkp-direct-${ded.id}`}
                          popupTitle="Pilih Status PTKP (PP 58/2023)"
                          ariaLabel="Status PTKP (PP 58/2023)"
                          value={ded.ptkpStatus ?? 'TK/0'}
                          onChange={(val) => onUpdatePtkp(ded.id, val as PTKPStatus)}
                          options={PTKP_OPTIONS.map((opt) => ({
                            value: opt.code,
                            label: opt.label,
                          }))}
                          className="w-full min-h-10 py-1.5 px-3 text-xs sm:text-[13px] font-medium bg-sky-50/40 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                        />
                      </div>

                      <div className="sm:text-right shrink-0 pt-1 sm:pt-4">
                        <span className="block text-[11px] text-slate-500">
                          Potongan PPh 21
                        </span>
                        <span className="font-mono text-base sm:text-lg font-bold text-rose-600 tabular-nums whitespace-nowrap">
                          {ded.enabled && computedTax > 0
                            ? `-${formatIDR(computedTax)}`
                            : formatIDR(0)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 3. Potongan Absensi (Unpaid Leave & Annual Leave, Pembagi Mengikuti Cut-Off) */}
      {absenceDeduction && (
        <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() =>
              setIsAbsenceOpen((prev) => {
                const next = !prev;
                if (next && absenceDeduction) {
                  setPaidLeaveDaysInput(String(absenceDeduction.paidLeaveDays ?? 0));
                  setAbsenceDaysInput(String(absenceDeduction.absenceDays ?? 0));
                  setDraftDivisorSelect(savedDivisorSelectValue);
                }
                return next;
              })
            }
            aria-expanded={isAbsenceOpen}
            className="w-full px-4 sm:px-5 py-3.5 bg-sky-50/40 hover:bg-sky-50/70 transition-colors flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <CalendarX2 className="w-4.5 h-4.5 text-sky-700 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-sm sm:text-[15px] font-bold tracking-tight text-slate-900">
                  Potongan Absensi
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 leading-snug break-words tabular-nums">
                  Cuti dibayar {absenceDeduction.paidLeaveDays ?? 0} hr · Unpaid{' '}
                  {absenceDeduction.absenceDays ?? 0} hr · Cut-off{' '}
                  {cutoffPeriodInfo.rangeLabel} ({activeAbsenceDivisor} hr
                  {(absenceDeduction.absenceDivisorMode ?? 'cutoff_workdays') ===
                    'cutoff_workdays' && cutoffPeriodInfo.extraOvertimeWorkDays > 0
                    ? `: ${cutoffPeriodInfo.baseWorkDays} kerja + ${cutoffPeriodInfo.extraOvertimeWorkDays} lembur`
                    : ''}
                  )
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <span className="font-mono text-base sm:text-lg font-bold text-rose-600 tabular-nums whitespace-nowrap">
                {absenceTotal > 0 ? `-${formatIDR(absenceTotal)}` : formatIDR(0)}
              </span>

              <ChevronDown
                className={`w-4.5 h-4.5 text-slate-500 transition-transform duration-200 shrink-0 ${
                  isAbsenceOpen ? 'rotate-180' : ''
                }`}
              />
            </div>
          </button>

          {isAbsenceOpen && (
            <div className="border-t border-sky-100 p-4 sm:p-5 space-y-3.5">
              {/* Strip Rumus Potongan Absensi */}
              <div className="px-3.5 py-2.5 rounded-xl bg-sky-50/70 border border-sky-200/70 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-[13px]">
                  <span className="text-slate-600 break-words">
                    Potongan harian (Gaji Pokok + Transport Utuh
                    {typeof absenceDeduction.absenceBasisAmount === 'number' &&
                    absenceDeduction.absenceBasisAmount > 0
                      ? ` ${formatIDR(absenceDeduction.absenceBasisAmount)}`
                      : ''}{' '}
                    ÷ <strong className="font-mono text-slate-800">{draftDivisorInfo.days}</strong> hr cut-off):
                  </span>
                  <span className="font-mono text-sm sm:text-base font-bold text-sky-800 tabular-nums whitespace-nowrap">
                    {formatIDR(previewDailyWage)} / hari
                  </span>
                </div>
                {draftDivisorInfo.mode === 'cutoff_workdays' &&
                  cutoffPeriodInfo.extraOvertimeWorkDays > 0 && (
                    <p className="text-[11px] text-sky-800/90 tabular-nums">
                      Pembagi hari kerja otomatis:{' '}
                      <strong>
                        {cutoffPeriodInfo.baseWorkDays} hari kerja +{' '}
                        {cutoffPeriodInfo.extraOvertimeWorkDays} hari lembur
                        akhir pekan/libur = {cutoffPeriodInfo.recommendedWorkDays}{' '}
                        hari
                      </strong>
                    </p>
                  )}
                {(draftAbsenceDays > 0 || draftPaidLeaveDays > 0) && (
                  <p className="text-[11px] text-sky-800/90 tabular-nums">
                    Otomatis memotong Uang Transport:{' '}
                    <strong>
                      {draftAbsenceDays + draftPaidLeaveDays} hari
                    </strong>{' '}
                    (Annual Leave {draftPaidLeaveDays} hr + Unpaid{' '}
                    {draftAbsenceDays} hr) ÷ {draftDivisorInfo.days} hr
                    {draftAbsenceDays > 0 && previewAbsenceTotal > 0
                      ? ` · Potongan gaji: -${formatIDR(previewAbsenceTotal)}`
                      : ''}
                  </p>
                )}
                {hasUnsavedAbsenceChanges && (
                  <p className="text-[11px] font-semibold text-amber-700">
                    Perubahan belum disimpan — klik Simpan untuk menerapkan.
                  </p>
                )}
              </div>

              <div className="space-y-3">
                {/* Opsi 1 (Di Atas): Cuti Dibayar (Annual Leave) */}
                <div className="p-3 rounded-xl bg-sky-50/40 border border-sky-200/80 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <label
                        htmlFor="paid-leave-days"
                        className="block text-xs font-bold text-slate-800"
                      >
                        Cuti Dibayar (Annual Leave)
                      </label>
                      <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                        Tidak memotong gaji, hanya memotong tunjangan transport
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    {[0, 1, 2, 3].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          setPaidLeaveDaysInput(String(d));
                        }}
                        className={`flex-1 py-1 text-xs font-mono font-medium rounded-lg border transition-colors ${
                          draftPaidLeaveDays === d
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'text-sky-700 bg-white hover:bg-sky-50 border-sky-200/80'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>

                  <div className="relative flex items-center">
                    <input
                      id="paid-leave-days"
                      type="text"
                      inputMode="decimal"
                      value={paidLeaveDaysInput}
                      onChange={(e) => {
                        const normalized = e.target.value
                          .replace(/,/g, '.')
                          .replace(/[^0-9.]/g, '');
                        if (!normalized) {
                          setPaidLeaveDaysInput('');
                          return;
                        }
                        const dotIdx = normalized.indexOf('.');
                        const cleanDecimal =
                          dotIdx === -1
                            ? normalized
                            : `${normalized.slice(0, dotIdx + 1)}${normalized
                                .slice(dotIdx + 1)
                                .replace(/\./g, '')}`;
                        const stripped = cleanDecimal.replace(/^0+(?=\d)/, '');
                        const displayVal =
                          Number(stripped) > 31
                            ? '31'
                            : stripped.startsWith('.')
                            ? `0${stripped}`
                            : stripped;
                        setPaidLeaveDaysInput(displayVal);
                      }}
                      onBlur={() => {
                        const trimmed = paidLeaveDaysInput.trim();
                        if (!trimmed || Number.isNaN(Number(trimmed))) {
                          setPaidLeaveDaysInput('0');
                          return;
                        }
                        const valid = Math.min(31, Math.max(0, Number(trimmed)));
                        setPaidLeaveDaysInput(String(valid));
                      }}
                      placeholder="0"
                      className="w-full h-10 pl-3 pr-11 text-right font-mono text-sm font-bold tabular-nums bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                    />
                    <span className="absolute right-3 text-xs font-medium text-slate-400 pointer-events-none">
                      hari
                    </span>
                  </div>
                </div>

                {/* Opsi 2 (Di Bawah): Cuti Tidak Dibayar (Unpaid Leave) */}
                <div className="p-3 rounded-xl bg-rose-50/35 border border-rose-200/70 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <label
                        htmlFor="absence-days"
                        className="block text-xs font-bold text-slate-800"
                      >
                        Cuti Tidak Dibayar (Unpaid Leave)
                      </label>
                      <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                        Memotong gaji &amp; tunjangan transport
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    {[0, 1, 2, 3].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          setAbsenceDaysInput(String(d));
                        }}
                        className={`flex-1 py-1 text-xs font-mono font-medium rounded-lg border transition-colors ${
                          draftAbsenceDays === d
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'text-sky-700 bg-white hover:bg-sky-50 border-sky-200/80'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>

                  <div className="relative flex items-center">
                    <input
                      id="absence-days"
                      type="text"
                      inputMode="decimal"
                      value={absenceDaysInput}
                      onChange={(e) => {
                        const normalized = e.target.value
                          .replace(/,/g, '.')
                          .replace(/[^0-9.]/g, '');
                        if (!normalized) {
                          setAbsenceDaysInput('');
                          return;
                        }
                        const dotIdx = normalized.indexOf('.');
                        const cleanDecimal =
                          dotIdx === -1
                            ? normalized
                            : `${normalized.slice(0, dotIdx + 1)}${normalized
                                .slice(dotIdx + 1)
                                .replace(/\./g, '')}`;
                        const stripped = cleanDecimal.replace(/^0+(?=\d)/, '');
                        const displayVal =
                          Number(stripped) > 31
                            ? '31'
                            : stripped.startsWith('.')
                            ? `0${stripped}`
                            : stripped;
                        setAbsenceDaysInput(displayVal);
                      }}
                      onBlur={() => {
                        const trimmed = absenceDaysInput.trim();
                        if (!trimmed || Number.isNaN(Number(trimmed))) {
                          setAbsenceDaysInput('0');
                          return;
                        }
                        const valid = Math.min(31, Math.max(0, Number(trimmed)));
                        setAbsenceDaysInput(String(valid));
                      }}
                      placeholder="0"
                      className="w-full h-10 pl-3 pr-11 text-right font-mono text-sm font-bold tabular-nums bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                    />
                    <span className="absolute right-3 text-xs font-medium text-slate-400 pointer-events-none">
                      hari
                    </span>
                  </div>
                </div>

                {/* Pembagi Hari Cut-Off */}
                <div>
                  <label
                    htmlFor="absence-divisor"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Pembagi Hari (Cut-Off)
                  </label>
                  <ThemedSelect
                    id="absence-divisor"
                    popupTitle="Pembagi Hari Periode Cut-Off"
                    ariaLabel="Pembagi hari periode cut-off"
                    value={draftDivisorSelect}
                    onChange={setDraftDivisorSelect}
                    options={[
                      {
                        value: 'cutoff_workdays',
                        label:
                          cutoffPeriodInfo.extraOvertimeWorkDays > 0
                            ? `Hari Kerja Cut-Off (${cutoffPeriodInfo.recommendedWorkDays} hr = ${cutoffPeriodInfo.baseWorkDays} + ${cutoffPeriodInfo.extraOvertimeWorkDays} lembur)`
                            : `Hari Kerja Cut-Off (${cutoffPeriodInfo.recommendedWorkDays} hr · ${workDaysPerWeek} hr/mgg)`,
                      },
                      {
                        value: 'cutoff_calendar',
                        label: `Kalender Cut-Off (${cutoffPeriodInfo.calendarDays} hari)`,
                      },
                      { value: '21', label: 'Tetap: 21 hari' },
                      { value: '22', label: 'Tetap: 22 hari' },
                      { value: '25', label: 'Tetap: 25 hari' },
                      { value: '30', label: 'Tetap: 30 hari' },
                    ]}
                    className="w-full min-h-10 py-1.5 px-3 text-xs sm:text-[13px] font-medium bg-white hover:bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                  />
                </div>

                {/* Tombol Simpan & Hapus */}
                <div className="pt-2 border-t border-sky-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={!hasAnyAbsenceData}
                    onClick={handleDeleteAbsence}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50/80 hover:bg-rose-100 border border-rose-200/80 rounded-xl transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-rose-50/80"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Hapus</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAbsence}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 text-xs sm:text-[13px] font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap"
                  >
                    <Check className="w-4 h-4 shrink-0" />
                    <span>Simpan</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 4. Potongan Lainnya (Ter-collapse Atas Bawah + Nama Potongan & Hasil Nominal Lebih Besar) */}
      <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setIsOtherOpen((prev) => !prev)}
          aria-expanded={isOtherOpen}
          className="w-full px-4 sm:px-5 py-3.5 bg-sky-50/40 hover:bg-sky-50/70 transition-colors flex items-center justify-between gap-3 text-left"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Receipt className="w-4.5 h-4.5 text-sky-700 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-sm sm:text-[15px] font-bold tracking-tight text-slate-900">
                Potongan Lainnya
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed break-words tabular-nums">
                {otherSummaryDetailText}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="font-mono text-base sm:text-lg font-bold text-rose-600 tabular-nums whitespace-nowrap">
              {otherTotal > 0 ? `-${formatIDR(otherTotal)}` : formatIDR(0)}
            </span>
            <ChevronDown
              className={`w-4.5 h-4.5 text-slate-500 transition-transform duration-200 shrink-0 ${
                isOtherOpen ? 'rotate-180' : ''
              }`}
            />
          </div>
        </button>

        {isOtherOpen && (
          <div className="border-t border-sky-100">
            {/* Form Input Potongan Lainnya */}
            <form
              onSubmit={handleSubmitOther}
              className="p-4 sm:p-5 bg-sky-50/30 border-b border-sky-100 space-y-3"
            >
              <div className="space-y-2.5">
                <div>
                  <label
                    htmlFor="other-ded-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Nama Potongan
                  </label>
                  <input
                    id="other-ded-name"
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Misal: Kasbon / Iuran Koperasi"
                    className="w-full h-10 px-3 text-xs sm:text-[13px] bg-white border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="other-ded-type"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Tipe Potongan
                    </label>
                    <ThemedSelect
                      id="other-ded-type"
                      popupTitle="Pilih Tipe Potongan"
                      ariaLabel="Tipe potongan lainnya"
                      value={newType}
                      onChange={(val) => setNewType(val as 'percentage' | 'fixed')}
                      options={[
                        { value: 'fixed', label: 'Nominal (Rp)' },
                        { value: 'percentage', label: 'Persen (%)' },
                      ]}
                      className="w-full min-h-10 py-1.5 px-3 text-xs sm:text-[13px] bg-white hover:bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="other-ded-val"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      {newType === 'percentage' ? 'Persentase (%)' : 'Nominal (Rp)'}
                    </label>
                    <input
                      id="other-ded-val"
                      type="text"
                      inputMode={newType === 'percentage' ? 'decimal' : 'numeric'}
                      required
                      value={
                        newType === 'fixed' && newValue
                          ? formatNumberID(parseCurrencyDigits(newValue))
                          : newValue
                      }
                      onChange={(e) => setNewValue(e.target.value)}
                      placeholder={newType === 'percentage' ? '2.5' : '150.000'}
                      className="w-full h-10 px-3 text-right font-mono text-sm font-bold tabular-nums bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                {newType === 'percentage' ? (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-600">Basis:</span>
                    <ThemedSelect
                      ariaLabel="Basis perhitungan persentase"
                      popupTitle="Pilih Basis Persentase"
                      value={newBasis}
                      onChange={(val) =>
                        setNewBasis(val as 'gaji_pokok' | 'gaji_tetap' | 'bruto')
                      }
                      options={[
                        { value: 'gaji_pokok', label: 'Gaji Pokok' },
                        { value: 'gaji_tetap', label: 'Gaji + Tunjangan' },
                        { value: 'bruto', label: 'Bruto Pajak' },
                      ]}
                      className="min-h-8.5 py-1 px-2.5 bg-white hover:bg-sky-50/40 border border-sky-200 rounded-lg text-xs text-slate-800"
                    />
                  </div>
                ) : (
                  <span className="text-xs text-slate-500">
                    Potongan tambahan bulan aktif
                  </span>
                )}

                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 text-xs sm:text-[13px] font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap ml-auto"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah</span>
                </button>
              </div>
            </form>

            {/* Daftar Potongan Lainnya dengan Hasil Nominal Lebih Besar */}
            <div className="divide-y divide-sky-100">
              {otherDeductions.length === 0 ? (
                <p className="px-5 py-4 text-xs sm:text-[13px] text-slate-400">
                  Belum ada potongan lainnya.
                </p>
              ) : (
                otherDeductions.map((d) => renderDeductionRow(d, true))
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
