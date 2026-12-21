import { PayslipPdfInput } from './payslipPdf';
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
  downloadBlobFile,
  downloadBlobFileDetailed,
  isCapacitorNative,
} from './nativeFileDownload';
import { APP_FONT_FAMILY, ensureAppFontForCanvas } from './pdfFonts';

interface LedgerRow {
  kind: 'subhead' | 'item';
  label: string;
  amountText: string;
  tone?: 'sky' | 'rose' | 'neutral';
}

function traceRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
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
  traceRoundedRectPath(ctx, x, y, w, h, r);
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

function clipTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

export async function generatePayslipPngBlob(
  input: PayslipPdfInput
): Promise<Blob> {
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
    label: `Tarif (${formatIDR(overtimeResult.hourlyRate)}/jam)`,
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

  const identityFields = [
    { label: 'Nama Karyawan', value: profile.employeeName.trim() },
    { label: 'NIK / ID', value: profile.employeeId.trim() },
    { label: 'Jabatan', value: profile.jobTitle.trim() },
    { label: 'Departemen', value: profile.department.trim() },
  ].filter((f) => f.value.length > 0);

  const maxOvertimeShown = Math.min(overtimeResult.rows.length, 14);
  const hasOverflowOvertime = overtimeResult.rows.length > maxOvertimeShown;

  // Layout geometry (logical pixels, scaled 2x for sharp retina/WhatsApp clarity)
  const logicalW = 920;
  const padX = 36;
  const usableW = logicalW - padX * 2;
  const headerH = 104;
  const identityRows = Math.ceil(identityFields.length / 2);
  const identityBoxH = identityFields.length > 0 ? 22 + identityRows * 26 : 0;
  const kpiH = 82;
  const ledgerHeadH = 38;
  const ledgerRowH = 27;
  const ledgerFootH = 38;
  const maxLedgerRows = Math.max(incomeRows.length, deductionRows.length);
  const ledgerBoxH = ledgerHeadH + 14 + maxLedgerRows * ledgerRowH + 10 + ledgerFootH;
  const infoBoxH = 74;

  const overtimeTitleH = overtimeResult.rows.length > 0 ? 28 : 0;
  const overtimeHeaderH = overtimeResult.rows.length > 0 ? 30 : 0;
  const overtimeRowH = 26;
  const overtimeMoreH = hasOverflowOvertime ? 26 : 0;
  const overtimeSectionH =
    overtimeResult.rows.length > 0
      ? overtimeTitleH + overtimeHeaderH + maxOvertimeShown * overtimeRowH + overtimeMoreH + 16
      : 0;

  const footerH = 56;
  const logicalH =
    26 +
    headerH +
    (identityBoxH > 0 ? 16 + identityBoxH : 0) +
    18 +
    kpiH +
    18 +
    ledgerBoxH +
    16 +
    infoBoxH +
    (overtimeSectionH > 0 ? 20 + overtimeSectionH : 0) +
    18 +
    footerH +
    20;

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = logicalW * scale;
  canvas.height = logicalH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D tidak didukung oleh browser ini.');
  }
  ctx.scale(scale, scale);

  await ensureAppFontForCanvas();

  const fontSans = `${APP_FONT_FAMILY}, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  const fontMono = fontSans;

  // Soft bright background
  const bgGrad = ctx.createLinearGradient(0, 0, logicalW, logicalH);
  bgGrad.addColorStop(0, '#f4faff');
  bgGrad.addColorStop(0.5, '#ffffff');
  bgGrad.addColorStop(1, '#eef7ff');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, logicalW, logicalH);

  // Top sky accent bar
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(0, 0, logicalW, 8);

  const printDateStr = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date());
  const slipRef = `SLIP-${monthKey.replace('-', '')}`;

  let y = 26;

  // Header band
  drawRoundedRect(ctx, padX, y, usableW, headerH, 16, '#f0f9ff', '#bae6fd', 1.5);
  ctx.fillStyle = '#0c4a6e';
  ctx.font = `700 22px ${fontSans}`;
  ctx.textAlign = 'left';
  ctx.fillText(
    clipTextToWidth(
      ctx,
      (profile.companyName.trim() || 'SLIP GAJI KARYAWAN').toUpperCase(),
      usableW * 0.58
    ),
    padX + 20,
    y + 36
  );

  ctx.fillStyle = '#0369a1';
  ctx.font = `600 13px ${fontSans}`;
  ctx.fillText('RINCIAN PENDAPATAN & POTONGAN BULANAN', padX + 20, y + 60);

  ctx.fillStyle = '#475569';
  ctx.font = `500 12.5px ${fontSans}`;
  ctx.fillText(`Periode: ${periodLabel}   ·   No. Slip: ${slipRef}`, padX + 20, y + 83);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0284c7';
  ctx.font = `700 14px ${fontSans}`;
  ctx.fillText(`Periode ${periodLabel}`, padX + usableW - 20, y + 36);

  ctx.fillStyle = '#64748b';
  ctx.font = `500 12px ${fontSans}`;
  ctx.fillText(`Dicetak: ${printDateStr}`, padX + usableW - 20, y + 60);

  if (pphInfo) {
    ctx.fillStyle = '#0369a1';
    ctx.font = `600 12px ${fontSans}`;
    ctx.fillText(
      `PTKP: ${pphInfo.ptkp} (TER Kategori ${pphInfo.terCategory})`,
      padX + usableW - 20,
      y + 83
    );
  }
  ctx.textAlign = 'left';

  y += headerH;

  // Employee Identity Card
  if (identityFields.length > 0) {
    y += 16;
    drawRoundedRect(ctx, padX, y, usableW, identityBoxH, 12, '#ffffff', '#e2e8f0', 1);
    identityFields.forEach((field, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const fx = padX + 20 + col * (usableW / 2);
      const fy = y + 26 + row * 26;

      ctx.fillStyle = '#64748b';
      ctx.font = `500 12.5px ${fontSans}`;
      ctx.fillText(`${field.label}:`, fx, fy);

      ctx.fillStyle = '#0f172a';
      ctx.font = `700 13px ${fontSans}`;
      ctx.fillText(
        clipTextToWidth(ctx, field.value, usableW / 2 - 145),
        fx + 115,
        fy
      );
    });
    y += identityBoxH;
  }

  // 3 KPI Cards
  y += 18;
  const gap = 14;
  const kpiW = (usableW - gap * 2) / 3;

  // Card 1: Bruto
  drawRoundedRect(ctx, padX, y, kpiW, kpiH, 14, '#ffffff', '#e2e8f0', 1.2);
  ctx.fillStyle = '#64748b';
  ctx.font = `600 12px ${fontSans}`;
  ctx.fillText('Pendapatan Kotor (Bruto)', padX + 16, y + 28);
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 20px ${fontMono}`;
  ctx.fillText(clipTextToWidth(ctx, formatIDR(totalBruto), kpiW - 32), padX + 16, y + 60);

  // Card 2: Total Deductions
  const c2X = padX + kpiW + gap;
  drawRoundedRect(ctx, c2X, y, kpiW, kpiH, 14, '#fff1f2', '#fecdd3', 1.2);
  ctx.fillStyle = '#9f1239';
  ctx.font = `600 12px ${fontSans}`;
  ctx.fillText('Total Potongan & Pajak', c2X + 16, y + 28);
  ctx.fillStyle = '#be123c';
  ctx.font = `700 20px ${fontMono}`;
  ctx.fillText(
    clipTextToWidth(
      ctx,
      totalDeductions > 0 ? `-${formatIDR(totalDeductions)}` : formatIDR(0),
      kpiW - 32
    ),
    c2X + 16,
    y + 60
  );

  // Card 3: Take-Home Pay
  const c3X = c2X + kpiW + gap;
  drawRoundedRect(ctx, c3X, y, kpiW, kpiH, 14, '#e0f2fe', '#7dd3fc', 1.5);
  ctx.fillStyle = '#0369a1';
  ctx.font = `700 12px ${fontSans}`;
  ctx.fillText('GAJI BERSIH (TAKE-HOME PAY)', c3X + 16, y + 28);
  ctx.fillStyle = '#0c4a6e';
  ctx.font = `800 22px ${fontMono}`;
  ctx.fillText(clipTextToWidth(ctx, formatIDR(totalNetto), kpiW - 32), c3X + 16, y + 60);

  y += kpiH + 18;

  // Two-column ledger
  const colGap = 16;
  const colW = (usableW - colGap) / 2;
  const leftX = padX;
  const rightX = padX + colW + colGap;

  const drawColumn = (
    x: number,
    title: string,
    rows: LedgerRow[],
    footLabel: string,
    footVal: string,
    accent: 'sky' | 'rose'
  ) => {
    drawRoundedRect(ctx, x, y, colW, ledgerBoxH, 14, '#ffffff', '#bae6fd', 1.2);

    // Header
    ctx.save();
    traceRoundedRectPath(ctx, x, y, colW, ledgerBoxH, 14);
    ctx.clip();

    ctx.fillStyle = '#f0f9ff';
    ctx.fillRect(x, y, colW, ledgerHeadH);
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y + ledgerHeadH);
    ctx.lineTo(x + colW, y + ledgerHeadH);
    ctx.stroke();

    ctx.fillStyle = '#0c4a6e';
    ctx.font = `700 13px ${fontSans}`;
    ctx.textAlign = 'left';
    ctx.fillText(title, x + 16, y + 24);

    let ry = y + ledgerHeadH + 26;
    rows.forEach((row) => {
      if (row.kind === 'subhead') {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(x + 2, ry - 17, colW - 4, 22);
        ctx.font = `700 11.5px ${fontSans}`;
        ctx.fillStyle = row.tone === 'sky' ? '#0369a1' : '#475569';
        ctx.textAlign = 'left';
        ctx.fillText(clipTextToWidth(ctx, row.label, colW - 150), x + 16, ry);
        ctx.textAlign = 'right';
        ctx.font = `700 11.5px ${fontMono}`;
        ctx.fillText(row.amountText, x + colW - 16, ry);
      } else {
        ctx.font = `500 12.5px ${fontSans}`;
        ctx.fillStyle = '#334155';
        ctx.textAlign = 'left';
        ctx.fillText(clipTextToWidth(ctx, row.label, colW - 155), x + 16, ry);
        ctx.textAlign = 'right';
        ctx.font = `700 12.5px ${fontMono}`;
        ctx.fillStyle = row.tone === 'rose' ? '#be123c' : '#0f172a';
        ctx.fillText(row.amountText, x + colW - 16, ry);
      }
      ry += ledgerRowH;
    });

    const fy = y + ledgerBoxH - ledgerFootH;
    ctx.fillStyle = accent === 'rose' ? '#fff1f2' : '#f0f9ff';
    ctx.fillRect(x, fy, colW, ledgerFootH);
    ctx.strokeStyle = accent === 'rose' ? '#fecdd3' : '#bae6fd';
    ctx.beginPath();
    ctx.moveTo(x, fy);
    ctx.lineTo(x + colW, fy);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 13px ${fontSans}`;
    ctx.fillText(footLabel, x + 16, fy + 24);

    ctx.textAlign = 'right';
    ctx.fillStyle = accent === 'rose' ? '#be123c' : '#0369a1';
    ctx.font = `700 13.5px ${fontMono}`;
    ctx.fillText(footVal, x + colW - 16, fy + 24);
    ctx.textAlign = 'left';
    ctx.restore();
  };

  drawColumn(
    leftX,
    'I. RINCIAN PEMASUKAN',
    incomeRows,
    'Total Bruto',
    formatIDR(totalBruto),
    'sky'
  );
  drawColumn(
    rightX,
    'II. RINCIAN POTONGAN & PAJAK',
    deductionRows,
    'Total Potongan',
    totalDeductions > 0 ? `-${formatIDR(totalDeductions)}` : formatIDR(0),
    'rose'
  );

  y += ledgerBoxH + 16;

  // Tax & Overtime Info Strip
  const deductionPct =
    totalBruto > 0
      ? ((totalDeductions / totalBruto) * 100).toFixed(1).replace('.', ',')
      : '0,0';
  drawRoundedRect(ctx, padX, y, usableW, infoBoxH, 12, '#f8fafc', '#bae6fd', 1);

  ctx.fillStyle = '#0c4a6e';
  ctx.font = `700 12px ${fontSans}`;
  ctx.fillText('INFORMASI DASAR PERHITUNGAN & PAJAK', padX + 16, y + 22);

  ctx.fillStyle = '#475569';
  ctx.font = `500 12px ${fontSans}`;
  ctx.fillText(
    pphInfo
      ? taxableBruto < totalBruto
        ? `Bruto Kena Pajak (TER): ${formatIDR(taxableBruto)} (di luar JHT 3,7% & JP 2% sesuai PMK 168/2023)`
        : `Bruto Kena Pajak (TER): ${formatIDR(taxableBruto)} (sesuai PP 58/2023 & PMK 168/2023)`
      : `Dasar Perhitungan Bruto: ${formatIDR(totalBruto)}`,
    padX + 16,
    y + 43
  );
  ctx.fillText(
    `Tarif Lembur 1/173: ${formatIDR(overtimeResult.hourlyRate)}/jam  ·  Durasi: ${overtimeResult.totalDurationHours} jam  ·  Konversi PP 35/2021: ${overtimeResult.totalConversionHours} jam`,
    padX + 16,
    y + 61
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 12px ${fontSans}`;
  ctx.fillText(`Rasio Potongan: ${deductionPct}%`, padX + usableW - 16, y + 43);

  ctx.fillStyle = '#0369a1';
  ctx.fillText(
    pphInfo
      ? `PPh 21: TER ${pphInfo.terCategory} (${String(pphInfo.ratePct).replace('.', ',')}%)`
      : pphPctItem
      ? `PPh 21: ${pphPctItem.value}% dari Bruto`
      : 'PPh 21: Nonaktif',
    padX + usableW - 16,
    y + 61
  );
  ctx.textAlign = 'left';

  y += infoBoxH;

  // Compact Overtime Table if rows exist
  if (overtimeResult.rows.length > 0) {
    y += 20;
    ctx.fillStyle = '#0c4a6e';
    ctx.font = `700 13px ${fontSans}`;
    ctx.fillText(
      `III. RINCIAN CATATAN LEMBUR (${overtimeResult.rows.length} Catatan · ${overtimeResult.totalDurationHours} Jam)`,
      padX,
      y + 16
    );
    y += overtimeTitleH;

    drawRoundedRect(ctx, padX, y, usableW, overtimeHeaderH, 8, '#f0f9ff', '#bae6fd', 1);
    ctx.fillStyle = '#0c4a6e';
    ctx.font = `700 11.5px ${fontSans}`;
    ctx.fillText('Tanggal & Hari', padX + 14, y + 19);
    ctx.fillText('Jenis Shift', padX + 245, y + 19);
    ctx.fillText('Jam Kerja', padX + 445, y + 19);
    ctx.textAlign = 'right';
    ctx.fillText('Durasi', padX + 630, y + 19);
    ctx.fillText('Konversi', padX + 720, y + 19);
    ctx.fillText('Upah Lembur', padX + usableW - 14, y + 19);
    ctx.textAlign = 'left';
    y += overtimeHeaderH;

    overtimeResult.rows
      .slice(0, maxOvertimeShown)
      .forEach(({ row, dayName, duration, conversion }, idx) => {
        const formattedDate = formatShortExcelDate(row.date);
        const preset = row.type ? OVERTIME_SHIFT_PRESETS[row.type] : null;
        const rowPay = overtimeConfig.enabled
          ? Math.round(conversion * overtimeResult.hourlyRate)
          : 0;

        ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
        ctx.fillRect(padX, y, usableW, overtimeRowH);
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 1;
        ctx.strokeRect(padX, y, usableW, overtimeRowH);

        ctx.fillStyle = '#0f172a';
        ctx.font = `500 11.5px ${fontSans}`;
        ctx.fillText(
          clipTextToWidth(
            ctx,
            dayName ? `${dayName}, ${formattedDate}` : `Catatan #${idx + 1}`,
            215
          ),
          padX + 14,
          y + 17
        );

        const shiftText = preset
          ? row.type === 'backup_man_power' && row.backupPersonName
            ? `${preset.shortCode} (${row.backupPersonName.slice(0, 14)})`
            : `${preset.shortCode} · ${preset.label}`
          : '-';
        ctx.fillText(clipTextToWidth(ctx, shiftText, 190), padX + 245, y + 17);

        ctx.fillStyle = '#475569';
        ctx.font = `500 11.5px ${fontMono}`;
        ctx.fillText(
          row.startTime && row.endTime
            ? `${row.startTime} - ${row.endTime}`
            : row.type === 'overtime_holiday'
            ? 'Manual'
            : '-',
          padX + 445,
          y + 17
        );

        ctx.textAlign = 'right';
        ctx.fillText(`${duration} j`, padX + 630, y + 17);
        ctx.fillText(`${conversion} j`, padX + 720, y + 17);

        ctx.fillStyle = '#0369a1';
        ctx.font = `700 11.5px ${fontMono}`;
        ctx.fillText(formatIDR(rowPay), padX + usableW - 14, y + 17);
        ctx.textAlign = 'left';

        y += overtimeRowH;
      });

    if (hasOverflowOvertime) {
      ctx.fillStyle = '#f0f9ff';
      ctx.fillRect(padX, y, usableW, overtimeMoreH);
      ctx.fillStyle = '#0369a1';
      ctx.font = `600 11.5px ${fontSans}`;
      ctx.fillText(
        `+ ${overtimeResult.rows.length - maxOvertimeShown} catatan lembur lainnya (lihat file PDF untuk daftar lengkap)`,
        padX + 14,
        y + 17
      );
      y += overtimeMoreH;
    }

    y += 16;
  }

  // Footer
  y += 18;
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(padX + usableW, y);
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.font = `500 11px ${fontSans}`;
  ctx.fillText(
    'Acuan Regulasi: PPh 21 TER (PP 58/2023 & PMK 168/2023) · Lembur (PP 35/2021) · BPJS Kes (Perpres 64/2020) · BPJS TK (PP 44-46/2015).',
    padX,
    y + 20
  );
  ctx.fillText(
    `Kalkulator GajiKu · Slip gaji digital dibuat otomatis pada ${printDateStr}.`,
    padX,
    y + 38
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Gagal membuat gambar PNG slip gaji.'));
        }
      },
      'image/png',
      1.0
    );
  });
}

export async function downloadPayslipImage(
  input: PayslipPdfInput
): Promise<DownloadBlobResult> {
  const blob = await generatePayslipPngBlob(input);
  const safeFilePeriod = input.periodLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '');
  const fileName = `slip-gaji-${safeFilePeriod || input.monthKey}.png`;

  return downloadBlobFileDetailed(blob, fileName, {
    saveToDocuments: true,
    openShareSheet: false,
  });
}

export async function shareOrDownloadPayslipImage(
  input: PayslipPdfInput
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = await generatePayslipPngBlob(input);
  const safeFilePeriod = input.periodLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '');
  const fileName = `slip-gaji-${safeFilePeriod || input.monthKey}.png`;

  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof File !== 'undefined'
    ) {
      const pngFile = new File([blob], fileName, { type: 'image/png' });
      const canShareFiles =
        typeof navigator.canShare === 'function'
          ? navigator.canShare({ files: [pngFile] })
          : false;

      if (canShareFiles) {
        await navigator.share({
          files: [pngFile],
          title: `Slip Gaji · ${input.periodLabel}`,
          text: `Slip Gaji ${input.periodLabel} · Take-Home Pay ${formatIDR(
            input.totalNetto
          )}`,
        });
        return 'shared';
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    // Fallback to PNG download if Web Share rejects or is unsupported in iframe/browser
  }

  if (isCapacitorNative()) {
    const result = await downloadBlobFile(blob, fileName, {
      saveToDocuments: true,
      shareTitle: `Slip Gaji · ${input.periodLabel}`,
      openShareSheet: true,
    });
    return result === 'cancelled'
      ? 'cancelled'
      : result === 'shared'
      ? 'shared'
      : 'downloaded';
  }

  await downloadBlobFile(blob, fileName);
  return 'downloaded';
}
