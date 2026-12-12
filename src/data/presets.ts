import {
  DeductionItem,
  HolidayEntry,
  IncomeItem,
  MonthlySnapshot,
  OvertimeConfig,
  ShiftCalendarConfig,
} from '../types/income';

export function createEmptyOvertimeRows(count = 10) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `ot-row-${idx + 1}`,
    date: '',
    type: '' as const,
    startTime: '',
    endTime: '',
  }));
}

export const DEFAULT_OVERTIME_CONFIG: OvertimeConfig = {
  enabled: true,
  useAutoHourlyRate: true,
  includeFixedAllowancesInBase: false,
  customHourlyRate: 0,
  rows: [],
};

export const PRESET_EMPLOYEE_ITEMS: IncomeItem[] = [
  {
    id: 'inc-gaji-pokok',
    name: 'Gaji Pokok',
    category: 'gaji',
    amount: 0,
    enabled: true,
    notes: 'Gaji pokok bulanan tetap',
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

export const PRESET_FREELANCER_ITEMS: IncomeItem[] = [
  {
    id: 'free-retainer-1',
    name: 'Retainer Klien Utama (PT Nusantara)',
    category: 'gaji',
    amount: 8000000,
    enabled: true,
    notes: 'Kontrak bulanan tetap',
  },
  {
    id: 'free-project-1',
    name: 'Pengembangan Landing Page & Sistem',
    category: 'lainnya',
    amount: 5500000,
    enabled: true,
    notes: 'Termin pelunasan proyek',
  },
  {
    id: 'free-komisi',
    name: 'Komisi Referral & Penjualan',
    category: 'lainnya',
    amount: 2250000,
    enabled: true,
    notes: '15% dari nilai proyek tambahan',
  },
  {
    id: 'free-lembur-rush',
    name: 'Biaya Pengerjaan Ekspres (Rush Fee)',
    category: 'lembur',
    amount: 1500000,
    enabled: true,
    notes: 'Tambahan pengerjaan akhir pekan',
  },
  {
    id: 'free-internet',
    name: 'Reimbursement Operasional & Internet',
    category: 'tunjangan',
    amount: 500000,
    enabled: true,
    notes: 'Penggantian biaya utilitas kerja',
  },
];

export const DEFAULT_DEDUCTIONS: DeductionItem[] = [
  {
    id: 'ded-bpjs-kes',
    name: 'BPJS Kesehatan (1%)',
    type: 'percentage',
    value: 1,
    basis: 'gaji_pokok',
    maxWageCap: 12000000,
    enabled: true,
    notes: 'Potongan iuran BPJS Kesehatan 1% (plafon upah maks. Rp 12.000.000)',
  },
  {
    id: 'ded-bpjs-jht',
    name: 'BPJS Ketenagakerjaan JHT (2%)',
    type: 'percentage',
    value: 2,
    basis: 'gaji_pokok',
    enabled: true,
    notes: 'Iuran Jaminan Hari Tua porsi karyawan (tanpa batas atas upah)',
  },
  {
    id: 'ded-bpjs-jp',
    name: 'BPJS Jaminan Pensiun (1%)',
    type: 'percentage',
    value: 1,
    basis: 'gaji_pokok',
    maxWageCap: 11086300,
    enabled: true,
    notes: 'Iuran Jaminan Pensiun 1% (plafon upah maks. Rp 11.086.300 per Maret 2026)',
  },
  {
    id: 'ded-pph21',
    name: 'Potongan PPh 21 (TER PP 58/2023)',
    type: 'pph21_ptkp',
    value: 0,
    basis: 'bruto',
    roleGroup: 'karyawan',
    ptkpStatus: 'TK/0',
    enabled: true,
    notes: 'Tarif Efektif Rata-Rata bulanan sesuai status PTKP pemerintah',
  },
  {
    id: 'ded-absensi',
    name: 'Potongan Absensi (Upah Harian)',
    type: 'absence_daily',
    value: 0,
    basis: 'gaji_dan_transport',
    roleGroup: 'karyawan',
    absenceDays: 0,
    paidLeaveDays: 0,
    workDaysPerMonth: 21,
    absenceDivisorMode: 'cutoff_workdays',
    enabled: true,
    notes: 'Unpaid Leave memotong gaji (Gaji Pokok + Transport utuh ÷ hari cut-off) & transport; Annual Leave hanya memotong transport',
  },
];

export const INITIAL_HISTORY_SNAPSHOTS: MonthlySnapshot[] = [];

// SKB 3 Menteri: Hari Libur Nasional & Cuti Bersama Tahun 2026
export const OFFICIAL_HOLIDAYS_2026: HolidayEntry[] = [
  { date: '2026-01-01', name: 'Tahun Baru 2026 Masehi', isNational: true },
  { date: '2026-01-16', name: 'Isra Mikraj Nabi Muhammad SAW', isNational: true },
  { date: '2026-02-16', name: 'Cuti Bersama Tahun Baru Imlek 2577', isNational: true },
  { date: '2026-02-17', name: 'Tahun Baru Imlek 2577 Kongzili', isNational: true },
  { date: '2026-03-18', name: 'Cuti Bersama Hari Suci Nyepi', isNational: true },
  { date: '2026-03-19', name: 'Hari Suci Nyepi (Tahun Baru Saka 1948)', isNational: true },
  { date: '2026-03-20', name: 'Cuti Bersama Idulfitri 1447 H', isNational: true },
  { date: '2026-03-21', name: 'Hari Raya Idulfitri 1447 H (Hari ke-1)', isNational: true },
  { date: '2026-03-22', name: 'Hari Raya Idulfitri 1447 H (Hari ke-2)', isNational: true },
  { date: '2026-03-23', name: 'Cuti Bersama Idulfitri 1447 H', isNational: true },
  { date: '2026-03-24', name: 'Cuti Bersama Idulfitri 1447 H', isNational: true },
  { date: '2026-04-03', name: 'Wafat Yesus Kristus (Jumat Agung)', isNational: true },
  { date: '2026-04-05', name: 'Kebangkitan Yesus Kristus (Paskah)', isNational: true },
  { date: '2026-05-01', name: 'Hari Buruh Internasional', isNational: true },
  { date: '2026-05-14', name: 'Kenaikan Yesus Kristus', isNational: true },
  { date: '2026-05-15', name: 'Cuti Bersama Kenaikan Yesus Kristus', isNational: true },
  { date: '2026-05-27', name: 'Hari Raya Iduladha 1447 H', isNational: true },
  { date: '2026-05-28', name: 'Cuti Bersama Iduladha 1447 H', isNational: true },
  { date: '2026-05-31', name: 'Hari Raya Waisak 2570 BE', isNational: true },
  { date: '2026-06-01', name: 'Hari Lahir Pancasila', isNational: true },
  { date: '2026-06-16', name: 'Tahun Baru Islam 1448 H', isNational: true },
  { date: '2026-08-17', name: 'Hari Kemerdekaan Republik Indonesia', isNational: true },
  { date: '2026-08-25', name: 'Maulid Nabi Muhammad SAW', isNational: true },
  { date: '2026-12-24', name: 'Cuti Bersama Hari Raya Natal', isNational: true },
  { date: '2026-12-25', name: 'Hari Raya Natal', isNational: true },
];

// SKB 3 Menteri (No. 1205/2026, No. 3/2026, No. 2/2026): Hari Libur Nasional & Cuti Bersama Tahun 2027
export const OFFICIAL_HOLIDAYS_2027: HolidayEntry[] = [
  { date: '2027-01-01', name: 'Tahun Baru 2027 Masehi', isNational: true },
  { date: '2027-01-05', name: 'Isra Mikraj Nabi Muhammad SAW 1448 H', isNational: true },
  { date: '2027-02-05', name: 'Cuti Bersama Tahun Baru Imlek 2578', isNational: true },
  { date: '2027-02-06', name: 'Tahun Baru Imlek 2578 Kongzili', isNational: true },
  { date: '2027-03-08', name: 'Hari Suci Nyepi (Tahun Baru Saka 1949)', isNational: true },
  { date: '2027-03-09', name: 'Cuti Bersama Idulfitri 1448 H', isNational: true },
  { date: '2027-03-10', name: 'Hari Raya Idulfitri 1448 H (Hari ke-1)', isNational: true },
  { date: '2027-03-11', name: 'Hari Raya Idulfitri 1448 H (Hari ke-2)', isNational: true },
  { date: '2027-03-12', name: 'Cuti Bersama Idulfitri 1448 H', isNational: true },
  { date: '2027-03-15', name: 'Cuti Bersama Idulfitri 1448 H', isNational: true },
  { date: '2027-03-25', name: 'Cuti Bersama Wafat Yesus Kristus', isNational: true },
  { date: '2027-03-26', name: 'Wafat Yesus Kristus (Jumat Agung)', isNational: true },
  { date: '2027-03-28', name: 'Kebangkitan Yesus Kristus (Paskah)', isNational: true },
  { date: '2027-05-01', name: 'Hari Buruh Internasional', isNational: true },
  { date: '2027-05-06', name: 'Kenaikan Yesus Kristus', isNational: true },
  { date: '2027-05-17', name: 'Hari Raya Iduladha 1448 H', isNational: true },
  { date: '2027-05-18', name: 'Cuti Bersama Iduladha 1448 H', isNational: true },
  { date: '2027-05-19', name: 'Cuti Bersama Hari Raya Waisak 2571 BE', isNational: true },
  { date: '2027-05-20', name: 'Hari Raya Waisak 2571 BE', isNational: true },
  { date: '2027-06-01', name: 'Hari Lahir Pancasila', isNational: true },
  { date: '2027-06-06', name: '1 Muharam Tahun Baru Islam 1449 H', isNational: true },
  { date: '2027-08-15', name: 'Maulid Nabi Muhammad SAW 1449 H', isNational: true },
  { date: '2027-08-17', name: 'Hari Kemerdekaan Republik Indonesia', isNational: true },
  { date: '2027-12-24', name: 'Cuti Bersama Hari Raya Natal', isNational: true },
  { date: '2027-12-25', name: 'Hari Raya Natal', isNational: true },
  { date: '2027-12-26', name: 'Isra Mikraj Nabi Muhammad SAW 1449 H', isNational: true },
];

// Kalender Hari Libur Nasional Tahun 2028 (Cuti Bersama menyusul SKB 3 Menteri)
export const OFFICIAL_HOLIDAYS_2028: HolidayEntry[] = [
  { date: '2028-01-01', name: 'Tahun Baru 2028 Masehi', isNational: true },
  { date: '2028-01-26', name: 'Tahun Baru Imlek 2579 Kongzili', isNational: true },
  { date: '2028-02-26', name: 'Hari Raya Idulfitri 1449 H (Hari ke-1)', isNational: true },
  { date: '2028-02-27', name: 'Hari Raya Idulfitri 1449 H (Hari ke-2)', isNational: true },
  { date: '2028-03-26', name: 'Hari Suci Nyepi (Tahun Baru Saka 1950)', isNational: true },
  { date: '2028-04-14', name: 'Wafat Yesus Kristus (Jumat Agung)', isNational: true },
  { date: '2028-04-16', name: 'Kebangkitan Yesus Kristus (Paskah)', isNational: true },
  { date: '2028-05-01', name: 'Hari Buruh Internasional', isNational: true },
  { date: '2028-05-05', name: 'Hari Raya Iduladha 1449 H', isNational: true },
  { date: '2028-05-09', name: 'Hari Raya Waisak 2572 BE', isNational: true },
  { date: '2028-05-25', name: 'Kenaikan Yesus Kristus & Tahun Baru Islam 1450 H', isNational: true },
  { date: '2028-06-01', name: 'Hari Lahir Pancasila', isNational: true },
  { date: '2028-08-03', name: 'Maulid Nabi Muhammad SAW 1450 H', isNational: true },
  { date: '2028-08-17', name: 'Hari Kemerdekaan Republik Indonesia', isNational: true },
  { date: '2028-12-14', name: 'Isra Mikraj Nabi Muhammad SAW 1450 H', isNational: true },
  { date: '2028-12-25', name: 'Hari Raya Natal', isNational: true },
];

export const OFFICIAL_HOLIDAYS_BY_YEAR: Record<number, HolidayEntry[]> = {
  2026: OFFICIAL_HOLIDAYS_2026,
  2027: OFFICIAL_HOLIDAYS_2027,
  2028: OFFICIAL_HOLIDAYS_2028,
};

export const ALL_OFFICIAL_HOLIDAYS: HolidayEntry[] = [
  ...OFFICIAL_HOLIDAYS_2026,
  ...OFFICIAL_HOLIDAYS_2027,
  ...OFFICIAL_HOLIDAYS_2028,
];

function getCurrentWeekMondayStr(): string {
  const now = new Date();
  const dow = now.getDay();
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
  return `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(monday.getDate()).padStart(2, '0')}`;
}

export const DEFAULT_SHIFT_CALENDAR: ShiftCalendarConfig = {
  shiftByDate: {},
  holidays: ALL_OFFICIAL_HOLIDAYS,
  rotation: {
    enabled: true,
    anchorMonday: getCurrentWeekMondayStr(),
    anchorShift: 'shift_1',
  },
};
