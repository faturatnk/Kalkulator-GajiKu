import React, { useMemo, useState } from 'react';
import { Award, Calculator, Calendar, Gift, Plus, RotateCcw, Trash2, Wallet } from 'lucide-react';
import { OvertimeShiftType, PTKPStatus } from '../types/income';
import {
  OVERTIME_SHIFT_PRESETS,
  OVERTIME_TYPE_LIST,
  PTKP_OPTIONS,
  calculateDailyWage,
  computeAutoDurationHours,
  computeConversionHours,
  formatIDR,
  formatNumberID,
  formatShortExcelDate,
  getIndonesianDayName,
  getOvertimeBadgeClass,
  getPPh21TERInfo,
  isAutoHolidayShiftType,
  isWeekendDate,
  parseCurrencyDigits,
} from '../utils/formatters';
import { DatePicker } from './DatePicker';
import { ThemedSelect } from './ThemedSelect';
import { BlueCardBackdrop } from './BlueCardBackdrop';
import { ResponsiveTableWrapper } from './ResponsiveTableWrapper';

interface SalarySimulatorPanelProps {
  currentBaseSalary: number;
  currentFixedAllowances: number;
  currentCompanyBenefits: number;
  currentOvertimePay?: number;
  currentOvertimeConversionHours?: number;
  currentNetto?: number;
  activePTKP: PTKPStatus;
  hourlyDivisor?: number;
  workDaysPerMonth?: number;
  holidayMap?: Map<string, string>;
}

type TenureInputMode = 'months' | 'dates';

interface SimOvertimeRow {
  id: string;
  date: string;
  type: Exclude<OvertimeShiftType, ''>;
  isHolidayOrWeekend: boolean;
  durationHours: number;
  count: number;
}

function getTodayDateStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function getDefaultDurationForShift(
  type: Exclude<OvertimeShiftType, ''>,
  isWeekdayHoliday = false
): number {
  const preset = OVERTIME_SHIFT_PRESETS[type];
  if (preset.defaultStart && preset.defaultEnd) {
    const auto = computeAutoDurationHours(
      {
        id: 'sim-default',
        date: '',
        type,
        startTime: preset.defaultStart,
        endTime: preset.defaultEnd,
      },
      isWeekdayHoliday
    );
    if (auto > 0) return auto;
  }
  if (type === 'overtime_holiday') {
    return isWeekdayHoliday ? 7 : 8;
  }
  return 4;
}

function computeMonthsAndDaysBetween(
  startDateStr: string,
  endDateStr: string
): { months: number; remainingDays: number; totalDays: number; exactMonths: number } | null {
  if (!startDateStr || !endDateStr) return null;
  const start = new Date(`${startDateStr}T00:00:00`);
  const end = new Date(`${endDateStr}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;

  const endInclusive = new Date(end);
  endInclusive.setDate(endInclusive.getDate() + 1);
  if (endInclusive <= start) return null;

  const totalDays = Math.round(
    (endInclusive.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)
  );

  let months =
    (endInclusive.getFullYear() - start.getFullYear()) * 12 +
    (endInclusive.getMonth() - start.getMonth());

  const anchor = new Date(start);
  anchor.setMonth(anchor.getMonth() + months);
  if (anchor > endInclusive) {
    months -= 1;
    anchor.setTime(start.getTime());
    anchor.setMonth(anchor.getMonth() + months);
  }

  const remainingDays = Math.max(
    0,
    Math.round((endInclusive.getTime() - anchor.getTime()) / (1000 * 60 * 60 * 24))
  );

  const exactMonths = months + remainingDays / 30;
  return {
    months: Math.max(0, months),
    remainingDays,
    totalDays,
    exactMonths,
  };
}

function getDefaultContractDates(): { start: string; end: string } {
  const y = new Date().getFullYear();
  return {
    start: `${y}-01-01`,
    end: `${y}-12-31`,
  };
}

/**
 * Menghitung potongan PPh 21 atas THR / Bonus sesuai aturan pemerintah
 * (PP No. 58 Tahun 2023 & PMK No. 168 Tahun 2023):
 * Pajak bonus/THR = PPh 21 TER bulan cair (upah rutin + bonus) - PPh 21 TER bulan biasa (upah rutin).
 */
function calculateBonusTerTax(
  ptkp: PTKPStatus,
  regularTaxableMonthlyWage: number,
  bonusAmount: number,
  enabled: boolean
) {
  const regularInfo = getPPh21TERInfo(ptkp, Math.max(0, regularTaxableMonthlyWage));
  const combinedInfo = getPPh21TERInfo(
    ptkp,
    Math.max(0, regularTaxableMonthlyWage) + Math.max(0, bonusAmount)
  );
  const rawBonusTax = Math.max(0, combinedInfo.taxAmount - regularInfo.taxAmount);
  const taxAmount = enabled && bonusAmount > 0 ? Math.min(bonusAmount, rawBonusTax) : 0;

  return {
    regularRatePct: regularInfo.ratePct,
    combinedRatePct: combinedInfo.ratePct,
    regularTaxAmount: regularInfo.taxAmount,
    combinedTaxAmount: combinedInfo.taxAmount,
    taxAmount,
  };
}

export const SalarySimulatorPanel: React.FC<SalarySimulatorPanelProps> = ({
  currentBaseSalary,
  currentFixedAllowances,
  currentCompanyBenefits,
  currentOvertimePay = 0,
  currentNetto = 0,
  activePTKP,
  hourlyDivisor = 173,
  workDaysPerMonth = 21,
  holidayMap,
}) => {
  const defaultDates = useMemo(() => getDefaultContractDates(), []);
  const initialOtDate = useMemo(() => getTodayDateStr(), []);

  // ==========================
  // State Bagian 1: Simulasi Gaji Bulanan (Terisolasi, tidak mengubah data utama)
  // ==========================
  const [simBaseSalary, setSimBaseSalary] = useState<number>(currentBaseSalary);
  const [simAllowances, setSimAllowances] = useState<number>(currentFixedAllowances);
  const [simBonus, setSimBonus] = useState<number>(0);
  const [simOvertimeMode, setSimOvertimeMode] = useState<'types' | 'amount'>('types');
  const [simOtDate, setSimOtDate] = useState<string>(initialOtDate);
  const [simOtType, setSimOtType] = useState<Exclude<OvertimeShiftType, ''>>('longshift_day');
  const [simOtHoliday, setSimOtHoliday] = useState<boolean>(
    isAutoHolidayShiftType('longshift_day') ||
      isWeekendDate(initialOtDate) ||
      Boolean(holidayMap?.has(initialOtDate))
  );
  const [simOtDurationInput, setSimOtDurationInput] = useState<string>(
    String(getDefaultDurationForShift('longshift_day'))
  );
  const [simOtCountInput, setSimOtCountInput] = useState<string>('1');
  const [simOvertimeRows, setSimOvertimeRows] = useState<SimOvertimeRow[]>([]);
  const [simOvertimeManualAmount, setSimOvertimeManualAmount] = useState<number>(
    currentOvertimePay
  );
  const [simIncludeBpjsKes, setSimIncludeBpjsKes] = useState<boolean>(true);
  const [simIncludeBpjsJht, setSimIncludeBpjsJht] = useState<boolean>(true);
  const [simIncludeBpjsJp, setSimIncludeBpjsJp] = useState<boolean>(true);
  const [simIncludePph21, setSimIncludePph21] = useState<boolean>(true);
  const [simPtkp, setSimPtkp] = useState<PTKPStatus>(activePTKP);
  const [simAbsenceDaysInput, setSimAbsenceDaysInput] = useState<string>('0');
  const [simOtherDeduction, setSimOtherDeduction] = useState<number>(0);

  // ==========================
  // State Bagian 2: Simulasi THR
  // ==========================
  const [thrBaseSalary, setThrBaseSalary] = useState<number>(currentBaseSalary);
  const [thrAllowances, setThrAllowances] = useState<number>(currentFixedAllowances);
  const [thrIncludeAllowances, setThrIncludeAllowances] = useState<boolean>(false);
  const [thrWorkMonthsInput, setThrWorkMonthsInput] = useState<string>('12');
  const [thrMultiplier, setThrMultiplier] = useState<number>(1);
  const [thrExtraBonus, setThrExtraBonus] = useState<number>(0);
  const [thrPtkp, setThrPtkp] = useState<PTKPStatus>(activePTKP);
  const [thrIncludeTax, setThrIncludeTax] = useState<boolean>(true);

  // ==========================
  // State Bagian 3: Simulasi PKWT
  // ==========================
  const [pkwtBaseSalary, setPkwtBaseSalary] = useState<number>(currentBaseSalary);
  const [pkwtAllowances, setPkwtAllowances] = useState<number>(currentFixedAllowances);
  const [pkwtIncludeAllowances, setPkwtIncludeAllowances] = useState<boolean>(false);
  const [tenureMode, setTenureMode] = useState<TenureInputMode>('months');
  const [contractMonthsInput, setContractMonthsInput] = useState<string>('12');
  const [contractStartDate, setContractStartDate] = useState<string>(defaultDates.start);
  const [contractEndDate, setContractEndDate] = useState<string>(defaultDates.end);
  const [includeRemainingDays, setIncludeRemainingDays] = useState<boolean>(true);
  const [pkwtMultiplier, setPkwtMultiplier] = useState<number>(1);
  const [pkwtExtraBonus, setPkwtExtraBonus] = useState<number>(0);
  const [pkwtPtkp, setPkwtPtkp] = useState<PTKPStatus>(activePTKP);
  const [pkwtIncludeTax, setPkwtIncludeTax] = useState<boolean>(true);

  const simOtDuration = useMemo(() => {
    const parsed = Number(simOtDurationInput);
    return Number.isFinite(parsed) ? Math.max(0, Math.min(24, parsed)) : 0;
  }, [simOtDurationInput]);

  const simOtCount = useMemo(() => {
    const parsed = Number(simOtCountInput);
    return Number.isFinite(parsed) ? Math.max(1, Math.min(31, Math.round(parsed))) : 1;
  }, [simOtCountInput]);

  const simAbsenceDays = useMemo(() => {
    const parsed = Number(simAbsenceDaysInput);
    return Number.isFinite(parsed) ? Math.max(0, Math.min(31, parsed)) : 0;
  }, [simAbsenceDaysInput]);

  const thrWorkMonths = useMemo(() => {
    const parsed = Number(thrWorkMonthsInput);
    return Number.isFinite(parsed) ? Math.max(0, Math.min(12, parsed)) : 0;
  }, [thrWorkMonthsInput]);

  const contractMonths = useMemo(() => {
    const parsed = Number(contractMonthsInput);
    return Number.isFinite(parsed) ? Math.max(0, Math.min(120, parsed)) : 0;
  }, [contractMonthsInput]);

  const isSimOtDateHoliday = useMemo(
    () =>
      Boolean(
        simOtDate && (isWeekendDate(simOtDate) || holidayMap?.has(simOtDate))
      ),
    [simOtDate, holidayMap]
  );

  const simOtDateHolidayName = useMemo(
    () => (simOtDate ? holidayMap?.get(simOtDate) : undefined),
    [simOtDate, holidayMap]
  );

  const handleChangeSimOtDate = (nextDate: string) => {
    setSimOtDate(nextDate);
    const isWeekdayHoliday = Boolean(
      nextDate && !isWeekendDate(nextDate) && holidayMap?.has(nextDate)
    );
    const isHolidayDate = Boolean(
      nextDate && (isWeekendDate(nextDate) || holidayMap?.has(nextDate))
    );
    setSimOtHoliday(isAutoHolidayShiftType(simOtType) || isHolidayDate);
    if (simOtType === 'overtime_holiday') {
      setSimOtDurationInput(String(getDefaultDurationForShift(simOtType, isWeekdayHoliday)));
    }
  };

  const handleSelectSimOtType = (nextType: Exclude<OvertimeShiftType, ''>) => {
    setSimOtType(nextType);
    const isWeekdayHoliday = Boolean(
      simOtDate && !isWeekendDate(simOtDate) && holidayMap?.has(simOtDate)
    );
    const isHolidayDate = Boolean(
      simOtDate && (isWeekendDate(simOtDate) || holidayMap?.has(simOtDate))
    );
    setSimOtHoliday(isAutoHolidayShiftType(nextType) || isHolidayDate);
    setSimOtDurationInput(String(getDefaultDurationForShift(nextType, isWeekdayHoliday)));
  };

  const handleAddSimOvertimeRow = () => {
    if (simOtDuration <= 0 || simOtCount <= 0) return;
    const newRow: SimOvertimeRow = {
      id: `sim-ot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: simOtDate,
      type: simOtType,
      isHolidayOrWeekend: simOtHoliday,
      durationHours: simOtDuration,
      count: simOtCount,
    };
    setSimOvertimeRows((prev) =>
      [...prev, newRow].sort((a, b) => (a.date || '').localeCompare(b.date || ''))
    );
  };

  const handleSyncAllFromActive = () => {
    const todayStr = getTodayDateStr();
    const isTodayHoliday = isWeekendDate(todayStr) || Boolean(holidayMap?.has(todayStr));
    setSimBaseSalary(currentBaseSalary);
    setSimAllowances(currentFixedAllowances);
    setSimBonus(0);
    setSimOvertimeMode('types');
    setSimOtDate(todayStr);
    setSimOtType('longshift_day');
    setSimOtHoliday(isAutoHolidayShiftType('longshift_day') || isTodayHoliday);
    setSimOtDurationInput(String(getDefaultDurationForShift('longshift_day')));
    setSimOtCountInput('1');
    setSimOvertimeRows([]);
    setSimOvertimeManualAmount(currentOvertimePay);
    setSimIncludeBpjsKes(true);
    setSimIncludeBpjsJht(true);
    setSimIncludeBpjsJp(true);
    setSimIncludePph21(true);
    setSimPtkp(activePTKP);
    setSimAbsenceDaysInput('0');
    setSimOtherDeduction(0);

    setThrBaseSalary(currentBaseSalary);
    setThrAllowances(currentFixedAllowances);
    setThrIncludeAllowances(false);
    setThrWorkMonthsInput('12');
    setThrMultiplier(1);
    setThrExtraBonus(0);
    setThrPtkp(activePTKP);
    setThrIncludeTax(true);

    setPkwtBaseSalary(currentBaseSalary);
    setPkwtAllowances(currentFixedAllowances);
    setPkwtIncludeAllowances(false);
    setTenureMode('months');
    setContractMonthsInput('12');
    setPkwtMultiplier(1);
    setPkwtExtraBonus(0);
    setPkwtPtkp(activePTKP);
    setPkwtIncludeTax(true);
  };

  // Perhitungan Simulasi Gaji Bulanan
  const salaryMetrics = useMemo(() => {
    const safeDivisor = hourlyDivisor > 0 ? hourlyDivisor : 173;
    const hourlyRate =
      simBaseSalary > 0 ? Math.round(simBaseSalary / safeDivisor) : 0;

    const computedOtRows = simOvertimeRows.map((row) => {
      const perEntryConversion = computeConversionHours(
        row.durationHours,
        row.isHolidayOrWeekend
      );
      const totalDuration = row.durationHours * row.count;
      const totalConversion = perEntryConversion * row.count;
      const totalPay = Math.round(totalConversion * hourlyRate);
      return {
        row,
        perEntryConversion,
        totalDuration,
        totalConversion,
        totalPay,
      };
    });

    const rowsOvertimeTotalPay = computedOtRows.reduce((sum, r) => sum + r.totalPay, 0);
    const rowsOvertimeTotalCount = computedOtRows.reduce((sum, r) => sum + r.row.count, 0);
    const rowsOvertimeTotalDuration = computedOtRows.reduce(
      (sum, r) => sum + r.totalDuration,
      0
    );
    const rowsOvertimeTotalConversion = computedOtRows.reduce(
      (sum, r) => sum + r.totalConversion,
      0
    );

    const overtimePay =
      simOvertimeMode === 'types'
        ? rowsOvertimeTotalPay
        : Math.max(0, simOvertimeManualAmount);

    const fixedBase = Math.max(0, simBaseSalary) + Math.max(0, simAllowances);
    const bruto = fixedBase + overtimePay + Math.max(0, simBonus);

    const bpjsKes = simIncludeBpjsKes
      ? Math.round(Math.min(fixedBase, 12_000_000) * 0.01)
      : 0;
    const bpjsJht = simIncludeBpjsJht ? Math.round(fixedBase * 0.02) : 0;
    const bpjsJp = simIncludeBpjsJp
      ? Math.round(Math.min(fixedBase, 11_086_300) * 0.01)
      : 0;
    const bpjsTotal = bpjsKes + bpjsJht + bpjsJp;

    const pphInfo = getPPh21TERInfo(simPtkp, bruto);
    const pph21 = simIncludePph21 ? pphInfo.taxAmount : 0;

    const dailyWage = calculateDailyWage(
      simBaseSalary,
      fixedBase,
      'gaji_pokok',
      workDaysPerMonth
    );
    const absenceDeduction = Math.round(dailyWage * simAbsenceDays);
    const otherDeduction = Math.max(0, simOtherDeduction);

    const totalDeductions =
      bpjsTotal + pph21 + absenceDeduction + otherDeduction;
    const netto = Math.max(0, bruto - totalDeductions);
    const diffFromCurrent = currentNetto > 0 ? netto - currentNetto : null;

    return {
      hourlyRate,
      computedOtRows,
      rowsOvertimeTotalCount,
      rowsOvertimeTotalDuration,
      rowsOvertimeTotalConversion,
      overtimePay,
      fixedBase,
      bruto,
      bpjsTotal,
      pph21,
      pphRatePct: pphInfo.ratePct,
      dailyWage,
      absenceDeduction,
      otherDeduction,
      totalDeductions,
      netto,
      diffFromCurrent,
    };
  }, [
    hourlyDivisor,
    simBaseSalary,
    simAllowances,
    simBonus,
    simOvertimeMode,
    simOvertimeRows,
    simOvertimeManualAmount,
    simIncludeBpjsKes,
    simIncludeBpjsJht,
    simIncludeBpjsJp,
    simIncludePph21,
    simPtkp,
    workDaysPerMonth,
    simAbsenceDays,
    simOtherDeduction,
    currentNetto,
  ]);

  // Perhitungan THR saja (tidak ditambahkan gaji bulanan)
  const thrMetrics = useMemo(() => {
    const cappedMonths = Math.max(0, Math.min(12, thrWorkMonths));
    const isEligible = cappedMonths >= 1;
    const wageBasis = thrBaseSalary + (thrIncludeAllowances ? thrAllowances : 0);
    const statutoryThr = isEligible
      ? Math.round((cappedMonths / 12) * wageBasis)
      : 0;
    const brutoThr = Math.max(0, Math.round(statutoryThr * thrMultiplier) + thrExtraBonus);

    const regularTaxableWage = wageBasis + currentCompanyBenefits;
    const taxInfo = calculateBonusTerTax(
      thrPtkp,
      regularTaxableWage,
      brutoThr,
      thrIncludeTax
    );
    const nettoThr = Math.max(0, brutoThr - taxInfo.taxAmount);

    return {
      cappedMonths,
      isEligible,
      wageBasis,
      brutoThr,
      taxInfo,
      nettoThr,
    };
  }, [
    thrBaseSalary,
    thrAllowances,
    thrIncludeAllowances,
    thrWorkMonths,
    thrMultiplier,
    thrExtraBonus,
    currentCompanyBenefits,
    thrPtkp,
    thrIncludeTax,
  ]);

  // Perhitungan Bonus PKWT saja (tidak ditambahkan gaji bulanan)
  const dateBreakdown = useMemo(
    () => computeMonthsAndDaysBetween(contractStartDate, contractEndDate),
    [contractStartDate, contractEndDate]
  );

  const effectivePkwtMonths = useMemo(() => {
    if (tenureMode === 'months') {
      return Math.max(0, contractMonths);
    }
    if (!dateBreakdown) return 0;
    return includeRemainingDays ? dateBreakdown.exactMonths : dateBreakdown.months;
  }, [tenureMode, contractMonths, dateBreakdown, includeRemainingDays]);

  const pkwtMetrics = useMemo(() => {
    const isEligible = effectivePkwtMonths >= 1;
    const wageBasis = pkwtBaseSalary + (pkwtIncludeAllowances ? pkwtAllowances : 0);
    const statutoryPkwt =
      isEligible && wageBasis > 0
        ? Math.round((effectivePkwtMonths / 12) * wageBasis)
        : 0;
    const brutoPkwt = Math.max(
      0,
      Math.round(statutoryPkwt * pkwtMultiplier) + pkwtExtraBonus
    );

    const regularTaxableWage = wageBasis + currentCompanyBenefits;
    const taxInfo = calculateBonusTerTax(
      pkwtPtkp,
      regularTaxableWage,
      brutoPkwt,
      pkwtIncludeTax
    );
    const nettoPkwt = Math.max(0, brutoPkwt - taxInfo.taxAmount);

    return {
      isEligible,
      wageBasis,
      brutoPkwt,
      taxInfo,
      nettoPkwt,
    };
  }, [
    effectivePkwtMonths,
    pkwtBaseSalary,
    pkwtAllowances,
    pkwtIncludeAllowances,
    pkwtMultiplier,
    pkwtExtraBonus,
    currentCompanyBenefits,
    pkwtPtkp,
    pkwtIncludeTax,
  ]);

  const effectivePkwtMonthsDisplay = Number.isInteger(effectivePkwtMonths)
    ? `${effectivePkwtMonths} bulan`
    : `${effectivePkwtMonths.toFixed(1).replace('.', ',')} bulan`;

  return (
    <div className="space-y-8">
      {/* Keterangan Atas Proporsional */}
      <section className="bg-sky-50/80 border border-sky-200/80 rounded-2xl px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-6">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <Calculator className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-[15px] font-semibold text-slate-900 leading-snug">
              Simulasi Gaji, THR &amp; Bonus PKWT
            </h2>
            <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed max-w-3xl">
              Hitung berbagai skenario gaji, tunjangan, lembur, potongan, THR, dan bonus PKWT secara terpisah tanpa mengubah data utama di Ringkasan.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSyncAllFromActive}
          className="self-start sm:self-center inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-sky-800 bg-white hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Samakan dengan Data Aktif</span>
        </button>
      </section>

      {/* ======================================================= */}
      {/* BAGIAN 1: SIMULASI GAJI BULANAN                         */}
      {/* ======================================================= */}
      <section aria-labelledby="sim-gaji-heading" className="space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-700 shrink-0">
            <Wallet className="w-4 h-4" />
          </span>
          <div>
            <h2
              id="sim-gaji-heading"
              className="font-display text-base font-bold text-slate-900"
            >
              1. Simulasi Gaji Bulanan
            </h2>
            <p className="text-xs text-slate-500">
              Simulasikan gaji pokok, tunjangan, lemburan, absensi, dan potongan secara simpel tanpa mempengaruhi data utama
            </p>
          </div>
        </div>

        {/* Kartu Ringkasan Simulasi Gaji di Paling Atas (Kolom Masing-Masing) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
          <div className="relative overflow-hidden bg-gradient-to-br from-sky-500 via-sky-600 to-sky-800 text-white rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-2 shadow-xs">
            <BlueCardBackdrop variant="compact" />
            <div className="relative space-y-1.5">
              <p className="text-xs font-medium text-sky-100">
                Estimasi Take-Home Pay (Bersih)
              </p>
              <p className="font-mono text-2xl sm:text-[26px] font-bold tabular-nums">
                {formatIDR(salaryMetrics.netto)}
              </p>
            </div>
            <div className="relative space-y-0.5 pt-2 border-t border-white/15">
              {salaryMetrics.diffFromCurrent !== null && (
                <p className="text-xs font-mono text-sky-100 tabular-nums">
                  {salaryMetrics.diffFromCurrent === 0
                    ? 'Sama dengan Ringkasan aktif'
                    : salaryMetrics.diffFromCurrent > 0
                    ? `+${formatIDR(salaryMetrics.diffFromCurrent)} dibanding Ringkasan aktif`
                    : `-${formatIDR(Math.abs(salaryMetrics.diffFromCurrent))} dibanding Ringkasan aktif`}
                </p>
              )}
              <p className="text-[11px] text-sky-200/90 leading-relaxed">
                Hanya simulasi — tidak mengubah data utama
              </p>
            </div>
          </div>

          <div className="bg-white border border-sky-200/80 shadow-xs rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-2">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-500">
                Total Pendapatan Kotor (Bruto)
              </p>
              <p className="font-mono text-xl sm:text-2xl font-bold text-sky-700 tabular-nums">
                {formatIDR(salaryMetrics.bruto)}
              </p>
            </div>
            <p className="text-xs font-mono text-slate-500 tabular-nums leading-relaxed pt-1">
              Gaji &amp; Tunjangan {formatIDR(salaryMetrics.fixedBase)} + Lembur{' '}
              {formatIDR(salaryMetrics.overtimePay)}
              {simBonus > 0 ? ` + Bonus ${formatIDR(simBonus)}` : ''}
            </p>
          </div>

          <div className="bg-white border border-sky-200/80 shadow-xs rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-2">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-500">
                Total Potongan &amp; Pajak
              </p>
              <p className="font-mono text-xl sm:text-2xl font-bold text-rose-700 tabular-nums">
                {salaryMetrics.totalDeductions > 0
                  ? `-${formatIDR(salaryMetrics.totalDeductions)}`
                  : formatIDR(0)}
              </p>
            </div>
            <p className="text-xs font-mono text-slate-500 tabular-nums leading-relaxed pt-1">
              BPJS {formatIDR(salaryMetrics.bpjsTotal)} + PPh 21{' '}
              {formatIDR(salaryMetrics.pph21)}
              {salaryMetrics.absenceDeduction > 0
                ? ` + Absensi ${formatIDR(salaryMetrics.absenceDeduction)}`
                : ''}
              {salaryMetrics.otherDeduction > 0
                ? ` + Lainnya ${formatIDR(salaryMetrics.otherDeduction)}`
                : ''}
            </p>
          </div>
        </div>

        {/* Split-View Internet Banking: Parameter Kiri (7 col) & Komposisi/Perbandingan Live Kanan (5 col) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Form Input Simulasi Gaji */}
          <div className="lg:col-span-7 bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-sky-100/80 bg-sky-50/35">
            <h3 className="font-display text-[15px] font-semibold text-slate-900">
              Parameter Gaji Simulasi
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Ubah nominal di bawah untuk melihat perkiraan Take-Home Pay
            </p>
          </div>

          <div className="p-4 sm:p-6 space-y-5">
            {/* Pemasukan Dasar */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label
                  htmlFor="sim-gaji-pokok"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Gaji Pokok (IDR)
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-xs font-mono text-slate-400 pointer-events-none">
                    Rp
                  </span>
                  <input
                    id="sim-gaji-pokok"
                    type="text"
                    inputMode="numeric"
                    value={formatNumberID(simBaseSalary)}
                    onChange={(e) =>
                      setSimBaseSalary(parseCurrencyDigits(e.target.value))
                    }
                    className="w-full h-9.5 pl-9 pr-3 text-right font-mono text-xs font-medium tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="sim-tunjangan"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Tunjangan (IDR)
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-xs font-mono text-slate-400 pointer-events-none">
                    Rp
                  </span>
                  <input
                    id="sim-tunjangan"
                    type="text"
                    inputMode="numeric"
                    value={formatNumberID(simAllowances)}
                    onChange={(e) =>
                      setSimAllowances(parseCurrencyDigits(e.target.value))
                    }
                    className="w-full h-9.5 pl-9 pr-3 text-right font-mono text-xs font-medium tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="sim-bonus"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Bonus / Lainnya (IDR)
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-xs font-mono text-slate-400 pointer-events-none">
                    Rp
                  </span>
                  <input
                    id="sim-bonus"
                    type="text"
                    inputMode="numeric"
                    value={formatNumberID(simBonus)}
                    onChange={(e) =>
                      setSimBonus(parseCurrencyDigits(e.target.value))
                    }
                    className="w-full h-9.5 pl-9 pr-3 text-right font-mono text-xs font-medium tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                  />
                </div>
              </div>
            </div>

            {/* Lemburan Simulasi */}
            <div className="pt-3 border-t border-sky-100 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Simulasi Lemburan
                </span>
                <div className="inline-flex p-0.5 bg-sky-50/90 border border-sky-200/70 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setSimOvertimeMode('types')}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                      simOvertimeMode === 'types'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 hover:text-sky-900'
                    }`}
                  >
                    Pilih Jenis OT
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimOvertimeMode('amount')}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                      simOvertimeMode === 'amount'
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 hover:text-sky-900'
                    }`}
                  >
                    Nominal (Rp)
                  </button>
                </div>
              </div>

              {simOvertimeMode === 'types' ? (
                <div className="space-y-3.5">
                  <div className="p-3.5 sm:p-4 rounded-xl bg-sky-50/60 border border-sky-200/70 space-y-3">
                    {/* Tanggal Lembur di atas Pilihan Jenis Overtime */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-4">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label
                            htmlFor="sim-ot-date"
                            className="block text-xs font-medium text-slate-700"
                          >
                            Tanggal Lembur
                          </label>
                          {simOtDate && (
                            <span
                              className={`text-[10.5px] font-medium ${
                                isSimOtDateHoliday
                                  ? 'text-rose-700'
                                  : 'text-slate-500'
                              }`}
                            >
                              {getIndonesianDayName(simOtDate)}
                              {simOtDateHolidayName
                                ? ` • ${simOtDateHolidayName}`
                                : ''}
                            </span>
                          )}
                        </div>
                        <DatePicker
                          id="sim-ot-date"
                          ariaLabel="Tanggal lembur simulasi"
                          value={simOtDate}
                          onChange={handleChangeSimOtDate}
                          holidayDates={holidayMap}
                        />
                      </div>
                    </div>

                    {/* Jenis Overtime, Durasi, dan Jumlah Hari */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-6">
                        <label
                          htmlFor="sim-ot-type"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Jenis Over Time
                        </label>
                        <ThemedSelect
                          id="sim-ot-type"
                          popupTitle="Pilih Jenis Over Time Simulasi"
                          ariaLabel="Jenis Over Time simulasi"
                          value={simOtType}
                          onChange={(val) =>
                            handleSelectSimOtType(
                              val as Exclude<OvertimeShiftType, ''>
                            )
                          }
                          options={OVERTIME_TYPE_LIST.map((key) => {
                            const preset = OVERTIME_SHIFT_PRESETS[key];
                            return {
                              value: key,
                              label: `${preset.shortCode} — ${preset.label}`,
                            };
                          })}
                          className="w-full min-h-9.5 py-1.5 px-2.5 text-xs font-medium bg-white hover:bg-sky-50/40 border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label
                          htmlFor="sim-ot-duration"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Durasi (Jam)
                        </label>
                        <div className="relative flex items-center">
                          <input
                            id="sim-ot-duration"
                            type="text"
                            inputMode="decimal"
                            value={simOtDurationInput}
                            onChange={(e) => {
                              const normalized = e.target.value
                                .replace(/,/g, '.')
                                .replace(/[^0-9.]/g, '');
                              if (!normalized) {
                                setSimOtDurationInput('');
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
                              const val =
                                Number(stripped) > 24
                                  ? '24'
                                  : stripped.startsWith('.')
                                  ? `0${stripped}`
                                  : stripped;
                              setSimOtDurationInput(val);
                            }}
                            onBlur={() => {
                              const trimmed = simOtDurationInput.trim();
                              if (!trimmed || Number.isNaN(Number(trimmed))) {
                                setSimOtDurationInput('0');
                                return;
                              }
                              setSimOtDurationInput(
                                String(Math.min(24, Math.max(0, Number(trimmed))))
                              );
                            }}
                            placeholder="0"
                            className="w-full h-9.5 pl-2.5 pr-9 text-right font-mono text-xs font-medium tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                          />
                          <span className="absolute right-2.5 text-[11px] font-medium text-slate-400 pointer-events-none">
                            jam
                          </span>
                        </div>
                      </div>

                      <div className="sm:col-span-3">
                        <label
                          htmlFor="sim-ot-count"
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Jumlah Hari
                        </label>
                        <div className="relative flex items-center">
                          <input
                            id="sim-ot-count"
                            type="text"
                            inputMode="numeric"
                            value={simOtCountInput}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, '');
                              if (!digits) {
                                setSimOtCountInput('');
                                return;
                              }
                              const stripped = digits.replace(/^0+(?=\d)/, '');
                              const clamped = Math.min(31, Number(stripped));
                              setSimOtCountInput(String(clamped));
                            }}
                            onBlur={() => {
                              const parsed = Number(simOtCountInput);
                              if (!Number.isFinite(parsed) || parsed < 1) {
                                setSimOtCountInput('1');
                                return;
                              }
                              setSimOtCountInput(String(Math.min(31, Math.round(parsed))));
                            }}
                            placeholder="1"
                            className="w-full h-9.5 pl-2.5 pr-9 text-right font-mono text-xs font-medium tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                          />
                          <span className="absolute right-2.5 text-[11px] font-medium text-slate-400 pointer-events-none">
                            kali
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={simOtHoliday}
                          onChange={(e) => setSimOtHoliday(e.target.checked)}
                          className="h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-600"
                        />
                        <span>Hitungan Akhir Pekan / Tanggal Merah</span>
                      </label>

                      <button
                        type="button"
                        onClick={handleAddSimOvertimeRow}
                        disabled={simOtDuration <= 0}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah ke Tabel</span>
                      </button>
                    </div>

                    <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                      Tarif 1/{hourlyDivisor}: {formatIDR(salaryMetrics.hourlyRate)}/jam · Estimasi item:{' '}
                      <strong className="text-sky-800">
                        {formatIDR(
                          Math.round(
                            computeConversionHours(simOtDuration, simOtHoliday) *
                              simOtCount *
                              salaryMetrics.hourlyRate
                          )
                        )}
                      </strong>
                    </p>
                  </div>

                  {/* Tabel Daftar Lembur Simulasi tepat di bawah inputan lemburan */}
                  {salaryMetrics.computedOtRows.length > 0 && (
                    <div className="bg-white border border-sky-200/80 rounded-xl overflow-hidden">
                      <div className="px-3.5 sm:px-4 py-3 border-b border-sky-100 bg-sky-50/50 flex flex-wrap items-center justify-between gap-2.5">
                        <div>
                          <h4 className="font-display text-xs sm:text-[13.5px] font-semibold text-slate-900">
                            Tabel Simulasi Lemburan
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            Daftar lembur simulasi yang sudah ditambahkan
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => setSimOvertimeRows([])}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Kosongkan Tabel</span>
                        </button>
                      </div>

                      <ResponsiveTableWrapper>
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-sky-50/85 border-b border-sky-200/75 text-sky-900 text-[11px] sm:text-xs font-semibold tracking-wide">
                              <th className="py-2.5 pl-3.5 sm:pl-4 pr-2 w-9 text-center">No</th>
                              <th className="py-2.5 px-2.5 sm:px-3 min-w-[115px] whitespace-nowrap">
                                Tanggal
                              </th>
                              <th className="py-2.5 px-2.5 sm:px-3 min-w-[190px] whitespace-nowrap">
                                Jenis Over Time
                              </th>
                              <th className="py-2.5 px-2.5 sm:px-3 text-right min-w-[115px] whitespace-nowrap">
                                Durasi &amp; Jumlah
                              </th>
                              <th className="py-2.5 px-2.5 sm:px-3 text-right min-w-[110px] whitespace-nowrap">
                                Total Konversi
                              </th>
                              <th className="py-2.5 px-2.5 sm:px-3 text-right min-w-[125px] whitespace-nowrap">
                                Estimasi Upah
                              </th>
                              <th className="py-2.5 pl-2 pr-3.5 sm:pr-4 text-right w-14 whitespace-nowrap">
                                Aksi
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-sky-100/80 text-xs sm:text-[13px]">
                            {salaryMetrics.computedOtRows.map(
                              (
                                { row, perEntryConversion, totalDuration, totalConversion, totalPay },
                                idx
                              ) => {
                                const preset = OVERTIME_SHIFT_PRESETS[row.type];
                                const dayName = row.date ? getIndonesianDayName(row.date) : '';
                                const dateDisplay = row.date
                                  ? formatShortExcelDate(row.date)
                                  : '-';
                                const isRowHolidayDate = Boolean(
                                  row.date &&
                                    (isWeekendDate(row.date) || holidayMap?.has(row.date))
                                );
                                return (
                                  <tr
                                    key={row.id}
                                    className="odd:bg-white even:bg-sky-50/[0.18] hover:bg-sky-50/60 transition-colors"
                                  >
                                    <td className="py-2.5 pl-3.5 sm:pl-4 pr-2 text-center font-mono text-xs text-slate-400 tabular-nums align-middle">
                                      {idx + 1}
                                    </td>
                                    <td className="py-2.5 px-2.5 sm:px-3 align-middle whitespace-nowrap">
                                      <span className="font-mono text-xs font-medium text-slate-800 tabular-nums">
                                        {dateDisplay}
                                      </span>
                                      {dayName && (
                                        <span
                                          className={`block text-[11px] ${
                                            isRowHolidayDate ? 'text-rose-600 font-medium' : 'text-slate-400'
                                          }`}
                                        >
                                          {dayName}
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-2.5 sm:px-3 align-middle">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span
                                          className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold border rounded-md ${getOvertimeBadgeClass(
                                            row.type
                                          )}`}
                                        >
                                          {preset.shortCode}
                                        </span>
                                        <span className="font-medium text-slate-800">
                                          {preset.label}
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-slate-500 mt-0.5">
                                        {row.isHolidayOrWeekend
                                          ? 'Hitungan Akhir Pekan / Libur'
                                          : 'Hitungan Hari Kerja Biasa'}
                                      </p>
                                    </td>
                                    <td className="py-2.5 px-2.5 sm:px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap align-middle">
                                      <span className="font-semibold text-slate-800">
                                        {row.durationHours} jam × {row.count}
                                      </span>
                                      <span className="block text-[11px] text-slate-400">
                                        Total {totalDuration} jam
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-2.5 sm:px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap align-middle">
                                      <span className="font-semibold text-sky-900">
                                        {totalConversion.toFixed(1).replace(/\.0$/, '')} jam
                                      </span>
                                      <span className="block text-[11px] text-slate-400">
                                        ({perEntryConversion.toFixed(1).replace(/\.0$/, '')} jam/kali)
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-2.5 sm:px-3 text-right font-mono text-xs sm:text-[13px] font-bold text-sky-800 tabular-nums whitespace-nowrap align-middle">
                                      {formatIDR(totalPay)}
                                    </td>
                                    <td className="py-2.5 pl-2 pr-3.5 sm:pr-4 text-right align-middle">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSimOvertimeRows((prev) =>
                                            prev.filter((r) => r.id !== row.id)
                                          )
                                        }
                                        aria-label={`Hapus simulasi ${preset.label}`}
                                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </td>
                                  </tr>
                                );
                              }
                            )}
                          </tbody>
                          <tfoot>
                            <tr className="border-t border-sky-200/80 bg-sky-50/70">
                              <td
                                colSpan={3}
                                className="py-2.5 pl-3.5 sm:pl-4 pr-3 text-xs font-semibold text-sky-950"
                              >
                                Total Simulasi Lembur ({salaryMetrics.rowsOvertimeTotalCount} kali)
                              </td>
                              <td className="py-2.5 px-2.5 sm:px-3 text-right font-mono text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                                {salaryMetrics.rowsOvertimeTotalDuration} jam
                              </td>
                              <td className="py-2.5 px-2.5 sm:px-3 text-right font-mono text-xs font-bold text-sky-900 tabular-nums whitespace-nowrap">
                                {salaryMetrics.rowsOvertimeTotalConversion.toFixed(1).replace(/\.0$/, '')} jam
                              </td>
                              <td className="py-2.5 px-2.5 sm:px-3 text-right font-mono text-xs sm:text-sm font-bold text-sky-700 tabular-nums whitespace-nowrap">
                                {formatIDR(salaryMetrics.overtimePay)}
                              </td>
                              <td className="py-2.5 pr-3.5 sm:pr-4" />
                            </tr>
                          </tfoot>
                        </table>
                      </ResponsiveTableWrapper>
                    </div>
                  )}
                </div>
              ) : (
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-xs font-mono text-slate-400 pointer-events-none">
                    Rp
                  </span>
                  <input
                    id="sim-ot-amount"
                    type="text"
                    inputMode="numeric"
                    aria-label="Nominal upah lembur simulasi"
                    value={formatNumberID(simOvertimeManualAmount)}
                    onChange={(e) =>
                      setSimOvertimeManualAmount(parseCurrencyDigits(e.target.value))
                    }
                    className="w-full h-9.5 pl-9 pr-3 text-right font-mono text-xs font-medium tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                  />
                </div>
              )}
            </div>

            {/* Potongan & Pajak Simulasi */}
            <div className="pt-3 border-t border-sky-100 space-y-3">
              <span className="block text-xs font-semibold text-slate-700">
                Potongan &amp; Pajak Simulasi
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 text-xs text-slate-700">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={simIncludeBpjsKes}
                    onChange={(e) => setSimIncludeBpjsKes(e.target.checked)}
                    className="h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-600"
                  />
                  <span>BPJS Kesehatan (1%)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={simIncludeBpjsJht}
                    onChange={(e) => setSimIncludeBpjsJht(e.target.checked)}
                    className="h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-600"
                  />
                  <span>BPJS JHT (2%)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={simIncludeBpjsJp}
                    onChange={(e) => setSimIncludeBpjsJp(e.target.checked)}
                    className="h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-600"
                  />
                  <span>BPJS Jaminan Pensiun (1%)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={simIncludePph21}
                    onChange={(e) => setSimIncludePph21(e.target.checked)}
                    className="h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-600"
                  />
                  <span>PPh 21 TER ({salaryMetrics.pphRatePct}%)</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-start">
                {simIncludePph21 && (
                  <div>
                    <label
                      htmlFor="sim-gaji-ptkp"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Status PTKP
                    </label>
                    <ThemedSelect
                      id="sim-gaji-ptkp"
                      popupTitle="Pilih Status PTKP Simulasi"
                      ariaLabel="Status PTKP simulasi gaji"
                      value={simPtkp}
                      onChange={(val) => setSimPtkp(val as PTKPStatus)}
                      options={PTKP_OPTIONS.map((opt) => ({
                        value: opt.code,
                        label: opt.label,
                      }))}
                      className="w-full min-h-9.5 py-1.5 px-2.5 text-xs bg-white hover:bg-sky-50/40 border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="sim-absensi-days"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Potongan Absensi (Hari)
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="sim-absensi-days"
                      type="text"
                      inputMode="decimal"
                      value={simAbsenceDaysInput}
                      onChange={(e) => {
                        const normalized = e.target.value
                          .replace(/,/g, '.')
                          .replace(/[^0-9.]/g, '');
                        if (!normalized) {
                          setSimAbsenceDaysInput('');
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
                        const val =
                          Number(stripped) > 31
                            ? '31'
                            : stripped.startsWith('.')
                            ? `0${stripped}`
                            : stripped;
                        setSimAbsenceDaysInput(val);
                      }}
                      onBlur={() => {
                        const trimmed = simAbsenceDaysInput.trim();
                        if (!trimmed || Number.isNaN(Number(trimmed))) {
                          setSimAbsenceDaysInput('0');
                          return;
                        }
                        setSimAbsenceDaysInput(
                          String(Math.min(31, Math.max(0, Number(trimmed))))
                        );
                      }}
                      placeholder="0"
                      className="w-full h-9.5 pl-3 pr-11 text-right font-mono text-xs font-medium tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                    />
                    <span className="absolute right-3 text-[11px] font-medium text-slate-400 pointer-events-none">
                      hari
                    </span>
                  </div>
                  {simAbsenceDays > 0 && (
                    <p className="mt-1 text-[11px] text-rose-700 font-mono tabular-nums">
                      -{formatIDR(salaryMetrics.absenceDeduction)} ({formatIDR(salaryMetrics.dailyWage)}/hr)
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="sim-other-ded"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Potongan Lainnya (IDR)
                  </label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-xs font-mono text-slate-400 pointer-events-none">
                      Rp
                    </span>
                    <input
                      id="sim-other-ded"
                      type="text"
                      inputMode="numeric"
                      value={formatNumberID(simOtherDeduction)}
                      onChange={(e) =>
                        setSimOtherDeduction(parseCurrencyDigits(e.target.value))
                      }
                      className="w-full h-9.5 pl-9 pr-3 text-right font-mono text-xs font-medium tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
          </div>

          {/* Panel Kanan Split-View: Komposisi & Perbandingan Live */}
          <aside className="lg:col-span-5 lg:sticky lg:top-20 bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-sky-100/80 bg-sky-50/35">
              <h3 className="font-display text-[15px] font-semibold text-slate-900">
                Hasil Simulasi &amp; Perbandingan
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Proporsi penghasilan dan perbandingan dengan Ringkasan aktif
              </p>
            </div>

            <div className="p-5 space-y-5">
              {/* Proporsi Visual Bar */}
              {(() => {
                const denom = Math.max(1, salaryMetrics.bruto);
                const fixedPct = Math.round((salaryMetrics.fixedBase / denom) * 100);
                const otPct = Math.round((salaryMetrics.overtimePay / denom) * 100);
                const bonusPct = Math.max(0, 100 - fixedPct - otPct);
                const dedRatio =
                  salaryMetrics.bruto > 0
                    ? Math.min(100, Math.round((salaryMetrics.totalDeductions / denom) * 100))
                    : 0;
                const nettoRatio = Math.max(0, 100 - dedRatio);

                return (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-600">
                        Rasio Take-Home Pay dari Bruto
                      </span>
                      <span className="font-mono font-bold text-sky-800 tabular-nums">
                        {nettoRatio}% bersih
                      </span>
                    </div>

                    <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
                      <div
                        className="h-full bg-sky-600 transition-all"
                        style={{ width: `${nettoRatio}%` }}
                        title={`Take-Home Pay ${nettoRatio}%`}
                      />
                      <div
                        className="h-full bg-rose-400 transition-all"
                        style={{ width: `${dedRatio}%` }}
                        title={`Potongan & Pajak ${dedRatio}%`}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-[11px] pt-1">
                      <div className="px-2.5 py-2 rounded-xl bg-sky-50/70 border border-sky-100">
                        <span className="block text-slate-500">Gaji Tetap</span>
                        <strong className="font-mono text-slate-900 tabular-nums">
                          {fixedPct}%
                        </strong>
                      </div>
                      <div className="px-2.5 py-2 rounded-xl bg-emerald-50/70 border border-emerald-100">
                        <span className="block text-slate-500">Lembur</span>
                        <strong className="font-mono text-emerald-700 tabular-nums">
                          {otPct}%
                        </strong>
                      </div>
                      <div className="px-2.5 py-2 rounded-xl bg-amber-50/70 border border-amber-100">
                        <span className="block text-slate-500">Bonus/Lain</span>
                        <strong className="font-mono text-amber-800 tabular-nums">
                          {bonusPct}%
                        </strong>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Rincian Live Bruto, Potongan & Netto */}
              <div className="divide-y divide-sky-100 text-xs">
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-600">Gaji Pokok + Tunjangan</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatIDR(salaryMetrics.fixedBase)}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-600">Upah Lembur Simulasi</span>
                  <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                    +{formatIDR(salaryMetrics.overtimePay)}
                  </span>
                </div>
                {simBonus > 0 && (
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-slate-600">Bonus / Lainnya</span>
                    <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                      +{formatIDR(simBonus)}
                    </span>
                  </div>
                )}
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-600">Iuran BPJS Karyawan</span>
                  <span className="font-mono font-medium text-rose-600 tabular-nums">
                    -{formatIDR(salaryMetrics.bpjsTotal)}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-600">
                    PPh 21 TER ({salaryMetrics.pphRatePct}%)
                  </span>
                  <span className="font-mono font-medium text-rose-600 tabular-nums">
                    -{formatIDR(salaryMetrics.pph21)}
                  </span>
                </div>
                {(salaryMetrics.absenceDeduction > 0 ||
                  salaryMetrics.otherDeduction > 0) && (
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-slate-600">Absensi &amp; Lainnya</span>
                    <span className="font-mono font-medium text-rose-600 tabular-nums">
                      -
                      {formatIDR(
                        salaryMetrics.absenceDeduction + salaryMetrics.otherDeduction
                      )}
                    </span>
                  </div>
                )}
                <div className="pt-3 flex items-center justify-between gap-3">
                  <span className="font-display text-sm font-bold text-slate-900">
                    Take-Home Pay Simulasi
                  </span>
                  <span className="font-mono text-base font-bold text-sky-800 tabular-nums">
                    {formatIDR(salaryMetrics.netto)}
                  </span>
                </div>
              </div>

              {/* Perbandingan vs Gaji Aktif */}
              {currentNetto > 0 && (
                <div className="p-3.5 rounded-xl bg-sky-50/75 border border-sky-200/75 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">Take-Home Pay Aktif</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatIDR(currentNetto)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">Selisih Simulasi</span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        (salaryMetrics.diffFromCurrent ?? 0) >= 0
                          ? 'text-emerald-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {(salaryMetrics.diffFromCurrent ?? 0) > 0 ? '+' : ''}
                      {formatIDR(salaryMetrics.diffFromCurrent ?? 0)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      </section>

      {/* ======================================================= */}
      {/* BAGIAN 2: SIMULASI PENDAPATAN THR                       */}
      {/* ======================================================= */}
      <section
        aria-labelledby="sim-thr-heading"
        className="pt-7 border-t-2 border-sky-200/80 space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-700 shrink-0">
            <Gift className="w-4 h-4" />
          </span>
          <div>
            <h2
              id="sim-thr-heading"
              className="font-display text-base font-bold text-slate-900"
            >
              2. Simulasi Pendapatan THR
            </h2>
            <p className="text-xs text-slate-500">
              Estimasi nominal THR murni (Permenaker No. 6/2016) beserta pajak bonus PPh 21 TER (PP 58/2023 &amp; PMK 168/2023)
            </p>
          </div>
        </div>

        {/* Kartu Ringkasan Simulasi THR di Paling Atas (3 Kolom Sejajar) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
          <div className="relative overflow-hidden bg-gradient-to-br from-sky-500 via-sky-600 to-sky-800 text-white rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-2 shadow-xs">
            <BlueCardBackdrop variant="compact" />
            <div className="relative space-y-1.5">
              <p className="text-xs font-medium text-sky-100">
                Estimasi THR Bersih Diterima
              </p>
              <p className="font-mono text-2xl sm:text-[26px] font-bold tabular-nums">
                {formatIDR(thrMetrics.nettoThr)}
              </p>
            </div>
            <p className="relative text-[11px] sm:text-xs text-sky-100/95 leading-relaxed pt-2 border-t border-white/15">
              Khusus pendapatan THR saja (tidak digabung gaji bulanan)
            </p>
          </div>

          <div className="bg-white border border-sky-200/80 shadow-xs rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-2">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-500">
                Estimasi THR Bruto
              </p>
              <p className="font-mono text-xl sm:text-2xl font-bold text-sky-700 tabular-nums">
                {formatIDR(thrMetrics.brutoThr)}
              </p>
            </div>
            <p className="text-xs font-mono text-slate-500 tabular-nums leading-relaxed pt-1">
              {thrMetrics.isEligible
                ? `${thrMetrics.cappedMonths} / 12 × ${formatIDR(thrMetrics.wageBasis)} (${
                    thrIncludeAllowances
                      ? 'Gaji Pokok + Tunjangan'
                      : 'Gaji Pokok saja'
                  })`
                : 'Minimal masa kerja 1 bulan'}
            </p>
          </div>

          <div className="bg-white border border-sky-200/80 shadow-xs rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-2">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">
                  Potongan Pajak Bonus (PPh 21 TER)
                </p>
                <span className="font-mono text-[11px] font-semibold text-sky-800 bg-sky-50 border border-sky-200/70 px-2 py-0.5 rounded-md tabular-nums">
                  TER {thrMetrics.taxInfo.regularRatePct}% →{' '}
                  {thrIncludeTax ? thrMetrics.taxInfo.combinedRatePct : 0}%
                </span>
              </div>
              <p className="font-mono text-xl sm:text-2xl font-bold text-rose-700 tabular-nums">
                -{formatIDR(thrMetrics.taxInfo.taxAmount)}
              </p>
            </div>
            <p className="text-xs font-mono text-slate-500 tabular-nums leading-relaxed pt-1">
              Selisih pajak bulan THR ({formatIDR(thrMetrics.taxInfo.combinedTaxAmount)}) − bulan biasa ({formatIDR(thrMetrics.taxInfo.regularTaxAmount)})
            </p>
          </div>
        </div>

        {/* Form Input THR (Lebar Penuh) */}
        <div className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-sky-100/80 bg-sky-50/35">
            <h3 className="font-display text-[15px] font-semibold text-slate-900">
              Parameter THR
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Basis default menggunakan Gaji Pokok saja; centang tunjangan bila perusahaan memasukkan tunjangan tetap
            </p>
          </div>

          <div className="p-4 sm:p-6 space-y-4">
            {/* Masa Kerja THR */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="thr-months"
                  className="text-xs font-medium text-slate-700"
                >
                  Masa Kerja untuk THR (Bulan)
                </label>
                <div className="flex flex-wrap items-center gap-1">
                  {[3, 6, 9, 12].map((mo) => (
                    <button
                      key={mo}
                      type="button"
                      onClick={() => setThrWorkMonthsInput(String(mo))}
                      className={`px-2 py-0.5 text-[11px] font-mono font-medium rounded-md border transition-colors ${
                        thrWorkMonths === mo
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'text-sky-700 bg-sky-50 hover:bg-sky-100 border-sky-200/80'
                      }`}
                    >
                      {mo === 12 ? '12 bln (Penuh)' : `${mo} bln`}
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="thr-months"
                type="text"
                inputMode="numeric"
                value={thrWorkMonthsInput}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '');
                  if (!digits) {
                    setThrWorkMonthsInput('');
                    return;
                  }
                  const stripped = digits.replace(/^0+(?=\d)/, '');
                  const clamped = Math.min(12, Number(stripped));
                  setThrWorkMonthsInput(String(clamped));
                }}
                onBlur={() => {
                  if (thrWorkMonthsInput.trim() === '') {
                    setThrWorkMonthsInput('0');
                  }
                }}
                placeholder="0"
                className="w-full h-9.5 px-3 text-right font-mono text-xs font-medium tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
              />
              {!thrMetrics.isEligible && (
                <p className="mt-1 text-[11px] text-amber-700 font-medium leading-relaxed">
                  Sesuai Permenaker No. 6/2016, hak THR diberikan bagi pekerja dengan masa kerja minimal 1 bulan terus-menerus.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              {/* Gaji Pokok THR */}
              <div>
                <label
                  htmlFor="thr-base-salary"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Gaji Pokok (IDR)
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-xs font-mono text-slate-400 pointer-events-none">
                    Rp
                  </span>
                  <input
                    id="thr-base-salary"
                    type="text"
                    inputMode="numeric"
                    value={formatNumberID(thrBaseSalary)}
                    onChange={(e) =>
                      setThrBaseSalary(parseCurrencyDigits(e.target.value))
                    }
                    className="w-full h-9.5 pl-9 pr-3 text-right font-mono text-xs font-medium tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                  />
                </div>
              </div>

              {/* Tunjangan Tetap THR (Default Unchecked) */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="thr-allowances"
                    className="text-xs font-medium text-slate-700"
                  >
                    Tunjangan Tetap (IDR)
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-sky-800 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={thrIncludeAllowances}
                      onChange={(e) => setThrIncludeAllowances(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-sky-300 text-sky-600 focus:ring-sky-600"
                    />
                    <span>Sertakan tunjangan</span>
                  </label>
                </div>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-xs font-mono text-slate-400 pointer-events-none">
                    Rp
                  </span>
                  <input
                    id="thr-allowances"
                    type="text"
                    inputMode="numeric"
                    disabled={!thrIncludeAllowances}
                    value={formatNumberID(thrAllowances)}
                    onChange={(e) =>
                      setThrAllowances(parseCurrencyDigits(e.target.value))
                    }
                    className={`w-full h-9.5 pl-9 pr-3 text-right font-mono text-xs font-medium tabular-nums border rounded-lg focus:outline-none ${
                      thrIncludeAllowances
                        ? 'bg-white border-sky-200 text-slate-900 focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600'
                        : 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                    }`}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="thr-multiplier"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Skema Pengali THR
                </label>
                <ThemedSelect
                  id="thr-multiplier"
                  ariaLabel="Skema pengali THR"
                  popupTitle="Pilih Skema Pengali THR"
                  value={String(thrMultiplier)}
                  onChange={(val) => setThrMultiplier(Number(val))}
                  options={[
                    { value: '1', label: '1× Standar Pemerintah' },
                    { value: '1.25', label: '1,25× (+25% Ekstra)' },
                    { value: '1.5', label: '1,5× (+50% Ekstra)' },
                    { value: '2', label: '2× (Double THR)' },
                  ]}
                  className="w-full min-h-9.5 py-1.5 px-2.5 text-xs bg-white hover:bg-sky-50/40 border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <label
                  htmlFor="thr-extra"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Tambahan Bonus THR (IDR)
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-xs font-mono text-slate-400 pointer-events-none">
                    Rp
                  </span>
                  <input
                    id="thr-extra"
                    type="text"
                    inputMode="numeric"
                    value={formatNumberID(thrExtraBonus)}
                    onChange={(e) =>
                      setThrExtraBonus(parseCurrencyDigits(e.target.value))
                    }
                    className="w-full h-9.5 pl-9 pr-3 text-right font-mono text-xs font-medium tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                  />
                </div>
              </div>
            </div>

            {/* Status PTKP & Pajak Bonus */}
            <div className="pt-2 border-t border-sky-100 space-y-3">
              <div>
                <label
                  htmlFor="thr-ptkp"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Status PTKP (Pajak Bonus PPh 21 TER)
                </label>
                <ThemedSelect
                  id="thr-ptkp"
                  popupTitle="Pilih Status PTKP untuk Pajak THR"
                  ariaLabel="Status PTKP Pajak THR"
                  value={thrPtkp}
                  onChange={(val) => setThrPtkp(val as PTKPStatus)}
                  options={PTKP_OPTIONS.map((opt) => ({
                    value: opt.code,
                    label: opt.label,
                  }))}
                  className="w-full min-h-9.5 py-1.5 px-2.5 text-xs bg-white hover:bg-sky-50/40 border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={thrIncludeTax}
                  onChange={(e) => setThrIncludeTax(e.target.checked)}
                  className="h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-600"
                />
                <span>Potong Pajak Bonus PPh 21 TER (PP 58/2023 &amp; PMK 168/2023)</span>
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* ======================================================= */}
      {/* BAGIAN 2: SIMULASI BONUS PKWT (PP35)                    */}
      {/* ======================================================= */}
      <section
        aria-labelledby="sim-pkwt-heading"
        className="pt-7 border-t-2 border-sky-200/80 space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-700 shrink-0">
            <Award className="w-4 h-4" />
          </span>
          <div>
            <h2
              id="sim-pkwt-heading"
              className="font-display text-base font-bold text-slate-900"
            >
              3. Simulasi Bonus PKWT (PP35)
            </h2>
            <p className="text-xs text-slate-500">
              Estimasi uang kompensasi akhir kontrak PKWT murni (masa kerja / 12 × upah basis) sesuai Pasal 15 &amp; 16 PP No. 35/2021
            </p>
          </div>
        </div>

        {/* Kartu Ringkasan Simulasi PKWT di Paling Atas (3 Kolom Sejajar) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
          <div className="relative overflow-hidden bg-gradient-to-br from-sky-500 via-sky-600 to-sky-800 text-white rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-2 shadow-xs">
            <BlueCardBackdrop variant="compact" />
            <div className="relative space-y-1.5">
              <p className="text-xs font-medium text-sky-100">
                Estimasi Bonus PKWT Bersih
              </p>
              <p className="font-mono text-2xl sm:text-[26px] font-bold tabular-nums">
                {formatIDR(pkwtMetrics.nettoPkwt)}
              </p>
            </div>
            <p className="relative text-[11px] sm:text-xs text-sky-100/95 leading-relaxed pt-2 border-t border-white/15">
              Khusus uang kompensasi PKWT saja (tidak digabung gaji bulanan)
            </p>
          </div>

          <div className="bg-white border border-sky-200/80 shadow-xs rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-2">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-500">
                Estimasi Bonus PKWT Bruto (PP35)
              </p>
              <p className="font-mono text-xl sm:text-2xl font-bold text-sky-700 tabular-nums">
                {formatIDR(pkwtMetrics.brutoPkwt)}
              </p>
            </div>
            <p className="text-xs font-mono text-slate-500 tabular-nums leading-relaxed pt-1">
              {pkwtMetrics.isEligible
                ? `${effectivePkwtMonthsDisplay} / 12 × ${formatIDR(
                    pkwtMetrics.wageBasis
                  )} (${
                    pkwtIncludeAllowances
                      ? 'Gaji Pokok + Tunjangan'
                      : 'Gaji Pokok saja'
                  })`
                : 'Minimal masa kerja 1 bulan'}
            </p>
          </div>

          <div className="bg-white border border-sky-200/80 shadow-xs rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-2">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">
                  Potongan Pajak PKWT (PPh 21 TER)
                </p>
                <span className="font-mono text-[11px] font-semibold text-sky-800 bg-sky-50 border border-sky-200/70 px-2 py-0.5 rounded-md tabular-nums">
                  TER {pkwtMetrics.taxInfo.regularRatePct}% →{' '}
                  {pkwtIncludeTax ? pkwtMetrics.taxInfo.combinedRatePct : 0}%
                </span>
              </div>
              <p className="font-mono text-xl sm:text-2xl font-bold text-rose-700 tabular-nums">
                -{formatIDR(pkwtMetrics.taxInfo.taxAmount)}
              </p>
            </div>
            <p className="text-xs font-mono text-slate-500 tabular-nums leading-relaxed pt-1">
              Selisih pajak bulan cair ({formatIDR(pkwtMetrics.taxInfo.combinedTaxAmount)}) − bulan biasa ({formatIDR(pkwtMetrics.taxInfo.regularTaxAmount)})
            </p>
          </div>
        </div>

        {/* Form Input PKWT (Lebar Penuh) */}
        <div className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-sky-100/80 bg-sky-50/35">
            <h3 className="font-display text-[15px] font-semibold text-slate-900">
              Parameter Kontrak PKWT
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Basis default menggunakan Gaji Pokok saja; centang tunjangan bila masuk komponen kompensasi PKWT
            </p>
          </div>

          <div className="p-4 sm:p-6 space-y-4">
            {/* Metode Input Masa Kontrak */}
            <div className="space-y-2.5">
              <span className="block text-xs font-semibold text-slate-700">
                Metode Hitung Masa Kerja PKWT
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-sky-50/90 border border-sky-200/70 rounded-xl">
                <button
                  type="button"
                  onClick={() => setTenureMode('months')}
                  className={`py-2 px-2.5 text-xs font-semibold rounded-lg transition-colors ${
                    tenureMode === 'months'
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-sky-900'
                  }`}
                >
                  Jumlah Bulan
                </button>
                <button
                  type="button"
                  onClick={() => setTenureMode('dates')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 text-xs font-semibold rounded-lg transition-colors ${
                    tenureMode === 'dates'
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-sky-900'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Tanggal Kontrak</span>
                </button>
              </div>
            </div>

            {tenureMode === 'months' ? (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="pkwt-months"
                    className="text-xs font-medium text-slate-700"
                  >
                    Durasi Kontrak (Bulan)
                  </label>
                  <div className="flex flex-wrap items-center gap-1">
                    {[3, 6, 12, 24, 36].map((mo) => (
                      <button
                        key={mo}
                        type="button"
                        onClick={() => setContractMonthsInput(String(mo))}
                        className={`px-2 py-0.5 text-[11px] font-mono font-medium rounded-md border transition-colors ${
                          contractMonths === mo
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'text-sky-700 bg-sky-50 hover:bg-sky-100 border-sky-200/80'
                        }`}
                      >
                        {mo} bln
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  id="pkwt-months"
                  type="text"
                  inputMode="decimal"
                  value={contractMonthsInput}
                  onChange={(e) => {
                    const normalized = e.target.value
                      .replace(/,/g, '.')
                      .replace(/[^0-9.]/g, '');
                    if (!normalized) {
                      setContractMonthsInput('');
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
                    const parsed = Number(stripped);
                    if (Number.isFinite(parsed) && parsed > 120) {
                      setContractMonthsInput('120');
                      return;
                    }
                    setContractMonthsInput(stripped.startsWith('.') ? `0${stripped}` : stripped);
                  }}
                  onBlur={() => {
                    const trimmed = contractMonthsInput.trim();
                    if (!trimmed || Number.isNaN(Number(trimmed))) {
                      setContractMonthsInput('0');
                      return;
                    }
                    setContractMonthsInput(String(Math.min(120, Number(trimmed))));
                  }}
                  placeholder="0"
                  className="w-full h-9.5 px-3 text-right font-mono text-xs font-medium tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                />
                {!pkwtMetrics.isEligible && (
                  <p className="mt-1 text-[11px] text-amber-700 font-medium leading-relaxed">
                    Sesuai PP 35/2021 Pasal 15, uang kompensasi PKWT diberikan bagi pekerja dengan masa kerja minimal 1 bulan terus-menerus.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3 rounded-xl bg-sky-50/50 border border-sky-100 p-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="pkwt-start-date"
                      className="block text-[11px] font-medium text-slate-600 mb-1"
                    >
                      Tanggal Mulai Kontrak
                    </label>
                    <DatePicker
                      id="pkwt-start-date"
                      ariaLabel="Tanggal mulai kontrak PKWT"
                      value={contractStartDate}
                      onChange={setContractStartDate}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pkwt-end-date"
                      className="block text-[11px] font-medium text-slate-600 mb-1"
                    >
                      Tanggal Berakhir Kontrak
                    </label>
                    <DatePicker
                      id="pkwt-end-date"
                      ariaLabel="Tanggal berakhir kontrak PKWT"
                      value={contractEndDate}
                      onChange={setContractEndDate}
                    />
                  </div>
                </div>

                {dateBreakdown ? (
                  <div className="space-y-1.5">
                    <p className="text-[11.5px] font-medium text-sky-900 tabular-nums">
                      Total durasi:{' '}
                      <strong className="font-mono">
                        {dateBreakdown.months} bulan {dateBreakdown.remainingDays} hari
                      </strong>{' '}
                      ({dateBreakdown.totalDays} hari kalender)
                    </p>
                    <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={includeRemainingDays}
                        onChange={(e) => setIncludeRemainingDays(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-sky-300 text-sky-600 focus:ring-sky-600"
                      />
                      <span>Hitung sisa hari secara proporsional (/30 hari)</span>
                    </label>
                  </div>
                ) : (
                  <p className="text-[11px] text-rose-700 font-medium">
                    Pastikan tanggal berakhir kontrak lebih besar dari tanggal mulai.
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              {/* Gaji Pokok PKWT */}
              <div>
                <label
                  htmlFor="pkwt-base-salary"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Gaji Pokok (IDR)
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-xs font-mono text-slate-400 pointer-events-none">
                    Rp
                  </span>
                  <input
                    id="pkwt-base-salary"
                    type="text"
                    inputMode="numeric"
                    value={formatNumberID(pkwtBaseSalary)}
                    onChange={(e) =>
                      setPkwtBaseSalary(parseCurrencyDigits(e.target.value))
                    }
                    className="w-full h-9.5 pl-9 pr-3 text-right font-mono text-xs font-medium tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                  />
                </div>
              </div>

              {/* Tunjangan Tetap PKWT (Default Unchecked) */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="pkwt-allowances"
                    className="text-xs font-medium text-slate-700"
                  >
                    Tunjangan Tetap (IDR)
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-sky-800 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={pkwtIncludeAllowances}
                      onChange={(e) => setPkwtIncludeAllowances(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-sky-300 text-sky-600 focus:ring-sky-600"
                    />
                    <span>Sertakan tunjangan</span>
                  </label>
                </div>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-xs font-mono text-slate-400 pointer-events-none">
                    Rp
                  </span>
                  <input
                    id="pkwt-allowances"
                    type="text"
                    inputMode="numeric"
                    disabled={!pkwtIncludeAllowances}
                    value={formatNumberID(pkwtAllowances)}
                    onChange={(e) =>
                      setPkwtAllowances(parseCurrencyDigits(e.target.value))
                    }
                    className={`w-full h-9.5 pl-9 pr-3 text-right font-mono text-xs font-medium tabular-nums border rounded-lg focus:outline-none ${
                      pkwtIncludeAllowances
                        ? 'bg-white border-sky-200 text-slate-900 focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600'
                        : 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                    }`}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="pkwt-multiplier"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Skema Pengali Kompensasi
                </label>
                <ThemedSelect
                  id="pkwt-multiplier"
                  ariaLabel="Skema pengali kompensasi PKWT"
                  popupTitle="Pilih Skema Pengali PKWT"
                  value={String(pkwtMultiplier)}
                  onChange={(val) => setPkwtMultiplier(Number(val))}
                  options={[
                    { value: '1', label: '1× Standar PP 35/2021' },
                    { value: '1.25', label: '1,25× (+25% Ekstra)' },
                    { value: '1.5', label: '1,5× (+50% Ekstra)' },
                    { value: '2', label: '2× (Double Bonus)' },
                  ]}
                  className="w-full min-h-9.5 py-1.5 px-2.5 text-xs bg-white hover:bg-sky-50/40 border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <label
                  htmlFor="pkwt-extra-bonus"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Bonus Tambahan (IDR)
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-xs font-mono text-slate-400 pointer-events-none">
                    Rp
                  </span>
                  <input
                    id="pkwt-extra-bonus"
                    type="text"
                    inputMode="numeric"
                    value={formatNumberID(pkwtExtraBonus)}
                    onChange={(e) =>
                      setPkwtExtraBonus(parseCurrencyDigits(e.target.value))
                    }
                    className="w-full h-9.5 pl-9 pr-3 text-right font-mono text-xs font-medium tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                  />
                </div>
              </div>
            </div>

            {/* Status PTKP & Pajak PKWT */}
            <div className="pt-2 border-t border-sky-100 space-y-3">
              <div>
                <label
                  htmlFor="pkwt-ptkp"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Status PTKP (PPh 21 TER)
                </label>
                <ThemedSelect
                  id="pkwt-ptkp"
                  popupTitle="Pilih Status PTKP untuk Pajak PKWT"
                  ariaLabel="Status PTKP Pajak PKWT"
                  value={pkwtPtkp}
                  onChange={(val) => setPkwtPtkp(val as PTKPStatus)}
                  options={PTKP_OPTIONS.map((opt) => ({
                    value: opt.code,
                    label: opt.label,
                  }))}
                  className="w-full min-h-9.5 py-1.5 px-2.5 text-xs bg-white hover:bg-sky-50/40 border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={pkwtIncludeTax}
                  onChange={(e) => setPkwtIncludeTax(e.target.checked)}
                  className="h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-600"
                />
                <span>Potong PPh 21 TER (PP 58/2023 &amp; PMK 168/2023)</span>
              </label>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
