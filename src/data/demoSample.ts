import {
  AppSettings,
  DeductionItem,
  HrComparisonHistoryRecord,
  HrPayslipData,
  IncomeCategory,
  IncomeItem,
  MonthlySnapshot,
  OvertimeConfig,
  OvertimeRow,
  PayslipProfile,
} from '../types/income';
import { DEFAULT_DEDUCTIONS } from './presets';
import {
  BPJS_JP_MAX_WAGE_2026,
  BPJS_KES_MAX_WAGE,
  MONTH_NAMES,
  calculateCompanyBenefitAmount,
  calculateDeductionAmount,
  calculateOvertimeBreakdown,
  getPayrollCutoffPeriodInfo,
} from '../utils/formatters';
import {
  buildNormalizedAppSourceFromSnapshot,
  computePayslipComparison,
  reconcileHrPayslipItems,
} from '../utils/hrPayslipParser';

export interface PreDemoBackupStash {
  selectedMonth: number;
  selectedYear: number;
  items: IncomeItem[];
  overtimeByMonth: Record<string, OvertimeConfig>;
  deductions: DeductionItem[];
  snapshots: MonthlySnapshot[];
  payslipProfile: PayslipProfile;
  hrComparisonsByMonth: Record<string, HrComparisonHistoryRecord>;
  autoClosedMonthKeys: string[];
}

export interface DemoSampleBundle {
  items: IncomeItem[];
  overtimeByMonth: Record<string, OvertimeConfig>;
  deductions: DeductionItem[];
  snapshots: MonthlySnapshot[];
  payslipProfile: PayslipProfile;
  hrComparisonsByMonth: Record<string, HrComparisonHistoryRecord>;
}

function buildMonthDateStr(year: number, monthIndex: number, day: number): string {
  const maxDay = new Date(year, monthIndex + 1, 0).getDate();
  const safeDay = Math.max(1, Math.min(maxDay, day));
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

function createBaseItems(
  baseSalary: number,
  transportFull: number,
  mealAmount: number,
  includeCompanyBpjs: boolean
): IncomeItem[] {
  const items: IncomeItem[] = [
    {
      id: 'inc-gaji-pokok',
      name: 'Gaji Pokok',
      category: 'gaji',
      amount: baseSalary,
      enabled: true,
      notes: 'Gaji pokok bulanan tetap (contoh data uji coba)',
    },
    {
      id: 'inc-demo-transport',
      name: 'Uang Transport',
      category: 'tunjangan',
      amount: transportFull,
      fullMonthlyAmount: transportFull,
      autoCutByAbsence: true,
      enabled: true,
      notes: 'Tunjangan transportasi bulanan (contoh data uji coba)',
    },
    {
      id: 'inc-demo-makan',
      name: 'Tunjangan Makan & Kehadiran',
      category: 'tunjangan',
      amount: mealAmount,
      fullMonthlyAmount: mealAmount,
      enabled: true,
      notes: 'Tunjangan makan bulanan (contoh data uji coba)',
    },
    {
      id: 'inc-lembur-auto',
      name: 'Upah Lembur Terhitung Otomatis',
      category: 'lembur',
      amount: 0,
      enabled: true,
      isAutoOvertime: true,
      notes: 'Dihitung otomatis dari tarif 1/173 × Gaji Pokok',
    },
  ];

  const companySpecs: {
    id: string;
    autoRule: NonNullable<IncomeItem['autoRule']>;
    name: string;
  }[] = [
    { id: 'inc-co-bpjs-jht', autoRule: 'bpjs_jht_company', name: 'JHT Perusahaan (3,7%)' },
    { id: 'inc-co-bpjs-jkk', autoRule: 'bpjs_jkk_company', name: 'JKK Perusahaan (0,24%)' },
    { id: 'inc-co-bpjs-jkm', autoRule: 'bpjs_jkm_company', name: 'JKM Perusahaan (0,3%)' },
    { id: 'inc-co-bpjs-jp', autoRule: 'bpjs_jp_company', name: 'JP Perusahaan (2%)' },
    { id: 'inc-co-bpjs-kes', autoRule: 'bpjs_kes_company', name: 'BPJS Kes C (Perusahaan 4%)' },
  ];

  companySpecs.forEach((spec) => {
    items.push({
      id: spec.id,
      name: spec.name,
      category: 'tunjangan_perusahaan',
      amount: calculateCompanyBenefitAmount(spec.autoRule, baseSalary),
      enabled: includeCompanyBpjs,
      autoRule: spec.autoRule,
      notes: 'Tunjangan iuran BPJS perusahaan (contoh data uji coba)',
    });
  });

  return items;
}

function createBaseDeductions(
  includeCompanyBpjs: boolean,
  workDaysPerMonth: number,
  ewaAmount: number
): DeductionItem[] {
  const base = DEFAULT_DEDUCTIONS.map((d) =>
    d.type === 'absence_daily'
      ? {
          ...d,
          workDaysPerMonth,
          absenceDays: 0,
          paidLeaveDays: 0,
        }
      : { ...d }
  );

  const companyDeds: DeductionItem[] = [
    {
      id: 'ded-co-bpjs-kes',
      name: 'Potongan BPJS Kes 4% (Perusahaan)',
      type: 'percentage',
      value: 4,
      basis: 'gaji_pokok',
      maxWageCap: BPJS_KES_MAX_WAGE,
      roleGroup: 'perusahaan',
      enabled: includeCompanyBpjs,
    },
    {
      id: 'ded-co-bpjs-jht',
      name: 'Potongan JHT 3,7% (Perusahaan)',
      type: 'percentage',
      value: 3.7,
      basis: 'gaji_pokok',
      roleGroup: 'perusahaan',
      enabled: includeCompanyBpjs,
    },
    {
      id: 'ded-co-bpjs-jkk',
      name: 'Potongan JKK 0,24% (Perusahaan)',
      type: 'percentage',
      value: 0.24,
      basis: 'gaji_pokok',
      roleGroup: 'perusahaan',
      enabled: includeCompanyBpjs,
    },
    {
      id: 'ded-co-bpjs-jkm',
      name: 'Potongan JKM 0,3% (Perusahaan)',
      type: 'percentage',
      value: 0.3,
      basis: 'gaji_pokok',
      roleGroup: 'perusahaan',
      enabled: includeCompanyBpjs,
    },
    {
      id: 'ded-co-bpjs-jp',
      name: 'Potongan JP 2% (Perusahaan)',
      type: 'percentage',
      value: 2,
      basis: 'gaji_pokok',
      maxWageCap: BPJS_JP_MAX_WAGE_2026,
      roleGroup: 'perusahaan',
      enabled: includeCompanyBpjs,
    },
  ];

  const extra: DeductionItem[] =
    ewaAmount > 0
      ? [
          {
            id: 'ded-demo-ewa',
            name: 'Potongan Wagely / EWA',
            type: 'fixed',
            value: ewaAmount,
            basis: 'bruto',
            roleGroup: 'karyawan',
            enabled: true,
            notes: 'Penarikan gaji lebih awal (contoh data uji coba)',
          },
        ]
      : [];

  return [...base, ...companyDeds, ...extra];
}

function buildResolvedDemoSnapshot(params: {
  year: number;
  month: number;
  baseSalary: number;
  transportFull: number;
  mealAmount: number;
  overtimeRows: OvertimeRow[];
  ewaAmount: number;
  appSettings: AppSettings;
  holidayDates?: Set<string>;
}): MonthlySnapshot {
  const {
    year,
    month,
    baseSalary,
    transportFull,
    mealAmount,
    overtimeRows,
    ewaAmount,
    appSettings,
    holidayDates,
  } = params;

  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const label = `${MONTH_NAMES[month]} ${year}`;
  const includeCompanyBpjs = Boolean(appSettings.includeCompanyBpjsInOut ?? true);
  const cutoffInfo = getPayrollCutoffPeriodInfo(
    year,
    month,
    appSettings.payrollCutoffDay,
    appSettings.workDaysPerWeek,
    { holidayDates }
  );

  const overtimeConfig: OvertimeConfig = {
    enabled: true,
    useAutoHourlyRate: true,
    includeFixedAllowancesInBase: false,
    customHourlyRate: 0,
    rows: overtimeRows,
  };

  const otCalc = calculateOvertimeBreakdown(
    baseSalary,
    transportFull + mealAmount,
    overtimeConfig,
    holidayDates,
    appSettings.overtimeDivisor || 173
  );

  const rawItems = createBaseItems(
    baseSalary,
    transportFull,
    mealAmount,
    includeCompanyBpjs
  ).map((item) =>
    item.isAutoOvertime
      ? {
          ...item,
          amount: otCalc.totalPay,
          notes: `Dihitung otomatis dari tarif 1/${appSettings.overtimeDivisor || 173} × Gaji Pokok`,
        }
      : item
  );

  const deductions = createBaseDeductions(
    includeCompanyBpjs,
    cutoffInfo.recommendedWorkDays,
    ewaAmount
  ).map((d) =>
    d.type === 'absence_daily'
      ? { ...d, absenceBasisAmount: baseSalary + transportFull }
      : d
  );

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

  rawItems.forEach((item) => {
    if (!item.enabled) return;
    activeCount += 1;
    byCategory[item.category] += item.amount;
    totalBruto += item.amount;
    if (
      item.autoRule === 'bpjs_jht_company' ||
      item.autoRule === 'bpjs_jp_company'
    ) {
      nonTaxableEmployerBenefits += item.amount;
    }
  });

  const fixedBase = byCategory.gaji + byCategory.tunjangan;
  const taxableBruto = Math.max(0, totalBruto - nonTaxableEmployerBenefits);
  const totalDeductions = deductions.reduce(
    (sum, ded) =>
      sum + calculateDeductionAmount(ded, baseSalary, fixedBase, taxableBruto),
    0
  );
  const totalNetto = Math.max(0, totalBruto - totalDeductions);

  return {
    id: `snap-demo-${monthKey}`,
    monthKey,
    label,
    bruto: totalBruto,
    taxableBruto,
    deductions: totalDeductions,
    netto: totalNetto,
    overtimeTotal: byCategory.lembur,
    bonusTotal: byCategory.bonus,
    byCategory,
    itemCount: activeCount,
    savedAt: new Date(year, month + 1, 1, 9, 0, 0).toISOString(),
    isAutoSaved: false,
    items: rawItems,
    deductionItems: deductions,
    overtimeConfig,
  };
}

function buildHrComparisonFromSnapshot(
  snapshot: MonthlySnapshot,
  options: {
    fileName: string;
    hourlyDivisor: number;
    holidayDates?: Set<string>;
    overtimePayOverride?: number;
    overtimeHoursOverride?: number;
    overtimeConversionOverride?: number;
    ewaDelta?: number;
    employeeName: string;
    companyName: string;
  }
): HrComparisonHistoryRecord {
  const appSource = buildNormalizedAppSourceFromSnapshot(
    snapshot,
    options.holidayDates,
    options.hourlyDivisor
  );

  const items = snapshot.items ?? [];
  const deductions = snapshot.deductionItems ?? [];
  const baseSalary = items
    .filter((i) => i.enabled && !i.isAutoOvertime && !i.autoRule && i.category === 'gaji')
    .reduce((s, i) => s + i.amount, 0);
  const fixedBase =
    baseSalary +
    items
      .filter((i) => i.enabled && !i.isAutoOvertime && !i.autoRule && i.category === 'tunjangan')
      .reduce((s, i) => s + i.amount, 0);
  const taxableBruto = snapshot.taxableBruto ?? snapshot.bruto;

  const hrLineItems: HrPayslipData['items'] = [];

  items.forEach((item) => {
    if (!item.enabled) return;
    if (item.isAutoOvertime) {
      const otAmt = options.overtimePayOverride ?? item.amount;
      if (otAmt > 0) {
        hrLineItems.push({
          id: `hr-demo-ot-${snapshot.monthKey}`,
          label: 'Tunjangan Lembur Tagih',
          amount: otAmt,
          bucket: 'lembur',
          side: 'income',
        });
      }
      return;
    }

    const bucket: HrPayslipData['items'][number]['bucket'] =
      item.category === 'gaji'
        ? 'gaji_pokok'
        : item.category === 'tunjangan'
        ? 'tunjangan'
        : item.category === 'tunjangan_perusahaan'
        ? 'tunjangan_perusahaan'
        : item.category === 'lembur'
        ? 'lembur'
        : 'bonus';

    hrLineItems.push({
      id: `hr-demo-${item.id}`,
      label: item.category === 'gaji' ? 'Gaji' : item.name,
      amount: item.amount,
      bucket,
      side: 'income',
    });
  });

  deductions.forEach((ded) => {
    if (!ded.enabled) return;
    let amt = calculateDeductionAmount(ded, baseSalary, fixedBase, taxableBruto);
    if (ded.type === 'absence_daily' && amt <= 0) return;

    let label = ded.name;
    let bucket: HrPayslipData['items'][number]['bucket'] = 'potongan_absensi_lainnya';
    if (ded.roleGroup === 'perusahaan') {
      bucket = 'potongan_perusahaan';
    } else if (ded.type === 'pph21_ptkp' || ded.id === 'ded-pph21') {
      bucket = 'potongan_pph21';
      label = 'Pajak (PPh 21)';
    } else if (/bpjs|jht|jp/i.test(ded.name)) {
      bucket = 'potongan_bpjs_karyawan';
    } else if (/wagely|ewa/i.test(ded.name)) {
      label = 'Potongan EWA';
      amt = Math.max(0, amt + (options.ewaDelta ?? 0));
    }

    hrLineItems.push({
      id: `hr-demo-${ded.id}`,
      label,
      amount: amt,
      bucket,
      side: 'deduction',
    });
  });

  const hrBruto = hrLineItems
    .filter((i) => i.side === 'income')
    .reduce((s, i) => s + i.amount, 0);
  const hrDeductions = hrLineItems
    .filter((i) => i.side === 'deduction')
    .reduce((s, i) => s + i.amount, 0);
  const hrNetto = Math.max(0, hrBruto - hrDeductions);

  const rawHrData: HrPayslipData = reconcileHrPayslipItems({
    fileName: options.fileName,
    pageCount: 1,
    uploadedAt: snapshot.savedAt,
    detectedPeriod: snapshot.label,
    detectedEmployeeName: options.employeeName,
    detectedCompanyName: options.companyName,
    detectedOvertimeHours: options.overtimeHoursOverride ?? appSource.overtimeHours,
    detectedOvertimeConversionHours:
      options.overtimeConversionOverride ?? appSource.overtimeConversionHours,
    detectedOvertimeHourlyRate: appSource.overtimeHourlyRate,
    items: hrLineItems,
    parsedSummaryBruto: hrBruto,
    parsedSummaryDeductions: hrDeductions,
    parsedSummaryNetto: hrNetto,
    rawLines: [
      `${options.companyName} — Slip Gaji ${snapshot.label} (Contoh Data Uji Coba)`,
      `Nama: ${options.employeeName}`,
      `Total Pendapatan: ${hrBruto}`,
      `Total Potongan: ${hrDeductions}`,
      `Gaji Bersih: ${hrNetto}`,
    ],
  });

  const summary = computePayslipComparison(appSource, rawHrData);
  return {
    monthKey: snapshot.monthKey,
    periodLabel: snapshot.label,
    sourceType: 'snapshot',
    snapshotId: snapshot.id,
    hrData: rawHrData,
    appBruto: summary.appBruto,
    appDeductions: summary.appDeductions,
    appNetto: summary.appNetto,
    hrBruto: summary.hrBruto,
    hrDeductions: summary.hrDeductions,
    hrNetto: summary.hrNetto,
    brutoDiff: summary.brutoDiff,
    deductionsDiff: summary.deductionsDiff,
    nettoDiff: summary.nettoDiff,
    matchedCount: summary.matchedCount,
    discrepancyCount: summary.discrepancyCount,
    updatedAt: snapshot.savedAt,
  };
}

export function createDemoSampleDataset(params: {
  selectedYear: number;
  selectedMonth: number;
  appSettings: AppSettings;
  holidayDates?: Set<string>;
}): DemoSampleBundle {
  const { selectedYear, selectedMonth, appSettings, holidayDates } = params;
  const includeCompanyBpjs = Boolean(appSettings.includeCompanyBpjsInOut ?? true);
  const hourlyDivisor = appSettings.overtimeDivisor || 173;
  const demoEmployeeName = 'Budi Santoso (Contoh Uji Coba)';
  const demoCompanyName = 'PT Nusantara Karya Mandiri';

  const baseSalary = 6000000;
  const transportFull = 400000;
  const mealAmount = 550000;

  const activeMonthKey = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`;
  const activeCutoffInfo = getPayrollCutoffPeriodInfo(
    selectedYear,
    selectedMonth,
    appSettings.payrollCutoffDay,
    appSettings.workDaysPerWeek,
    { holidayDates }
  );

  const activeOvertimeRows: OvertimeRow[] = [
    {
      id: 'demo-ot-act-1',
      date: buildMonthDateStr(selectedYear, selectedMonth, 4),
      type: 'overtime_shift_1',
      startTime: '14:00',
      endTime: '18:00',
    },
    {
      id: 'demo-ot-act-2',
      date: buildMonthDateStr(selectedYear, selectedMonth, 11),
      type: 'longshift_day',
      startTime: '06:00',
      endTime: '18:00',
    },
    {
      id: 'demo-ot-act-3',
      date: buildMonthDateStr(selectedYear, selectedMonth, 18),
      type: 'overtime_shift_2',
      startTime: '10:00',
      endTime: '14:00',
    },
  ];

  // Prev 1 month (with realistic HR discrepancy to demonstrate comparison & discrepancy report)
  const prev1Date = new Date(selectedYear, selectedMonth - 1, 1);
  const prev1Year = prev1Date.getFullYear();
  const prev1Month = prev1Date.getMonth();
  const prev1OtRows: OvertimeRow[] = [
    {
      id: 'demo-ot-p1-1',
      date: buildMonthDateStr(prev1Year, prev1Month, 5),
      type: 'overtime_shift_1',
      startTime: '14:00',
      endTime: '18:00',
    },
    {
      id: 'demo-ot-p1-2',
      date: buildMonthDateStr(prev1Year, prev1Month, 12),
      type: 'longshift_day',
      startTime: '06:00',
      endTime: '18:00',
    },
    {
      id: 'demo-ot-p1-3',
      date: buildMonthDateStr(prev1Year, prev1Month, 19),
      type: 'overtime_holiday',
      isHolidayOverride: true,
      startTime: '',
      endTime: '',
      manualDuration: 7,
    },
  ];

  // Prev 2 months (with 100% matched HR comparison)
  const prev2Date = new Date(selectedYear, selectedMonth - 2, 1);
  const prev2Year = prev2Date.getFullYear();
  const prev2Month = prev2Date.getMonth();
  const prev2OtRows: OvertimeRow[] = [
    {
      id: 'demo-ot-p2-1',
      date: buildMonthDateStr(prev2Year, prev2Month, 8),
      type: 'overtime_shift_1',
      startTime: '14:00',
      endTime: '18:00',
    },
    {
      id: 'demo-ot-p2-2',
      date: buildMonthDateStr(prev2Year, prev2Month, 16),
      type: 'overtime_shift_3',
      startTime: '18:00',
      endTime: '22:00',
    },
  ];

  const prev1Snapshot = buildResolvedDemoSnapshot({
    year: prev1Year,
    month: prev1Month,
    baseSalary,
    transportFull,
    mealAmount,
    overtimeRows: prev1OtRows,
    ewaAmount: 350000,
    appSettings,
    holidayDates,
  });

  const prev2Snapshot = buildResolvedDemoSnapshot({
    year: prev2Year,
    month: prev2Month,
    baseSalary,
    transportFull,
    mealAmount,
    overtimeRows: prev2OtRows,
    ewaAmount: 200000,
    appSettings,
    holidayDates,
  });

  // Create intentional realistic discrepancy on prev1:
  // HR counted 2 hours less overtime conversion & charged Rp 15.000 extra EWA admin fee
  const prev1AppSource = buildNormalizedAppSourceFromSnapshot(
    prev1Snapshot,
    holidayDates,
    hourlyDivisor
  );
  const prev1HrConversion = Math.max(0, prev1AppSource.overtimeConversionHours - 3);
  const prev1HrOtPay = Math.round(prev1HrConversion * prev1AppSource.overtimeHourlyRate);

  const hrCompPrev1 = buildHrComparisonFromSnapshot(prev1Snapshot, {
    fileName: `Slip-Gaji-HR-${prev1Snapshot.monthKey}.pdf`,
    hourlyDivisor,
    holidayDates,
    overtimePayOverride: prev1HrOtPay,
    overtimeHoursOverride: Math.max(0, prev1AppSource.overtimeHours - 2),
    overtimeConversionOverride: prev1HrConversion,
    ewaDelta: 15000,
    employeeName: demoEmployeeName,
    companyName: demoCompanyName,
  });

  const hrCompPrev2 = buildHrComparisonFromSnapshot(prev2Snapshot, {
    fileName: `Slip-Gaji-HR-${prev2Snapshot.monthKey}.pdf`,
    hourlyDivisor,
    holidayDates,
    employeeName: demoEmployeeName,
    companyName: demoCompanyName,
  });

  return {
    items: createBaseItems(
      baseSalary,
      transportFull,
      mealAmount,
      includeCompanyBpjs
    ),
    overtimeByMonth: {
      [activeMonthKey]: {
        enabled: true,
        useAutoHourlyRate: true,
        includeFixedAllowancesInBase: false,
        customHourlyRate: 0,
        rows: activeOvertimeRows,
      },
      [prev1Snapshot.monthKey]: prev1Snapshot.overtimeConfig!,
      [prev2Snapshot.monthKey]: prev2Snapshot.overtimeConfig!,
    },
    deductions: createBaseDeductions(
      includeCompanyBpjs,
      activeCutoffInfo.recommendedWorkDays,
      300000
    ),
    snapshots: [prev1Snapshot, prev2Snapshot],
    payslipProfile: {
      companyName: demoCompanyName,
      employeeName: demoEmployeeName,
      employeeId: 'EMP-2026-0842',
      jobTitle: 'Operator Produksi',
      department: 'Operasional',
    },
    hrComparisonsByMonth: {
      [prev1Snapshot.monthKey]: hrCompPrev1,
      [prev2Snapshot.monthKey]: hrCompPrev2,
    },
  };
}
