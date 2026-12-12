import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as pdfjsWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import {
  ComparisonBucketKey,
  DeductionItem,
  HrOvertimeLineItem,
  HrPayslipData,
  HrPayslipLineItem,
  IncomeItem,
  MonthlySnapshot,
} from '../types/income';
import {
  OVERTIME_SHIFT_PRESETS,
  calculateDeductionAmount,
  calculateOvertimeBreakdown,
  formatIDR,
  formatShortExcelDate,
  getPPh21TERInfo,
} from './formatters';

// Embed worker handler in main thread so PDF parsing works 100% offline
// in both PWA builds and single-file HTML builds without external worker URLs.
(globalThis as unknown as { pdfjsWorker?: unknown }).pdfjsWorker = pdfjsWorker;

export class HrPdfPasswordError extends Error {
  code: 'NEED_PASSWORD' | 'INCORRECT_PASSWORD';

  constructor(code: 'NEED_PASSWORD' | 'INCORRECT_PASSWORD', message: string) {
    super(message);
    this.name = 'HrPdfPasswordError';
    this.code = code;
  }
}

export const COMPARISON_BUCKET_META: Record<
  ComparisonBucketKey,
  {
    label: string;
    shortLabel: string;
    side: 'income' | 'deduction';
    description: string;
  }
> = {
  gaji_pokok: {
    label: 'Gaji Pokok',
    shortLabel: 'Gaji Pokok',
    side: 'income',
    description: 'Upah pokok bulanan tetap',
  },
  tunjangan: {
    label: 'Tunjangan Tetap & Rutin',
    shortLabel: 'Tunjangan',
    side: 'income',
    description: 'Makan, transport, jabatan, shift, komunikasi, dll.',
  },
  lembur: {
    label: 'Upah Lembur',
    shortLabel: 'Lembur',
    side: 'income',
    description: 'Total upah lembur & longshift periode ini',
  },
  bonus: {
    label: 'Bonus, THR & Lainnya',
    shortLabel: 'Bonus & Lainnya',
    side: 'income',
    description: 'Bonus, insentif, komisi, THR, rapel, & pemasukan lain',
  },
  tunjangan_perusahaan: {
    label: 'Tunjangan BPJS Perusahaan',
    shortLabel: 'Tunj. BPJS Prsh',
    side: 'income',
    description: 'Porsi iuran BPJS yang ditanggung perusahaan',
  },
  potongan_bpjs_karyawan: {
    label: 'Potongan BPJS Karyawan',
    shortLabel: 'BPJS Karyawan',
    side: 'deduction',
    description: 'Iuran BPJS Kesehatan (1%), JHT (2%), & JP (1%) porsi karyawan',
  },
  potongan_bpjs_kes: {
    label: 'Potongan BPJS Karyawan',
    shortLabel: 'BPJS Karyawan',
    side: 'deduction',
    description: 'Iuran BPJS Kesehatan / JKN porsi karyawan (1%)',
  },
  potongan_bpjs_jht: {
    label: 'Potongan BPJS Karyawan',
    shortLabel: 'BPJS Karyawan',
    side: 'deduction',
    description: 'Iuran Jaminan Hari Tua porsi karyawan (2%)',
  },
  potongan_bpjs_jp: {
    label: 'Potongan BPJS Karyawan',
    shortLabel: 'BPJS Karyawan',
    side: 'deduction',
    description: 'Iuran Jaminan Pensiun porsi karyawan (1%)',
  },
  potongan_pph21: {
    label: 'Potongan PPh 21',
    shortLabel: 'PPh 21',
    side: 'deduction',
    description: 'Pajak penghasilan karyawan bulanan',
  },
  potongan_perusahaan: {
    label: 'Potongan BPJS Perusahaan',
    shortLabel: 'Pot. BPJS Prsh',
    side: 'deduction',
    description: 'Penyeimbang iuran BPJS ditanggung perusahaan',
  },
  potongan_absensi_lainnya: {
    label: 'Absensi & Potongan Lainnya',
    shortLabel: 'Absensi & Lain',
    side: 'deduction',
    description: 'Potongan absen, alpha, terlambat, koperasi, kasbon, dll.',
  },
};

export const BUCKET_ORDER: ComparisonBucketKey[] = [
  'gaji_pokok',
  'tunjangan',
  'lembur',
  'bonus',
  'tunjangan_perusahaan',
  'potongan_bpjs_karyawan',
  'potongan_pph21',
  'potongan_perusahaan',
  'potongan_absensi_lainnya',
];

export function normalizeComparisonBucket(
  bucket: ComparisonBucketKey
): ComparisonBucketKey {
  if (
    bucket === 'potongan_bpjs_kes' ||
    bucket === 'potongan_bpjs_jht' ||
    bucket === 'potongan_bpjs_jp'
  ) {
    return 'potongan_bpjs_karyawan';
  }
  return bucket;
}

interface PositionedTextSpan {
  str: string;
  x: number;
  y: number;
  width: number;
}

interface ExtractedSegment {
  text: string;
  col: 'full' | 'left' | 'right';
}

interface ParsedMoneyResult {
  amount: number;
  isNegative: boolean;
  hasExplicitCurrency: boolean;
  hasThousandSeparator: boolean;
  cleanedLabel: string;
}

const MONEY_TOKEN_REGEX =
  /(?:\(\s*(?:(?:rp|idr)\.?\s*)?[\d.,]+\s*\)|[-−]?\s*(?:rp|idr)\.?\s*[-−]?\s*[\d.,]+|[-−]?\b\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?\b|[-−]?\b\d{5,9}\b)/gi;

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  agt: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  des: 12,
  desember: 12,
  dec: 12,
  december: 12,
};

function parseNumericValue(rawNumberText: string): number | null {
  let s = rawNumberText.replace(/\s+/g, '');
  if (!s) return null;

  const commaDecimalMatch = s.match(/^([\d.]+),(\d{1,2})$/);
  if (commaDecimalMatch && commaDecimalMatch[1].includes('.')) {
    s = commaDecimalMatch[1];
  } else {
    const dotDecimalMatch = s.match(/^([\d,]+)\.(\d{1,2})$/);
    if (dotDecimalMatch && dotDecimalMatch[1].includes(',')) {
      s = dotDecimalMatch[1];
    } else if (/^\d+([.,]\d{2})$/.test(s)) {
      const intPart = s.slice(0, -3);
      if (intPart.length >= 4) {
        s = intPart;
      }
    }
  }

  const digitsOnly = s.replace(/[.,]/g, '');
  if (!/^\d+$/.test(digitsOnly)) return null;
  const parsed = Number(digitsOnly);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  if (digitsOnly.length >= 11) return null;
  return parsed;
}

function stripNonMoneyPatterns(line: string): string {
  return line
    .replace(/\b\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}\b/g, ' ')
    .replace(/\b\d{1,4}[-/]\d{1,2}[-/]\d{2,4}\b/g, ' ')
    .replace(
      /\b\d{1,2}[-/\s](?:jan|feb|mar|apr|mei|may|jun|jul|agu|agt|aug|sep|sept|okt|oct|nov|des|dec)[a-z]*[-/\s]\d{2,4}\b/gi,
      ' '
    )
    .replace(/\b\d{1,2}:\d{2}\b/g, ' ')
    .replace(/\b\d+(?:[.,]\d+)?\s*%/g, ' ')
    .replace(
      /\b(?:pp|pmk|uu|perpres|kepmen)\s*(?:no\.?)?\s*\d+(?:[-/]\d+)?(?:\/\d{4})?/gi,
      ' '
    )
    .replace(/\b1\s*\/\s*\d{2,3}\b/g, ' ')
    .replace(/\b\d{10,}\b/g, ' ');
}

function isNonMonetaryMetadataLabel(label: string): boolean {
  const lower = label.toLowerCase().trim();
  if (!lower) return false;
  if (
    /^(?:nama|nik|nip|npwp|id\s*(?:karyawan|pegawai|employee)|no\.?\s*(?:induk|rek(?:ening)?|acc(?:ount)?|slip|ref(?:erensi)?|dokumen|npwp|bpjs|kpj|jkn|kis|ktp|kk|telp|hp|absen)|rekening|bank|account|jabatan|posisi|dept|departemen|divisi|bagian|unit|proyek|project|lokasi|area|site|cabang|branch|status(?:\s*ptkp)?|ptkp|golongan|grade|tgl|tanggal|periode|bulan|pay\s*date|cut\s*off|dicetak|printed|hal(?:aman)?|page)\b/i.test(
      lower
    )
  ) {
    return true;
  }
  return false;
}

function extractMoneyFromText(line: string): ParsedMoneyResult | null {
  const masked = stripNonMoneyPatterns(line);
  const matches = Array.from(masked.matchAll(MONEY_TOKEN_REGEX));
  if (matches.length === 0) return null;

  for (let idx = matches.length - 1; idx >= 0; idx -= 1) {
    const m = matches[idx];
    const token = m[0];
    const hasExplicitCurrency = /(?:rp|idr)/i.test(token);
    const hasThousandSeparator = /\d{1,3}(?:[.,]\d{3})+/.test(token);
    const isParenthesized = token.trim().startsWith('(') && token.trim().endsWith(')');
    const isNegative = isParenthesized || /[-−]/.test(token);

    const numericCore = token.replace(/[()rp\sidr−-]/gi, '').trim();
    const amount = parseNumericValue(numericCore);
    if (amount === null) continue;

    if (!hasExplicitCurrency && amount >= 1900 && amount <= 2100) continue;
    if (!hasExplicitCurrency && amount < 1000) continue;

    const matchStart = m.index ?? 0;
    const matchEnd = matchStart + token.length;
    const before = masked.slice(0, matchStart);
    const after = masked.slice(matchEnd);
    const cleanedLabel = `${before} ${after}`
      .replace(/[:|•]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();

    return {
      amount,
      isNegative,
      hasExplicitCurrency,
      hasThousandSeparator,
      cleanedLabel,
    };
  }

  return null;
}

function segmentContainsMoney(text: string): boolean {
  return extractMoneyFromText(text) !== null;
}

function joinRowSpans(spans: PositionedTextSpan[]): string {
  if (spans.length === 0) return '';
  let out = spans[0].str.trim();
  let prevEnd = spans[0].x + spans[0].width;
  for (let i = 1; i < spans.length; i += 1) {
    const s = spans[i];
    const t = s.str.trim();
    if (!t) continue;
    const gap = s.x - prevEnd;
    out = gap > 2 ? `${out} ${t}` : `${out}${t}`;
    prevEnd = Math.max(prevEnd, s.x + s.width);
  }
  return out.trim();
}

function detectTwoColumnSplitX(rows: PositionedTextSpan[][]): number | null {
  let minX = Infinity;
  let maxX = -Infinity;
  rows.forEach((row) => {
    row.forEach((s) => {
      if (s.x < minX) minX = s.x;
      const end = s.x + s.width;
      if (end > maxX) maxX = end;
    });
  });

  const totalWidth = maxX - minX;
  if (!Number.isFinite(totalWidth) || totalWidth < 120) return null;

  const moneyBoundaries: number[] = [];
  let hasDualHeader = false;
  let dualHeaderMid: number | null = null;

  rows.forEach((row) => {
    const sorted = [...row].sort((a, b) => a.x - b.x);
    if (sorted.length < 2) return;

    let leftAcc = sorted[0].str.trim();
    let prevEnd = sorted[0].x + sorted[0].width;

    for (let i = 1; i < sorted.length; i += 1) {
      const span = sorted[i];
      const text = span.str.trim();
      if (!text) continue;

      const gap = span.x - prevEnd;
      const candX = (prevEnd + span.x) / 2;
      const relPos = (candX - minX) / totalWidth;
      const rightAcc = joinRowSpans(sorted.slice(i));

      if (
        gap > 14 &&
        relPos >= 0.25 &&
        relPos <= 0.78 &&
        /(?:i\.\s*)?(?:pendapatan|pemasukan|penghasilan|penerimaan|earnings|income)\b/i.test(
          leftAcc
        ) &&
        /(?:ii\.\s*)?(?:potongan|pengurang|deduction)/i.test(rightAcc)
      ) {
        hasDualHeader = true;
        dualHeaderMid = (minX + maxX) / 2;
      }

      if (
        gap >= -2 &&
        relPos >= 0.28 &&
        relPos <= 0.72 &&
        segmentContainsMoney(leftAcc) &&
        !/^(?:rp|idr|:|-)?[\d.,()\s-]+$/i.test(text) &&
        !/^(?:jam|hrs?|hari|hr|%|x|\*|\/\s*jam)$/i.test(text) &&
        segmentContainsMoney(rightAcc)
      ) {
        moneyBoundaries.push(candX);
        break;
      }

      leftAcc = gap > 2 ? `${leftAcc} ${text}` : `${leftAcc}${text}`;
      prevEnd = Math.max(prevEnd, span.x + span.width);
    }
  });

  if (moneyBoundaries.length >= 2) {
    const sortedBounds = [...moneyBoundaries].sort((a, b) => a - b);
    const median = sortedBounds[Math.floor(sortedBounds.length / 2)];
    const clustered = sortedBounds.filter((b) => Math.abs(b - median) <= 35);
    if (clustered.length >= 2) {
      return clustered.reduce((s, v) => s + v, 0) / clustered.length;
    }
  }

  if (hasDualHeader && moneyBoundaries.length >= 1) {
    return moneyBoundaries[0];
  }

  if (hasDualHeader && dualHeaderMid !== null) {
    return dualHeaderMid;
  }

  return null;
}

function buildRowsFromPageSpans(spans: PositionedTextSpan[]): ExtractedSegment[] {
  if (spans.length === 0) return [];

  const sorted = [...spans].sort((a, b) => {
    if (Math.abs(b.y - a.y) > 3.5) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: PositionedTextSpan[][] = [];
  sorted.forEach((span) => {
    const lastRow = rows[rows.length - 1];
    if (!lastRow || Math.abs(lastRow[0].y - span.y) > 3.5) {
      rows.push([span]);
    } else {
      lastRow.push(span);
    }
  });

  const splitX = detectTwoColumnSplitX(rows);
  const orderedSegments: ExtractedSegment[] = [];
  let pendingLeft: string[] = [];
  let pendingRight: string[] = [];

  const flushTwoColBlock = () => {
    pendingLeft.forEach((t) => orderedSegments.push({ text: t, col: 'left' }));
    pendingRight.forEach((t) => orderedSegments.push({ text: t, col: 'right' }));
    pendingLeft = [];
    pendingRight = [];
  };

  rows.forEach((row) => {
    row.sort((a, b) => a.x - b.x);

    if (splitX !== null) {
      const hasSpanCrossingCenter = row.some(
        (s) => s.x < splitX - 10 && s.x + s.width > splitX + 10
      );

      if (hasSpanCrossingCenter) {
        flushTwoColBlock();
        const fullText = joinRowSpans(row);
        if (fullText) orderedSegments.push({ text: fullText, col: 'full' });
        return;
      }

      const leftSpans: PositionedTextSpan[] = [];
      const rightSpans: PositionedTextSpan[] = [];
      row.forEach((s) => {
        const mid = s.x + s.width / 2;
        if (mid < splitX) {
          leftSpans.push(s);
        } else {
          rightSpans.push(s);
        }
      });

      const leftText = joinRowSpans(leftSpans);
      const rightText = joinRowSpans(rightSpans);

      if (leftText && rightText) {
        const isDualHeaderRow =
          /(?:i\.\s*)?(?:pendapatan|pemasukan|penghasilan|penerimaan|earnings|income)\b/i.test(
            leftText
          ) &&
          /(?:ii\.\s*)?(?:potongan|pengurang|deduction)/i.test(rightText);
        if (isDualHeaderRow && (pendingLeft.length > 0 || pendingRight.length > 0)) {
          flushTwoColBlock();
        }
        pendingLeft.push(leftText);
        pendingRight.push(rightText);
        if (/\b(?:sub\s*total|subtotal)\b/i.test(`${leftText} ${rightText}`)) {
          flushTwoColBlock();
        }
      } else if (rightText) {
        if (pendingLeft.length > 0 || pendingRight.length > 0) {
          pendingRight.push(rightText);
        } else {
          orderedSegments.push({ text: rightText, col: 'right' });
        }
      } else if (leftText) {
        if (pendingLeft.length > 0 || pendingRight.length > 0) {
          pendingLeft.push(leftText);
        } else {
          orderedSegments.push({ text: leftText, col: 'left' });
        }
      }
      return;
    }

    const parts: string[] = [];
    let currentPart = row[0].str.trim();
    let prevEnd = row[0].x + row[0].width;

    for (let i = 1; i < row.length; i += 1) {
      const span = row[i];
      const text = span.str.trim();
      if (!text) continue;

      const gap = span.x - prevEnd;
      const shouldSplitForDualHeader =
        gap > 20 &&
        parts.length === 0 &&
        /(?:i\.\s*)?(?:pendapatan|pemasukan|penghasilan|penerimaan|earnings)/i.test(
          currentPart
        ) &&
        /(?:ii\.\s*)?(?:potongan|pengurang|deduction)/i.test(text);

      const shouldSplitAfterAmount =
        gap > 14 &&
        parts.length === 0 &&
        segmentContainsMoney(currentPart) &&
        !/^(?:rp|idr)?[\d.,()\s-]+$/i.test(text);

      if (shouldSplitForDualHeader || shouldSplitAfterAmount) {
        parts.push(currentPart.trim());
        currentPart = text;
      } else {
        currentPart = gap > 2 ? `${currentPart} ${text}` : `${currentPart}${text}`;
      }
      prevEnd = Math.max(prevEnd, span.x + span.width);
    }
    if (currentPart.trim()) {
      parts.push(currentPart.trim());
    }

    if (parts.length >= 2) {
      pendingLeft.push(parts[0]);
      pendingRight.push(parts.slice(1).join(' '));
    } else if (parts.length === 1) {
      flushTwoColBlock();
      orderedSegments.push({ text: parts[0], col: 'full' });
    }
  });

  flushTwoColBlock();
  return orderedSegments;
}

function detectSummaryRole(
  label: string,
  sectionContext: 'income' | 'deduction' | 'neutral'
): 'bruto' | 'deductions' | 'netto' | null {
  const lower = label.toLowerCase();

  if (
    /\b(gaji\s*bersih|take[\s-]*home\s*pay|\bthp\b|pendapatan\s*bersih|penghasilan\s*bersih|net\s*(pay|salary|income)|total\s*(diterima|dibayarkan|transfer)|jumlah\s*diterima)\b/i.test(
      lower
    )
  ) {
    return 'netto';
  }

  if (
    /\b(total\s*(pendapatan|penghasilan|penerimaan|pemasukan|bruto|gross|earnings|income)|pendapatan\s*kotor|jumlah\s*(pendapatan|penghasilan|penerimaan)|gross\s*(pay|salary))\b/i.test(
      lower
    )
  ) {
    return 'bruto';
  }

  if (
    /\b(total\s*(potongan|pengurang|deductions?|iuran)|jumlah\s*potongan)\b/i.test(lower)
  ) {
    return 'deductions';
  }

  if (/^total\b/i.test(lower.trim())) {
    if (sectionContext === 'deduction') return 'deductions';
    if (sectionContext === 'income') return 'bruto';
  }

  return null;
}

function isGroupSubtotalLine(label: string): boolean {
  const lower = label.toLowerCase();
  if (
    /gaji\s*pokok\s*&\s*tunjangan|potongan\s*karyawan\s*&\s*pajak|tunjangan\s*perusahaan\s*\(bpjs\)|bpjs\s*ditanggung\s*perusahaan|sub\s*total|subtotal/i.test(
      lower
    )
  ) {
    return true;
  }
  if (/^tarif\s*1\s*\/\s*\d+/i.test(lower) || /tarif.*\/jam/i.test(lower)) {
    return true;
  }
  if (/bruto\s*kena\s*pajak|dasar\s*perhitungan\s*bruto/i.test(lower)) {
    return true;
  }
  return false;
}

function classifyPayslipLine(
  label: string,
  isNegative: boolean,
  sectionContext: 'income' | 'deduction' | 'neutral'
): { bucket: ComparisonBucketKey; side: 'income' | 'deduction' } {
  const lower = label.toLowerCase().trim();

  // 1. Explicit absence / (pot.ijin) deduction override regardless of section context
  if (
    /\(\s*pot(?:ongan)?[\s./-]*(?:ijin|izin|absen(?:si)?)\b|\(?\s*pot\.?\s*(?:ijin|izin|absen(?:si)?)\b|\bpot(?:ongan)?[\s./-]*(?:absen(?:si)?|alpha|mangkir|ijin|izin|telat|terlambat)\b/i.test(
      lower
    )
  ) {
    return { bucket: 'potongan_absensi_lainnya', side: 'deduction' };
  }

  const isTaxAllowanceRow =
    /(?:tunjangan\s*(?:pajak|pph|bpjs|kesehatan)|(?:pajak|pph).*ditanggung\s*perusahaan)/i.test(
      lower
    ) && !/potongan/i.test(lower);

  const isPureTaxBenefitRow =
    /\b(?:pajak|pph|denda\s*pajak)\b/i.test(lower) &&
    !/bpjs|jht|jkk|jkm|\bjp\b|\bkes\b|potongan/i.test(lower);

  const mentionsCompanyBpjs =
    !isPureTaxBenefitRow &&
    (/perusahaan|ditanggung|jkk|jkm|bpjs\s*prsh/i.test(lower) ||
      (/(?:3[.,]7|0[.,]24|0[.,]3|0[.,]54)/.test(lower) &&
        /bpjs|jht|jp|jkk|jkm/i.test(lower)) ||
      (/kes/.test(lower) && /\b4\b/.test(lower)) ||
      (/\bjp\b/.test(lower) && /\b2\b/.test(lower)));

  if (mentionsCompanyBpjs) {
    if (
      sectionContext === 'deduction' ||
      isNegative ||
      /potongan|ditanggung/i.test(lower)
    ) {
      return { bucket: 'potongan_perusahaan', side: 'deduction' };
    }
    return { bucket: 'tunjangan_perusahaan', side: 'income' };
  }

  if (isTaxAllowanceRow && sectionContext !== 'deduction' && !isNegative) {
    return { bucket: 'tunjangan', side: 'income' };
  }

  const looksLikeDeductionKeyword =
    /potongan|pot\.|iuran|deduction|pengurang|pph|pajak|\btax\b|bpjs|jkn|jht|\bjp\b|pensiun|absen|alpha|mangkir|terlambat|telat|ijin|izin|sakit\s*potong|koperasi|kasbon|pinjaman|cicilan|denda|bpjstk|ewa|wagely|earned\s*wage/i.test(
      lower
    ) && !isTaxAllowanceRow;

  const startsWithByDeduction = /^\s*by\.?\s+upah\b/i.test(lower);

  // 2. Unambiguous income keywords (immune to 2-column sectionContext bleed unless explicitly negative or deduction-tagged)
  if (!isNegative && !looksLikeDeductionKeyword && !startsWithByDeduction) {
    if (
      !/(?:lembur|overtime|bonus|thr|insentif|transport|makan)/i.test(lower) &&
      /(?:\b(?:gaji|upah)\b[\s(/&-]*\b(?:pokok|sdm(?:\s*proyek)?|bulanan|utama|tetap|dasar)\b|^(?:gaji|upah)(?:\s*[\/&]\s*(?:gaji|upah))?(?:\s*\([^)]*\))?$|basic\s*(?:salary|pay|wage))/i.test(
        lower
      )
    ) {
      return { bucket: 'gaji_pokok', side: 'income' };
    }
    if (/lembur|overtime|long\s*shift|\bot\b|backup\s*mp/i.test(lower)) {
      return { bucket: 'lembur', side: 'income' };
    }
    if (
      /\buang\s*(?:makan|transport(?:asi)?|bensin|bbm|hadir|kehadiran|shift|saku|pulsa|komunikasi)\b|\btunjangan\b/i.test(
        lower
      )
    ) {
      if (
        /bonus|thr|hari\s*raya|insentif|incentive|komisi|commission|pkwt|kompensasi|rapel|reward/i.test(
          lower
        )
      ) {
        return { bucket: 'bonus', side: 'income' };
      }
      return { bucket: 'tunjangan', side: 'income' };
    }
  }

  const isDeductionSide =
    sectionContext === 'deduction' ||
    (sectionContext === 'neutral' &&
      (isNegative || looksLikeDeductionKeyword || startsWithByDeduction));

  if (isDeductionSide) {
    if (/pph|pajak|\btax\b/i.test(lower)) {
      return { bucket: 'potongan_pph21', side: 'deduction' };
    }
    if (
      /kesehatan|\bkes\b|\bjkn\b|kis|\bjht\b|hari\s*tua|\bjp\b|pensiun|bpjs|bpjstk|jamsostek/i.test(
        lower
      )
    ) {
      return { bucket: 'potongan_bpjs_karyawan', side: 'deduction' };
    }
    return { bucket: 'potongan_absensi_lainnya', side: 'deduction' };
  }

  if (
    !/(?:lembur|overtime|bonus|thr|insentif|transport|makan)/i.test(lower) &&
    !startsWithByDeduction &&
    /(?:\b(?:gaji|upah)\b[\s(/&-]*\b(?:pokok|sdm(?:\s*proyek)?|bulanan|utama|tetap|dasar)\b|^(?:gaji|upah)(?:\s*[\/&]\s*(?:gaji|upah))?(?:\s*\([^)]*\))?$|basic\s*(?:salary|pay|wage))/i.test(
      lower
    )
  ) {
    return { bucket: 'gaji_pokok', side: 'income' };
  }
  if (/lembur|overtime|long\s*shift|\bot\b|backup\s*mp/i.test(lower)) {
    return { bucket: 'lembur', side: 'income' };
  }
  if (
    /bonus|thr|hari\s*raya|insentif|incentive|komisi|commission|pkwt|kompensasi|rapel|reward/i.test(
      lower
    )
  ) {
    return { bucket: 'bonus', side: 'income' };
  }
  if (
    /tunjangan|allowance|uang\s*(?:makan|transport(?:asi)?|bensin|bbm|hadir|kehadiran|shift|saku|pulsa|komunikasi)|makan|meal|transport|jabatan|shift|komunikasi|pulsa|kehadiran|kerajinan|prestasi|keahlian|perumahan/i.test(
      lower
    )
  ) {
    return { bucket: 'tunjangan', side: 'income' };
  }

  return { bucket: 'bonus', side: 'income' };
}

function cleanDisplayLabel(rawLabel: string): string {
  const cleaned = rawLabel
    .replace(/^[-•*\d.)]+\s*/, '')
    .replace(/\s*[-–—:]+\s*$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || 'Komponen Slip HR';
}

function tryNormalizeDateToken(text: string): { dateText: string; normalizedDate?: string } | null {
  // 1. ISO YYYY-MM-DD
  const isoMatch = text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return {
        dateText: isoMatch[0],
        normalizedDate: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      };
    }
  }

  // 2. DD-MMM-YY or DD-MMM-YYYY or DD MMM YYYY (e.g. 12-Nov-26)
  const wordMonthMatch = text.match(
    /\b(\d{1,2})[-/\s]([a-zA-Z]{3,10})[-/\s](\d{2,4})\b/
  );
  if (wordMonthMatch) {
    const day = Number(wordMonthMatch[1]);
    const monthNum = MONTH_NAME_MAP[wordMonthMatch[2].toLowerCase()];
    const rawYear = Number(wordMonthMatch[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (monthNum && day >= 1 && day <= 31 && year >= 2000 && year <= 2099) {
      return {
        dateText: wordMonthMatch[0],
        normalizedDate: `${year}-${String(monthNum).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      };
    }
  }

  // 3. DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = text.match(/\b(\d{1,2})[-/](\d{1,2})[-/](20\d{2}|\d{2})\b/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const rawYear = Number(dmyMatch[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return {
        dateText: dmyMatch[0],
        normalizedDate: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      };
    }
  }

  return null;
}

function parseOvertimeTableRow(
  line: string,
  rowIndex: number
): HrOvertimeLineItem | null {
  const lower = line.toLowerCase();
  if (
    /^(?:no\s+tanggal|acuan\s*regulasi|dicetak\s*otomatis|catatan:|total\s*lembur)/i.test(
      lower
    )
  ) {
    return null;
  }

  const dateInfo = tryNormalizeDateToken(line);
  const money = extractMoneyFromText(line);
  const jamMatches = Array.from(
    line.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:jam|j\b|hrs?|h\b)/gi)
  ).map((m) => Number(m[1].replace(',', '.')));

  if (!dateInfo && !money && jamMatches.length === 0) return null;
  if (!money && jamMatches.length === 0) return null;

  const workTimeMatch = line.match(/\b(\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2})\b/);
  const durationHours = jamMatches.length >= 1 ? jamMatches[0] : null;
  const conversionHours = jamMatches.length >= 2 ? jamMatches[1] : null;

  let cleanLabel = line
    .replace(/^\d{1,2}\s+/, '')
    .replace(
      /(?:senin|selasa|rabu|kamis|jumat|sabtu|minggu),?\s*/gi,
      ''
    );
  if (dateInfo) {
    cleanLabel = cleanLabel.replace(dateInfo.dateText, '');
  }
  if (workTimeMatch) {
    cleanLabel = cleanLabel.replace(workTimeMatch[0], '');
  }
  cleanLabel = cleanLabel
    .replace(/(\d+(?:[.,]\d+)?)\s*(?:jam|j\b|hrs?|h\b)/gi, '')
    .replace(MONEY_TOKEN_REGEX, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return {
    id: `hr-ot-row-${rowIndex}-${Date.now()}`,
    dateText: dateInfo?.dateText || `Catatan #${rowIndex}`,
    normalizedDate: dateInfo?.normalizedDate,
    label: cleanLabel || 'Lembur',
    workHours: workTimeMatch ? workTimeMatch[1] : undefined,
    durationHours,
    conversionHours,
    amount: money?.amount ?? 0,
  };
}

interface ScannedPdfObject {
  num: number;
  gen: number;
  offset: number;
  header: string;
  streamDataStart: number;
  streamDataEnd: number;
}

function bytesToLatin1(bytes: Uint8Array): string {
  const parts: string[] = [];
  const chunkSize = 0x4000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(
      String.fromCharCode(...bytes.subarray(i, Math.min(i + chunkSize, bytes.length)))
    );
  }
  return parts.join('');
}

function latin1ToBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i += 1) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

function findPdfHeaderOffset(bytes: Uint8Array): number {
  const limit = Math.min(bytes.length - 5, 65536);
  for (let i = 0; i <= limit; i += 1) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d // -
    ) {
      return i;
    }
  }
  return -1;
}

async function inflatePdfStreamBytes(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  for (const format of ['deflate', 'deflate-raw'] as const) {
    try {
      const ds = new DecompressionStream(format);
      const abPromise = new Response(ds.readable).arrayBuffer();
      const writer = ds.writable.getWriter();
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      await writer.write(copy);
      await writer.close();
      const ab = await abPromise;
      return new Uint8Array(ab);
    } catch {
      // Try next deflate framing
    }
  }
  return null;
}

function scanPdfTopLevelObjects(latin1: string): {
  objects: Map<number, ScannedPdfObject>;
  xrefStreams: ScannedPdfObject[];
} {
  const objRegex = /(\d+)\s+(\d+)\s+obj\b/g;
  const objects = new Map<number, ScannedPdfObject>();
  const xrefStreams: ScannedPdfObject[] = [];
  let match: RegExpExecArray | null;

  while ((match = objRegex.exec(latin1)) !== null) {
    const pos = match.index;
    if (pos > 0) {
      const prev = latin1[pos - 1];
      const beforeWord = latin1.slice(Math.max(0, pos - 9), pos);
      if (
        !/[\r\n\s>\]/)]/.test(prev) &&
        !beforeWord.endsWith('endobj') &&
        !beforeWord.endsWith('endstream')
      ) {
        continue;
      }
    }

    const num = Number(match[1]);
    const gen = Number(match[2]);
    if (!Number.isInteger(num) || num <= 0 || num > 500000) {
      continue;
    }

    const afterObj = objRegex.lastIndex;
    const nextEndobj = latin1.indexOf('endobj', afterObj);
    const nextStream = latin1.indexOf('stream', afterObj);

    let headerEnd =
      nextEndobj !== -1 ? nextEndobj : Math.min(latin1.length, afterObj + 4096);
    let streamDataStart = -1;
    let streamDataEnd = -1;
    let jumpTo = nextEndobj !== -1 ? nextEndobj + 6 : afterObj;

    if (nextStream !== -1 && (nextEndobj === -1 || nextStream < nextEndobj)) {
      const afterStreamKeyword = latin1.slice(nextStream + 6, nextStream + 10);
      const before = latin1.slice(Math.max(afterObj, nextStream - 64), nextStream);
      const streamMatch = afterStreamKeyword.match(/^[ \t]*(\r\n|\r|\n)/);
      if (streamMatch && />>\s*$/.test(before)) {
        headerEnd = nextStream;
        streamDataStart = nextStream + 6 + streamMatch[0].length;
        const endstream = latin1.indexOf('endstream', streamDataStart);
        if (endstream !== -1) {
          streamDataEnd = endstream;
          if (streamDataEnd > streamDataStart && latin1[streamDataEnd - 1] === '\n') {
            streamDataEnd -= 1;
          }
          if (streamDataEnd > streamDataStart && latin1[streamDataEnd - 1] === '\r') {
            streamDataEnd -= 1;
          }
          const endAfter = latin1.indexOf('endobj', endstream + 9);
          jumpTo =
            endAfter !== -1 && endAfter - endstream < 32
              ? endAfter + 6
              : endstream + 9;
        }
      }
    }

    const header = latin1.slice(afterObj, Math.min(headerEnd, afterObj + 8192));
    const entry: ScannedPdfObject = {
      num,
      gen,
      offset: pos,
      header,
      streamDataStart,
      streamDataEnd,
    };
    objects.set(num, entry);
    if (/\/Type\s*\/XRef\b/.test(header)) {
      xrefStreams.push(entry);
    }

    if (jumpTo > objRegex.lastIndex) {
      objRegex.lastIndex = jumpTo;
    }
  }

  return { objects, xrefStreams };
}

async function unpackPdfObjectStreams(
  trimmed: Uint8Array,
  objects: Map<number, ScannedPdfObject>
): Promise<{ num: number; text: string }[]> {
  const unpacked: { num: number; text: string }[] = [];

  for (const obj of objects.values()) {
    if (!/\/Type\s*\/ObjStm\b/.test(obj.header)) continue;
    if (obj.streamDataStart < 0 || obj.streamDataEnd <= obj.streamDataStart) {
      continue;
    }

    const nMatch = obj.header.match(/\/N\s+(\d+)/);
    const firstMatch = obj.header.match(/\/First\s+(\d+)/);
    if (!nMatch || !firstMatch) continue;

    const count = Number(nMatch[1]);
    const first = Number(firstMatch[1]);
    if (!Number.isInteger(count) || count <= 0 || !Number.isInteger(first) || first < 0) {
      continue;
    }

    let dataEnd = obj.streamDataEnd;
    const directLenMatch = obj.header.match(/\/Length\s+(\d+)\b(?!\s+\d+\s+R)/);
    let explicitLen = directLenMatch ? Number(directLenMatch[1]) : 0;
    if (!explicitLen) {
      const indirectLenMatch = obj.header.match(/\/Length\s+(\d+)\s+\d+\s+R\b/);
      if (indirectLenMatch) {
        const lenObj = objects.get(Number(indirectLenMatch[1]));
        const parsedLen = lenObj?.header.match(/^\s*(\d+)\b/);
        if (parsedLen) explicitLen = Number(parsedLen[1]);
      }
    }
    if (
      explicitLen > 0 &&
      obj.streamDataStart + explicitLen <= trimmed.length &&
      Math.abs(obj.streamDataStart + explicitLen - obj.streamDataEnd) <= 4
    ) {
      dataEnd = obj.streamDataStart + explicitLen;
    }

    let rawStream = trimmed.subarray(obj.streamDataStart, dataEnd);
    const hasFilter = /\/Filter\b/.test(obj.header);
    if (hasFilter) {
      if (!/\/FlateDecode\b/.test(obj.header)) continue;
      const inflated = await inflatePdfStreamBytes(rawStream);
      if (!inflated) continue;
      rawStream = inflated;
    }

    const decText = bytesToLatin1(rawStream);
    if (first > decText.length) continue;

    const indexTokens = decText.slice(0, first).trim().split(/\s+/);
    const entries: { num: number; off: number }[] = [];
    for (let i = 0; i + 1 < indexTokens.length && entries.length < count; i += 2) {
      const innerNum = Number(indexTokens[i]);
      const innerOff = Number(indexTokens[i + 1]);
      if (
        Number.isInteger(innerNum) &&
        innerNum > 0 &&
        innerNum <= 500000 &&
        Number.isInteger(innerOff) &&
        innerOff >= 0
      ) {
        entries.push({ num: innerNum, off: innerOff });
      }
    }

    for (let i = 0; i < entries.length; i += 1) {
      const start = first + entries[i].off;
      const end =
        i + 1 < entries.length ? first + entries[i + 1].off : decText.length;
      if (start >= decText.length || end <= start) continue;
      const body = decText.slice(start, end).trim();
      if (body) {
        unpacked.push({
          num: entries[i].num,
          text: `${entries[i].num} 0 obj\n${body}\nendobj\n`,
        });
      }
    }
  }

  return unpacked;
}

function findRootCatalogObject(
  objects: Map<number, ScannedPdfObject>,
  latin1HintText?: string
): ScannedPdfObject | null {
  const allObjs = Array.from(objects.values());

  // 1. Prefer explicit /Type /Catalog whose /Pages reference exists in objects
  for (let i = allObjs.length - 1; i >= 0; i -= 1) {
    const o = allObjs[i];
    const pagesMatch = o.header.match(/\/Pages\s+(\d+)\s+\d+\s+R\b/);
    if (
      /\/Type\s*\/Catalog\b/.test(o.header) &&
      pagesMatch &&
      objects.has(Number(pagesMatch[1]))
    ) {
      return o;
    }
  }

  // 2. Any explicit /Type /Catalog object
  for (let i = allObjs.length - 1; i >= 0; i -= 1) {
    if (/\/Type\s*\/Catalog\b/.test(allObjs[i].header)) {
      return allObjs[i];
    }
  }

  // 3. Fallback: object referencing a valid /Type /Pages or /Kids object
  for (let i = allObjs.length - 1; i >= 0; i -= 1) {
    const pagesMatch = allObjs[i].header.match(/\/Pages\s+(\d+)\s+\d+\s+R\b/);
    if (pagesMatch) {
      const target = objects.get(Number(pagesMatch[1]));
      if (target && /\/Type\s*\/Pages\b|\/Kids\s*\[/.test(target.header)) {
        return allObjs[i];
      }
    }
  }

  // 4. Fallback: use /Root hint from existing trailer / XRef stream if object exists
  if (latin1HintText) {
    const rootHints = Array.from(
      latin1HintText.matchAll(/\/Root\s+(\d+)\s+\d+\s+R\b/g)
    );
    for (let i = rootHints.length - 1; i >= 0; i -= 1) {
      const candidate = objects.get(Number(rootHints[i][1]));
      if (candidate && /\/Pages\b/.test(candidate.header)) {
        return candidate;
      }
    }
  }

  return null;
}

function buildSparseXrefTable(objects: Map<number, ScannedPdfObject>): {
  xrefText: string;
  size: number;
} {
  const sortedNums = Array.from(objects.keys()).sort((a, b) => a - b);
  const maxNum = sortedNums.length > 0 ? sortedNums[sortedNums.length - 1] : 0;
  const parts: string[] = ['xref\n0 1\n0000000000 65535 f \n'];

  let idx = 0;
  while (idx < sortedNums.length) {
    const startNum = sortedNums[idx];
    let endIdx = idx;
    while (
      endIdx + 1 < sortedNums.length &&
      sortedNums[endIdx + 1] === sortedNums[endIdx] + 1
    ) {
      endIdx += 1;
    }
    const count = endIdx - idx + 1;
    parts.push(`${startNum} ${count}\n`);
    for (let k = idx; k <= endIdx; k += 1) {
      const entry = objects.get(sortedNums[k])!;
      parts.push(
        `${String(entry.offset).padStart(10, '0')} ${String(entry.gen).padStart(5, '0')} n \n`
      );
    }
    idx = endIdx + 1;
  }

  return { xrefText: parts.join(''), size: maxNum + 1 };
}

function buildReconstructedPdfCandidate(
  baseBytes: Uint8Array,
  latin1HintSource: string,
  objects: Map<number, ScannedPdfObject>,
  rootObj: ScannedPdfObject,
  extraAppendedText = '',
  xrefStmOffset?: number
): Uint8Array {
  const { xrefText, size } = buildSparseXrefTable(objects);

  const encryptMatch = latin1HintSource.match(/\/Encrypt\s+(\d+\s+\d+\s+R)\b/);
  const hexIdMatch = latin1HintSource.match(
    /\/ID\s*(\[\s*<[0-9a-fA-F\s]+>\s*<[0-9a-fA-F\s]+>\s*\])/
  );
  const encryptPart = encryptMatch ? ` /Encrypt ${encryptMatch[1]}` : '';
  const idPart = hexIdMatch ? ` /ID ${hexIdMatch[1]}` : '';
  const xrefStmPart =
    typeof xrefStmOffset === 'number' ? ` /XRefStm ${xrefStmOffset}` : '';

  const prefixText = `\n${extraAppendedText}`;
  const xrefOffset = baseBytes.length + prefixText.length;
  const tail = `${prefixText}${xrefText}trailer\n<< /Size ${size} /Root ${rootObj.num} ${rootObj.gen} R${encryptPart}${idPart}${xrefStmPart} >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  const tailBytes = latin1ToBytes(tail);

  const rebuilt = new Uint8Array(baseBytes.length + tailBytes.length);
  rebuilt.set(baseBytes, 0);
  rebuilt.set(tailBytes, baseBytes.length);
  return rebuilt;
}

async function buildPdfRepairCandidates(rawBytes: Uint8Array): Promise<Uint8Array[]> {
  const headerOffset = findPdfHeaderOffset(rawBytes);
  if (headerOffset < 0) return [];

  const trimmed =
    headerOffset > 0 ? rawBytes.subarray(headerOffset) : rawBytes;
  const latin1 = bytesToLatin1(trimmed);
  const { objects, xrefStreams } = scanPdfTopLevelObjects(latin1);
  const candidates: Uint8Array[] = [];

  // 1. Clean leading bytes before %PDF- or trailing bytes after %%EOF
  if (headerOffset > 0) {
    candidates.push(trimmed.slice());
  }
  const lastEofIdx = latin1.lastIndexOf('%%EOF');
  if (lastEofIdx > 0 && latin1.length - (lastEofIdx + 5) > 16) {
    candidates.push(trimmed.slice(0, lastEofIdx + 5));
  }

  // 2. Patch startxref offsets to any valid XRef stream or XRef table (latest first)
  const xrefTableOffsets = Array.from(
    latin1.matchAll(/(?:^|[\r\n])(xref[\s\r\n])/g)
  ).map((m) => (m.index ?? 0) + m[0].indexOf('xref'));

  const allXrefOffsets = Array.from(
    new Set([
      ...xrefStreams.map((x) => x.offset),
      ...xrefTableOffsets,
    ])
  ).sort((a, b) => b - a);

  for (const offset of allXrefOffsets.slice(0, 5)) {
    const patch = `\nstartxref\n${offset}\n%%EOF\n`;
    const patchBytes = latin1ToBytes(patch);
    const merged = new Uint8Array(trimmed.length + patchBytes.length);
    merged.set(trimmed, 0);
    merged.set(patchBytes, trimmed.length);
    candidates.push(merged);
  }

  // 3. Unpack compressed /ObjStm streams (PDF 1.5+) & reconstruct sparse XRef + verified /Root
  const unpacked = await unpackPdfObjectStreams(trimmed, objects);
  if (unpacked.length > 0) {
    const expandedObjects = new Map<number, ScannedPdfObject>(objects);
    let cursor = trimmed.length + 1; // leading '\n'
    const appendedChunks: string[] = [];

    for (const u of unpacked) {
      expandedObjects.set(u.num, {
        num: u.num,
        gen: 0,
        offset: cursor,
        header: u.text,
        streamDataStart: -1,
        streamDataEnd: -1,
      });
      appendedChunks.push(u.text);
      cursor += u.text.length;
    }

    const expandedRoot = findRootCatalogObject(expandedObjects, latin1);
    if (expandedRoot) {
      candidates.push(
        buildReconstructedPdfCandidate(
          trimmed,
          latin1,
          expandedObjects,
          expandedRoot,
          appendedChunks.join('')
        )
      );
    }
  }

  // 4. Fallback: reconstruct sparse XRef using top-level uncompressed objects
  if (objects.size > 0) {
    const rootObj = findRootCatalogObject(objects, latin1);
    if (rootObj) {
      if (xrefStreams.length > 0) {
        candidates.push(
          buildReconstructedPdfCandidate(
            trimmed,
            latin1,
            objects,
            rootObj,
            '',
            xrefStreams[xrefStreams.length - 1].offset
          )
        );
      }
      candidates.push(
        buildReconstructedPdfCandidate(trimmed, latin1, objects, rootObj)
      );
    }
  }

  return candidates;
}

async function openPdfDocumentWithRecovery(
  rawBytes: Uint8Array,
  password?: string
): Promise<pdfjsLib.PDFDocumentProxy> {
  const tryLoad = async (bytes: Uint8Array) => {
    const loadingTask = pdfjsLib.getDocument({
      data: bytes.slice(),
      password: password || undefined,
    });
    return loadingTask.promise;
  };

  try {
    return await tryLoad(rawBytes);
  } catch (err: unknown) {
    const pdfErr = err as { name?: string; code?: number; message?: string };
    if (pdfErr?.name === 'PasswordException') {
      const code =
        pdfErr.code === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD
          ? 'INCORRECT_PASSWORD'
          : 'NEED_PASSWORD';
      throw new HrPdfPasswordError(
        code,
        code === 'INCORRECT_PASSWORD'
          ? 'Kata sandi PDF salah. Silakan coba lagi.'
          : 'File PDF ini dilindungi kata sandi. Masukkan kata sandi untuk membukanya.'
      );
    }

    const headerOffset = findPdfHeaderOffset(rawBytes);
    if (headerOffset < 0) {
      throw new Error(
        'File yang dipilih bukan dokumen PDF yang valid. Pastikan Anda mengunggah file PDF asli.'
      );
    }

    const candidates = await buildPdfRepairCandidates(rawBytes);
    for (const candidate of candidates) {
      try {
        return await tryLoad(candidate);
      } catch (retryErr: unknown) {
        const retryPdfErr = retryErr as {
          name?: string;
          code?: number;
          message?: string;
        };
        if (retryPdfErr?.name === 'PasswordException') {
          const code =
            retryPdfErr.code === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD
              ? 'INCORRECT_PASSWORD'
              : 'NEED_PASSWORD';
          throw new HrPdfPasswordError(
            code,
            code === 'INCORRECT_PASSWORD'
              ? 'Kata sandi PDF salah. Silakan coba lagi.'
              : 'File PDF ini dilindungi kata sandi. Masukkan kata sandi untuk membukanya.'
          );
        }
      }
    }

    const rawMsg = pdfErr?.message || '';
    if (/invalid\s*root\s*reference|invalid\s*pdf\s*structure/i.test(rawMsg)) {
      throw new Error(
        `Format PDF ini tidak dapat dibaca langsung (${rawMsg}). Coba buka PDF di browser/viewer lalu pilih "Print / Save as PDF", kemudian unggah file PDF barunya.`
      );
    }

    throw new Error(
      rawMsg || 'Gagal membaca file PDF. Pastikan file tidak rusak.'
    );
  }
}

export async function parseHrPayslipPdf(
  file: File,
  password?: string
): Promise<HrPayslipData> {
  const buffer = await file.arrayBuffer();
  const rawBytes = new Uint8Array(buffer);
  const pdfDoc = await openPdfDocumentWithRecovery(rawBytes, password);

  const allSegments: ExtractedSegment[] = [];
  const rawLines: string[] = [];

  for (let p = 1; p <= pdfDoc.numPages; p += 1) {
    const page = await pdfDoc.getPage(p);
    const textContent = await page.getTextContent();
    const spans: PositionedTextSpan[] = [];

    textContent.items.forEach((item) => {
      if (!('str' in item)) return;
      const ti = item as TextItem;
      const trimmed = ti.str.trim();
      if (!trimmed) return;
      spans.push({
        str: ti.str,
        x: ti.transform[4] ?? 0,
        y: ti.transform[5] ?? 0,
        width: ti.width ?? trimmed.length * 4,
      });
    });

    const segments = buildRowsFromPageSpans(spans);
    segments.forEach((seg) => {
      allSegments.push(seg);
      rawLines.push(seg.text);
    });
  }

  const fullJoined = rawLines.join('\n');
  const periodMatch = fullJoined.match(
    /(?:periode|bulan|pay\s*period)\s*[:\-]?\s*([a-zA-Z0-9\s/-]{4,28})/i
  );
  const nameMatch = fullJoined.match(
    /(?:nama\s*(?:karyawan|pegawai)?|employee\s*name)\s*[:\-]\s*([^\n|]{2,45})/i
  );
  const idMatch = fullJoined.match(
    /(?:nik\s*\/?\s*id|nik|employee\s*id|no\.?\s*induk)\s*[:\-]\s*([a-zA-Z0-9._/-]{3,30})/i
  );

  // Overtime metadata extraction (Duration, Conversion Hours, Hourly Rate)
  const otHoursMatch = fullJoined.match(
    /(?:upah\s*lembur|durasi(?:\s*lembur)?|total\s*jam\s*lembur|jam\s*lembur|ot\s*hours?)\s*(?:\(|:|-)?\s*(\d+(?:[.,]\d+)?)\s*(?:jam|hrs?)/i
  );
  const otConversionMatch = fullJoined.match(
    /(?:konversi(?:\s*pp\s*35\/2021)?|total\s*jam\s*konversi|jam\s*konversi)\s*(?:\(|:|-)?\s*(\d+(?:[.,]\d+)?)\s*(?:jam|hrs?)?/i
  );
  const otRateMatch = fullJoined.match(
    /(?:tarif\s*(?:lembur\s*)?(?:1\s*\/\s*\d+)?|rate\s*(?:lembur|ot)|upah\s*per\s*jam)\s*(?:\(|:|-)?\s*(?:rp|idr)\.?\s*([\d.,]+)\s*(?:\/\s*jam)?/i
  );
  const detectedOvertimeHourlyRate = otRateMatch
    ? parseNumericValue(otRateMatch[1]) ?? undefined
    : undefined;

  let sectionContext: 'income' | 'deduction' | 'neutral' = 'neutral';
  let dualLeftContext: 'income' | 'deduction' | 'neutral' = 'neutral';
  let dualRightContext: 'income' | 'deduction' | 'neutral' = 'neutral';
  let prevCol: 'full' | 'left' | 'right' = 'full';
  let inOvertimeDetailTable = false;
  let parsedSummaryBruto: number | null = null;
  let parsedSummaryDeductions: number | null = null;
  let parsedSummaryNetto: number | null = null;
  const items: HrPayslipLineItem[] = [];
  const overtimeRows: HrOvertimeLineItem[] = [];
  let lastOvertimeAmount: number | null = null;

  const detectSectionHeader = (text: string): 'income' | 'deduction' | null => {
    const trimmed = text.trim();
    if (!trimmed || extractMoneyFromText(trimmed) !== null) return null;
    if (
      /(?::\s*(?:rp|idr)\b|\bbpjs\b|\bjht\b|\bjkk\b|\bjkm\b|\bjp\b|\bkes\b|\bewa\b|\bwagely\b|lembur|transport|pajak|pph|gaji|upah)/i.test(
        trimmed
      )
    ) {
      return null;
    }
    const lowerText = trimmed.toLowerCase();
    if (
      /^(?:i\.\s*)?(?:rincian\s*)?(?:pemasukan|pendapatan|penghasilan|penerimaan|earnings|income)\b/i.test(
        lowerText
      )
    ) {
      return 'income';
    }
    if (
      /^(?:ii\.\s*)?(?:rincian\s*)?(?:potongan(?:\s*&\s*pajak)?|pengurang|deductions?)\b/i.test(
        lowerText
      )
    ) {
      return 'deduction';
    }
    return null;
  };

  const hasExplicitColumnsSection = allSegments.some(
    (seg) => detectSectionHeader(seg.text) !== null
  );
  let hasEnteredColumns = !hasExplicitColumnsSection;

  for (let i = 0; i < allSegments.length; i += 1) {
    const seg = allSegments[i];
    const line = seg.text.trim();
    const lower = line.toLowerCase();

    if (!line) continue;

    // Preserve column context between left ("Pendapatan") and right ("Potongan") blocks
    if (seg.col === 'left' && prevCol !== 'left') {
      sectionContext = dualLeftContext;
    } else if (seg.col === 'right' && prevCol !== 'right') {
      sectionContext = dualRightContext;
    } else if (seg.col === 'full' && prevCol === 'right' && dualLeftContext === 'income') {
      sectionContext = 'income';
    }
    prevCol = seg.col;

    // Detect start of detailed overtime log table (e.g. Section III)
    if (
      /^(?:iii\.|rincian\s*catatan\s*lembur|detail\s*(?:catatan\s*)?lembur|daftar\s*lembur|catatan\s*lembur)/i.test(
        lower
      )
    ) {
      inOvertimeDetailTable = true;
      continue;
    }

    if (/acuan\s*regulasi|dicetak\s*otomatis|informasi\s*dasar\s*perhitungan/i.test(lower)) {
      continue;
    }

    if (inOvertimeDetailTable) {
      const parsedOtRow = parseOvertimeTableRow(line, overtimeRows.length + 1);
      if (parsedOtRow) {
        overtimeRows.push(parsedOtRow);
      }
      continue;
    }

    const headerRole = detectSectionHeader(line);
    if (headerRole === 'income') {
      hasEnteredColumns = true;
      sectionContext = 'income';
      if (seg.col === 'left') {
        dualLeftContext = 'income';
      }
      continue;
    } else if (headerRole === 'deduction') {
      hasEnteredColumns = true;
      sectionContext = 'deduction';
      if (seg.col === 'right') {
        dualRightContext = 'deduction';
      }
      continue;
    }

    // Focus strictly inside Pendapatan & Potongan sections when present
    if (!hasEnteredColumns) {
      continue;
    }

    // Ignore stray footer lines after Gaji Bersih + Total Pendapatan & Total Potongan
    if (
      parsedSummaryNetto !== null &&
      parsedSummaryBruto !== null &&
      parsedSummaryDeductions !== null
    ) {
      continue;
    }

    const money = extractMoneyFromText(line);

    // Handle wrapped "(pot.ijin)" / "(pot.absen)" line immediately below "By Upah SDM Proyek"
    if (
      !money &&
      items.length > 0 &&
      /^\(?\s*pot(?:ongan)?[\s./-]*(?:ijin|izin|absen(?:si)?)\s*\)?$/i.test(lower)
    ) {
      const prevItem = items[items.length - 1];
      if (
        /upah|sdm|by\b/i.test(prevItem.label) &&
        prevItem.bucket !== 'potongan_absensi_lainnya'
      ) {
        const mergedLabel = `${prevItem.label} ${line}`.trim();
        const reclass = classifyPayslipLine(mergedLabel, false, 'deduction');
        items[items.length - 1] = {
          ...prevItem,
          label: mergedLabel,
          bucket: reclass.bucket,
          side: reclass.side,
        };
      }
      continue;
    }

    if (!money && i + 1 < allSegments.length) {
      const nextMoney = extractMoneyFromText(allSegments[i + 1].text);
      if (nextMoney && nextMoney.cleanedLabel.length <= 2) {
        const summaryRole = detectSummaryRole(line, sectionContext);
        if (summaryRole === 'bruto' && parsedSummaryBruto === null) {
          parsedSummaryBruto = nextMoney.amount;
          i += 1;
          continue;
        }
        if (summaryRole === 'deductions' && parsedSummaryDeductions === null) {
          parsedSummaryDeductions = nextMoney.amount;
          i += 1;
          continue;
        }
        if (summaryRole === 'netto' && parsedSummaryNetto === null) {
          parsedSummaryNetto = nextMoney.amount;
          i += 1;
          continue;
        }
      }
    }

    if (!money) continue;

    const displayLabel = cleanDisplayLabel(money.cleanedLabel);

    const summaryRole = detectSummaryRole(displayLabel, sectionContext);
    if (summaryRole === 'bruto') {
      parsedSummaryBruto = money.amount;
      continue;
    }
    if (summaryRole === 'deductions') {
      parsedSummaryDeductions = money.amount;
      continue;
    }
    if (summaryRole === 'netto') {
      parsedSummaryNetto = money.amount;
      continue;
    }

    if (isGroupSubtotalLine(displayLabel) || isNonMonetaryMetadataLabel(displayLabel)) {
      continue;
    }
    if (!displayLabel || displayLabel.length < 2) {
      continue;
    }

    const labelLower = displayLabel.toLowerCase();
    if (
      !money.hasExplicitCurrency &&
      !money.hasThousandSeparator &&
      !/\b(?:gaji|upah|tunjangan|uang|lembur|bonus|thr|insentif|potongan|pajak|pph|bpjs|jht|jkk|jkm|jp|ewa|wagely)\b/i.test(
        labelLower
      )
    ) {
      continue;
    }

    if (
      lastOvertimeAmount !== null &&
      lastOvertimeAmount === money.amount &&
      !/tagih|non[\s-]*tagih/i.test(labelLower) &&
      /\b(?:tarif|konversi|per\s*jam)\b|tarif.*\/jam/i.test(labelLower)
    ) {
      continue;
    }

    if (/tidak\s*ada\s*potongan/i.test(labelLower) && money.amount === 0) {
      continue;
    }

    const classification = classifyPayslipLine(
      displayLabel,
      money.isNegative,
      sectionContext
    );

    if (classification.bucket === 'lembur') {
      lastOvertimeAmount = money.amount;
    }

    items.push({
      id: `hr-item-${items.length + 1}-${Date.now()}`,
      label: displayLabel,
      amount: money.amount,
      bucket: classification.bucket,
      side: classification.side,
      rawLine: line,
    });
  }

  // Fallback totals for overtime hours if derived from detail rows
  const sumRowDuration = overtimeRows.reduce(
    (s, r) => s + (r.durationHours ?? 0),
    0
  );
  const sumRowConversion = overtimeRows.reduce(
    (s, r) => s + (r.conversionHours ?? 0),
    0
  );
  const detectedOvertimeHours = otHoursMatch
    ? Number(otHoursMatch[1].replace(',', '.'))
    : sumRowDuration > 0
    ? sumRowDuration
    : undefined;
  const detectedOvertimeConversionHours = otConversionMatch
    ? Number(otConversionMatch[1].replace(',', '.'))
    : sumRowConversion > 0
    ? sumRowConversion
    : undefined;

  return {
    fileName: file.name,
    pageCount: pdfDoc.numPages,
    uploadedAt: new Date().toISOString(),
    detectedPeriod: periodMatch
      ? periodMatch[1].replace(/\s*\|.*$/, '').trim()
      : undefined,
    detectedEmployeeName: nameMatch ? nameMatch[1].trim() : undefined,
    detectedEmployeeId: idMatch ? idMatch[1].trim() : undefined,
    detectedOvertimeHours,
    detectedOvertimeConversionHours,
    detectedOvertimeHourlyRate,
    overtimeRows: overtimeRows.length > 0 ? overtimeRows : undefined,
    items,
    parsedSummaryBruto,
    parsedSummaryDeductions,
    parsedSummaryNetto,
    rawLines,
  };
}

export interface AppOvertimeLineDetail {
  id: string;
  date: string;
  formattedDate: string;
  shiftLabel: string;
  workHours: string;
  durationHours: number;
  conversionHours: number;
  amount: number;
  isManualItem?: boolean;
}

export interface NormalizedAppSource {
  monthKey: string;
  sourceLabel: string;
  items: IncomeItem[];
  deductions: DeductionItem[];
  baseSalary: number;
  fixedBase: number;
  totalBruto: number;
  taxableBruto: number;
  totalDeductions: number;
  totalNetto: number;
  overtimeHours: number;
  overtimeConversionHours: number;
  overtimeHourlyRate: number;
  overtimeDivisor: number;
  overtimePayAuto: number;
  overtimePayManual: number;
  overtimePayTotal: number;
  overtimeRows: AppOvertimeLineDetail[];
}

export function buildNormalizedAppSourceFromSnapshot(
  snapshot: MonthlySnapshot,
  holidayDates?: Set<string>,
  hourlyDivisor = 173
): NormalizedAppSource {
  const items = snapshot.items ?? [];
  const deductions = snapshot.deductionItems ?? [];

  let baseSalary = 0;
  let fixedAllowances = 0;
  let overtimePayManual = 0;
  items.forEach((item) => {
    if (!item.enabled) return;
    if (item.category === 'lembur' && !item.isAutoOvertime) {
      overtimePayManual += item.amount;
      return;
    }
    if (item.isAutoOvertime || item.autoRule) return;
    if (item.category === 'gaji') baseSalary += item.amount;
    if (item.category === 'tunjangan') fixedAllowances += item.amount;
  });

  const fixedBase = baseSalary + fixedAllowances;
  const taxableBruto = snapshot.taxableBruto ?? snapshot.bruto;

  let overtimeHours = 0;
  let overtimeConversionHours = 0;
  let overtimeHourlyRate =
    baseSalary > 0 ? Math.round(baseSalary / (hourlyDivisor || 173)) : 0;
  let overtimePayAuto = 0;
  const overtimeRows: AppOvertimeLineDetail[] = [];

  if (snapshot.overtimeConfig) {
    const otCalc = calculateOvertimeBreakdown(
      baseSalary,
      fixedAllowances,
      snapshot.overtimeConfig,
      holidayDates,
      hourlyDivisor
    );
    overtimeHours = otCalc.totalDurationHours;
    overtimeConversionHours = otCalc.totalConversionHours;
    overtimeHourlyRate = otCalc.hourlyRate;
    overtimePayAuto = otCalc.totalPay;

    otCalc.rows.forEach(({ row, dayName, duration, conversion }, idx) => {
      const preset = row.type ? OVERTIME_SHIFT_PRESETS[row.type] : null;
      const formattedDate = row.date
        ? `${dayName ? `${dayName}, ` : ''}${formatShortExcelDate(row.date)}`
        : `Catatan #${idx + 1}`;
      overtimeRows.push({
        id: row.id,
        date: row.date || '',
        formattedDate,
        shiftLabel: preset
          ? `${preset.shortCode} · ${preset.label}`
          : 'Lembur',
        workHours:
          row.startTime && row.endTime ? `${row.startTime} – ${row.endTime}` : '-',
        durationHours: duration,
        conversionHours: conversion,
        amount: snapshot.overtimeConfig?.enabled
          ? Math.round(conversion * otCalc.hourlyRate)
          : 0,
      });
    });
  } else {
    const autoItem = items.find((i) => i.isAutoOvertime && i.enabled);
    overtimePayAuto = autoItem?.amount ?? Math.max(0, snapshot.overtimeTotal - overtimePayManual);
  }

  return {
    monthKey: snapshot.monthKey,
    sourceLabel: snapshot.label,
    items,
    deductions,
    baseSalary,
    fixedBase,
    totalBruto: snapshot.bruto,
    taxableBruto,
    totalDeductions: snapshot.deductions,
    totalNetto: snapshot.netto,
    overtimeHours,
    overtimeConversionHours,
    overtimeHourlyRate,
    overtimeDivisor: hourlyDivisor,
    overtimePayAuto,
    overtimePayManual,
    overtimePayTotal: overtimePayAuto + overtimePayManual,
    overtimeRows,
  };
}

export interface ComparisonSubItemPair {
  id: string;
  label: string;
  metaNote?: string;
  appLabel?: string;
  hrLabel?: string;
  appAmount: number;
  hrAmount: number;
  diff: number;
  status: 'match' | 'hr_higher' | 'hr_lower' | 'only_hr' | 'only_app';
}

export interface ComparisonBucketRow {
  bucket: ComparisonBucketKey;
  label: string;
  side: 'income' | 'deduction';
  appAmount: number;
  hrAmount: number;
  diff: number; // hrAmount - appAmount
  status: 'match' | 'hr_higher' | 'hr_lower' | 'only_hr' | 'only_app';
  detailPairs: ComparisonSubItemPair[];
}

export interface MatchedOvertimeDateRow {
  key: string;
  dateLabel: string;
  normalizedDate: string;
  appShiftLabel?: string;
  appWorkHours?: string;
  appDuration: number | null;
  appConversion: number | null;
  appAmount: number;
  hrLabel?: string;
  hrWorkHours?: string;
  hrDuration: number | null;
  hrConversion: number | null;
  hrAmount: number;
  diff: number;
}

export interface OvertimeComparisonDetail {
  appPay: number;
  appPayAuto: number;
  appPayManual: number;
  hrPay: number;
  payDiff: number;
  appDurationHours: number;
  hrDurationHours: number | null;
  durationDiff: number | null;
  appConversionHours: number;
  hrConversionHours: number | null;
  conversionDiff: number | null;
  appHourlyRate: number;
  hrHourlyRate: number | null;
  hourlyRateDiff: number | null;
  appDivisor: number;
  appRowCount: number;
  hrRowCount: number;
  rateVarianceImpact: number | null;
  hoursVarianceImpact: number | null;
  diagnosisText: string;
  matchedRows: MatchedOvertimeDateRow[];
}

export interface PayslipComparisonSummary {
  rows: ComparisonBucketRow[];
  overtimeDetail: OvertimeComparisonDetail;
  appBruto: number;
  appDeductions: number;
  appNetto: number;
  hrBruto: number;
  hrDeductions: number;
  hrNetto: number;
  brutoDiff: number;
  deductionsDiff: number;
  nettoDiff: number;
  matchedCount: number;
  discrepancyCount: number;
  companyBpjsNoteNeeded: boolean;
  topCauses: { label: string; impactOnNetto: number }[];
}

function classifyAppDeductionBucket(ded: DeductionItem): ComparisonBucketKey {
  if (ded.roleGroup === 'perusahaan') return 'potongan_perusahaan';
  const lower = ded.name.toLowerCase();
  if (ded.type === 'pph21_ptkp' || /pph|pajak/i.test(lower)) {
    return 'potongan_pph21';
  }
  if (
    ded.id === 'ded-bpjs-kes' ||
    ded.id === 'ded-bpjs-jht' ||
    ded.id === 'ded-bpjs-jp' ||
    /kesehatan|jkn|\bjht\b|hari\s*tua|\bjp\b|pensiun|bpjs/i.test(lower)
  ) {
    return 'potongan_bpjs_karyawan';
  }
  return 'potongan_absensi_lainnya';
}

function tokenizeLabel(text: string): string[] {
  const stopWords = new Set([
    'tunjangan',
    'potongan',
    'uang',
    'upah',
    'iuran',
    'karyawan',
    'perusahaan',
    'terhitung',
    'otomatis',
    'slip',
    'hr',
    'by',
    'dan',
    'the',
    'of',
  ]);
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((w) => (w === 'transportasi' ? 'transport' : w === 'izin' ? 'ijin' : w))
    .filter((w) => w.length >= 2 && !stopWords.has(w));
}

function getCanonicalComparisonTag(label: string): string | null {
  const lower = label.toLowerCase().trim();
  if (
    /\(\s*pot(?:ongan)?[\s./-]*(?:ijin|izin|absen(?:si)?)\b|\(?\s*pot\.?\s*(?:ijin|izin|absen(?:si)?)\b|\bpot(?:ongan)?[\s./-]*(?:absen(?:si)?|alpha|mangkir|ijin|izin)\b|\b(?:absen|absensi|alpha|mangkir)\b/i.test(
      lower
    )
  ) {
    return 'canonical:absensi';
  }
  if (/\b(?:ewa|wagely|earned\s*wage(?:\s*access)?)\b/i.test(lower)) {
    return 'canonical:ewa';
  }
  if (
    !/(?:lembur|overtime|bonus|thr|insentif|potongan|absen|ijin|izin|transport|makan)/i.test(
      lower
    ) &&
    !/^\s*by\.?\s+upah\b/i.test(lower) &&
    /(?:\b(?:gaji|upah)\b[\s(/&-]*\b(?:pokok|sdm(?:\s*proyek)?|bulanan|utama|tetap|dasar)\b|^(?:gaji|upah)(?:\s*[\/&]\s*(?:gaji|upah))?(?:\s*\([^)]*\))?$|basic\s*(?:salary|pay|wage))/i.test(
      lower
    )
  ) {
    return 'canonical:gaji_pokok';
  }
  if (
    /\btransport(?:asi)?\b/i.test(lower) &&
    !/potongan|absen|lembur/i.test(lower)
  ) {
    return 'canonical:transport';
  }
  if (
    /\b(?:upah\s*lembur|tunjangan\s*lembur(?:\s*(?:tagih|non[\s-]*tagih))?|lembur\s*(?:tagih|non[\s-]*tagih|terhitung\s*otomatis))\b/i.test(
      lower
    )
  ) {
    return 'canonical:lembur';
  }
  if (/\bdenda\s*pajak\b/i.test(lower)) {
    return 'canonical:denda_pajak';
  }
  if (/(?:pph\s*21|\bpph\b|^pajak$|\bpotongan\s*pajak\b)/i.test(lower) && !/tunjangan|ditanggung/i.test(lower)) {
    return 'canonical:pph21';
  }
  if (/jht/i.test(lower) && /(?:perusahaan|3[.,]7|prsh)/i.test(lower)) {
    return /potongan/i.test(lower) ? 'canonical:pot_bpjs_jht_prsh' : 'canonical:bpjs_jht_prsh';
  }
  if (/\bjkk\b/i.test(lower)) {
    return /potongan/i.test(lower) ? 'canonical:pot_bpjs_jkk_prsh' : 'canonical:bpjs_jkk_prsh';
  }
  if (/\bjkm\b/i.test(lower)) {
    return /potongan/i.test(lower) ? 'canonical:pot_bpjs_jkm_prsh' : 'canonical:bpjs_jkm_prsh';
  }
  if (/(?:\bjp\b|jaminan\s*pensiun)/i.test(lower) && /(?:perusahaan|\b2\b|prsh)/i.test(lower)) {
    return /potongan/i.test(lower) ? 'canonical:pot_bpjs_jp_prsh' : 'canonical:bpjs_jp_prsh';
  }
  if (/(?:\bkes\b|kesehatan)/i.test(lower) && /(?:perusahaan|kes\s*c|\b4\b|prsh)/i.test(lower)) {
    return /potongan/i.test(lower) ? 'canonical:pot_bpjs_kes_prsh' : 'canonical:bpjs_kes_prsh';
  }
  if (
    /\bjht\s*1\b|(?:jaminan\s*pensiun|\bjp\b).*(?:1%|karyawan)|(?:iuran|potongan)\s*(?:bpjs\s*)?(?:jaminan\s*pensiun|\bjp\b)\b/i.test(
      lower
    )
  ) {
    return 'canonical:bpjs_jp_emp';
  }
  if (
    /\bjht\s*2\b|\bjht\b.*(?:2%|karyawan)|(?:iuran|potongan)\s*(?:bpjs\s*)?jht\b/i.test(
      lower
    )
  ) {
    return 'canonical:bpjs_jht_emp';
  }
  if (
    /(?:kesehatan|\bkes\s*e\b|\bkes\b.*\b1%|\bjkn\b)/i.test(lower) &&
    !/perusahaan|\b4\b|kes\s*c/i.test(lower)
  ) {
    return 'canonical:bpjs_kes_emp';
  }
  return null;
}

function labelSimilarityScore(a: string, b: string): number {
  const na = a.toLowerCase().trim();
  const nb = b.toLowerCase().trim();
  if (na === nb) return 100;

  const tagA = getCanonicalComparisonTag(a);
  const tagB = getCanonicalComparisonTag(b);
  if (tagA && tagB && tagA === tagB) return 90;

  if (na.includes(nb) || nb.includes(na)) return 80;

  const ta = tokenizeLabel(a);
  const tb = new Set(tokenizeLabel(b));
  if (ta.length === 0 || tb.size === 0) return 0;

  let overlap = 0;
  ta.forEach((tok) => {
    if (tb.has(tok)) overlap += 1;
  });
  return overlap > 0 ? Math.round((overlap / Math.max(ta.length, tb.size)) * 70) : 0;
}

interface RawBucketEntry {
  id: string;
  label: string;
  amount: number;
  metaNote?: string;
}

function pairBucketItems(
  bucket: ComparisonBucketKey,
  appEntries: RawBucketEntry[],
  hrEntries: HrPayslipLineItem[]
): ComparisonSubItemPair[] {
  // Combine split HR overtime lines (e.g. Tunjangan Lembur Tagih + Tunjangan Lembur Non Tagih)
  // so their summed amount pairs directly against the app's Upah Lembur.
  if (bucket === 'lembur' && appEntries.length === 1 && hrEntries.length > 1) {
    const appEntry = appEntries[0];
    const totalHrAmount = hrEntries.reduce((sum, item) => sum + item.amount, 0);
    const diff = totalHrAmount - appEntry.amount;
    const hrBreakdown = hrEntries
      .map((item) => `${item.label}: ${formatIDR(item.amount)}`)
      .join(' + ');
    const combinedNote = [appEntry.metaNote, hrBreakdown]
      .filter(Boolean)
      .join(' · ');

    return [
      {
        id: `${bucket}-${appEntry.id}-combined-hr`,
        label: appEntry.label,
        metaNote: combinedNote || undefined,
        appLabel: appEntry.label,
        hrLabel: hrEntries.map((item) => item.label).join(' + '),
        appAmount: appEntry.amount,
        hrAmount: totalHrAmount,
        diff,
        status: diff === 0 ? 'match' : diff > 0 ? 'hr_higher' : 'hr_lower',
      },
    ];
  }

  let normalizedHrEntries = hrEntries;
  if (bucket === 'lembur' && appEntries.length > 1 && hrEntries.length > 1) {
    const tagihItems = hrEntries.filter((h) =>
      /lembur.*(?:tagih|non[\s-]*tagih)/i.test(h.label)
    );
    const hasAppTagihSplit = appEntries.some((a) =>
      /tagih|non[\s-]*tagih/i.test(a.label)
    );
    if (tagihItems.length >= 2 && !hasAppTagihSplit) {
      const tagihIds = new Set(tagihItems.map((t) => t.id));
      const combinedTagih: HrPayslipLineItem = {
        id: `combined-lembur-tagih-${tagihItems[0].id}`,
        label: tagihItems.map((t) => t.label).join(' + '),
        amount: tagihItems.reduce((sum, t) => sum + t.amount, 0),
        bucket: 'lembur',
        side: 'income',
      };
      normalizedHrEntries = [
        combinedTagih,
        ...hrEntries.filter((h) => !tagihIds.has(h.id)),
      ];
    }
  }

  const usedHrIds = new Set<string>();
  const pairs: ComparisonSubItemPair[] = [];

  appEntries.forEach((appEntry) => {
    let bestHr: HrPayslipLineItem | null = null;
    let bestScore = -1;

    normalizedHrEntries.forEach((hrEntry) => {
      if (usedHrIds.has(hrEntry.id)) return;
      const score =
        labelSimilarityScore(appEntry.label, hrEntry.label) +
        (appEntry.amount === hrEntry.amount ? 10 : 0);
      if (score > bestScore && score >= 25) {
        bestScore = score;
        bestHr = hrEntry;
      }
    });

    // If single app entry and single remaining HR entry inside same specific bucket, pair directly
    if (!bestHr && appEntries.length === 1) {
      const remainingHr = normalizedHrEntries.filter((h) => !usedHrIds.has(h.id));
      if (remainingHr.length === 1) {
        bestHr = remainingHr[0];
      }
    }

    if (bestHr) {
      usedHrIds.add(bestHr.id);
      const diff = bestHr.amount - appEntry.amount;
      pairs.push({
        id: `${bucket}-${appEntry.id}-${bestHr.id}`,
        label: appEntry.label,
        metaNote: appEntry.metaNote,
        appLabel: appEntry.label,
        hrLabel: bestHr.label,
        appAmount: appEntry.amount,
        hrAmount: bestHr.amount,
        diff,
        status:
          diff === 0 ? 'match' : diff > 0 ? 'hr_higher' : 'hr_lower',
      });
    } else {
      pairs.push({
        id: `${bucket}-app-${appEntry.id}`,
        label: appEntry.label,
        metaNote: appEntry.metaNote,
        appLabel: appEntry.label,
        appAmount: appEntry.amount,
        hrAmount: 0,
        diff: -appEntry.amount,
        status: 'only_app',
      });
    }
  });

  normalizedHrEntries.forEach((hrEntry) => {
    if (usedHrIds.has(hrEntry.id)) return;
    pairs.push({
      id: `${bucket}-hr-${hrEntry.id}`,
      label: hrEntry.label,
      hrLabel: hrEntry.label,
      appAmount: 0,
      hrAmount: hrEntry.amount,
      diff: hrEntry.amount,
      status: hrEntry.amount === 0 ? 'match' : 'only_hr',
    });
  });

  return pairs;
}

export function computePayslipComparison(
  appSource: NormalizedAppSource,
  hrData: HrPayslipData
): PayslipComparisonSummary {
  const normalizedHrData = reconcileHrPayslipItems(hrData);
  const appBuckets: Record<ComparisonBucketKey, number> = {
    gaji_pokok: 0,
    tunjangan: 0,
    lembur: 0,
    bonus: 0,
    tunjangan_perusahaan: 0,
    potongan_bpjs_karyawan: 0,
    potongan_bpjs_kes: 0,
    potongan_bpjs_jht: 0,
    potongan_bpjs_jp: 0,
    potongan_pph21: 0,
    potongan_perusahaan: 0,
    potongan_absensi_lainnya: 0,
  };

  const appBucketEntries: Record<ComparisonBucketKey, RawBucketEntry[]> = {
    gaji_pokok: [],
    tunjangan: [],
    lembur: [],
    bonus: [],
    tunjangan_perusahaan: [],
    potongan_bpjs_karyawan: [],
    potongan_bpjs_kes: [],
    potongan_bpjs_jht: [],
    potongan_bpjs_jp: [],
    potongan_pph21: [],
    potongan_perusahaan: [],
    potongan_absensi_lainnya: [],
  };

  appSource.items.forEach((item) => {
    if (!item.enabled) return;
    let bucket: ComparisonBucketKey = 'bonus';
    if (item.category === 'gaji') bucket = 'gaji_pokok';
    else if (item.category === 'tunjangan') bucket = 'tunjangan';
    else if (item.category === 'lembur') bucket = 'lembur';
    else if (item.category === 'tunjangan_perusahaan') {
      bucket = 'tunjangan_perusahaan';
    }

    appBuckets[bucket] += item.amount;

    let metaNote = item.notes;
    if (item.isAutoOvertime) {
      metaNote = `${appSource.overtimeHours} jam · ${appSource.overtimeConversionHours} jam konv × ${formatIDR(appSource.overtimeHourlyRate)}/jam`;
    }

    appBucketEntries[bucket].push({
      id: item.id,
      label: item.name,
      amount: Math.round(item.amount),
      metaNote,
    });
  });

  appSource.deductions.forEach((ded) => {
    if (!ded.enabled) return;
    const amt = calculateDeductionAmount(
      ded,
      appSource.baseSalary,
      appSource.fixedBase,
      appSource.taxableBruto
    );
    if (amt <= 0 && ded.type === 'absence_daily') return;
    const b = classifyAppDeductionBucket(ded);
    appBuckets[b] += amt;

    let metaNote: string | undefined;
    if (ded.type === 'pph21_ptkp') {
      const info = getPPh21TERInfo(ded.ptkpStatus ?? 'TK/0', appSource.taxableBruto);
      metaNote = `${info.ptkp} · TER Kat. ${info.terCategory} (${String(info.ratePct).replace('.', ',')}%)`;
    } else if (ded.type === 'absence_daily') {
      const paidLeave = Math.max(0, ded.paidLeaveDays ?? 0);
      metaNote = `${ded.absenceDays ?? 0} hr unpaid${
        paidLeave > 0 ? ` · ${paidLeave} hr cuti dibayar` : ''
      } ÷ ${ded.workDaysPerMonth ?? 21} hari kerja`;
    } else if (ded.type === 'percentage') {
      metaNote = `${ded.value}% dari ${
        ded.basis === 'gaji_pokok'
          ? 'Gaji Pokok'
          : ded.basis === 'gaji_dan_transport'
          ? 'Gaji + Transport Utuh'
          : ded.basis === 'gaji_tetap'
          ? 'Gaji Tetap'
          : 'Bruto'
      }`;
    }

    appBucketEntries[b].push({
      id: ded.id,
      label: ded.name,
      amount: Math.round(amt),
      metaNote,
    });
  });

  const hrBuckets: Record<ComparisonBucketKey, number> = {
    gaji_pokok: 0,
    tunjangan: 0,
    lembur: 0,
    bonus: 0,
    tunjangan_perusahaan: 0,
    potongan_bpjs_karyawan: 0,
    potongan_bpjs_kes: 0,
    potongan_bpjs_jht: 0,
    potongan_bpjs_jp: 0,
    potongan_pph21: 0,
    potongan_perusahaan: 0,
    potongan_absensi_lainnya: 0,
  };

  const hrBucketEntries: Record<ComparisonBucketKey, HrPayslipLineItem[]> = {
    gaji_pokok: [],
    tunjangan: [],
    lembur: [],
    bonus: [],
    tunjangan_perusahaan: [],
    potongan_bpjs_karyawan: [],
    potongan_bpjs_kes: [],
    potongan_bpjs_jht: [],
    potongan_bpjs_jp: [],
    potongan_pph21: [],
    potongan_perusahaan: [],
    potongan_absensi_lainnya: [],
  };

  normalizedHrData.items.forEach((item) => {
    const normalizedBucket = normalizeComparisonBucket(item.bucket);
    hrBuckets[normalizedBucket] += item.amount;
    hrBucketEntries[normalizedBucket].push({
      ...item,
      bucket: normalizedBucket,
    });
  });

  const hrItemsIncomeTotal =
    hrBuckets.gaji_pokok +
    hrBuckets.tunjangan +
    hrBuckets.lembur +
    hrBuckets.bonus +
    hrBuckets.tunjangan_perusahaan;
  const hrItemsDeductionTotal =
    hrBuckets.potongan_bpjs_karyawan +
    hrBuckets.potongan_bpjs_kes +
    hrBuckets.potongan_bpjs_jht +
    hrBuckets.potongan_bpjs_jp +
    hrBuckets.potongan_pph21 +
    hrBuckets.potongan_perusahaan +
    hrBuckets.potongan_absensi_lainnya;

  const hrBruto = hrData.useManualSummaryOverride
    ? hrData.manualBrutoOverride ?? hrItemsIncomeTotal
    : hrData.parsedSummaryBruto ?? hrItemsIncomeTotal;

  const hrDeductions = hrData.useManualSummaryOverride
    ? hrData.manualDeductionsOverride ?? hrItemsDeductionTotal
    : hrData.parsedSummaryDeductions ?? hrItemsDeductionTotal;

  const hrNetto = hrData.useManualSummaryOverride
    ? hrData.manualNettoOverride ?? Math.max(0, hrBruto - hrDeductions)
    : hrData.parsedSummaryNetto ?? Math.max(0, hrBruto - hrDeductions);

  const hasOvertimeActivity =
    appBuckets.lembur > 0 ||
    hrBuckets.lembur > 0 ||
    appSource.overtimeHours > 0 ||
    (hrData.detectedOvertimeHours ?? 0) > 0 ||
    (hrData.overtimeRows?.length ?? 0) > 0;

  const rows: ComparisonBucketRow[] = BUCKET_ORDER.filter(
    (b) =>
      appBuckets[b] > 0 ||
      hrBuckets[b] > 0 ||
      (b === 'lembur' && hasOvertimeActivity) ||
      b === 'gaji_pokok'
  ).map((b) => {
    const appAmount = Math.round(appBuckets[b]);
    const hrAmount = Math.round(hrBuckets[b]);
    const diff = hrAmount - appAmount;
    const meta = COMPARISON_BUCKET_META[b];

    let status: ComparisonBucketRow['status'] = 'match';
    if (diff === 0) status = 'match';
    else if (appAmount === 0 && hrAmount > 0) status = 'only_hr';
    else if (hrAmount === 0 && appAmount > 0) status = 'only_app';
    else if (diff > 0) status = 'hr_higher';
    else status = 'hr_lower';

    return {
      bucket: b,
      label: meta.label,
      side: meta.side,
      appAmount,
      hrAmount,
      diff,
      status,
      detailPairs: pairBucketItems(b, appBucketEntries[b], hrBucketEntries[b]),
    };
  });

  // Build Detailed Overtime Comparison
  const appOtPay = Math.round(appBuckets.lembur);
  const hrOtPay = Math.round(hrBuckets.lembur);
  const payDiff = hrOtPay - appOtPay;

  const hrDurationHours =
    hrData.manualOvertimeHoursOverride !== undefined &&
    hrData.manualOvertimeHoursOverride !== null
      ? hrData.manualOvertimeHoursOverride
      : hrData.detectedOvertimeHours ?? null;

  const hrConversionHours =
    hrData.manualOvertimeConversionOverride !== undefined &&
    hrData.manualOvertimeConversionOverride !== null
      ? hrData.manualOvertimeConversionOverride
      : hrData.detectedOvertimeConversionHours ?? null;

  const hrHourlyRateRaw =
    hrData.manualOvertimeRateOverride !== undefined &&
    hrData.manualOvertimeRateOverride !== null
      ? hrData.manualOvertimeRateOverride
      : hrData.detectedOvertimeHourlyRate ??
        (hrOtPay > 0 && hrConversionHours && hrConversionHours > 0
          ? Math.round(hrOtPay / hrConversionHours)
          : null);

  const durationDiff =
    hrDurationHours !== null
      ? Number((hrDurationHours - appSource.overtimeHours).toFixed(2))
      : null;
  const conversionDiff =
    hrConversionHours !== null
      ? Number((hrConversionHours - appSource.overtimeConversionHours).toFixed(2))
      : null;
  const hourlyRateDiff =
    hrHourlyRateRaw !== null
      ? Math.round(hrHourlyRateRaw - appSource.overtimeHourlyRate)
      : null;

  let rateVarianceImpact: number | null = null;
  let hoursVarianceImpact: number | null = null;
  if (
    hrHourlyRateRaw !== null &&
    hrConversionHours !== null &&
    appSource.overtimeConversionHours > 0
  ) {
    rateVarianceImpact = Math.round(
      (hrHourlyRateRaw - appSource.overtimeHourlyRate) * hrConversionHours
    );
    hoursVarianceImpact = Math.round(
      (hrConversionHours - appSource.overtimeConversionHours) *
        appSource.overtimeHourlyRate
    );
  }

  let diagnosisText = 'Upah lembur antara aplikasi dan slip HR sudah cocok.';
  if (appOtPay === 0 && hrOtPay === 0) {
    diagnosisText = 'Tidak ada catatan atau nominal upah lembur pada periode ini.';
  } else if (payDiff !== 0) {
    if (appOtPay === 0 && hrOtPay > 0) {
      diagnosisText = `Slip HR mencatat upah lembur ${formatIDR(hrOtPay)}, sedangkan di aplikasi belum ada data lembur aktif.`;
    } else if (hrOtPay === 0 && appOtPay > 0) {
      diagnosisText = `Aplikasi menghitung upah lembur ${formatIDR(appOtPay)} (${appSource.overtimeHours} jam), namun tidak ditemukan pada slip HR.`;
    } else {
      const reasons: string[] = [];
      if (hourlyRateDiff !== null && Math.abs(hourlyRateDiff) >= 50) {
        reasons.push(
          `tarif per jam berbeda (${hourlyRateDiff > 0 ? '+' : '-'}${formatIDR(Math.abs(hourlyRateDiff))}/jam)`
        );
      }
      if (conversionDiff !== null && Math.abs(conversionDiff) >= 0.1) {
        reasons.push(
          `jam konversi PP 35/2021 berbeda (${conversionDiff > 0 ? '+' : ''}${conversionDiff} jam)`
        );
      } else if (durationDiff !== null && Math.abs(durationDiff) >= 0.1) {
        reasons.push(
          `durasi jam lembur berbeda (${durationDiff > 0 ? '+' : ''}${durationDiff} jam)`
        );
      }
      if (reasons.length > 0) {
        diagnosisText = `Selisih upah lembur (${payDiff > 0 ? '+' : '-'}${formatIDR(Math.abs(payDiff))}) disebabkan oleh ${reasons.join(' dan ')}.`;
      } else {
        diagnosisText = `Terdapat selisih upah lembur sebesar ${payDiff > 0 ? '+' : '-'}${formatIDR(Math.abs(payDiff))}. Isi jam konversi atau tarif HR di bawah untuk mendiagnosis penyebabnya.`;
      }
    }
  }

  // Match per-date overtime logs
  const hrOtRows = hrData.overtimeRows ?? [];
  const usedHrOtIds = new Set<string>();
  const matchedRows: MatchedOvertimeDateRow[] = [];

  appSource.overtimeRows.forEach((appRow, idx) => {
    const matchedHr = appRow.date
      ? hrOtRows.find(
          (hrRow) => !usedHrOtIds.has(hrRow.id) && hrRow.normalizedDate === appRow.date
        )
      : undefined;

    if (matchedHr) {
      usedHrOtIds.add(matchedHr.id);
    }

    const hrAmt = matchedHr?.amount ?? 0;
    matchedRows.push({
      key: `ot-match-${appRow.id}-${idx}`,
      dateLabel: appRow.formattedDate,
      normalizedDate: appRow.date || `idx-${idx}`,
      appShiftLabel: appRow.shiftLabel,
      appWorkHours: appRow.workHours,
      appDuration: appRow.durationHours,
      appConversion: appRow.conversionHours,
      appAmount: appRow.amount,
      hrLabel: matchedHr?.label,
      hrWorkHours: matchedHr?.workHours,
      hrDuration: matchedHr?.durationHours ?? null,
      hrConversion: matchedHr?.conversionHours ?? null,
      hrAmount: hrAmt,
      diff: hrAmt - appRow.amount,
    });
  });

  hrOtRows.forEach((hrRow, idx) => {
    if (usedHrOtIds.has(hrRow.id)) return;
    matchedRows.push({
      key: `ot-hr-only-${hrRow.id}-${idx}`,
      dateLabel: hrRow.dateText,
      normalizedDate: hrRow.normalizedDate || `zz-${idx}`,
      appDuration: null,
      appConversion: null,
      appAmount: 0,
      hrLabel: hrRow.label,
      hrWorkHours: hrRow.workHours,
      hrDuration: hrRow.durationHours,
      hrConversion: hrRow.conversionHours,
      hrAmount: hrRow.amount,
      diff: hrRow.amount,
    });
  });

  matchedRows.sort((a, b) => a.normalizedDate.localeCompare(b.normalizedDate));

  const matchedCount = rows.filter((r) => r.diff === 0).length;
  const discrepancyCount = rows.filter(
    (r) =>
      r.diff !== 0 &&
      r.bucket !== 'tunjangan_perusahaan' &&
      r.bucket !== 'potongan_perusahaan'
  ).length;

  const companyBpjsNoteNeeded =
    (appBuckets.tunjangan_perusahaan > 0 && hrBuckets.tunjangan_perusahaan === 0) ||
    (appBuckets.potongan_perusahaan > 0 && hrBuckets.potongan_perusahaan === 0);

  const topCauses = rows
    .filter(
      (r) =>
        r.diff !== 0 &&
        r.bucket !== 'tunjangan_perusahaan' &&
        r.bucket !== 'potongan_perusahaan'
    )
    .map((r) => ({
      label: r.label,
      impactOnNetto: r.side === 'income' ? r.diff : -r.diff,
    }))
    .sort((a, b) => Math.abs(b.impactOnNetto) - Math.abs(a.impactOnNetto))
    .slice(0, 4);

  return {
    rows,
    overtimeDetail: {
      appPay: appOtPay,
      appPayAuto: appSource.overtimePayAuto,
      appPayManual: appSource.overtimePayManual,
      hrPay: hrOtPay,
      payDiff,
      appDurationHours: appSource.overtimeHours,
      hrDurationHours,
      durationDiff,
      appConversionHours: appSource.overtimeConversionHours,
      hrConversionHours,
      conversionDiff,
      appHourlyRate: appSource.overtimeHourlyRate,
      hrHourlyRate: hrHourlyRateRaw,
      hourlyRateDiff,
      appDivisor: appSource.overtimeDivisor,
      appRowCount: appSource.overtimeRows.length,
      hrRowCount: hrOtRows.length,
      rateVarianceImpact,
      hoursVarianceImpact,
      diagnosisText,
      matchedRows,
    },
    appBruto: appSource.totalBruto,
    appDeductions: appSource.totalDeductions,
    appNetto: appSource.totalNetto,
    hrBruto,
    hrDeductions,
    hrNetto,
    brutoDiff: hrBruto - appSource.totalBruto,
    deductionsDiff: hrDeductions - appSource.totalDeductions,
    nettoDiff: hrNetto - appSource.totalNetto,
    matchedCount,
    discrepancyCount,
    companyBpjsNoteNeeded,
    topCauses,
  };
}

export function reconcileHrPayslipItems(data: HrPayslipData): HrPayslipData {
  if (!Array.isArray(data.items) || data.items.length === 0) return data;
  let changed = false;

  const filtered = data.items.filter((item) => {
    if (item.id.startsWith('hr-custom-')) return true;
    const lower = item.label.toLowerCase().trim();
    const isClearIdMetadata =
      /^(?:nik|nip|npwp|no\.?\s*(?:rek(?:ening)?|slip|induk|bpjs|kpj|jkn|ktp|acc(?:ount)?)|rekening|employee\s*id|id\s*karyawan)\b/i.test(
        lower
      );
    if (isClearIdMetadata) {
      changed = true;
      return false;
    }
    return true;
  });

  const nextItems = filtered.map((item) => {
    const normalizedBucket = normalizeComparisonBucket(item.bucket);
    let workingItem =
      normalizedBucket !== item.bucket
        ? ((changed = true), { ...item, bucket: normalizedBucket })
        : item;

    if (workingItem.id.startsWith('hr-custom-')) return workingItem;

    const lower = workingItem.label.toLowerCase().trim();
    const matchesExplicitRule =
      /\(\s*pot(?:ongan)?[\s./-]*(?:ijin|izin|absen(?:si)?)\b|\(?\s*pot\.?\s*(?:ijin|izin|absen(?:si)?)\b|\bpot(?:ongan)?[\s./-]*(?:absen(?:si)?|alpha|mangkir|ijin|izin)\b/i.test(
        lower
      ) ||
      /^\s*by\.?\s+upah\b/i.test(lower) ||
      /(?:\b(?:gaji|upah)\b[\s(/&-]*\b(?:pokok|sdm(?:\s*proyek)?|bulanan|utama|tetap|dasar)\b|^(?:gaji|upah)(?:\s*[\/&]\s*(?:gaji|upah))?(?:\s*\([^)]*\))?$)/i.test(
        lower
      ) ||
      /\b(?:uang|tunjangan)\s*transport(?:asi)?\b/i.test(lower) ||
      /\blembur(?:\s*(?:tagih|non[\s-]*tagih))?\b/i.test(lower) ||
      /(?:pajak|pph).*ditanggung\s*perusahaan/i.test(lower) ||
      /\b(?:potongan|bpjs|jht|jkk|jkm|jp|kes\s*[ce]|ewa|wagely|denda\s*pajak|pph|pajak)\b/i.test(
        lower
      );

    if (!matchesExplicitRule) return workingItem;

    const inferredContext: 'income' | 'deduction' | 'neutral' =
      workingItem.side === 'deduction' ||
      /^\s*(?:potongan|by\.?\s+upah)\b|\b(?:ewa|wagely|denda\s*pajak|pot\.?\s*(?:ijin|izin|absen))\b/i.test(
        lower
      )
        ? 'deduction'
        : workingItem.side === 'income'
        ? 'income'
        : 'neutral';

    const reclassified = classifyPayslipLine(workingItem.label, false, inferredContext);
    if (
      workingItem.bucket !== reclassified.bucket ||
      workingItem.side !== reclassified.side
    ) {
      changed = true;
      workingItem = {
        ...workingItem,
        bucket: reclassified.bucket,
        side: reclassified.side,
      };
    }
    return workingItem;
  });

  return changed ? { ...data, items: nextItems } : data;
}
