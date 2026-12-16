import {
  DeductionItem,
  IncomeCategory,
  IncomeItem,
  OvertimeConfig,
  OvertimeRow,
  OvertimeShiftType,
  PTKPStatus,
} from '../types/income';
import { downloadBlobFile } from './nativeFileDownload';

export const CATEGORY_LABELS: Record<IncomeCategory, string> = {
  gaji: 'Gaji Pokok',
  tunjangan: 'Tunjangan',
  tunjangan_perusahaan: 'Tunjangan Perusahaan',
  lembur: 'Upah Lemburan',
  bonus: 'Bonus & Komisi',
  lainnya: 'Lainnya',
};

export const CATEGORY_COLORS: Record<IncomeCategory, string> = {
  gaji: '#0284C7',
  tunjangan: '#0EA5E9',
  tunjangan_perusahaan: '#38BDF8',
  lembur: '#6366F1',
  bonus: '#0D9488',
  lainnya: '#64748B',
};

export const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const SHORT_MONTHS_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const INDONESIAN_DAYS = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export interface OvertimeShiftPreset {
  id: Exclude<OvertimeShiftType, ''>;
  shortCode: string;
  label: string;
  defaultStart: string;
  defaultEnd: string;
}

export const OVERTIME_SHIFT_PRESETS: Record<
  Exclude<OvertimeShiftType, ''>,
  OvertimeShiftPreset
> = {
  longshift_day: {
    id: 'longshift_day',
    shortCode: 'LS 1',
    label: 'Longshift Day',
    defaultStart: '06:00',
    defaultEnd: '18:00',
  },
  longshift_night: {
    id: 'longshift_night',
    shortCode: 'LS 2',
    label: 'Longshift Night',
    defaultStart: '18:00',
    defaultEnd: '06:00',
  },
  overtime_shift_1: {
    id: 'overtime_shift_1',
    shortCode: 'OT 1',
    label: 'Overtime Shift 1',
    defaultStart: '14:00',
    defaultEnd: '18:00',
  },
  overtime_shift_2: {
    id: 'overtime_shift_2',
    shortCode: 'OT 2',
    label: 'Overtime Shift 2',
    defaultStart: '10:00',
    defaultEnd: '14:00',
  },
  overtime_shift_3: {
    id: 'overtime_shift_3',
    shortCode: 'OT 3',
    label: 'Overtime Shift 3',
    defaultStart: '18:00',
    defaultEnd: '22:00',
  },
  backup_man_power: {
    id: 'backup_man_power',
    shortCode: 'Backup MP',
    label: 'Backup Man Power',
    defaultStart: '14:00',
    defaultEnd: '18:00',
  },
  overtime_holiday: {
    id: 'overtime_holiday',
    shortCode: 'OT Holiday',
    label: 'Overtime Holiday',
    defaultStart: '',
    defaultEnd: '',
  },
};

export const OVERTIME_TYPE_LIST: Exclude<OvertimeShiftType, ''>[] = [
  'longshift_day',
  'longshift_night',
  'overtime_shift_1',
  'overtime_shift_2',
  'overtime_shift_3',
  'overtime_holiday',
  'backup_man_power',
];

export function isAutoHolidayShiftType(type: OvertimeShiftType): boolean {
  return (
    type === 'longshift_day' ||
    type === 'longshift_night' ||
    type === 'overtime_holiday'
  );
}

export function getOvertimeBadgeClass(type?: OvertimeShiftType): string {
  switch (type) {
    case 'longshift_day':
      return 'bg-orange-100/80 text-orange-800';
    case 'longshift_night':
      return 'bg-purple-100/80 text-purple-800';
    case 'overtime_shift_1':
      return 'bg-amber-100/80 text-amber-800';
    case 'overtime_shift_2':
      return 'bg-emerald-100/80 text-emerald-800';
    case 'overtime_shift_3':
      return 'bg-sky-100/80 text-sky-800';
    case 'overtime_holiday':
      return 'bg-rose-100/80 text-rose-800';
    case 'backup_man_power':
      return 'bg-indigo-100/80 text-indigo-800';
    default:
      return 'bg-slate-100 text-slate-700';
  }
}

export function parseDateString(dateStr: string): Date | null {
  if (!dateStr) return null;
  const parts = dateStr.split('-');
  if (parts.length !== 3) return null;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return null;
  }
  const d = new Date(year, month, day);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function getIndonesianDayName(dateStr: string): string {
  const d = parseDateString(dateStr);
  if (!d) return '';
  return INDONESIAN_DAYS[d.getDay()] ?? '';
}

export function isWeekendDate(dateStr: string): boolean {
  const d = parseDateString(dateStr);
  if (!d) return false;
  const dow = d.getDay();
  return dow === 0 || dow === 6;
}

export function formatShortExcelDate(dateStr: string): string {
  const d = parseDateString(dateStr);
  if (!d) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mmm = SHORT_MONTHS_EN[d.getMonth()];
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}-${mmm}-${yy}`;
}

export function parseTimeToMinutes(timeStr: string): number | null {
  if (!timeStr || !timeStr.includes(':')) return null;
  const [hStr, mStr] = timeStr.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

export function computeElapsedHours(startTime: string, endTime: string): number {
  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);
  if (startMin === null || endMin === null) return 0;
  const diffMin = endMin > startMin ? endMin - startMin : 1440 - startMin + endMin;
  return diffMin / 60;
}

/**
 * Menghitung Durasi (jam) lembur efektif sesuai jenis shift, jam mulai/selesai, dan hari.
 * - Longshift Day/Night (≥9 jam span): dikurangi 1 jam istirahat (dibulatkan ke bawah jam penuh)
 *   dan otomatis memakai format Akhir Pekan / Tanggal Merah (seluruh durasi bersih dihitung lembur).
 * - Libur nasional / tanggal merah di hari kerja (Overtime Holiday atau shift tanggal merah ≥8 jam):
 *   dikurangi 1 jam istirahat (misal shift 8 jam 06:00–14:00 / 14:00–22:00 / 22:00–06:00 -> 7 jam kerja).
 * - OT Shift 1/2/3 & Backup Man Power di hari biasa: memakai selisih jam (jika ≥9 jam dikurangi 1 jam istirahat).
 */
export function computeAutoDurationHours(
  row: OvertimeRow,
  isCalendarHoliday?: boolean
): number {
  if (!row.type && !row.startTime && !row.endTime) return 0;

  const rawHours = computeElapsedHours(row.startTime, row.endTime);
  if (rawHours <= 0) return 0;

  const isWeekdayDate = Boolean(row.date) && !isWeekendDate(row.date);
  const isWeekdayHolidayShift =
    row.type === 'overtime_holiday' ||
    (isWeekdayDate && Boolean(isCalendarHoliday || row.isHolidayOverride));
  const breakThreshold = isWeekdayHolidayShift ? 8 : 9;

  // Potong 1 jam istirahat:
  // - Libur nasional di hari kerja / Overtime Holiday >= 8 jam (misal 14:00-22:00 = 8 jam -> 7 jam kerja)
  // - Shift reguler / Longshift >= 9 jam (misal 17:45-06:15 = 12.5 jam -> 11 jam)
  if (rawHours >= breakThreshold) {
    const afterBreak = rawHours - 1;
    const netHours =
      row.type === 'longshift_day' || row.type === 'longshift_night' || rawHours >= 9
        ? Math.floor(afterBreak)
        : Math.round(afterBreak * 2) / 2;
    return Math.max(0, netHours);
  }

  return Math.max(0, Math.round(rawHours * 2) / 2);
}

/**
 * Menghitung Konversi (jam) lembur sesuai aturan PP 35/2021:
 * - Akhir pekan (Sabtu/Minggu) / Libur: 1–8 jam = ×2, jam ke-9 = ×3, jam ke-10+ = ×4.
 *   Contoh Durasi 11 jam di hari Sabtu -> (8×2) + (1×3) + (2×4) = 27 jam.
 * - Hari kerja biasa: jam ke-1 = ×1.5, jam ke-2+ = ×2.
 */
export function computeConversionHours(
  durationHours: number,
  isHolidayOrWeekend: boolean
): number {
  if (durationHours <= 0) return 0;

  if (isHolidayOrWeekend) {
    const tier1 = Math.min(8, durationHours);
    const tier2 = Math.min(1, Math.max(0, durationHours - 8));
    const tier3 = Math.max(0, durationHours - 9);
    return tier1 * 2 + tier2 * 3 + tier3 * 4;
  }

  const firstHour = Math.min(1, durationHours);
  const extraHours = Math.max(0, durationHours - 1);
  return firstHour * 1.5 + extraHours * 2;
}

export function formatConversionFormula(
  durationHours: number,
  isHolidayOrWeekend: boolean
): string {
  if (durationHours <= 0) return '-';
  const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

  if (isHolidayOrWeekend) {
    const parts: string[] = [];
    const tier1 = Math.min(8, durationHours);
    const tier2 = Math.min(1, Math.max(0, durationHours - 8));
    const tier3 = Math.max(0, durationHours - 9);
    if (tier1 > 0) parts.push(`${fmtNum(tier1)}×2`);
    if (tier2 > 0) parts.push(`${fmtNum(tier2)}×3`);
    if (tier3 > 0) parts.push(`${fmtNum(tier3)}×4`);
    return parts.join(' + ');
  }

  const parts: string[] = [];
  const firstHour = Math.min(1, durationHours);
  const extraHours = Math.max(0, durationHours - 1);
  if (firstHour > 0) parts.push(`${fmtNum(firstHour)}×1,5`);
  if (extraHours > 0) parts.push(`${fmtNum(extraHours)}×2`);
  return parts.join(' + ');
}

export interface ComputedOvertimeRow {
  row: OvertimeRow;
  dayName: string;
  isWeekendOrHoliday: boolean;
  duration: number;
  conversion: number;
  hasData: boolean;
  rowBaseWage?: number;
  rowHourlyRate?: number;
  rowPay?: number;
}

export interface OvertimeCalculationResult {
  baseWage: number;
  hourlyRate: number;
  rows: ComputedOvertimeRow[];
  totalDurationHours: number;
  totalConversionHours: number;
  totalHours: number;
  totalPay: number;
}

export function calculateOvertimeBreakdown(
  baseSalary: number,
  _fixedAllowances: number,
  config: OvertimeConfig,
  holidayDates?: Set<string>,
  hourlyDivisor = 173,
  crossYearBaseSalaryByYear?: Record<number, number>
): OvertimeCalculationResult {
  const baseWage = Math.max(0, baseSalary);
  const safeDivisor =
    Number.isFinite(hourlyDivisor) && hourlyDivisor > 0 ? hourlyDivisor : 173;

  const autoHourlyRate = baseWage > 0 ? Math.round(baseWage / safeDivisor) : 0;
  const hourlyRate = config.useAutoHourlyRate
    ? autoHourlyRate
    : Math.max(0, config.customHourlyRate);

  const rawRows = Array.isArray(config.rows) ? config.rows : [];
  let hasPerYearOverride = false;

  const rows: ComputedOvertimeRow[] = rawRows.map((row) => {
    const dayName = getIndonesianDayName(row.date);
    const isCalendarHoliday = Boolean(row.date && holidayDates?.has(row.date));
    const isWeekendOrHoliday =
      isAutoHolidayShiftType(row.type) ||
      Boolean(row.isHolidayOverride) ||
      isWeekendDate(row.date) ||
      isCalendarHoliday;
    const hasData = Boolean(
      row.date || row.type || row.startTime || row.endTime || row.manualDuration
    );

    const duration =
      typeof row.manualDuration === 'number' && row.manualDuration >= 0
        ? row.manualDuration
        : computeAutoDurationHours(row, isCalendarHoliday);

    const conversion = computeConversionHours(duration, isWeekendOrHoliday);

    let effectiveRowBase = baseWage;
    let effectiveRowRate = hourlyRate;
    if (
      config.useAutoHourlyRate &&
      crossYearBaseSalaryByYear &&
      row.date &&
      /^\d{4}-\d{2}-\d{2}$/.test(row.date)
    ) {
      const rowYr = Number(row.date.slice(0, 4));
      const overrideBase = crossYearBaseSalaryByYear[rowYr];
      if (typeof overrideBase === 'number' && overrideBase > 0) {
        effectiveRowBase = overrideBase;
        effectiveRowRate = Math.round(overrideBase / safeDivisor);
        if (effectiveRowBase !== baseWage) {
          hasPerYearOverride = true;
        }
      }
    }

    const rowPay = config.enabled
      ? config.useAutoHourlyRate
        ? Math.round((effectiveRowBase / safeDivisor) * conversion)
        : Math.round(conversion * hourlyRate)
      : 0;

    return {
      row,
      dayName,
      isWeekendOrHoliday,
      duration,
      conversion,
      hasData,
      rowBaseWage: effectiveRowBase,
      rowHourlyRate: effectiveRowRate,
      rowPay,
    };
  });

  const totalDurationHours = rows.reduce((sum, r) => sum + r.duration, 0);
  const totalConversionHours = rows.reduce((sum, r) => sum + r.conversion, 0);
  const totalPay = config.enabled
    ? hasPerYearOverride
      ? rows.reduce((sum, r) => sum + (r.rowPay ?? 0), 0)
      : config.useAutoHourlyRate
      ? Math.round((baseWage / safeDivisor) * totalConversionHours)
      : Math.round(totalConversionHours * hourlyRate)
    : 0;

  return {
    baseWage,
    hourlyRate,
    rows,
    totalDurationHours,
    totalConversionHours,
    totalHours: totalConversionHours,
    totalPay,
  };
}

export function formatIDR(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(safeAmount);
}

export function formatNumberID(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(safeAmount);
}

export function formatCompactIDR(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${Math.round(abs / 1_000)} Rb`;
  }
  return formatIDR(amount);
}

export function parseCurrencyDigits(raw: string): number {
  const cleaned = raw.replace(/[^\d]/g, '');
  if (!cleaned) return 0;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export interface PTKPOption {
  code: PTKPStatus;
  label: string;
  terCategory: 'A' | 'B' | 'C';
  annualLimitLabel: string;
}

export const PTKP_OPTIONS: PTKPOption[] = [
  { code: 'TK/0', label: 'TK/0 · Lajang, 0 Tanggungan', terCategory: 'A', annualLimitLabel: 'Rp 54 Jt/thn' },
  { code: 'TK/1', label: 'TK/1 · Lajang, 1 Tanggungan', terCategory: 'A', annualLimitLabel: 'Rp 58,5 Jt/thn' },
  { code: 'TK/2', label: 'TK/2 · Lajang, 2 Tanggungan', terCategory: 'B', annualLimitLabel: 'Rp 63 Jt/thn' },
  { code: 'TK/3', label: 'TK/3 · Lajang, 3 Tanggungan', terCategory: 'B', annualLimitLabel: 'Rp 67,5 Jt/thn' },
  { code: 'K/0', label: 'K/0 · Kawin, 0 Tanggungan', terCategory: 'A', annualLimitLabel: 'Rp 58,5 Jt/thn' },
  { code: 'K/1', label: 'K/1 · Kawin, 1 Tanggungan', terCategory: 'B', annualLimitLabel: 'Rp 63 Jt/thn' },
  { code: 'K/2', label: 'K/2 · Kawin, 2 Tanggungan', terCategory: 'B', annualLimitLabel: 'Rp 67,5 Jt/thn' },
  { code: 'K/3', label: 'K/3 · Kawin, 3 Tanggungan', terCategory: 'C', annualLimitLabel: 'Rp 72 Jt/thn' },
];

// Tarif Efektif Rata-Rata (TER) Bulanan PP 58/2023 [batasAtasBruto, tarifPersen]
const TER_BRACKETS: Record<'A' | 'B' | 'C', [number, number][]> = {
  A: [
    [5400000, 0],
    [5650000, 0.25],
    [5950000, 0.5],
    [6300000, 0.75],
    [6750000, 1],
    [7500000, 1.25],
    [8550000, 1.5],
    [9650000, 1.75],
    [10050000, 2],
    [10350000, 2.25],
    [10700000, 2.5],
    [11050000, 3],
    [11600000, 3.5],
    [12500000, 4],
    [13750000, 5],
    [15100000, 6],
    [16950000, 7],
    [19750000, 8],
    [24150000, 9],
    [26450000, 10],
    [28000000, 11],
    [30050000, 12],
    [32400000, 13],
    [35400000, 14],
    [39100000, 15],
    [43850000, 16],
    [47800000, 17],
    [51400000, 18],
    [56300000, 19],
    [62200000, 20],
    [68600000, 21],
    [77500000, 22],
    [89000000, 23],
    [103000000, 24],
    [125000000, 25],
    [157000000, 26],
    [206000000, 27],
    [337000000, 28],
    [454000000, 29],
    [550000000, 30],
    [695000000, 31],
    [910000000, 32],
    [1400000000, 33],
    [Infinity, 34],
  ],
  B: [
    [6200000, 0],
    [6500000, 0.25],
    [6850000, 0.5],
    [7300000, 0.75],
    [9200000, 1],
    [10750000, 1.5],
    [11250000, 2],
    [11600000, 2.5],
    [12600000, 3],
    [13600000, 4],
    [14950000, 5],
    [16400000, 6],
    [18450000, 7],
    [21850000, 8],
    [26000000, 9],
    [27700000, 10],
    [29350000, 11],
    [31450000, 12],
    [33950000, 13],
    [37100000, 14],
    [41100000, 15],
    [45800000, 16],
    [49500000, 17],
    [53800000, 18],
    [58500000, 19],
    [64000000, 20],
    [71000000, 21],
    [80000000, 22],
    [93000000, 23],
    [109000000, 24],
    [129000000, 25],
    [163000000, 26],
    [211000000, 27],
    [374000000, 28],
    [459000000, 29],
    [555000000, 30],
    [704000000, 31],
    [957000000, 32],
    [1405000000, 33],
    [Infinity, 34],
  ],
  C: [
    [6600000, 0],
    [6950000, 0.25],
    [7350000, 0.5],
    [7800000, 0.75],
    [8850000, 1],
    [9800000, 1.25],
    [10950000, 1.5],
    [11200000, 1.75],
    [12050000, 2],
    [12950000, 3],
    [14150000, 4],
    [15550000, 5],
    [17050000, 6],
    [19500000, 7],
    [22700000, 8],
    [26600000, 9],
    [28100000, 10],
    [30100000, 11],
    [32600000, 12],
    [35400000, 13],
    [38900000, 14],
    [43000000, 15],
    [47400000, 16],
    [51200000, 17],
    [55800000, 18],
    [60400000, 19],
    [66700000, 20],
    [74500000, 21],
    [83200000, 22],
    [95600000, 23],
    [110400000, 24],
    [134000000, 25],
    [169000000, 26],
    [221000000, 27],
    [390000000, 28],
    [463000000, 29],
    [561000000, 30],
    [709000000, 31],
    [965000000, 32],
    [1419000000, 33],
    [Infinity, 34],
  ],
};

export const BPJS_KES_MAX_WAGE = 12_000_000; // Perpres 64/2020
export const BPJS_JP_MAX_WAGE_2026 = 11_086_300; // PP 45/2015 (Berlaku Maret 2026)

// PP 45/2015 Pasal 29 ayat (3): plafon upah JP disesuaikan setiap tahun mengikuti pertumbuhan PDB (~5,2%/thn proyeksi sejak 2026)
export function getBpjsJpMaxWageForYear(targetYear: number = 2026): number {
  const safeYear = Math.round(Number(targetYear) || 2026);
  if (safeYear <= 2026) return BPJS_JP_MAX_WAGE_2026;
  let cap = BPJS_JP_MAX_WAGE_2026;
  for (let yr = 2027; yr <= safeYear; yr += 1) {
    cap = Math.round((cap * 1.052) / 100) * 100;
  }
  return cap;
}

export function getBpjsKesMaxWageForYear(_targetYear: number = 2026): number {
  return BPJS_KES_MAX_WAGE;
}

export function calculateCompanyBenefitAmount(
  rule: NonNullable<IncomeItem['autoRule']>,
  baseSalary: number,
  targetYear: number = 2026
): number {
  const safeSalary = Math.max(0, baseSalary);
  switch (rule) {
    case 'bpjs_jht_company':
      return Math.round(safeSalary * 0.037);
    case 'bpjs_jkk_company':
      return Math.round(safeSalary * 0.0024);
    case 'bpjs_jkm_company':
      return Math.round(safeSalary * 0.003);
    case 'bpjs_jp_company':
      return Math.round(
        Math.min(safeSalary, getBpjsJpMaxWageForYear(targetYear)) * 0.02
      );
    case 'bpjs_kes_company':
      return Math.round(
        Math.min(safeSalary, getBpjsKesMaxWageForYear(targetYear)) * 0.04
      );
  }
}

export function getPPh21TERInfo(
  ptkp: PTKPStatus = 'TK/0',
  monthlyTaxableBruto: number,
  _targetYear: number = 2026
) {
  const option = PTKP_OPTIONS.find((o) => o.code === ptkp) ?? PTKP_OPTIONS[0];
  const table = TER_BRACKETS[option.terCategory];
  const zeroTaxLimit = table[0]?.[0] ?? 5_400_000;
  const bracket =
    table.find(([maxBruto]) => monthlyTaxableBruto <= maxBruto) ??
    table[table.length - 1];
  const ratePct = monthlyTaxableBruto <= 0 ? 0 : bracket[1];
  const taxAmount = Math.round((monthlyTaxableBruto * ratePct) / 100);

  return {
    ptkp: option.code,
    terCategory: option.terCategory,
    zeroTaxLimit,
    ratePct,
    taxAmount,
  };
}

const SHORT_MONTH_NAMES_ID = [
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

export interface PayrollCutoffPeriodInfo {
  cutoffDay: number;
  rangeLabel: string;
  startDateStr: string;
  endDateStr: string;
  calendarDays: number;
  workingDays5: number;
  workingDays6: number;
  baseWorkDays: number;
  extraOvertimeWorkDays: number;
  recommendedWorkDays: number;
}

export function countExtraOvertimeWorkDaysForPeriod(
  overtimeConfig: OvertimeConfig | undefined,
  workDaysPerWeek: 5 | 6,
  startDateStr: string,
  endDateStr: string,
  holidayDates?: Set<string>,
  shiftByDate?: Record<string, string>
): number {
  if (
    !overtimeConfig ||
    !overtimeConfig.enabled ||
    !Array.isArray(overtimeConfig.rows) ||
    overtimeConfig.rows.length === 0
  ) {
    return 0;
  }

  const extraKeys = new Set<string>();

  overtimeConfig.rows.forEach((row) => {
    const isCalendarHoliday = Boolean(row.date && holidayDates?.has(row.date));
    const duration =
      typeof row.manualDuration === 'number' && row.manualDuration >= 0
        ? row.manualDuration
        : computeAutoDurationHours(row, isCalendarHoliday);
    if (duration <= 0) return;

    if (row.date && /^\d{4}-\d{2}-\d{2}$/.test(row.date)) {
      if (row.date < startDateStr || row.date > endDateStr) return;
      const parsed = parseDateString(row.date);
      if (!parsed) return;
      const dow = parsed.getDay();

      const isWeekendOff =
        workDaysPerWeek === 6 ? dow === 0 : dow === 0 || dow === 6;
      const manualShift = shiftByDate?.[row.date];
      const isManualNonWorkDay =
        manualShift === 'off' ||
        (workDaysPerWeek === 6 &&
          dow === 6 &&
          (manualShift === 'ls_1' || manualShift === 'ls_2'));
      const isHolidayOvertime =
        isCalendarHoliday ||
        Boolean(row.isHolidayOverride) ||
        row.type === 'overtime_holiday';
      const isWeekendLongshift =
        workDaysPerWeek === 6 &&
        dow === 6 &&
        (row.type === 'longshift_day' || row.type === 'longshift_night');

      if (
        isWeekendOff ||
        isHolidayOvertime ||
        isManualNonWorkDay ||
        isWeekendLongshift
      ) {
        extraKeys.add(row.date);
      }
      return;
    }

    if (!row.date && isAutoHolidayShiftType(row.type)) {
      extraKeys.add(`undated:${row.id}`);
    }
  });

  return extraKeys.size;
}

export function getPayrollCutoffPeriodInfo(
  selectedYear: number,
  selectedMonth: number,
  payrollCutoffDay: number,
  workDaysPerWeek: 5 | 6 = 5,
  options?: {
    overtimeConfig?: OvertimeConfig;
    holidayDates?: Set<string>;
    shiftByDate?: Record<string, string>;
  }
): PayrollCutoffPeriodInfo {
  const safeCutoff = Math.max(
    1,
    Math.min(31, Math.round(Number(payrollCutoffDay) || 1))
  );

  let startYear = selectedYear;
  let startMonth = selectedMonth;
  let startDay = 1;
  let endYear = selectedYear;
  let endMonth = selectedMonth;
  let endDay = new Date(selectedYear, selectedMonth + 1, 0).getDate();

  if (safeCutoff > 1) {
    const prevDate = new Date(selectedYear, selectedMonth - 1, 1);
    startYear = prevDate.getFullYear();
    startMonth = prevDate.getMonth();
    const daysInStartMonth = new Date(startYear, startMonth + 1, 0).getDate();
    startDay = Math.min(safeCutoff, daysInStartMonth);

    endYear = selectedYear;
    endMonth = selectedMonth;
    const daysInEndMonth = new Date(endYear, endMonth + 1, 0).getDate();
    endDay = Math.min(safeCutoff - 1, daysInEndMonth);
  }

  const startUtc = Date.UTC(startYear, startMonth, startDay);
  const endUtc = Date.UTC(endYear, endMonth, endDay);

  let calendarDays = 0;
  let workingDays5 = 0;
  let workingDays6 = 0;

  for (let ms = startUtc; ms <= endUtc; ms += 86_400_000) {
    calendarDays += 1;
    const dow = new Date(ms).getUTCDay();
    if (dow >= 1 && dow <= 5) {
      workingDays5 += 1;
    }
    if (dow >= 1 && dow <= 6) {
      workingDays6 += 1;
    }
  }

  const pad2 = (n: number) => String(n).padStart(2, '0');
  const startDateStr = `${startYear}-${pad2(startMonth + 1)}-${pad2(startDay)}`;
  const endDateStr = `${endYear}-${pad2(endMonth + 1)}-${pad2(endDay)}`;

  const startShort = `${startDay} ${SHORT_MONTH_NAMES_ID[startMonth]}`;
  const endShort = `${endDay} ${SHORT_MONTH_NAMES_ID[endMonth]}`;
  const rangeLabel =
    startYear === endYear
      ? `${startShort} – ${endShort} ${endYear}`
      : `${startShort} ${startYear} – ${endShort} ${endYear}`;

  const baseWorkDays =
    workDaysPerWeek === 6 ? Math.max(1, workingDays6) : Math.max(1, workingDays5);
  const extraOvertimeWorkDays = countExtraOvertimeWorkDaysForPeriod(
    options?.overtimeConfig,
    workDaysPerWeek,
    startDateStr,
    endDateStr,
    options?.holidayDates,
    options?.shiftByDate
  );

  return {
    cutoffDay: safeCutoff,
    rangeLabel,
    startDateStr,
    endDateStr,
    calendarDays: Math.max(1, calendarDays),
    workingDays5: Math.max(1, workingDays5),
    workingDays6: Math.max(1, workingDays6),
    baseWorkDays,
    extraOvertimeWorkDays,
    recommendedWorkDays: baseWorkDays + extraOvertimeWorkDays,
  };
}

export function getPayrollCutoffEndDate(
  year: number,
  month: number,
  payrollCutoffDay: number
): { year: number; month: number; day: number } {
  const safeCutoff = Math.max(
    1,
    Math.min(31, Math.round(Number(payrollCutoffDay) || 1))
  );
  const daysInEndMonth = new Date(year, month + 1, 0).getDate();
  const day =
    safeCutoff <= 1
      ? daysInEndMonth
      : Math.min(safeCutoff - 1, daysInEndMonth);

  return { year, month, day };
}

export function hasPeriodPassedCutoff(
  year: number,
  month: number,
  payrollCutoffDay: number,
  referenceDate: Date = new Date()
): boolean {
  const end = getPayrollCutoffEndDate(year, month, payrollCutoffDay);
  const refKey =
    referenceDate.getFullYear() * 10000 +
    (referenceDate.getMonth() + 1) * 100 +
    referenceDate.getDate();
  const endKey = end.year * 10000 + (end.month + 1) * 100 + end.day;
  return refKey > endKey;
}

export function getActiveCutoffPeriodForDate(
  referenceDate: Date,
  payrollCutoffDay: number
): { month: number; year: number } {
  const curYear = referenceDate.getFullYear();
  const curMonth = referenceDate.getMonth();
  if (hasPeriodPassedCutoff(curYear, curMonth, payrollCutoffDay, referenceDate)) {
    return curMonth === 11
      ? { month: 0, year: curYear + 1 }
      : { month: curMonth + 1, year: curYear };
  }
  return { month: curMonth, year: curYear };
}

export function getCutoffPeriodForDateStr(
  dateStr: string,
  payrollCutoffDay: number
): { month: number; year: number; monthKey: string; label: string } | null {
  const parsed = parseDateString(dateStr);
  if (!parsed) return null;
  const period = getActiveCutoffPeriodForDate(parsed, payrollCutoffDay);
  const monthKey = `${period.year}-${String(period.month + 1).padStart(2, '0')}`;
  const label = MONTH_NAMES[period.month]
    ? `${MONTH_NAMES[period.month]} ${period.year}`
    : monthKey;
  return {
    month: period.month,
    year: period.year,
    monthKey,
    label,
  };
}

export function getCutoffMonthKeyForDateStr(
  dateStr: string,
  payrollCutoffDay: number,
  fallbackMonthKey = ''
): string {
  const period = getCutoffPeriodForDateStr(dateStr, payrollCutoffDay);
  if (period) return period.monthKey;
  if (dateStr && /^\d{4}-\d{2}/.test(dateStr)) {
    return dateStr.slice(0, 7);
  }
  return fallbackMonthKey;
}

export function reconcileOvertimeByMonthForCutoff(
  overtimeByMonth: Record<string, OvertimeConfig>,
  payrollCutoffDay: number,
  lockedMonthKeys: Set<string> = new Set()
): { next: Record<string, OvertimeConfig>; changed: boolean } {
  let changed = false;
  const result: Record<string, OvertimeConfig> = {};

  Object.entries(overtimeByMonth).forEach(([key, cfg]) => {
    result[key] = {
      ...cfg,
      rows: Array.isArray(cfg.rows) ? cfg.rows.map((r) => ({ ...r })) : [],
    };
  });

  Object.entries(overtimeByMonth).forEach(([srcKey, srcCfg]) => {
    if (lockedMonthKeys.has(srcKey) || !Array.isArray(srcCfg.rows)) return;

    const keptRows: OvertimeRow[] = [];
    srcCfg.rows.forEach((row) => {
      if (!row.date || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) {
        keptRows.push(row);
        return;
      }
      const targetKey = getCutoffMonthKeyForDateStr(row.date, payrollCutoffDay, srcKey);
      if (targetKey === srcKey || lockedMonthKeys.has(targetKey)) {
        keptRows.push(row);
        return;
      }

      changed = true;
      const existingTarget = result[targetKey] ?? {
        enabled: true,
        useAutoHourlyRate: srcCfg.useAutoHourlyRate,
        includeFixedAllowancesInBase: false,
        customHourlyRate: srcCfg.customHourlyRate,
        rows: [],
      };
      const alreadyExists = existingTarget.rows.some((r) => r.id === row.id);
      if (!alreadyExists) {
        existingTarget.rows = [...existingTarget.rows, { ...row }].sort((a, b) =>
          (a.date || '').localeCompare(b.date || '')
        );
      }
      existingTarget.enabled = true;
      result[targetKey] = existingTarget;
    });

    if (keptRows.length !== srcCfg.rows.length) {
      result[srcKey] = {
        ...result[srcKey],
        rows: keptRows,
      };
    }
  });

  return changed ? { next: result, changed: true } : { next: overtimeByMonth, changed: false };
}

export function calculateProratedAllowance(
  fullMonthlyAmount: number,
  attendedDays: number,
  divisorDays: number
): number {
  const safeFull = Math.max(0, fullMonthlyAmount);
  const safeDiv = Math.max(1, divisorDays || 22);
  const safeAttended = Math.max(0, Math.min(safeDiv, attendedDays));
  return Math.round((safeAttended / safeDiv) * safeFull);
}

export function calculateDailyWage(
  baseSalary: number,
  fixedSalaryAndAllowances: number,
  basis: DeductionItem['basis'] = 'gaji_dan_transport',
  workDaysPerMonth = 21,
  explicitBasisAmount?: number
): number {
  const basisAmount =
    typeof explicitBasisAmount === 'number' && Number.isFinite(explicitBasisAmount)
      ? Math.max(0, explicitBasisAmount)
      : basis === 'gaji_tetap' || basis === 'gaji_dan_transport'
      ? fixedSalaryAndAllowances
      : baseSalary;
  const safeDivisor =
    Number.isFinite(workDaysPerMonth) && workDaysPerMonth > 0
      ? workDaysPerMonth
      : 21;
  if (basisAmount <= 0) return 0;
  return Math.round(basisAmount / safeDivisor);
}

export function calculateDeductionAmount(
  deduction: DeductionItem,
  baseSalary: number,
  fixedSalaryAndAllowances: number,
  taxableBruto: number,
  targetYear: number = 2026
): number {
  if (!deduction.enabled) return 0;
  if (deduction.type === 'pph21_ptkp') {
    return getPPh21TERInfo(
      deduction.ptkpStatus ?? 'TK/0',
      taxableBruto,
      targetYear
    ).taxAmount;
  }
  if (deduction.type === 'absence_daily') {
    const days = Math.max(0, deduction.absenceDays ?? 0);
    if (days <= 0) return 0;
    const basisAmount =
      typeof deduction.absenceBasisAmount === 'number' &&
      Number.isFinite(deduction.absenceBasisAmount)
        ? Math.max(0, deduction.absenceBasisAmount)
        : deduction.basis === 'gaji_tetap' || deduction.basis === 'gaji_dan_transport'
        ? fixedSalaryAndAllowances
        : baseSalary;
    const rawDivisor = deduction.workDaysPerMonth ?? 21;
    const safeDivisor =
      Number.isFinite(rawDivisor) && rawDivisor > 0 ? rawDivisor : 21;
    if (basisAmount <= 0) return 0;
    return Math.max(0, Math.round((basisAmount * days) / safeDivisor));
  }
  if (deduction.type === 'fixed') {
    return Math.max(0, Math.round(deduction.value));
  }
  const rawBasis =
    deduction.basis === 'gaji_pokok'
      ? baseSalary
      : deduction.basis === 'gaji_tetap' || deduction.basis === 'gaji_dan_transport'
      ? fixedSalaryAndAllowances
      : taxableBruto;

  const isBpjsJp =
    deduction.id === 'ded-bpjs-jp' ||
    deduction.id === 'ded-co-bpjs-jp' ||
    /jaminan\s*pensiun|\bbpjs\s*jp\b/i.test(deduction.name);
  const isBpjsKes =
    deduction.id === 'ded-bpjs-kes' ||
    deduction.id === 'ded-co-bpjs-kes' ||
    /bpjs\s*kes(ehatan)?/i.test(deduction.name);

  const effectiveMaxCap = isBpjsJp
    ? getBpjsJpMaxWageForYear(targetYear)
    : isBpjsKes
    ? getBpjsKesMaxWageForYear(targetYear)
    : deduction.maxWageCap;

  const cappedBasis =
    typeof effectiveMaxCap === 'number' && effectiveMaxCap > 0
      ? Math.min(rawBasis, effectiveMaxCap)
      : rawBasis;

  return Math.max(0, Math.round((cappedBasis * deduction.value) / 100));
}

export function exportMonthlyCSV(
  periodLabel: string,
  items: IncomeItem[],
  deductions: DeductionItem[],
  baseSalary: number,
  fixedBase: number,
  bruto: number,
  taxableBruto: number,
  totalDeductions: number,
  netto: number
): void {
  const escapeCSV = (val: string) => `"${val.replace(/"/g, '""')}"`;

  const rows: string[] = [
    ['Periode', 'Jenis', 'Kategori', 'Nama Komponen', 'Status', 'Nominal (IDR)', 'Catatan']
      .map(escapeCSV)
      .join(','),
  ];

  items.forEach((item) => {
    rows.push(
      [
        periodLabel,
        'Pemasukan',
        CATEGORY_LABELS[item.category],
        item.name,
        item.enabled ? 'Aktif' : 'Nonaktif',
        String(item.enabled ? item.amount : 0),
        item.notes || '-',
      ]
        .map(escapeCSV)
        .join(',')
    );
  });

  deductions.forEach((ded) => {
    const amount = calculateDeductionAmount(ded, baseSalary, fixedBase, taxableBruto);
    const categoryText =
      ded.type === 'pph21_ptkp'
        ? `PTKP ${ded.ptkpStatus ?? 'TK/0'} (${getPPh21TERInfo(ded.ptkpStatus ?? 'TK/0', taxableBruto).ratePct}%)`
        : ded.type === 'absence_daily'
        ? `Absensi ${ded.absenceDays ?? 0} hari (÷${ded.workDaysPerMonth ?? 21} hr)`
        : ded.type === 'percentage'
        ? `${ded.value}%`
        : 'Potongan Manual';

    rows.push(
      [
        periodLabel,
        'Potongan',
        categoryText,
        ded.name,
        ded.enabled ? 'Aktif' : 'Nonaktif',
        String(-amount),
        ded.notes || '-',
      ]
        .map(escapeCSV)
        .join(',')
    );
  });

  rows.push('');
  rows.push(
    ['Ringkasan', 'Total Pendapatan Kotor (Bruto)', '', '', '', String(bruto), '']
      .map(escapeCSV)
      .join(',')
  );
  rows.push(
    ['Ringkasan', 'Total Potongan', '', '', '', String(-totalDeductions), '']
      .map(escapeCSV)
      .join(',')
  );
  rows.push(
    ['Ringkasan', 'Pendapatan Bersih (Take-Home Pay)', '', '', '', String(netto), '']
      .map(escapeCSV)
      .join(',')
  );

  const csvContent = '\uFEFF' + rows.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const fileName = `ringkasan-pendapatan-${periodLabel.toLowerCase().replace(/\s+/g, '-')}.csv`;
  void downloadBlobFile(blob, fileName, {
    saveToDocuments: true,
    shareTitle: `Ringkasan Pendapatan ${periodLabel}`,
  });
}
