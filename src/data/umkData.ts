export interface UmkEntry {
  id: string;
  region: string;
  province: string;
  type: 'UMK' | 'UMP';
  year: number;
  amount: number;
  regulation: string;
}

export interface UmkFormulaParams {
  inflationPct: number;
  economicGrowthPct: number;
  alpha: number; // PP 49/2025 & UU 27/2026 Pasal 139: rentang 0.50 - 1.00
}

export type UmkSourceStatus = 'official_2026' | 'official_2027' | 'formula';

export interface ResolvedUmkEntry extends UmkEntry {
  base2026Amount: number;
  prevYearAmount: number;
  yoyDiffAmount: number;
  yoyDiffPct: number;
  sourceStatus: UmkSourceStatus;
}

export const UMK_OFFICIAL_YEAR = 2026;

export const UMK_GOV_FORMULA_DEFAULTS: UmkFormulaParams = {
  inflationPct: 2.6,
  economicGrowthPct: 5.2,
  alpha: 0.75, // 2.6% + (5.2% * 0.75) = 6.50% per tahun
};

export const UMK_OFFICIAL_2027_OVERRIDES: Record<
  string,
  { amount: number; regulation: string }
> = {
  'umk-dki-jakarta': {
    amount: 6136941,
    regulation: 'Kepgub DKI Jakarta No. 1270/2026',
  },
  'umk-jabar-kota-bekasi': {
    amount: 6480058,
    regulation: 'SK Gubernur Jabar UMK 2027',
  },
  'umk-jabar-kab-bekasi': {
    amount: 6427656,
    regulation: 'SK Gubernur Jabar UMK 2027',
  },
  'umk-jabar-kab-karawang': {
    amount: 6296284,
    regulation: 'SK Gubernur Jabar UMK 2027',
  },
  'umk-jabar-kota-depok': {
    amount: 5924988,
    regulation: 'SK Gubernur Jabar UMK 2027',
  },
  'umk-jabar-kota-bogor': {
    amount: 5822374,
    regulation: 'SK Gubernur Jabar UMK 2027',
  },
  'umk-jabar-kab-bogor': {
    amount: 5514215,
    regulation: 'SK Gubernur Jabar UMK 2027',
  },
  'ump-jabar': {
    amount: 3000000,
    regulation: 'SK Gubernur Jabar UMP 2027',
  },
  'umk-banten-kota-cilegon': {
    amount: 5926224,
    regulation: 'Kepgub Banten No. 714/2026',
  },
  'umk-banten-kota-tangerang': {
    amount: 5750389,
    regulation: 'Kepgub Banten No. 714/2026',
  },
  'umk-banten-kab-tangerang': {
    amount: 5580783,
    regulation: 'Kepgub Banten No. 714/2026',
  },
  'umk-banten-tangsel': {
    amount: 5556970,
    regulation: 'Kepgub Banten No. 714/2026',
  },
  'umk-jatim-surabaya': {
    amount: 5659012,
    regulation: 'Kepgub Jatim 1003.3.1/T78/013/2026',
  },
  'umk-jatim-gresik': {
    amount: 5559079,
    regulation: 'Kepgub Jatim 1003.3.1/T78/013/2026',
  },
  'umk-jatim-sidoarjo': {
    amount: 5554949,
    regulation: 'Kepgub Jatim 1003.3.1/T78/013/2026',
  },
  'umk-jatim-mojokerto': {
    amount: 5544950,
    regulation: 'Kepgub Jatim 1003.3.1/T78/013/2026',
  },
  'umk-jatim-pasuruan': {
    amount: 5507242,
    regulation: 'Kepgub Jatim 1003.3.1/T78/013/2026',
  },
  'ump-diy': {
    amount: 2725000,
    regulation: 'SK Gubernur DIY UMP 2027',
  },
  'ump-jambi': {
    amount: 3711516,
    regulation: 'SK Gubernur Jambi UMP 2027',
  },
};

export function computeGovernmentAdjustmentPct(params: UmkFormulaParams): number {
  const safeInflation = Number.isFinite(params.inflationPct) ? params.inflationPct : 0;
  const safeGrowth = Number.isFinite(params.economicGrowthPct)
    ? params.economicGrowthPct
    : 0;
  const clampedAlpha = Math.min(1, Math.max(0.5, Number.isFinite(params.alpha) ? params.alpha : 0.75));
  return Math.max(0, safeInflation + safeGrowth * clampedAlpha);
}

export function getUmkDatasetForYear(
  targetYear: number,
  params: UmkFormulaParams = UMK_GOV_FORMULA_DEFAULTS
): ResolvedUmkEntry[] {
  const safeYear = Math.max(UMK_OFFICIAL_YEAR, Math.round(targetYear));
  const annualPct = computeGovernmentAdjustmentPct(params);
  const multiplier = 1 + annualPct / 100;

  return UMK_DATA_2026.map((base) => {
    if (safeYear === UMK_OFFICIAL_YEAR) {
      return {
        ...base,
        year: UMK_OFFICIAL_YEAR,
        base2026Amount: base.amount,
        prevYearAmount: base.amount,
        yoyDiffAmount: 0,
        yoyDiffPct: 0,
        sourceStatus: 'official_2026',
      };
    }

    const official2027 = UMK_OFFICIAL_2027_OVERRIDES[base.id];
    const amount2027 = official2027
      ? official2027.amount
      : Math.round(base.amount * multiplier);

    if (safeYear === 2027) {
      const diff = amount2027 - base.amount;
      const pct = base.amount > 0 ? (diff / base.amount) * 100 : 0;
      return {
        ...base,
        year: 2027,
        amount: amount2027,
        regulation: official2027
          ? official2027.regulation
          : `Proyeksi PP 49/2025 & UU 27/2026 (+${annualPct.toFixed(2).replace('.', ',')}%)`,
        base2026Amount: base.amount,
        prevYearAmount: base.amount,
        yoyDiffAmount: diff,
        yoyDiffPct: pct,
        sourceStatus: official2027 ? 'official_2027' : 'formula',
      };
    }

    let prevAmount = amount2027;
    let currentAmount = amount2027;
    for (let yr = 2028; yr <= safeYear; yr += 1) {
      prevAmount = currentAmount;
      currentAmount = Math.round(prevAmount * multiplier);
    }

    const diff = currentAmount - prevAmount;
    const pct = prevAmount > 0 ? (diff / prevAmount) * 100 : 0;
    return {
      ...base,
      year: safeYear,
      amount: currentAmount,
      regulation: `Proyeksi PP 49/2025 & UU 27/2026 (+${annualPct.toFixed(2).replace('.', ',')}%)`,
      base2026Amount: base.amount,
      prevYearAmount: prevAmount,
      yoyDiffAmount: diff,
      yoyDiffPct: pct,
      sourceStatus: 'formula',
    };
  });
}

export interface CrossYearUmkSplitBreakdown {
  prevYear: number;
  newYear: number;
  prevYearDays: number;
  newYearDays: number;
  totalDays: number;
  prevYearRangeLabel: string;
  newYearRangeLabel: string;
  umkPrevYear: ResolvedUmkEntry | null;
  umkNewYear: ResolvedUmkEntry | null;
  prevYearProratedAmount: number;
  newYearProratedAmount: number;
  blendedTotalAmount: number;
}

/**
 * Menentukan tahun acuan UMK yang berlaku berdasarkan tahun kalender aktual,
 * bukan langsung melompat mengikuti bulan/tahun akhir periode cut-off.
 * Contoh: pada 16–31 Des 2026 (periode cut-off Jan 2027: 16 Des 2026 – 15 Jan 2027),
 * karena tanggal berjalan masih di tahun 2026, acuan UMK tetap tahun 2026.
 */
export function getEffectiveUmkYearForPeriod(
  selectedYear: number,
  selectedMonth: number,
  payrollCutoffDay: number,
  referenceDate: Date = new Date()
): number {
  const safeCutoff = Math.max(
    1,
    Math.min(31, Math.round(Number(payrollCutoffDay) || 1))
  );
  if (safeCutoff > 1 && selectedMonth === 0) {
    const prevYear = selectedYear - 1;
    if (referenceDate.getFullYear() <= prevYear) {
      return prevYear;
    }
  }
  return selectedYear;
}

/**
 * Menghitung pemecahan gaji UMK pada periode cut-off lintas tahun
 * (misal 16 Des 2026 – 15 Jan 2027):
 * - 16 s/d 31 Des tahun sebelumnya tetap memakai UMK tahun sebelumnya
 * - 1 s/d akhir cut-off Januari memakai UMK tahun baru
 */
export function getCrossYearUmkSplitBreakdown(
  umkId: string,
  selectedYear: number,
  selectedMonth: number,
  payrollCutoffDay: number,
  params: UmkFormulaParams = UMK_GOV_FORMULA_DEFAULTS
): CrossYearUmkSplitBreakdown | null {
  const safeCutoff = Math.max(
    1,
    Math.min(31, Math.round(Number(payrollCutoffDay) || 1))
  );
  if (safeCutoff <= 1 || selectedMonth !== 0) {
    return null;
  }

  const prevYear = selectedYear - 1;
  const newYear = selectedYear;
  const startDay = Math.min(safeCutoff, 31);
  const endDay = Math.min(safeCutoff - 1, 31);
  const prevYearDays = 31 - startDay + 1;
  const newYearDays = endDay;
  const totalDays = Math.max(1, prevYearDays + newYearDays);

  const umkPrevYear =
    umkId
      ? getUmkDatasetForYear(prevYear, params).find((u) => u.id === umkId) ?? null
      : null;
  const umkNewYear =
    umkId
      ? getUmkDatasetForYear(newYear, params).find((u) => u.id === umkId) ?? null
      : null;

  const prevYearProratedAmount = umkPrevYear
    ? Math.round((umkPrevYear.amount * prevYearDays) / totalDays)
    : 0;
  const newYearProratedAmount = umkNewYear
    ? Math.round((umkNewYear.amount * newYearDays) / totalDays)
    : 0;

  return {
    prevYear,
    newYear,
    prevYearDays,
    newYearDays,
    totalDays,
    prevYearRangeLabel: `${startDay}–31 Des ${prevYear}`,
    newYearRangeLabel: `1–${endDay} Jan ${newYear}`,
    umkPrevYear,
    umkNewYear,
    prevYearProratedAmount,
    newYearProratedAmount,
    blendedTotalAmount: prevYearProratedAmount + newYearProratedAmount,
  };
}

export const UMK_DATA_2026: UmkEntry[] = [
  // DKI Jakarta
  {
    id: 'umk-dki-jakarta',
    region: 'Provinsi DKI Jakarta (Seluruh Kota/Kab.)',
    province: 'DKI Jakarta',
    type: 'UMP',
    year: 2026,
    amount: 5729876,
    regulation: 'UMP DKI Jakarta 2026',
  },

  // Jawa Barat (SK Gubernur Jabar No. 561.7/Kep.862-Kesra/2025)
  {
    id: 'umk-jabar-kota-bekasi',
    region: 'Kota Bekasi',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 5999443,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kab-bekasi',
    region: 'Kabupaten Bekasi',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 5938885,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kab-karawang',
    region: 'Kabupaten Karawang',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 5886853,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kota-depok',
    region: 'Kota Depok',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 5522662,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kota-bogor',
    region: 'Kota Bogor',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 5437203,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kab-bogor',
    region: 'Kabupaten Bogor',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 5161769,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kab-purwakarta',
    region: 'Kabupaten Purwakarta',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 5052856,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kota-bandung',
    region: 'Kota Bandung',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 4737678,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kota-cimahi',
    region: 'Kota Cimahi',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 4090568,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kab-bandung-barat',
    region: 'Kabupaten Bandung Barat',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 3984711,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kab-bandung',
    region: 'Kabupaten Bandung',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 3972202,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kab-sumedang',
    region: 'Kabupaten Sumedang',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 3949856,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kab-sukabumi',
    region: 'Kabupaten Sukabumi',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 3831926,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kab-subang',
    region: 'Kabupaten Subang',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 3737482,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kab-cianjur',
    region: 'Kabupaten Cianjur',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 3316191,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kota-sukabumi',
    region: 'Kota Sukabumi',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 3192807,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kota-tasikmalaya',
    region: 'Kota Tasikmalaya',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 2980336,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kab-indramayu',
    region: 'Kabupaten Indramayu',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 2910254,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kab-cirebon',
    region: 'Kabupaten Cirebon',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 2880798,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kota-cirebon',
    region: 'Kota Cirebon',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 2878646,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kab-tasikmalaya',
    region: 'Kabupaten Tasikmalaya',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 2871874,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kab-majalengka',
    region: 'Kabupaten Majalengka',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 2595368,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kab-garut',
    region: 'Kabupaten Garut',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 2472227,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kab-ciamis',
    region: 'Kabupaten Ciamis',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 2373644,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kab-kuningan',
    region: 'Kabupaten Kuningan',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 2369380,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kota-banjar',
    region: 'Kota Banjar',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 2361241,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'umk-jabar-kab-pangandaran',
    region: 'Kabupaten Pangandaran',
    province: 'Jawa Barat',
    type: 'UMK',
    year: 2026,
    amount: 2351250,
    regulation: 'Kepgub Jabar 561.7/Kep.862-Kesra/2025',
  },
  {
    id: 'ump-jabar',
    region: 'UMP Provinsi Jawa Barat',
    province: 'Jawa Barat',
    type: 'UMP',
    year: 2026,
    amount: 2317601,
    regulation: 'UMP Jawa Barat 2026',
  },

  // Banten (SK Gubernur Banten No. 703 Tahun 2025)
  {
    id: 'umk-banten-kota-cilegon',
    region: 'Kota Cilegon',
    province: 'Banten',
    type: 'UMK',
    year: 2026,
    amount: 5469922,
    regulation: 'SK Gubernur Banten No. 703/2025',
  },
  {
    id: 'umk-banten-kota-tangerang',
    region: 'Kota Tangerang',
    province: 'Banten',
    type: 'UMK',
    year: 2026,
    amount: 5399405,
    regulation: 'SK Gubernur Banten No. 703/2025',
  },
  {
    id: 'umk-banten-tangsel',
    region: 'Kota Tangerang Selatan',
    province: 'Banten',
    type: 'UMK',
    year: 2026,
    amount: 5247870,
    regulation: 'SK Gubernur Banten No. 703/2025',
  },
  {
    id: 'umk-banten-kab-tangerang',
    region: 'Kabupaten Tangerang',
    province: 'Banten',
    type: 'UMK',
    year: 2026,
    amount: 5210377,
    regulation: 'SK Gubernur Banten No. 703/2025',
  },
  {
    id: 'umk-banten-kab-serang',
    region: 'Kabupaten Serang',
    province: 'Banten',
    type: 'UMK',
    year: 2026,
    amount: 5178521,
    regulation: 'SK Gubernur Banten No. 703/2025',
  },
  {
    id: 'umk-banten-kota-serang',
    region: 'Kota Serang',
    province: 'Banten',
    type: 'UMK',
    year: 2026,
    amount: 4665927,
    regulation: 'SK Gubernur Banten No. 703/2025',
  },
  {
    id: 'umk-banten-kab-pandeglang',
    region: 'Kabupaten Pandeglang',
    province: 'Banten',
    type: 'UMK',
    year: 2026,
    amount: 3360078,
    regulation: 'SK Gubernur Banten No. 703/2025',
  },
  {
    id: 'umk-banten-kab-lebak',
    region: 'Kabupaten Lebak',
    province: 'Banten',
    type: 'UMK',
    year: 2026,
    amount: 3330010,
    regulation: 'SK Gubernur Banten No. 703/2025',
  },
  {
    id: 'ump-banten',
    region: 'UMP Provinsi Banten',
    province: 'Banten',
    type: 'UMP',
    year: 2026,
    amount: 3100881,
    regulation: 'UMP Banten 2026',
  },

  // Jawa Timur (SK Gubernur Jatim No. 100.3.3.1/937/013/2025)
  {
    id: 'umk-jatim-surabaya',
    region: 'Kota Surabaya',
    province: 'Jawa Timur',
    type: 'UMK',
    year: 2026,
    amount: 5288796,
    regulation: 'SK Gub. Jatim 100.3.3.1/937/013/2025',
  },
  {
    id: 'umk-jatim-gresik',
    region: 'Kabupaten Gresik',
    province: 'Jawa Timur',
    type: 'UMK',
    year: 2026,
    amount: 5195401,
    regulation: 'SK Gub. Jatim 100.3.3.1/937/013/2025',
  },
  {
    id: 'umk-jatim-sidoarjo',
    region: 'Kabupaten Sidoarjo',
    province: 'Jawa Timur',
    type: 'UMK',
    year: 2026,
    amount: 5191541,
    regulation: 'SK Gub. Jatim 100.3.3.1/937/013/2025',
  },
  {
    id: 'umk-jatim-pasuruan',
    region: 'Kabupaten Pasuruan',
    province: 'Jawa Timur',
    type: 'UMK',
    year: 2026,
    amount: 5187681,
    regulation: 'SK Gub. Jatim 100.3.3.1/937/013/2025',
  },
  {
    id: 'umk-jatim-mojokerto',
    region: 'Kabupaten Mojokerto',
    province: 'Jawa Timur',
    type: 'UMK',
    year: 2026,
    amount: 5176101,
    regulation: 'SK Gub. Jatim 100.3.3.1/937/013/2025',
  },
  {
    id: 'umk-jatim-kab-malang',
    region: 'Kabupaten Malang',
    province: 'Jawa Timur',
    type: 'UMK',
    year: 2026,
    amount: 3802862,
    regulation: 'SK Gub. Jatim 100.3.3.1/937/013/2025',
  },
  {
    id: 'umk-jatim-kota-malang',
    region: 'Kota Malang',
    province: 'Jawa Timur',
    type: 'UMK',
    year: 2026,
    amount: 3736101,
    regulation: 'SK Gub. Jatim 100.3.3.1/937/013/2025',
  },
  {
    id: 'ump-jatim',
    region: 'UMP Provinsi Jawa Timur',
    province: 'Jawa Timur',
    type: 'UMP',
    year: 2026,
    amount: 2446881,
    regulation: 'UMP Jawa Timur 2026',
  },

  // Jawa Tengah (SK Gubernur Jateng No. 100.3.3.1/505 Tahun 2025)
  {
    id: 'umk-jateng-kota-semarang',
    region: 'Kota Semarang',
    province: 'Jawa Tengah',
    type: 'UMK',
    year: 2026,
    amount: 3701709,
    regulation: 'SK Gub. Jateng 100.3.3.1/505/2025',
  },
  {
    id: 'umk-jateng-demak',
    region: 'Kabupaten Demak',
    province: 'Jawa Tengah',
    type: 'UMK',
    year: 2026,
    amount: 3122805,
    regulation: 'SK Gub. Jateng 100.3.3.1/505/2025',
  },
  {
    id: 'umk-jateng-kab-semarang',
    region: 'Kabupaten Semarang',
    province: 'Jawa Tengah',
    type: 'UMK',
    year: 2026,
    amount: 2940088,
    regulation: 'SK Gub. Jateng 100.3.3.1/505/2025',
  },
  {
    id: 'umk-jateng-kudus',
    region: 'Kabupaten Kudus',
    province: 'Jawa Tengah',
    type: 'UMK',
    year: 2026,
    amount: 2818585,
    regulation: 'SK Gub. Jateng 100.3.3.1/505/2025',
  },
  {
    id: 'umk-jateng-jepara',
    region: 'Kabupaten Jepara',
    province: 'Jawa Tengah',
    type: 'UMK',
    year: 2026,
    amount: 2756501,
    regulation: 'SK Gub. Jateng 100.3.3.1/505/2025',
  },
  {
    id: 'ump-jateng',
    region: 'UMP Provinsi Jawa Tengah',
    province: 'Jawa Tengah',
    type: 'UMP',
    year: 2026,
    amount: 2327386,
    regulation: 'UMP Jawa Tengah 2026',
  },

  // DI Yogyakarta
  {
    id: 'umk-diy-kota-yogyakarta',
    region: 'Kota Yogyakarta',
    province: 'DI Yogyakarta',
    type: 'UMK',
    year: 2026,
    amount: 2827593,
    regulation: 'UMK Kota Yogyakarta 2026',
  },
  {
    id: 'ump-diy',
    region: 'UMP Provinsi DI Yogyakarta',
    province: 'DI Yogyakarta',
    type: 'UMP',
    year: 2026,
    amount: 2417495,
    regulation: 'UMP DI Yogyakarta 2026',
  },

  // Kepulauan Riau
  {
    id: 'umk-kepri-batam',
    region: 'Kota Batam',
    province: 'Kepulauan Riau',
    type: 'UMK',
    year: 2026,
    amount: 5357982,
    regulation: 'SK Gubernur Kepri 2026',
  },
  {
    id: 'ump-kepri',
    region: 'UMP Provinsi Kepulauan Riau',
    province: 'Kepulauan Riau',
    type: 'UMP',
    year: 2026,
    amount: 3879520,
    regulation: 'UMP Kepri 2026',
  },

  // Sumatera & Bangka Belitung
  {
    id: 'umk-sumut-medan',
    region: 'Kota Medan',
    province: 'Sumatera Utara',
    type: 'UMK',
    year: 2026,
    amount: 4335198,
    regulation: 'SK Gubernur Sumut 2026',
  },
  {
    id: 'ump-sumut',
    region: 'UMP Provinsi Sumatera Utara',
    province: 'Sumatera Utara',
    type: 'UMP',
    year: 2026,
    amount: 3228971,
    regulation: 'UMP Sumatera Utara 2026',
  },
  {
    id: 'umk-riau-pekanbaru',
    region: 'Kota Pekanbaru',
    province: 'Riau',
    type: 'UMK',
    year: 2026,
    amount: 3998179,
    regulation: 'SK Gubernur Riau 2026',
  },
  {
    id: 'ump-riau',
    region: 'UMP Provinsi Riau',
    province: 'Riau',
    type: 'UMP',
    year: 2026,
    amount: 3780496,
    regulation: 'UMP Riau 2026',
  },
  {
    id: 'umk-sumsel-palembang',
    region: 'Kota Palembang',
    province: 'Sumatera Selatan',
    type: 'UMK',
    year: 2026,
    amount: 4192837,
    regulation: 'SK Gubernur Sumsel 2026',
  },
  {
    id: 'ump-sumsel',
    region: 'UMP Provinsi Sumatera Selatan',
    province: 'Sumatera Selatan',
    type: 'UMP',
    year: 2026,
    amount: 3942963,
    regulation: 'UMP Sumatera Selatan 2026',
  },
  {
    id: 'umk-lampung-bandar',
    region: 'Kota Bandar Lampung',
    province: 'Lampung',
    type: 'UMK',
    year: 2026,
    amount: 3491889,
    regulation: 'SK Gubernur Lampung 2026',
  },
  {
    id: 'ump-lampung',
    region: 'UMP Provinsi Lampung',
    province: 'Lampung',
    type: 'UMP',
    year: 2026,
    amount: 3047734,
    regulation: 'UMP Lampung 2026',
  },
  {
    id: 'ump-aceh',
    region: 'UMP Provinsi Aceh',
    province: 'Aceh',
    type: 'UMP',
    year: 2026,
    amount: 3932552,
    regulation: 'UMP Aceh 2026',
  },
  {
    id: 'ump-sumbar',
    region: 'UMP Provinsi Sumatera Barat',
    province: 'Sumatera Barat',
    type: 'UMP',
    year: 2026,
    amount: 3182955,
    regulation: 'UMP Sumatera Barat 2026',
  },
  {
    id: 'ump-jambi',
    region: 'UMP Provinsi Jambi',
    province: 'Jambi',
    type: 'UMP',
    year: 2026,
    amount: 3471497,
    regulation: 'UMP Jambi 2026',
  },
  {
    id: 'ump-bengkulu',
    region: 'UMP Provinsi Bengkulu',
    province: 'Bengkulu',
    type: 'UMP',
    year: 2026,
    amount: 2827250,
    regulation: 'UMP Bengkulu 2026',
  },
  {
    id: 'ump-babel',
    region: 'UMP Provinsi Kep. Bangka Belitung',
    province: 'Kep. Bangka Belitung',
    type: 'UMP',
    year: 2026,
    amount: 4035000,
    regulation: 'UMP Bangka Belitung 2026',
  },

  // Bali & Nusa Tenggara
  {
    id: 'umk-bali-denpasar',
    region: 'Kota Denpasar',
    province: 'Bali',
    type: 'UMK',
    year: 2026,
    amount: 3499879,
    regulation: 'SK Gubernur Bali 2026',
  },
  {
    id: 'ump-bali',
    region: 'UMP Provinsi Bali',
    province: 'Bali',
    type: 'UMP',
    year: 2026,
    amount: 3207459,
    regulation: 'UMP Bali 2026',
  },
  {
    id: 'ump-ntb',
    region: 'UMP Provinsi Nusa Tenggara Barat',
    province: 'Nusa Tenggara Barat',
    type: 'UMP',
    year: 2026,
    amount: 2673861,
    regulation: 'UMP NTB 2026',
  },
  {
    id: 'ump-ntt',
    region: 'UMP Provinsi Nusa Tenggara Timur',
    province: 'Nusa Tenggara Timur',
    type: 'UMP',
    year: 2026,
    amount: 2455898,
    regulation: 'UMP NTT 2026',
  },

  // Kalimantan
  {
    id: 'umk-kaltim-balikpapan',
    region: 'Kota Balikpapan',
    province: 'Kalimantan Timur',
    type: 'UMK',
    year: 2026,
    amount: 3856694,
    regulation: 'SK Gubernur Kaltim 2026',
  },
  {
    id: 'ump-kaltim',
    region: 'UMP Provinsi Kalimantan Timur',
    province: 'Kalimantan Timur',
    type: 'UMP',
    year: 2026,
    amount: 3762431,
    regulation: 'UMP Kalimantan Timur 2026',
  },
  {
    id: 'ump-kaltara',
    region: 'UMP Provinsi Kalimantan Utara',
    province: 'Kalimantan Utara',
    type: 'UMP',
    year: 2026,
    amount: 3775243,
    regulation: 'UMP Kalimantan Utara 2026',
  },
  {
    id: 'ump-kalsel',
    region: 'UMP Provinsi Kalimantan Selatan',
    province: 'Kalimantan Selatan',
    type: 'UMP',
    year: 2026,
    amount: 3686138,
    regulation: 'UMP Kalimantan Selatan 2026',
  },
  {
    id: 'ump-kalbar',
    region: 'UMP Provinsi Kalimantan Barat',
    province: 'Kalimantan Barat',
    type: 'UMP',
    year: 2026,
    amount: 3054552,
    regulation: 'UMP Kalimantan Barat 2026',
  },

  // Sulawesi, Maluku & Papua
  {
    id: 'umk-sulsel-makassar',
    region: 'Kota Makassar',
    province: 'Sulawesi Selatan',
    type: 'UMK',
    year: 2026,
    amount: 4148179,
    regulation: 'SK Gubernur Sulsel 2026',
  },
  {
    id: 'ump-sulsel',
    region: 'UMP Provinsi Sulawesi Selatan',
    province: 'Sulawesi Selatan',
    type: 'UMP',
    year: 2026,
    amount: 3921088,
    regulation: 'UMP Sulawesi Selatan 2026',
  },
  {
    id: 'umk-sulut-manado',
    region: 'Kota Manado',
    province: 'Sulawesi Utara',
    type: 'UMK',
    year: 2026,
    amount: 4022017,
    regulation: 'SK Gubernur Sulut 2026',
  },
  {
    id: 'ump-sulut',
    region: 'UMP Provinsi Sulawesi Utara',
    province: 'Sulawesi Utara',
    type: 'UMP',
    year: 2026,
    amount: 4002630,
    regulation: 'UMP Sulawesi Utara 2026',
  },
  {
    id: 'ump-sulbar',
    region: 'UMP Provinsi Sulawesi Barat',
    province: 'Sulawesi Barat',
    type: 'UMP',
    year: 2026,
    amount: 3315934,
    regulation: 'UMP Sulawesi Barat 2026',
  },
  {
    id: 'ump-maluku',
    region: 'UMP Provinsi Maluku',
    province: 'Maluku',
    type: 'UMP',
    year: 2026,
    amount: 3334490,
    regulation: 'UMP Maluku 2026',
  },
  {
    id: 'ump-papua-pegunungan',
    region: 'UMP Provinsi Papua Pegunungan',
    province: 'Papua Pegunungan',
    type: 'UMP',
    year: 2026,
    amount: 4508714,
    regulation: 'UMP Papua Pegunungan 2026',
  },
  {
    id: 'ump-papua',
    region: 'UMP Provinsi Papua',
    province: 'Papua',
    type: 'UMP',
    year: 2026,
    amount: 4436283,
    regulation: 'UMP Papua 2026',
  },
  {
    id: 'ump-papua-tengah',
    region: 'UMP Provinsi Papua Tengah',
    province: 'Papua Tengah',
    type: 'UMP',
    year: 2026,
    amount: 4285848,
    regulation: 'UMP Papua Tengah 2026',
  },
  {
    id: 'ump-papua-selatan',
    region: 'UMP Provinsi Papua Selatan',
    province: 'Papua Selatan',
    type: 'UMP',
    year: 2026,
    amount: 4190540,
    regulation: 'UMP Papua Selatan 2026',
  },
];
