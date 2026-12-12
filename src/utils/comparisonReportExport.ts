import { jsPDF } from 'jspdf';
import { HrPayslipData, PayslipProfile } from '../types/income';
import { formatIDR } from './formatters';
import { NormalizedAppSource, PayslipComparisonSummary } from './hrPayslipParser';
import {
  downloadBlobFile,
  isCapacitorNative,
  saveJsPdfDocument,
} from './nativeFileDownload';

export interface ComparisonReportInput {
  periodLabel: string;
  monthKey: string;
  profile: PayslipProfile;
  appSource: NormalizedAppSource;
  hrData: HrPayslipData;
  comparison: PayslipComparisonSummary;
}

function formatSignedIDR(diff: number): string {
  if (diff === 0) return formatIDR(0);
  return `${diff > 0 ? '+' : '-'}${formatIDR(Math.abs(diff))}`;
}

function formatHoursLabel(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '-';
  const rounded = Math.round(val * 100) / 100;
  return `${Number.isInteger(rounded) ? rounded : String(rounded).replace('.', ',')} jam`;
}

function formatSignedHours(diff: number | null): string {
  if (diff === null || !Number.isFinite(diff)) return '-';
  const rounded = Math.round(diff * 100) / 100;
  if (rounded === 0) return '0 jam';
  const absStr = Number.isInteger(Math.abs(rounded))
    ? String(Math.abs(rounded))
    : String(Math.abs(rounded)).replace('.', ',');
  return `${rounded > 0 ? '+' : '-'}${absStr} jam`;
}

function getDiffLabelAndColor(
  side: 'income' | 'deduction',
  appAmount: number,
  hrAmount: number,
  diff: number
): {
  statusText: string;
  rgb: [number, number, number];
  hex: string;
} {
  if (diff === 0) {
    return {
      statusText: 'Cocok',
      rgb: [5, 150, 105], // emerald-600
      hex: '#059669',
    };
  }

  const isNegativeImpact =
    (side === 'income' && diff < 0) || (side === 'deduction' && diff > 0);
  const rgb: [number, number, number] = isNegativeImpact
    ? [225, 29, 72] // rose-600
    : [3, 105, 161]; // sky-700
  const hex = isNegativeImpact ? '#e11d48' : '#0369a1';

  let statusText = diff > 0 ? 'Lebih besar di slip HR' : 'Lebih kecil di slip HR';
  if (appAmount === 0 && hrAmount > 0) {
    statusText = 'Lebih besar di slip HR (hanya HR)';
  } else if (hrAmount === 0 && appAmount > 0) {
    statusText = 'Lebih besar di app (hanya App)';
  }

  return { statusText, rgb, hex };
}

function drawPdfBrandLogo(doc: jsPDF, x: number, y: number) {
  // Rounded sky-blue badge (8x8 mm) matching BrandLogo.tsx
  doc.setFillColor(2, 132, 199); // sky-600
  doc.roundedRect(x, y, 8.5, 8.5, 1.8, 1.8, 'F');

  // Card glyph inside badge
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.45);
  doc.roundedRect(x + 1.5, y + 2.1, 5.5, 4.3, 0.7, 0.7, 'S');
  doc.line(x + 1.5, y + 3.4, x + 7.0, y + 3.4);
  doc.line(x + 2.6, y + 5.1, x + 4.4, y + 5.1);
  doc.setFillColor(255, 255, 255);
  doc.circle(x + 5.6, y + 5.1, 0.45, 'F');

  // Wordmark
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Kalkulator ', x + 11, y + 5.6);
  const prefixW = doc.getTextWidth('Kalkulator ');
  doc.setTextColor(2, 132, 199);
  doc.text('GajiKu', x + 11 + prefixW, y + 5.6);
}

export function exportComparisonReportPDF(input: ComparisonReportInput): void {
  const { periodLabel, monthKey, profile, appSource, hrData, comparison } = input;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 14;
  const usableWidth = pageWidth - marginX * 2; // 182mm

  const printDateStr = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date());
  const reportRef = `REK-${monthKey.replace('-', '')}`;

  const drawPageChrome = () => {
    doc.setFillColor(2, 132, 199);
    doc.rect(0, 0, pageWidth, 3, 'F');
  };

  let cursorY = 10;

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm <= pageHeight - 18) return;
    doc.addPage();
    drawPageChrome();
    cursorY = 14;
  };

  drawPageChrome();

  // Top Header Box with Logo
  doc.setFillColor(240, 249, 255); // sky-50
  doc.setDrawColor(186, 230, 253); // sky-200
  doc.roundedRect(marginX, cursorY, usableWidth, 26, 2.5, 2.5, 'FD');

  drawPdfBrandLogo(doc, marginX + 4.5, cursorY + 3.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(12, 74, 110);
  doc.text('LAPORAN REKONSILIASI & SELISIH SLIP GAJI', marginX + 4.5, cursorY + 17.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(
    'Perbandingan Perhitungan Mandiri Aplikasi vs Slip Gaji HRD',
    marginX + 4.5,
    cursorY + 22.3
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(2, 132, 199);
  doc.text(`Periode: ${periodLabel}`, pageWidth - marginX - 4.5, cursorY + 8, {
    align: 'right',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text(`No. Ref: ${reportRef}`, pageWidth - marginX - 4.5, cursorY + 13, {
    align: 'right',
  });
  doc.text(`Dicetak: ${printDateStr}`, pageWidth - marginX - 4.5, cursorY + 17.8, {
    align: 'right',
  });

  cursorY += 31;

  // Identity & Source Info Box
  const employeeName =
    profile.employeeName.trim() || hrData.detectedEmployeeName?.trim() || '-';
  const companyName =
    profile.companyName.trim() || hrData.detectedCompanyName?.trim() || '-';
  const infoPairs = [
    { label: 'Nama Karyawan', value: employeeName },
    { label: 'Perusahaan', value: companyName },
    {
      label: 'NIK / Jabatan',
      value:
        [profile.employeeId.trim(), profile.jobTitle.trim()]
          .filter(Boolean)
          .join(' · ') || '-',
    },
    { label: 'File Slip HR', value: hrData.fileName },
  ];

  const infoBoxH = 18;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, cursorY, usableWidth, infoBoxH, 2, 2, 'FD');

  infoPairs.forEach((pair, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = marginX + 4.5 + col * (usableWidth / 2);
    const y = cursorY + 6.5 + row * 6.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(`${pair.label}:`, x, y);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    const clippedVal = doc.splitTextToSize(pair.value, usableWidth / 2 - 33)[0] || '-';
    doc.text(clippedVal, x + 26, y);
  });

  cursorY += infoBoxH + 4.5;

  // Executive Verdict Banner
  const isAllClean = comparison.nettoDiff === 0 && comparison.discrepancyCount === 0;
  const verdictBg: [number, number, number] = isAllClean
    ? [236, 253, 245]
    : comparison.nettoDiff < 0
    ? [255, 241, 242]
    : [240, 249, 255];
  const verdictBorder: [number, number, number] = isAllClean
    ? [167, 243, 208]
    : comparison.nettoDiff < 0
    ? [254, 205, 211]
    : [186, 230, 253];
  const verdictTitleRgb: [number, number, number] = isAllClean
    ? [4, 120, 87]
    : comparison.nettoDiff < 0
    ? [190, 18, 60]
    : [3, 105, 161];

  const verdictHeadline = isAllClean
    ? 'HASIL PEMERIKSAAN: SLIP GAJI APLIKASI & SLIP HR COCOK 100%'
    : comparison.nettoDiff === 0
    ? 'TAKE-HOME PAY SAMA, TERDAPAT PERBEDAAN KOMPONEN RINCIAN'
    : comparison.nettoDiff < 0
    ? `DITEMUKAN SELISIH: TAKE-HOME PAY SLIP HR LEBIH KECIL ${formatIDR(Math.abs(comparison.nettoDiff))}`
    : `DITEMUKAN SELISIH: TAKE-HOME PAY SLIP HR LEBIH BESAR ${formatIDR(comparison.nettoDiff)}`;

  const causeLines: string[] =
    comparison.topCauses.length > 0
      ? comparison.topCauses.map(
          (c) => `• ${c.label}: dampak ke Take-Home Pay ${formatSignedIDR(c.impactOnNetto)}`
        )
      : [
          `• Seluruh ${comparison.matchedCount} kategori pendapatan & potongan antara aplikasi (${appSource.sourceLabel}) dan slip HR sudah sesuai.`,
        ];

  const verdictH = 12 + causeLines.length * 4.5 + 3;
  doc.setFillColor(...verdictBg);
  doc.setDrawColor(...verdictBorder);
  doc.roundedRect(marginX, cursorY, usableWidth, verdictH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...verdictTitleRgb);
  doc.text(verdictHeadline, marginX + 4.5, cursorY + 6.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(51, 65, 85);
  causeLines.forEach((line, i) => {
    const clipped = doc.splitTextToSize(line, usableWidth - 9)[0] || line;
    doc.text(clipped, marginX + 4.5, cursorY + 12 + i * 4.5);
  });

  cursorY += verdictH + 5;

  // 3 Summary Cards (Bruto, Deductions, Netto)
  const cardGap = 4;
  const cardW = (usableWidth - cardGap * 2) / 3;
  const cardH = 23;
  const cards = [
    {
      title: 'Pendapatan Kotor (Bruto)',
      appVal: formatIDR(comparison.appBruto),
      hrVal: formatIDR(comparison.hrBruto),
      diffText:
        comparison.brutoDiff === 0 ? 'Cocok Rp 0' : formatSignedIDR(comparison.brutoDiff),
      diffRgb:
        comparison.brutoDiff === 0
          ? ([5, 150, 105] as [number, number, number])
          : comparison.brutoDiff > 0
          ? ([3, 105, 161] as [number, number, number])
          : ([225, 29, 72] as [number, number, number]),
      bg: [248, 250, 252] as [number, number, number],
      border: [226, 232, 240] as [number, number, number],
    },
    {
      title: 'Total Potongan & Pajak',
      appVal: formatIDR(comparison.appDeductions),
      hrVal: formatIDR(comparison.hrDeductions),
      diffText:
        comparison.deductionsDiff === 0
          ? 'Cocok Rp 0'
          : formatSignedIDR(comparison.deductionsDiff),
      diffRgb:
        comparison.deductionsDiff === 0
          ? ([5, 150, 105] as [number, number, number])
          : comparison.deductionsDiff > 0
          ? ([225, 29, 72] as [number, number, number])
          : ([3, 105, 161] as [number, number, number]),
      bg: [255, 241, 242] as [number, number, number],
      border: [254, 205, 211] as [number, number, number],
    },
    {
      title: 'Gaji Bersih (Take-Home Pay)',
      appVal: formatIDR(comparison.appNetto),
      hrVal: formatIDR(comparison.hrNetto),
      diffText:
        comparison.nettoDiff === 0 ? 'Cocok Rp 0' : formatSignedIDR(comparison.nettoDiff),
      diffRgb:
        comparison.nettoDiff === 0
          ? ([5, 150, 105] as [number, number, number])
          : comparison.nettoDiff > 0
          ? ([3, 105, 161] as [number, number, number])
          : ([225, 29, 72] as [number, number, number]),
      bg: [224, 242, 254] as [number, number, number],
      border: [125, 211, 252] as [number, number, number],
    },
  ];

  cards.forEach((c, idx) => {
    const cx = marginX + idx * (cardW + cardGap);
    doc.setFillColor(...c.bg);
    doc.setDrawColor(...c.border);
    doc.roundedRect(cx, cursorY, cardW, cardH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(c.title, cx + 3.5, cursorY + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Aplikasi:', cx + 3.5, cursorY + 10.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(c.appVal, cx + cardW - 3.5, cursorY + 10.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('Slip HR:', cx + 3.5, cursorY + 14.8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(c.hrVal, cx + cardW - 3.5, cursorY + 14.8, { align: 'right' });

    doc.setDrawColor(203, 213, 225);
    doc.line(cx + 3.5, cursorY + 16.8, cx + cardW - 3.5, cursorY + 16.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...c.diffRgb);
    doc.text(`Selisih: ${c.diffText}`, cx + cardW - 3.5, cursorY + 20.8, {
      align: 'right',
    });
  });

  cursorY += cardH + 6;

  // Comparison Table Header
  const colCompW = 66;
  const colAppW = 28;
  const colHrW = 28;
  const colDiffW = 26;
  const colStatusW = usableWidth - colCompW - colAppW - colHrW - colDiffW;

  const drawTableHeader = () => {
    doc.setFillColor(224, 242, 254);
    doc.setDrawColor(186, 230, 253);
    doc.rect(marginX, cursorY, usableWidth, 7.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(12, 74, 110);
    doc.text('KOMPONEN GAJI', marginX + 3, cursorY + 5);
    doc.text('APLIKASI', marginX + colCompW + colAppW - 2, cursorY + 5, {
      align: 'right',
    });
    doc.text('SLIP HR', marginX + colCompW + colAppW + colHrW - 2, cursorY + 5, {
      align: 'right',
    });
    doc.text(
      'SELISIH',
      marginX + colCompW + colAppW + colHrW + colDiffW - 2,
      cursorY + 5,
      { align: 'right' }
    );
    doc.text('STATUS', marginX + usableWidth - 3, cursorY + 5, { align: 'right' });
    cursorY += 7.5;
  };

  ensureSpace(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Rincian Perbandingan Komponen', marginX, cursorY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${comparison.matchedCount} cocok · ${comparison.discrepancyCount} selisih`,
    marginX + usableWidth,
    cursorY,
    { align: 'right' }
  );
  cursorY += 3;

  drawTableHeader();

  const sections: { title: string; rows: typeof comparison.rows }[] = [
    {
      title: 'PENDAPATAN',
      rows: comparison.rows.filter((r) => r.side === 'income'),
    },
    {
      title: 'POTONGAN & PAJAK',
      rows: comparison.rows.filter((r) => r.side === 'deduction'),
    },
  ].filter((s) => s.rows.length > 0);

  sections.forEach((section) => {
    ensureSpace(14);
    doc.setFillColor(248, 250, 252);
    doc.rect(marginX, cursorY, usableWidth, 6, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, cursorY + 6, marginX + usableWidth, cursorY + 6);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(3, 105, 161);
    doc.text(section.title, marginX + 3, cursorY + 4.2);
    cursorY += 6;

    section.rows.forEach((row) => {
      ensureSpace(9);
      const pres = getDiffLabelAndColor(row.side, row.appAmount, row.hrAmount, row.diff);

      doc.setFillColor(255, 255, 255);
      doc.rect(marginX, cursorY, usableWidth, 7, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.line(marginX, cursorY + 7, marginX + usableWidth, cursorY + 7);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(15, 23, 42);
      const labelTxt = doc.splitTextToSize(row.label, colCompW - 5)[0] || row.label;
      doc.text(labelTxt, marginX + 3, cursorY + 4.7);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(
        formatIDR(row.appAmount),
        marginX + colCompW + colAppW - 2,
        cursorY + 4.7,
        { align: 'right' }
      );

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(
        formatIDR(row.hrAmount),
        marginX + colCompW + colAppW + colHrW - 2,
        cursorY + 4.7,
        { align: 'right' }
      );

      doc.setTextColor(...pres.rgb);
      doc.text(
        row.diff === 0 ? 'Rp 0' : formatSignedIDR(row.diff),
        marginX + colCompW + colAppW + colHrW + colDiffW - 2,
        cursorY + 4.7,
        { align: 'right' }
      );

      doc.setFontSize(7.1);
      const statusTxt =
        doc.splitTextToSize(pres.statusText, colStatusW - 2)[0] || pres.statusText;
      doc.text(statusTxt, marginX + usableWidth - 3, cursorY + 4.7, {
        align: 'right',
      });

      cursorY += 7;

      // Print sub-details when bucket has meaningful multi-item pairs or discrepancies
      const shouldShowPairs =
        row.detailPairs.length > 1 ||
        (row.detailPairs.length === 1 && row.diff !== 0) ||
        row.bucket === 'potongan_absensi_lainnya';

      if (shouldShowPairs) {
        row.detailPairs.forEach((pair) => {
          ensureSpace(6.5);
          const pairPres = getDiffLabelAndColor(
            row.side,
            pair.appAmount,
            pair.hrAmount,
            pair.diff
          );
          doc.setFillColor(248, 252, 255);
          doc.rect(marginX, cursorY, usableWidth, 5.8, 'F');
          doc.setDrawColor(241, 245, 249);
          doc.line(marginX, cursorY + 5.8, marginX + usableWidth, cursorY + 5.8);

          const subNameRaw =
            pair.appLabel &&
            pair.hrLabel &&
            pair.appLabel.toLowerCase() !== pair.hrLabel.toLowerCase()
              ? `• ${pair.appLabel} (HR: ${pair.hrLabel})`
              : `• ${pair.appLabel || pair.hrLabel || pair.label}`;

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7);
          doc.setTextColor(71, 85, 105);
          const subTxt = doc.splitTextToSize(subNameRaw, colCompW - 8)[0] || subNameRaw;
          doc.text(subTxt, marginX + 6, cursorY + 4);

          doc.text(
            formatIDR(pair.appAmount),
            marginX + colCompW + colAppW - 2,
            cursorY + 4,
            { align: 'right' }
          );
          doc.text(
            formatIDR(pair.hrAmount),
            marginX + colCompW + colAppW + colHrW - 2,
            cursorY + 4,
            { align: 'right' }
          );
          doc.setTextColor(...pairPres.rgb);
          doc.text(
            pair.diff === 0 ? 'Rp 0' : formatSignedIDR(pair.diff),
            marginX + colCompW + colAppW + colHrW + colDiffW - 2,
            cursorY + 4,
            { align: 'right' }
          );
          doc.setFontSize(6.6);
          const pairStatusTxt =
            doc.splitTextToSize(pairPres.statusText, colStatusW - 2)[0] ||
            pairPres.statusText;
          doc.text(pairStatusTxt, marginX + usableWidth - 3, cursorY + 4, {
            align: 'right',
          });

          cursorY += 5.8;
        });
      }
    });
  });

  cursorY += 5;

  // Overtime Verification Block
  const ot = comparison.overtimeDetail;
  if (ot.appPay > 0 || ot.hrPay > 0 || ot.appDurationHours > 0) {
    ensureSpace(34);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text('Detail Perbandingan Upah Lembur', marginX, cursorY);
    cursorY += 2.8;

    const otBoxH = 25;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, cursorY, usableWidth, otBoxH, 2, 2, 'FD');

    const otCols = [
      {
        title: 'Total Upah Lembur',
        app: formatIDR(ot.appPay),
        hr: formatIDR(ot.hrPay),
        diff: ot.payDiff === 0 ? 'Cocok' : formatSignedIDR(ot.payDiff),
      },
      {
        title: 'Durasi Jam Aktual',
        app: formatHoursLabel(ot.appDurationHours),
        hr: ot.hrDurationHours !== null ? formatHoursLabel(ot.hrDurationHours) : '-',
        diff:
          ot.durationDiff === null
            ? '-'
            : ot.durationDiff === 0
            ? 'Cocok'
            : formatSignedHours(ot.durationDiff),
      },
      {
        title: 'Jam Konversi PP 35/2021',
        app: formatHoursLabel(ot.appConversionHours),
        hr: ot.hrConversionHours !== null ? formatHoursLabel(ot.hrConversionHours) : '-',
        diff:
          ot.conversionDiff === null
            ? '-'
            : ot.conversionDiff === 0
            ? 'Cocok'
            : formatSignedHours(ot.conversionDiff),
      },
      {
        title: `Tarif/Jam (1/${ot.appDivisor})`,
        app: formatIDR(ot.appHourlyRate),
        hr: ot.hrHourlyRate !== null ? formatIDR(ot.hrHourlyRate) : '-',
        diff:
          ot.hourlyRateDiff === null
            ? '-'
            : ot.hourlyRateDiff === 0
            ? 'Cocok'
            : formatSignedIDR(ot.hourlyRateDiff),
      },
    ];

    const colW = usableWidth / 4;
    otCols.forEach((col, i) => {
      const x = marginX + i * colW + 3.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(71, 85, 105);
      doc.text(col.title, x, cursorY + 5.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(51, 65, 85);
      doc.text(`App: ${col.app}`, x, cursorY + 10);
      doc.text(`HR:  ${col.hr}`, x, cursorY + 14.2);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(12, 74, 110);
      doc.text(`Selisih: ${col.diff}`, x, cursorY + 19);
    });

    const diagLines = doc.splitTextToSize(
      `Analisis: ${ot.diagnosisText}`,
      usableWidth - 7
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(51, 65, 85);
    doc.text(diagLines[0] || '', marginX + 3.5, cursorY + 23.2);

    cursorY += otBoxH + 5;
  }

  // Footer across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Dokumen ini dibuat oleh Kalkulator GajiKu sebagai bahan verifikasi & klarifikasi resmi dengan HRD/Payroll.',
      marginX,
      pageHeight - 8.5
    );
    doc.text(`Hal ${p}/${totalPages}`, pageWidth - marginX, pageHeight - 8.5, {
      align: 'right',
    });
  }

  const safeSlug = monthKey || 'periode';
  void saveJsPdfDocument(
    doc,
    `laporan-selisih-slip-${safeSlug}.pdf`,
    `Laporan Selisih Slip Gaji ${periodLabel}`
  );
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill?: string,
  stroke?: string,
  lineWidth = 1
) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = text.trim();
  if (!clean) return [''];
  if (ctx.measureText(clean).width <= maxWidth) return [clean];

  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  const pushLongToken = (token: string) => {
    let chunk = '';
    for (const ch of token) {
      const candidate = chunk + ch;
      if (ctx.measureText(candidate).width > maxWidth && chunk.length > 0) {
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk = candidate;
      }
    }
    return chunk;
  };

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
      }
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        current = pushLongToken(word);
      }
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines.length > 0 ? lines : [''];
}

export async function generateComparisonReportPngBlob(
  input: ComparisonReportInput
): Promise<Blob> {
  const { periodLabel, monthKey, profile, appSource, hrData, comparison } = input;

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Lanjutkan dengan font fallback yang tersedia
    }
  }

  const fontUnified =
    '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  interface RenderRow {
    kind: 'section' | 'main' | 'sub';
    label: string;
    appText: string;
    hrText: string;
    diffText: string;
    statusText: string;
    color: string;
  }

  const rawRows: RenderRow[] = [];
  const groups = [
    { title: 'PENDAPATAN', rows: comparison.rows.filter((r) => r.side === 'income') },
    {
      title: 'POTONGAN & PAJAK',
      rows: comparison.rows.filter((r) => r.side === 'deduction'),
    },
  ].filter((g) => g.rows.length > 0);

  groups.forEach((g) => {
    rawRows.push({
      kind: 'section',
      label: g.title,
      appText: '',
      hrText: '',
      diffText: '',
      statusText: '',
      color: '#0369a1',
    });

    g.rows.forEach((row) => {
      const pres = getDiffLabelAndColor(row.side, row.appAmount, row.hrAmount, row.diff);
      rawRows.push({
        kind: 'main',
        label: row.label,
        appText: formatIDR(row.appAmount),
        hrText: formatIDR(row.hrAmount),
        diffText: row.diff === 0 ? 'Rp 0' : formatSignedIDR(row.diff),
        statusText: pres.statusText,
        color: pres.hex,
      });

      const showPairs =
        row.detailPairs.length > 1 ||
        (row.detailPairs.length === 1 && row.diff !== 0) ||
        row.bucket === 'potongan_absensi_lainnya';

      if (showPairs) {
        row.detailPairs.forEach((pair) => {
          const pairPres = getDiffLabelAndColor(
            row.side,
            pair.appAmount,
            pair.hrAmount,
            pair.diff
          );
          const subLabel =
            pair.appLabel &&
            pair.hrLabel &&
            pair.appLabel.toLowerCase() !== pair.hrLabel.toLowerCase()
              ? `• ${pair.appLabel} (HR: ${pair.hrLabel})`
              : `• ${pair.appLabel || pair.hrLabel || pair.label}`;
          rawRows.push({
            kind: 'sub',
            label: subLabel,
            appText: formatIDR(pair.appAmount),
            hrText: formatIDR(pair.hrAmount),
            diffText: pair.diff === 0 ? 'Rp 0' : formatSignedIDR(pair.diff),
            statusText: pairPres.statusText,
            color: pairPres.hex,
          });
        });
      }
    });
  });

  // Dimensi layout lebar dengan ruang lega agar huruf & angka besar tidak pernah bertumpukan
  const logicalW = 1120;
  const padX = 40;
  const usableW = logicalW - padX * 2; // 1040

  // Scratch canvas untuk menghitung tinggi setiap blok teks secara presisi sebelum render
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) throw new Error('Canvas 2D tidak didukung browser ini.');

  const isAllClean = comparison.nettoDiff === 0 && comparison.discrepancyCount === 0;
  const vHeadline = isAllClean
    ? 'SLIP GAJI APLIKASI & SLIP HR COCOK 100%'
    : comparison.nettoDiff === 0
    ? 'TAKE-HOME PAY SAMA, ADA PERBEDAAN KOMPONEN RINCIAN'
    : comparison.nettoDiff < 0
    ? `TAKE-HOME PAY SLIP HR LEBIH KECIL ${formatIDR(Math.abs(comparison.nettoDiff))}`
    : `TAKE-HOME PAY SLIP HR LEBIH BESAR ${formatIDR(comparison.nettoDiff)}`;

  const causeList =
    comparison.topCauses.length > 0
      ? comparison.topCauses.map(
          (c) => `• ${c.label}: dampak ke Netto ${formatSignedIDR(c.impactOnNetto)}`
        )
      : [
          `• Seluruh ${comparison.matchedCount} kategori pendapatan & potongan (${appSource.sourceLabel}) cocok.`,
        ];

  const employeeName =
    profile.employeeName.trim() || hrData.detectedEmployeeName?.trim() || '-';
  const companyName =
    profile.companyName.trim() || hrData.detectedCompanyName?.trim() || '-';

  // 1. Header sizing
  const headerLeftMaxW = usableW - 300;
  mCtx.font = `700 21px ${fontUnified}`;
  const headerTitleLines = wrapTextLines(
    mCtx,
    'LAPORAN REKONSILIASI & SELISIH SLIP GAJI',
    headerLeftMaxW
  );
  const headerH = Math.max(120, 74 + headerTitleLines.length * 26 + 26);

  // 2. Identity card sizing (2 kolom, bebas wrap jika nama panjang)
  const idHalfW = (usableW - 56) / 2;
  const idLabelW = 138;
  const idValueMaxW = idHalfW - idLabelW;
  mCtx.font = `700 14px ${fontUnified}`;
  const empLines = wrapTextLines(mCtx, employeeName, idValueMaxW);
  const compLines = wrapTextLines(mCtx, companyName, idValueMaxW);
  const fileLines = wrapTextLines(mCtx, hrData.fileName, idValueMaxW);
  const srcLines = wrapTextLines(mCtx, appSource.sourceLabel, idValueMaxW);
  const idRow1Count = Math.max(empLines.length, compLines.length);
  const idRow2Count = Math.max(fileLines.length, srcLines.length);
  const idLineH = 21;
  const identityH = 18 + idRow1Count * idLineH + 10 + idRow2Count * idLineH + 18;

  // 3. Verdict banner sizing
  mCtx.font = `700 17px ${fontUnified}`;
  const vHeadlineLines = wrapTextLines(mCtx, vHeadline, usableW - 40);
  mCtx.font = `500 14.5px ${fontUnified}`;
  const wrappedCauses = causeList.map((c) => wrapTextLines(mCtx, c, usableW - 40));
  const totalCauseLines = wrappedCauses.reduce((sum, arr) => sum + arr.length, 0);
  const verdictH =
    20 + vHeadlineLines.length * 24 + 10 + totalCauseLines * 22 + 16;

  // 4. KPI cards sizing
  const kpiGap = 16;
  const kpiW = (usableW - kpiGap * 2) / 3;
  const kpiH = 132;

  // 5. Table column coordinates & pre-measured row heights
  const col1Left = padX + 18;
  const col1MaxW = 304;
  const col2Right = padX + 474;
  const col3Right = padX + 626;
  const col4Right = padX + 782;
  const col5Left = padX + 804;
  const col5MaxW = padX + usableW - 18 - col5Left; // 218px

  const tableHeadH = 48;
  const rowLineH = 21;
  const measuredRows = rawRows.map((r) => {
    if (r.kind === 'section') {
      return {
        ...r,
        labelLines: [r.label],
        statusLines: [] as string[],
        height: 42,
      };
    }
    mCtx.font =
      r.kind === 'main' ? `700 14.5px ${fontUnified}` : `500 13.5px ${fontUnified}`;
    const labelMax = r.kind === 'main' ? col1MaxW : col1MaxW - 14;
    const labelLines = wrapTextLines(mCtx, r.label, labelMax);

    mCtx.font = `600 13.5px ${fontUnified}`;
    const statusLines = wrapTextLines(mCtx, r.statusText, col5MaxW);

    const lineCount = Math.max(labelLines.length, statusLines.length, 1);
    const height = Math.max(46, 24 + lineCount * rowLineH);
    return { ...r, labelLines, statusLines, height };
  });

  const tableBodyH = measuredRows.reduce((sum, r) => sum + r.height, 0);

  // 6. Overtime summary card sizing
  const ot = comparison.overtimeDetail;
  const otDiagnosisStr = `Analisis: ${ot.diagnosisText}`;
  mCtx.font = `500 14px ${fontUnified}`;
  const otDiagLines = wrapTextLines(mCtx, otDiagnosisStr, usableW - 40);
  const otH = 52 + 86 + 14 + otDiagLines.length * 22 + 16;

  // 7. Footer sizing
  const footerText =
    'Dokumen ringkasan selisih gaji ini dibuat otomatis melalui Kalkulator GajiKu untuk keperluan klarifikasi dengan HRD.';
  mCtx.font = `500 13.5px ${fontUnified}`;
  const footerLines = wrapTextLines(mCtx, footerText, usableW);
  const footerH = 12 + footerLines.length * 20 + 12;

  const logicalH =
    28 +
    headerH +
    16 +
    identityH +
    16 +
    verdictH +
    16 +
    kpiH +
    18 +
    tableHeadH +
    tableBodyH +
    18 +
    otH +
    16 +
    footerH +
    20;

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = logicalW * scale;
  canvas.height = logicalH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D tidak didukung browser ini.');
  ctx.scale(scale, scale);

  // Background & top accent bar
  ctx.fillStyle = '#f5faff';
  ctx.fillRect(0, 0, logicalW, logicalH);
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(0, 0, logicalW, 8);

  let y = 28;

  // Header Card with Logo
  drawRoundedRect(ctx, padX, y, usableW, headerH, 14, '#ffffff', '#bae6fd', 1.2);
  drawRoundedRect(ctx, padX + 20, y + 18, 36, 36, 9, '#0284c7');
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, padX + 27, y + 26, 22, 20, 4, undefined, '#ffffff', 1.8);
  ctx.beginPath();
  ctx.moveTo(padX + 27, y + 32);
  ctx.lineTo(padX + 49, y + 32);
  ctx.moveTo(padX + 32, y + 39);
  ctx.lineTo(padX + 39, y + 39);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(padX + 44, y + 39, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = `700 20px ${fontUnified}`;
  ctx.fillStyle = '#0f172a';
  ctx.fillText('Kalkulator ', padX + 68, y + 43);
  const kW = ctx.measureText('Kalkulator ').width;
  ctx.fillStyle = '#0284c7';
  ctx.fillText('GajiKu', padX + 68 + kW, y + 43);

  ctx.font = `700 21px ${fontUnified}`;
  ctx.fillStyle = '#0c4a6e';
  headerTitleLines.forEach((line, idx) => {
    ctx.fillText(line, padX + 20, y + 78 + idx * 26);
  });

  ctx.font = `500 14px ${fontUnified}`;
  ctx.fillStyle = '#64748b';
  ctx.fillText(
    'Perbandingan Hitungan Aplikasi vs Slip Gaji HRD',
    padX + 20,
    y + 78 + headerTitleLines.length * 26 + 2
  );

  ctx.textAlign = 'right';
  ctx.font = `700 16px ${fontUnified}`;
  ctx.fillStyle = '#0284c7';
  ctx.fillText(`Periode ${periodLabel}`, logicalW - padX - 20, y + 38);
  ctx.font = `600 14px ${fontUnified}`;
  ctx.fillStyle = '#475569';
  ctx.fillText(`REK-${monthKey.replace('-', '')}`, logicalW - padX - 20, y + 62);
  const printDateStr = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date());
  ctx.font = `500 13.5px ${fontUnified}`;
  ctx.fillStyle = '#64748b';
  ctx.fillText(`Dicetak: ${printDateStr}`, logicalW - padX - 20, y + 86);
  ctx.textAlign = 'left';

  y += headerH + 16;

  // Identity Strip
  drawRoundedRect(ctx, padX, y, usableW, identityH, 12, '#ffffff', '#e2e8f0', 1.2);
  const idCol1X = padX + 20;
  const idCol2X = padX + 20 + idHalfW + 16;
  const idRow1Y = y + 31;
  const idRow2Y = idRow1Y + idRow1Count * idLineH + 10;

  ctx.font = `600 13.5px ${fontUnified}`;
  ctx.fillStyle = '#64748b';
  ctx.fillText('Karyawan:', idCol1X, idRow1Y);
  ctx.fillText('Perusahaan:', idCol2X, idRow1Y);
  ctx.fillText('File Slip HR:', idCol1X, idRow2Y);
  ctx.fillText('Pembanding App:', idCol2X, idRow2Y);

  ctx.font = `700 14px ${fontUnified}`;
  ctx.fillStyle = '#0f172a';
  empLines.forEach((line, idx) => {
    ctx.fillText(line, idCol1X + idLabelW, idRow1Y + idx * idLineH);
  });
  compLines.forEach((line, idx) => {
    ctx.fillText(line, idCol2X + idLabelW, idRow1Y + idx * idLineH);
  });
  fileLines.forEach((line, idx) => {
    ctx.fillText(line, idCol1X + idLabelW, idRow2Y + idx * idLineH);
  });
  srcLines.forEach((line, idx) => {
    ctx.fillText(line, idCol2X + idLabelW, idRow2Y + idx * idLineH);
  });

  y += identityH + 16;

  // Verdict Banner
  const vBg = isAllClean
    ? '#ecfdf5'
    : comparison.nettoDiff < 0
    ? '#fff1f2'
    : '#f0f9ff';
  const vBorder = isAllClean
    ? '#a7f3d0'
    : comparison.nettoDiff < 0
    ? '#fecdd3'
    : '#bae6fd';
  const vText = isAllClean
    ? '#047857'
    : comparison.nettoDiff < 0
    ? '#be123c'
    : '#0369a1';

  drawRoundedRect(ctx, padX, y, usableW, verdictH, 12, vBg, vBorder, 1.2);
  ctx.font = `700 17px ${fontUnified}`;
  ctx.fillStyle = vText;
  vHeadlineLines.forEach((line, idx) => {
    ctx.fillText(line, padX + 20, y + 32 + idx * 24);
  });

  ctx.font = `500 14.5px ${fontUnified}`;
  ctx.fillStyle = '#334155';
  let causeY = y + 32 + vHeadlineLines.length * 24 + 8;
  wrappedCauses.forEach((lines) => {
    lines.forEach((line) => {
      ctx.fillText(line, padX + 20, causeY);
      causeY += 22;
    });
  });

  y += verdictH + 16;

  // 3 KPI Summary Cards
  const kpis = [
    {
      title: 'Pendapatan Kotor (Bruto)',
      app: formatIDR(comparison.appBruto),
      hr: formatIDR(comparison.hrBruto),
      diff:
        comparison.brutoDiff === 0 ? 'Cocok Rp 0' : formatSignedIDR(comparison.brutoDiff),
      diffColor:
        comparison.brutoDiff === 0
          ? '#059669'
          : comparison.brutoDiff > 0
          ? '#0369a1'
          : '#e11d48',
      bg: '#ffffff',
      border: '#cbd5e1',
    },
    {
      title: 'Total Potongan & Pajak',
      app: formatIDR(comparison.appDeductions),
      hr: formatIDR(comparison.hrDeductions),
      diff:
        comparison.deductionsDiff === 0
          ? 'Cocok Rp 0'
          : formatSignedIDR(comparison.deductionsDiff),
      diffColor:
        comparison.deductionsDiff === 0
          ? '#059669'
          : comparison.deductionsDiff > 0
          ? '#e11d48'
          : '#0369a1',
      bg: '#fff1f2',
      border: '#fecdd3',
    },
    {
      title: 'Gaji Bersih (Take-Home Pay)',
      app: formatIDR(comparison.appNetto),
      hr: formatIDR(comparison.hrNetto),
      diff:
        comparison.nettoDiff === 0 ? 'Cocok Rp 0' : formatSignedIDR(comparison.nettoDiff),
      diffColor:
        comparison.nettoDiff === 0
          ? '#059669'
          : comparison.nettoDiff > 0
          ? '#0369a1'
          : '#e11d48',
      bg: '#e0f2fe',
      border: '#7dd3fc',
    },
  ];

  kpis.forEach((k, i) => {
    const kx = padX + i * (kpiW + kpiGap);
    drawRoundedRect(ctx, kx, y, kpiW, kpiH, 12, k.bg, k.border, 1.2);
    ctx.font = `700 14.5px ${fontUnified}`;
    ctx.fillStyle = '#334155';
    ctx.fillText(k.title, kx + 18, y + 28);

    ctx.font = `500 14px ${fontUnified}`;
    ctx.fillStyle = '#64748b';
    ctx.fillText('Aplikasi', kx + 18, y + 58);
    ctx.fillText('Slip HR', kx + 18, y + 83);
    ctx.font = `600 14px ${fontUnified}`;
    ctx.fillStyle = k.diffColor;
    ctx.fillText('Selisih', kx + 18, y + 112);

    ctx.textAlign = 'right';
    ctx.font = `600 14.5px ${fontUnified}`;
    ctx.fillStyle = '#0f172a';
    ctx.fillText(k.app, kx + kpiW - 18, y + 58);
    ctx.font = `700 15px ${fontUnified}`;
    ctx.fillText(k.hr, kx + kpiW - 18, y + 83);
    ctx.font = `700 15px ${fontUnified}`;
    ctx.fillStyle = k.diffColor;
    ctx.fillText(k.diff, kx + kpiW - 18, y + 112);
    ctx.textAlign = 'left';
  });

  y += kpiH + 18;

  // Comparison Table
  drawRoundedRect(
    ctx,
    padX,
    y,
    usableW,
    tableHeadH + tableBodyH,
    12,
    '#ffffff',
    '#bae6fd',
    1.2
  );
  drawRoundedRect(ctx, padX, y, usableW, tableHeadH, 12, '#e0f2fe');
  ctx.fillStyle = '#e0f2fe';
  ctx.fillRect(padX, y + 18, usableW, tableHeadH - 18);

  ctx.font = `700 13px ${fontUnified}`;
  ctx.fillStyle = '#0c4a6e';
  ctx.fillText('KOMPONEN', col1Left, y + 29);
  ctx.textAlign = 'right';
  ctx.fillText('APLIKASI', col2Right, y + 29);
  ctx.fillText('SLIP HR', col3Right, y + 29);
  ctx.fillText('SELISIH', col4Right, y + 29);
  ctx.textAlign = 'left';
  ctx.fillText('STATUS', col5Left, y + 29);

  let ry = y + tableHeadH;
  measuredRows.forEach((r) => {
    if (r.kind === 'section') {
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(padX + 1, ry, usableW - 2, r.height);
      ctx.font = `700 13.5px ${fontUnified}`;
      ctx.fillStyle = '#0369a1';
      ctx.fillText(r.label, col1Left, ry + 26);
    } else {
      if (r.kind === 'sub') {
        ctx.fillStyle = '#f8fcff';
        ctx.fillRect(padX + 1, ry, usableW - 2, r.height);
      }

      const startBaselineY = ry + 27;

      ctx.font =
        r.kind === 'main' ? `700 14.5px ${fontUnified}` : `500 13.5px ${fontUnified}`;
      ctx.fillStyle = r.kind === 'main' ? '#0f172a' : '#475569';
      const labelX = r.kind === 'main' ? col1Left : col1Left + 14;
      r.labelLines.forEach((line, idx) => {
        ctx.fillText(line, labelX, startBaselineY + idx * rowLineH);
      });

      ctx.textAlign = 'right';
      ctx.font = `500 14px ${fontUnified}`;
      ctx.fillStyle = '#334155';
      ctx.fillText(r.appText, col2Right, startBaselineY);

      ctx.font =
        r.kind === 'main' ? `700 14px ${fontUnified}` : `600 14px ${fontUnified}`;
      ctx.fillStyle = '#0f172a';
      ctx.fillText(r.hrText, col3Right, startBaselineY);

      ctx.font = `700 14px ${fontUnified}`;
      ctx.fillStyle = r.color;
      ctx.fillText(r.diffText, col4Right, startBaselineY);

      ctx.textAlign = 'left';
      ctx.font = `600 13.5px ${fontUnified}`;
      ctx.fillStyle = r.color;
      r.statusLines.forEach((line, idx) => {
        ctx.fillText(line, col5Left, startBaselineY + idx * rowLineH);
      });
    }

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, ry + r.height);
    ctx.lineTo(padX + usableW, ry + r.height);
    ctx.stroke();

    ry += r.height;
  });

  y += tableHeadH + tableBodyH + 18;

  // Overtime Summary Card
  drawRoundedRect(ctx, padX, y, usableW, otH, 12, '#ffffff', '#cbd5e1', 1.2);
  ctx.font = `700 15.5px ${fontUnified}`;
  ctx.fillStyle = '#0f172a';
  ctx.fillText('Ringkasan Rekonsiliasi Upah Lembur', padX + 20, y + 32);

  const otCards = [
    {
      title: 'Upah Lembur',
      appVal: formatIDR(ot.appPay),
      hrVal: formatIDR(ot.hrPay),
    },
    {
      title: 'Durasi Kerja Lembur',
      appVal: formatHoursLabel(ot.appDurationHours),
      hrVal: ot.hrDurationHours !== null ? formatHoursLabel(ot.hrDurationHours) : '-',
    },
    {
      title: 'Jam Konversi Lembur',
      appVal: formatHoursLabel(ot.appConversionHours),
      hrVal:
        ot.hrConversionHours !== null ? formatHoursLabel(ot.hrConversionHours) : '-',
    },
  ];
  const otCardGap = 14;
  const otColW = (usableW - 40 - otCardGap * 2) / 3;
  const otBoxY = y + 48;
  const otBoxH = 84;
  otCards.forEach((card, i) => {
    const cx = padX + 20 + i * (otColW + otCardGap);
    drawRoundedRect(ctx, cx, otBoxY, otColW, otBoxH, 10, '#f8fafc', '#e2e8f0', 1);
    ctx.font = `700 13.5px ${fontUnified}`;
    ctx.fillStyle = '#0c4a6e';
    ctx.fillText(card.title, cx + 14, otBoxY + 23);

    ctx.font = `500 13.5px ${fontUnified}`;
    ctx.fillStyle = '#64748b';
    ctx.fillText('Aplikasi', cx + 14, otBoxY + 47);
    ctx.fillText('Slip HR', cx + 14, otBoxY + 70);

    ctx.textAlign = 'right';
    ctx.font = `700 14px ${fontUnified}`;
    ctx.fillStyle = '#0f172a';
    ctx.fillText(card.appVal, cx + otColW - 14, otBoxY + 47);
    ctx.fillText(card.hrVal, cx + otColW - 14, otBoxY + 70);
    ctx.textAlign = 'left';
  });

  ctx.font = `500 14px ${fontUnified}`;
  ctx.fillStyle = '#0369a1';
  const diagStartY = otBoxY + otBoxH + 26;
  otDiagLines.forEach((line, idx) => {
    ctx.fillText(line, padX + 20, diagStartY + idx * 22);
  });

  y += otH + 16;

  // Footer
  ctx.font = `500 13.5px ${fontUnified}`;
  ctx.fillStyle = '#64748b';
  footerLines.forEach((line, idx) => {
    ctx.fillText(line, padX, y + 22 + idx * 20);
  });

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Gagal membuat gambar PNG laporan selisih.'));
    }, 'image/png');
  });
}

export async function downloadComparisonReportImage(
  input: ComparisonReportInput
): Promise<void> {
  const blob = await generateComparisonReportPngBlob(input);
  const fileName = `laporan-selisih-slip-${input.monthKey || 'periode'}.png`;
  await downloadBlobFile(blob, fileName, {
    saveToDocuments: true,
    shareTitle: isCapacitorNative()
      ? `Laporan Selisih Slip Gaji ${input.periodLabel}`
      : undefined,
  });
}

export async function shareOrDownloadComparisonReportImage(
  input: ComparisonReportInput
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = await generateComparisonReportPngBlob(input);
  const fileName = `laporan-selisih-slip-${input.monthKey || 'periode'}.png`;

  if (isCapacitorNative()) {
    const res = await downloadBlobFile(blob, fileName, {
      saveToDocuments: true,
      shareTitle: `Laporan Selisih Slip Gaji ${input.periodLabel}`,
    });
    return res === 'cancelled'
      ? 'cancelled'
      : res === 'shared'
      ? 'shared'
      : 'downloaded';
  }

  try {
    if (
      typeof File !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function'
    ) {
      const file = new File([blob], fileName, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `Laporan Selisih Slip Gaji ${input.periodLabel}`,
          text: `Laporan perbandingan slip gaji periode ${input.periodLabel} (${input.hrData.fileName})`,
          files: [file],
        });
        return 'shared';
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    // Fall through to direct download
  }

  await downloadBlobFile(blob, fileName);
  return 'downloaded';
}
