import { jsPDF } from 'jspdf';
import {
  DeductionItem,
  IncomeCategory,
  IncomeItem,
  OvertimeConfig,
  PayslipProfile,
} from '../types/income';
import {
  OVERTIME_SHIFT_PRESETS,
  calculateDeductionAmount,
  calculateOvertimeBreakdown,
  formatIDR,
  formatShortExcelDate,
  getPPh21TERInfo,
} from './formatters';
import {
  DownloadBlobResult,
  printJsPdfDocument,
  saveJsPdfDocument,
} from './nativeFileDownload';
import { registerAppFontInPdf } from './pdfFonts';

export interface PayslipPdfInput {
  periodLabel: string;
  monthKey: string;
  profile: PayslipProfile;
  items: IncomeItem[];
  deductions: DeductionItem[];
  overtimeConfig: OvertimeConfig;
  byCategory: Record<IncomeCategory, number>;
  baseSalary: number;
  fixedAllowances: number;
  fixedBase: number;
  totalBruto: number;
  taxableBruto: number;
  totalDeductions: number;
  totalNetto: number;
  holidayDates?: Set<string>;
}

async function buildPayslipPdfDoc(input: PayslipPdfInput): Promise<{
  doc: jsPDF;
  fileName: string;
  jobName: string;
}> {
  const {
    periodLabel,
    monthKey,
    profile,
    items,
    deductions,
    overtimeConfig,
    byCategory,
    baseSalary,
    fixedAllowances,
    fixedBase,
    totalBruto,
    taxableBruto,
    totalDeductions,
    totalNetto,
    holidayDates,
  } = input;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  const pdfFont = await registerAppFontInPdf(doc);

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 14;
  const usableWidth = pageWidth - marginX * 2; // 182mm

  const activeItems = items.filter((i) => i.enabled && !i.isAutoOvertime);
  const primaryItems = activeItems.filter(
    (i) => i.category !== 'tunjangan_perusahaan'
  );
  const companyBenefitItems = activeItems.filter(
    (i) => i.category === 'tunjangan_perusahaan'
  );

  const primaryTotal =
    byCategory.gaji + byCategory.tunjangan + byCategory.bonus + byCategory.lainnya;
  const companyBenefitTotal = byCategory.tunjangan_perusahaan;

  const activeDeductions = deductions.filter((d) => d.enabled);
  const companyDeductions = activeDeductions.filter(
    (d) => d.roleGroup === 'perusahaan'
  );
  const employeeDeductions = activeDeductions.filter(
    (d) => d.roleGroup !== 'perusahaan'
  );

  const periodYear = Number(monthKey.slice(0, 4)) || 2026;

  const companyDedTotal = companyDeductions.reduce(
    (sum, d) =>
      sum +
      calculateDeductionAmount(d, baseSalary, fixedBase, taxableBruto, periodYear),
    0
  );
  const employeeDedTotal = employeeDeductions.reduce(
    (sum, d) =>
      sum +
      calculateDeductionAmount(d, baseSalary, fixedBase, taxableBruto, periodYear),
    0
  );

  const pphItem = deductions.find((d) => d.type === 'pph21_ptkp' && d.enabled);
  const pphInfo = pphItem
    ? getPPh21TERInfo(pphItem.ptkpStatus ?? 'TK/0', taxableBruto, periodYear)
    : null;
  const pphPctItem = !pphInfo
    ? deductions.find((d) => d.id === 'ded-pph21' && d.enabled)
    : null;

  const overtimeResult = calculateOvertimeBreakdown(
    baseSalary,
    fixedAllowances,
    overtimeConfig,
    holidayDates
  );

  const printDateStr = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  const slipRef = `SLIP-${monthKey.replace('-', '')}`;

  // Top sky-blue accent bar
  doc.setFillColor(2, 132, 199); // sky-600
  doc.rect(0, 0, pageWidth, 3, 'F');

  // Header band
  doc.setFillColor(240, 249, 255); // sky-50
  doc.setDrawColor(186, 230, 253); // sky-200
  doc.roundedRect(marginX, 10, usableWidth, 24, 2.5, 2.5, 'FD');

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(13);
  doc.setTextColor(12, 74, 110); // sky-900
  doc.text(
    (profile.companyName.trim() || 'SLIP GAJI KARYAWAN').toUpperCase(),
    marginX + 5,
    18.5
  );

  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(3, 105, 161); // sky-700
  doc.text('RINCIAN PENDAPATAN & POTONGAN BULANAN', marginX + 5, 24.5);
  doc.text(
    `Periode: ${periodLabel}   |   No. Slip: ${slipRef}`,
    marginX + 5,
    29.5
  );

  // Right header metadata
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(2, 132, 199); // sky-600
  doc.text(`Periode ${periodLabel}`, pageWidth - marginX - 5, 18.5, {
    align: 'right',
  });
  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Dicetak: ${printDateStr}`, pageWidth - marginX - 5, 24, {
    align: 'right',
  });
  if (pphInfo) {
    doc.text(
      `PTKP: ${pphInfo.ptkp} (TER Kategori ${pphInfo.terCategory})`,
      pageWidth - marginX - 5,
      29.5,
      { align: 'right' }
    );
  }

  let cursorY = 39;

  // Optional Employee Identity Box
  const identityFields = [
    { label: 'Nama Karyawan', value: profile.employeeName.trim() },
    { label: 'NIK / ID', value: profile.employeeId.trim() },
    { label: 'Jabatan', value: profile.jobTitle.trim() },
    { label: 'Departemen', value: profile.department.trim() },
  ].filter((f) => f.value.length > 0);

  if (identityFields.length > 0) {
    const rowsNeeded = Math.ceil(identityFields.length / 2);
    const boxH = 8 + rowsNeeded * 6;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, cursorY, usableWidth, boxH, 2, 2, 'FD');

    identityFields.forEach((field, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = marginX + 5 + col * (usableWidth / 2);
      const y = cursorY + 7 + row * 6;

      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(`${field.label}:`, x, y);

      doc.setFont(pdfFont, 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(field.value, x + 28, y);
    });

    cursorY += boxH + 5;
  }

  // Executive 3-Metric Summary Strip
  const cardGap = 4;
  const cardW = (usableWidth - cardGap * 2) / 3;
  const cardH = 19;

  // Card 1: Bruto
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, cursorY, cardW, cardH, 2, 2, 'FD');
  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Pendapatan Kotor (Bruto)', marginX + 4, cursorY + 6.5);
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(formatIDR(totalBruto), marginX + 4, cursorY + 13.8);

  // Card 2: Total Deductions
  const card2X = marginX + cardW + cardGap;
  doc.setFillColor(255, 241, 242); // rose-50
  doc.setDrawColor(254, 205, 211); // rose-200
  doc.roundedRect(card2X, cursorY, cardW, cardH, 2, 2, 'FD');
  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(159, 18, 57);
  doc.text('Total Potongan & Pajak', card2X + 4, cursorY + 6.5);
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(190, 18, 60);
  doc.text(
    totalDeductions > 0 ? `-${formatIDR(totalDeductions)}` : formatIDR(0),
    card2X + 4,
    cursorY + 13.8
  );

  // Card 3: Take-Home Pay
  const card3X = card2X + cardW + cardGap;
  doc.setFillColor(224, 242, 254); // sky-100
  doc.setDrawColor(125, 211, 252); // sky-300
  doc.roundedRect(card3X, cursorY, cardW, cardH, 2, 2, 'FD');
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(3, 105, 161); // sky-700
  doc.text('GAJI BERSIH (TAKE-HOME PAY)', card3X + 4, cursorY + 6.5);
  doc.setFontSize(12);
  doc.setTextColor(12, 74, 110); // sky-900
  doc.text(formatIDR(totalNetto), card3X + 4, cursorY + 14);

  cursorY += cardH + 6;

  // Two-column Ledger: Left = Pemasukan, Right = Potongan & Pajak
  const colGap = 6;
  const colW = (usableWidth - colGap) / 2; // 88mm each
  const leftX = marginX;
  const rightX = marginX + colW + colGap;

  interface LedgerRow {
    kind: 'subhead' | 'item' | 'subtotal';
    label: string;
    amountText: string;
    tone?: 'sky' | 'rose' | 'neutral';
  }

  const incomeRows: LedgerRow[] = [];
  if (primaryItems.length > 0) {
    incomeRows.push({
      kind: 'subhead',
      label: 'Gaji Pokok & Tunjangan',
      amountText: formatIDR(primaryTotal),
      tone: 'neutral',
    });
    primaryItems.forEach((item) => {
      incomeRows.push({
        kind: 'item',
        label: item.name,
        amountText: formatIDR(item.amount),
      });
    });
  }
  if (companyBenefitItems.length > 0) {
    incomeRows.push({
      kind: 'subhead',
      label: 'Tunjangan Perusahaan (BPJS)',
      amountText: formatIDR(companyBenefitTotal),
      tone: 'sky',
    });
    companyBenefitItems.forEach((item) => {
      incomeRows.push({
        kind: 'item',
        label: item.name,
        amountText: formatIDR(item.amount),
      });
    });
  }
  incomeRows.push({
    kind: 'subhead',
    label: `Upah Lembur (${overtimeResult.totalDurationHours} jam)`,
    amountText: formatIDR(byCategory.lembur),
    tone: 'neutral',
  });
  incomeRows.push({
    kind: 'item',
    label: `Tarif 1/173 (${formatIDR(overtimeResult.hourlyRate)}/jam)`,
    amountText: formatIDR(byCategory.lembur),
  });

  const deductionRows: LedgerRow[] = [];
  if (companyDeductions.length > 0) {
    deductionRows.push({
      kind: 'subhead',
      label: 'BPJS Ditanggung Perusahaan',
      amountText: `-${formatIDR(companyDedTotal)}`,
      tone: 'sky',
    });
    companyDeductions.forEach((ded) => {
      const amt = calculateDeductionAmount(
        ded,
        baseSalary,
        fixedBase,
        taxableBruto,
        periodYear
      );
      deductionRows.push({
        kind: 'item',
        label: ded.name,
        amountText: `-${formatIDR(amt)}`,
        tone: 'rose',
      });
    });
  }
  if (employeeDeductions.length > 0) {
    deductionRows.push({
      kind: 'subhead',
      label: 'Potongan Karyawan & Pajak',
      amountText: `-${formatIDR(employeeDedTotal)}`,
      tone: 'neutral',
    });
    employeeDeductions.forEach((ded) => {
      const amt = calculateDeductionAmount(
        ded,
        baseSalary,
        fixedBase,
        taxableBruto,
        periodYear
      );
      if (ded.type === 'absence_daily' && amt <= 0) {
        return;
      }
      const label =
        ded.type === 'pph21_ptkp' && pphInfo
          ? `${ded.name} (${pphInfo.ptkp} · ${String(pphInfo.ratePct).replace('.', ',')}%)`
          : ded.type === 'absence_daily'
          ? `${ded.name} (${ded.absenceDays ?? 0} hari unpaid)`
          : ded.name;
      deductionRows.push({
        kind: 'item',
        label,
        amountText: `-${formatIDR(amt)}`,
        tone: 'rose',
      });
    });
  }
  if (deductionRows.length === 0) {
    deductionRows.push({
      kind: 'item',
      label: 'Tidak ada potongan aktif',
      amountText: formatIDR(0),
    });
  }

  const headerBarH = 8;
  const rowH = 5.6;
  const footerBarH = 8;
  const maxRowCount = Math.max(incomeRows.length, deductionRows.length);
  const boxTotalH = headerBarH + maxRowCount * rowH + 4 + footerBarH;

  const drawLedgerColumn = (
    x: number,
    title: string,
    rows: LedgerRow[],
    totalLabel: string,
    totalValue: string,
    accent: 'sky' | 'rose'
  ) => {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(186, 230, 253); // sky-200
    doc.roundedRect(x, cursorY, colW, boxTotalH, 2, 2, 'FD');

    // Column Header
    doc.setFillColor(240, 249, 255); // sky-50
    doc.rect(x, cursorY, colW, headerBarH, 'F');
    doc.setDrawColor(186, 230, 253);
    doc.line(x, cursorY + headerBarH, x + colW, cursorY + headerBarH);

    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(12, 74, 110); // sky-900
    doc.text(title, x + 3.5, cursorY + 5.4);

    let y = cursorY + headerBarH + 4.8;
    rows.forEach((row) => {
      if (row.kind === 'subhead') {
        doc.setFillColor(248, 250, 252);
        doc.rect(x + 1, y - 3.6, colW - 2, 4.8, 'F');
        doc.setFont(pdfFont, 'bold');
        doc.setFontSize(7.2);
        if (row.tone === 'sky') {
          doc.setTextColor(3, 105, 161);
        } else {
          doc.setTextColor(71, 85, 105);
        }
        doc.text(row.label, x + 3.5, y);
        doc.text(row.amountText, x + colW - 3.5, y, { align: 'right' });
      } else {
        doc.setFont(pdfFont, 'normal');
        doc.setFontSize(7.6);
        doc.setTextColor(51, 65, 85);
        const clipped =
          row.label.length > 34 ? `${row.label.slice(0, 32)}...` : row.label;
        doc.text(clipped, x + 3.5, y);

        doc.setFont(pdfFont, 'bold');
        if (row.tone === 'rose') {
          doc.setTextColor(190, 18, 60);
        } else {
          doc.setTextColor(15, 23, 42);
        }
        doc.text(row.amountText, x + colW - 3.5, y, { align: 'right' });
      }
      y += rowH;
    });

    // Footer Total Bar
    const footY = cursorY + boxTotalH - footerBarH;
    doc.setFillColor(
      accent === 'rose' ? 255 : 240,
      accent === 'rose' ? 241 : 249,
      accent === 'rose' ? 242 : 255
    );
    doc.rect(x, footY, colW, footerBarH, 'F');
    doc.setDrawColor(
      accent === 'rose' ? 254 : 186,
      accent === 'rose' ? 226 : 230,
      accent === 'rose' ? 226 : 253
    );
    doc.line(x, footY, x + colW, footY);

    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(totalLabel, x + 3.5, footY + 5.3);

    if (accent === 'rose') {
      doc.setTextColor(190, 18, 60);
    } else {
      doc.setTextColor(3, 105, 161);
    }
    doc.text(totalValue, x + colW - 3.5, footY + 5.3, { align: 'right' });
  };

  drawLedgerColumn(
    leftX,
    'I. RINCIAN PEMASUKAN',
    incomeRows,
    'Total Bruto',
    formatIDR(totalBruto),
    'sky'
  );

  drawLedgerColumn(
    rightX,
    'II. RINCIAN POTONGAN & PAJAK',
    deductionRows,
    'Total Potongan',
    totalDeductions > 0 ? `-${formatIDR(totalDeductions)}` : formatIDR(0),
    'rose'
  );

  cursorY += boxTotalH + 5;

  // Informative Tax & Calculation Metadata Strip
  const deductionPct =
    totalBruto > 0 ? ((totalDeductions / totalBruto) * 100).toFixed(1).replace('.', ',') : '0,0';
  const infoBoxH = 22;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(186, 230, 253);
  doc.roundedRect(marginX, cursorY, usableWidth, infoBoxH, 2, 2, 'FD');

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(12, 74, 110);
  doc.text('INFORMASI DASAR PERHITUNGAN & PAJAK', marginX + 4, cursorY + 5.5);

  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    pphInfo
      ? taxableBruto < totalBruto
        ? `Bruto Kena Pajak (TER): ${formatIDR(taxableBruto)} (di luar JHT 3,7% & JP 2% sesuai PMK 168/2023)`
        : `Bruto Kena Pajak (TER): ${formatIDR(taxableBruto)} (sesuai PP 58/2023 & PMK 168/2023)`
      : `Dasar Perhitungan Bruto: ${formatIDR(totalBruto)}`,
    marginX + 4,
    cursorY + 11.2
  );
  doc.text(
    `Tarif Lembur 1/173: ${formatIDR(overtimeResult.hourlyRate)}/jam  |  Durasi: ${overtimeResult.totalDurationHours} jam  |  Konversi PP 35/2021: ${overtimeResult.totalConversionHours} jam`,
    marginX + 4,
    cursorY + 16.5
  );

  doc.setFont(pdfFont, 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Rasio Potongan: ${deductionPct}%`,
    pageWidth - marginX - 4,
    cursorY + 11.2,
    { align: 'right' }
  );
  doc.setTextColor(3, 105, 161);
  doc.text(
    pphInfo
      ? `PPh 21: TER ${pphInfo.terCategory} (${String(pphInfo.ratePct).replace('.', ',')}%)`
      : pphPctItem
      ? `PPh 21: ${pphPctItem.value}% dari Bruto`
      : 'PPh 21: Nonaktif',
    pageWidth - marginX - 4,
    cursorY + 16.5,
    { align: 'right' }
  );

  cursorY += infoBoxH + 6;

  // III. Overtime Detail Table (if rows exist)
  if (overtimeResult.rows.length > 0) {
    const ensureSpace = (needed: number) => {
      if (cursorY + needed > pageHeight - 24) {
        doc.addPage();
        doc.setFillColor(2, 132, 199);
        doc.rect(0, 0, pageWidth, 2.5, 'F');
        cursorY = 14;
      }
    };

    ensureSpace(22);
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(12, 74, 110);
    doc.text(
      `III. RINCIAN CATATAN LEMBUR (${overtimeResult.rows.length} Catatan · ${overtimeResult.totalDurationHours} Jam)`,
      marginX,
      cursorY
    );
    cursorY += 3;

    const drawTableHeader = () => {
      doc.setFillColor(240, 249, 255);
      doc.setDrawColor(186, 230, 253);
      doc.rect(marginX, cursorY, usableWidth, 7, 'FD');
      doc.setFont(pdfFont, 'bold');
      doc.setFontSize(7.3);
      doc.setTextColor(12, 74, 110);
      doc.text('No', marginX + 3, cursorY + 4.7);
      doc.text('Tanggal & Hari', marginX + 12, cursorY + 4.7);
      doc.text('Jenis Shift', marginX + 62, cursorY + 4.7);
      doc.text('Jam Kerja', marginX + 102, cursorY + 4.7);
      doc.text('Durasi', marginX + 132, cursorY + 4.7, { align: 'right' });
      doc.text('Konversi', marginX + 150, cursorY + 4.7, { align: 'right' });
      doc.text('Upah Lembur', marginX + usableWidth - 3, cursorY + 4.7, {
        align: 'right',
      });
      cursorY += 7;
    };

    drawTableHeader();

    overtimeResult.rows.forEach(({ row, dayName, duration, conversion }, idx) => {
      if (cursorY + 6.5 > pageHeight - 22) {
        doc.addPage();
        doc.setFillColor(2, 132, 199);
        doc.rect(0, 0, pageWidth, 2.5, 'F');
        cursorY = 14;
        drawTableHeader();
      }

      const formattedDate = formatShortExcelDate(row.date);
      const preset = row.type ? OVERTIME_SHIFT_PRESETS[row.type] : null;
      const rowPay = overtimeConfig.enabled
        ? Math.round(conversion * overtimeResult.hourlyRate)
        : 0;

      doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
      doc.setDrawColor(224, 242, 254);
      doc.rect(marginX, cursorY, usableWidth, 6, 'FD');

      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(100, 116, 139);
      doc.text(String(idx + 1), marginX + 3, cursorY + 4.2);

      doc.setTextColor(15, 23, 42);
      doc.text(
        dayName ? `${dayName}, ${formattedDate}` : `Catatan #${idx + 1}`,
        marginX + 12,
        cursorY + 4.2
      );
      const shiftText = preset
        ? row.type === 'backup_man_power' && row.backupPersonName
          ? `${preset.shortCode} (${row.backupPersonName.slice(0, 18)})`
          : `${preset.shortCode} - ${preset.label}`
        : '-';
      doc.text(shiftText, marginX + 62, cursorY + 4.2);
      doc.text(
        row.startTime && row.endTime
          ? `${row.startTime} - ${row.endTime}`
          : row.type === 'overtime_holiday'
          ? 'Jam manual'
          : '-',
        marginX + 102,
        cursorY + 4.2
      );
      doc.text(`${duration} jam`, marginX + 132, cursorY + 4.2, { align: 'right' });
      doc.text(`${conversion} jam`, marginX + 150, cursorY + 4.2, {
        align: 'right',
      });

      doc.setFont(pdfFont, 'bold');
      doc.setTextColor(3, 105, 161);
      doc.text(formatIDR(rowPay), marginX + usableWidth - 3, cursorY + 4.2, {
        align: 'right',
      });

      cursorY += 6;
    });

    cursorY += 5;
  }

  // Footer & Regulatory Notes
  const footerY = Math.max(cursorY + 4, pageHeight - 24);
  doc.setDrawColor(203, 213, 225);
  doc.line(marginX, footerY, pageWidth - marginX, footerY);

  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Acuan Regulasi: PPh 21 TER (PP 58/2023 & PMK 168/2023) · Lembur (PP 35/2021) · BPJS Kes (Perpres 64/2020) · BPJS TK (PP 44-46/2015).',
    marginX,
    footerY + 5
  );
  doc.text(
    `Dokumen slip gaji digital dicetak otomatis pada ${printDateStr}.`,
    marginX,
    footerY + 9.5
  );

  const safeFilePeriod = periodLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '');
  const fileName = `slip-gaji-${safeFilePeriod || monthKey}.pdf`;
  const jobName = `Slip Gaji ${periodLabel}`;

  return { doc, fileName, jobName };
}

export async function exportPayslipPDF(
  input: PayslipPdfInput
): Promise<DownloadBlobResult> {
  const { doc, fileName, jobName } = await buildPayslipPdfDoc(input);
  return saveJsPdfDocument(doc, fileName, jobName, false);
}

export async function printPayslipPDF(
  input: PayslipPdfInput
): Promise<'printed' | 'shared' | 'cancelled'> {
  const { doc, fileName, jobName } = await buildPayslipPdfDoc(input);
  return printJsPdfDocument(doc, fileName, jobName);
}
