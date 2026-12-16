import React from 'react';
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
} from '../utils/formatters';
import { ResponsiveTableWrapper } from './ResponsiveTableWrapper';

interface PayslipDocumentProps {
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

export const PayslipDocument: React.FC<PayslipDocumentProps> = ({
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
}) => {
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
  const deductionPct =
    totalBruto > 0
      ? ((totalDeductions / totalBruto) * 100).toFixed(1).replace('.', ',')
      : '0,0';

  const identityFields = [
    { label: 'Nama Karyawan', value: profile.employeeName.trim() },
    { label: 'NIK / ID', value: profile.employeeId.trim() },
    { label: 'Jabatan', value: profile.jobTitle.trim() },
    { label: 'Departemen', value: profile.department.trim() },
  ].filter((f) => f.value.length > 0);

  return (
    <article className="bg-white text-slate-900 border border-sky-200/80 print:border-0 rounded-xl print:rounded-none overflow-hidden">
      {/* Top Accent Bar */}
      <div className="h-1.5 bg-sky-600" />

      <div className="p-6 sm:p-8 print:p-0 print:pt-4 space-y-5">
        {/* Header Slip */}
        <header className="px-5 py-4 bg-sky-50/80 border border-sky-200/80 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-display text-base font-bold tracking-tight text-sky-950 uppercase">
              {profile.companyName.trim() || 'SLIP GAJI KARYAWAN'}
            </p>
            <p className="text-xs font-medium text-sky-800 mt-0.5">
              RINCIAN PENDAPATAN & POTONGAN BULANAN
            </p>
            <p className="text-[11px] font-mono text-slate-500 mt-1">
              Periode: {periodLabel} · No. Slip: {slipRef}
            </p>
          </div>

          <div className="sm:text-right space-y-0.5 text-xs">
            <p className="font-semibold text-sky-700">Periode {periodLabel}</p>
            <p className="text-[11px] text-slate-500">Dicetak: {printDateStr}</p>
            {pphInfo && (
              <p className="text-[11px] text-slate-600 font-medium">
                PTKP: {pphInfo.ptkp} (TER Kategori {pphInfo.terCategory})
              </p>
            )}
          </div>
        </header>

        {/* Identitas Penerima (opsional bila diisi) */}
        {identityFields.length > 0 && (
          <section className="px-5 py-3.5 border border-sky-200/70 rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-xs">
            {identityFields.map((field) => (
              <div key={field.label} className="flex items-center gap-3">
                <span className="text-slate-500 w-28 shrink-0">{field.label}:</span>
                <span className="font-semibold text-slate-900">{field.value}</span>
              </div>
            ))}
          </section>
        )}

        {/* Ringkasan Eksekutif 3 Kartu */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="px-4 py-3.5 bg-slate-50/80 border border-sky-200/70 rounded-xl">
            <p className="text-[11px] text-slate-500">Pendapatan Kotor (Bruto)</p>
            <p className="mt-1 font-display text-base font-bold text-slate-900 tabular-nums">
              {formatIDR(totalBruto)}
            </p>
          </div>

          <div className="px-4 py-3.5 bg-rose-50/60 border border-rose-200/80 rounded-xl">
            <p className="text-[11px] text-rose-800">Total Potongan & Pajak</p>
            <p className="mt-1 font-display text-base font-bold text-rose-700 tabular-nums">
              {totalDeductions > 0 ? `-${formatIDR(totalDeductions)}` : formatIDR(0)}
            </p>
          </div>

          <div className="px-4 py-3.5 bg-sky-100/70 border border-sky-300/80 rounded-xl">
            <p className="text-[11px] font-semibold text-sky-800 uppercase tracking-wide">
              Gaji Bersih (Take-Home Pay)
            </p>
            <p className="mt-1 font-display text-lg font-bold text-sky-950 tabular-nums">
              {formatIDR(totalNetto)}
            </p>
          </div>
        </section>

        {/* Dua Kolom: I. Rincian Pemasukan & II. Rincian Potongan */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {/* Kolom Kiri: Pemasukan */}
          <div className="border border-sky-200/80 rounded-xl overflow-hidden flex flex-col justify-between">
            <div>
              <div className="px-4 py-2.5 bg-sky-50/80 border-b border-sky-200/70">
                <h2 className="font-display text-xs font-bold text-sky-950 tracking-wide">
                  I. RINCIAN PEMASUKAN
                </h2>
              </div>

              <div className="p-4 space-y-3 text-xs">
                {primaryItems.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between px-2 py-1 bg-slate-50 rounded text-[11px] font-semibold text-slate-600">
                      <span>Gaji Pokok & Tunjangan</span>
                      <span className="font-mono tabular-nums">{formatIDR(primaryTotal)}</span>
                    </div>
                    {primaryItems.map((item) => (
                      <div key={item.id} className="flex items-center justify-between px-2 gap-2">
                        <span className="text-slate-700 leading-snug break-words">{item.name}</span>
                        <span className="font-mono font-medium text-slate-900 tabular-nums shrink-0">
                          {formatIDR(item.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {companyBenefitItems.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between px-2 py-1 bg-sky-50/70 rounded text-[11px] font-semibold text-sky-800">
                      <span>Tunjangan Perusahaan (BPJS)</span>
                      <span className="font-mono tabular-nums">
                        {formatIDR(companyBenefitTotal)}
                      </span>
                    </div>
                    {companyBenefitItems.map((item) => (
                      <div key={item.id} className="flex items-center justify-between px-2 gap-2">
                        <span className="text-slate-700 leading-snug break-words">{item.name}</span>
                        <span className="font-mono font-medium text-slate-900 tabular-nums shrink-0">
                          {formatIDR(item.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-2 py-1 bg-slate-50 rounded text-[11px] font-semibold text-slate-600">
                    <span>Upah Lembur ({overtimeResult.totalDurationHours} jam)</span>
                    <span className="font-mono tabular-nums">
                      {formatIDR(byCategory.lembur)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-2 gap-2">
                    <span className="text-slate-600">
                      Tarif 1/173 ({formatIDR(overtimeResult.hourlyRate)}/jam)
                    </span>
                    <span className="font-mono font-medium text-slate-900 tabular-nums shrink-0">
                      {formatIDR(byCategory.lembur)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-4 py-2.5 bg-sky-50/70 border-t border-sky-100 flex items-center justify-between text-xs font-bold">
              <span className="text-slate-900">Total Pendapatan Bruto</span>
              <span className="font-mono text-sky-800 tabular-nums">
                {formatIDR(totalBruto)}
              </span>
            </div>
          </div>

          {/* Kolom Kanan: Potongan & Pajak */}
          <div className="border border-sky-200/80 rounded-xl overflow-hidden flex flex-col justify-between">
            <div>
              <div className="px-4 py-2.5 bg-sky-50/80 border-b border-sky-200/70">
                <h2 className="font-display text-xs font-bold text-sky-950 tracking-wide">
                  II. RINCIAN POTONGAN & PAJAK
                </h2>
              </div>

              <div className="p-4 space-y-3 text-xs">
                {activeDeductions.length === 0 ? (
                  <p className="text-slate-400 px-2">Tidak ada potongan aktif.</p>
                ) : (
                  <>
                    {companyDeductions.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between px-2 py-1 bg-slate-50 rounded text-[11px] font-semibold text-slate-700">
                          <span>BPJS Ditanggung Perusahaan</span>
                          <span className="font-mono text-rose-700 tabular-nums">
                            -{formatIDR(companyDedTotal)}
                          </span>
                        </div>
                        {companyDeductions.map((ded) => {
                          const amt = calculateDeductionAmount(
                            ded,
                            baseSalary,
                            fixedBase,
                            taxableBruto,
                            periodYear
                          );
                          return (
                            <div
                              key={ded.id}
                              className="flex items-center justify-between px-2 gap-2"
                            >
                              <span className="text-slate-700 leading-snug break-words">{ded.name}</span>
                              <span className="font-mono font-medium text-rose-700 tabular-nums shrink-0">
                                -{formatIDR(amt)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {employeeDeductions.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between px-2 py-1 bg-slate-50 rounded text-[11px] font-semibold text-slate-600">
                          <span>Potongan Karyawan & Pajak</span>
                          <span className="font-mono text-rose-700 tabular-nums">
                            -{formatIDR(employeeDedTotal)}
                          </span>
                        </div>
                        {employeeDeductions.map((ded) => {
                          const amt = calculateDeductionAmount(
                            ded,
                            baseSalary,
                            fixedBase,
                            taxableBruto,
                            periodYear
                          );
                          if (ded.type === 'absence_daily' && amt <= 0) {
                            return null;
                          }
                          return (
                            <div
                              key={ded.id}
                              className="flex items-center justify-between px-2 gap-2"
                            >
                              <span className="text-slate-700 leading-snug break-words">
                                {ded.type === 'pph21_ptkp' && pphInfo
                                  ? `${ded.name} (${pphInfo.ptkp} · ${String(pphInfo.ratePct).replace('.', ',')}%)`
                                  : ded.type === 'absence_daily'
                                  ? `${ded.name} (${ded.absenceDays ?? 0} hari unpaid)`
                                  : ded.name}
                              </span>
                              <span className="font-mono font-medium text-rose-700 tabular-nums shrink-0">
                                -{formatIDR(amt)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="px-4 py-2.5 bg-rose-50/70 border-t border-rose-100 flex items-center justify-between text-xs font-bold">
              <span className="text-slate-900">Total Potongan & Pajak</span>
              <span className="font-mono text-rose-700 tabular-nums">
                {totalDeductions > 0 ? `-${formatIDR(totalDeductions)}` : formatIDR(0)}
              </span>
            </div>
          </div>
        </section>

        {/* Informasi Dasar Perhitungan & Pajak */}
        <section className="px-4 py-3.5 bg-sky-50/50 border border-sky-200/70 rounded-xl space-y-1.5 text-[11.5px]">
          <p className="font-display font-bold text-sky-950 uppercase tracking-wide text-[11px]">
            Informasi Dasar Perhitungan & Pajak
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-slate-600">
            <p>
              {pphInfo ? 'Bruto Kena Pajak (TER): ' : 'Dasar Perhitungan Bruto: '}
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatIDR(pphInfo ? taxableBruto : totalBruto)}
              </span>
              {pphInfo && taxableBruto < totalBruto ? ' (tanpa JHT 3,7% & JP 2%)' : ''}
            </p>
            <p className="sm:text-right">
              PPh 21:{' '}
              <span className="font-semibold text-sky-700">
                {pphInfo
                  ? `TER ${pphInfo.terCategory} (${String(pphInfo.ratePct).replace('.', ',')}%)`
                  : pphPctItem
                  ? `${pphPctItem.value}% dari Bruto`
                  : 'Nonaktif'}
              </span>{' '}
              · Rasio Potongan:{' '}
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {deductionPct}%
              </span>
            </p>
            <p className="sm:col-span-2">
              Tarif Lembur (1/173):{' '}
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatIDR(overtimeResult.hourlyRate)}/jam
              </span>{' '}
              · Durasi: {overtimeResult.totalDurationHours} jam · Konversi PP 35/2021:{' '}
              {overtimeResult.totalConversionHours} jam
            </p>
          </div>
        </section>

        {/* III. Rincian Catatan Lembur (jika ada) */}
        {overtimeResult.rows.length > 0 && (
          <section className="space-y-2 break-inside-avoid">
            <h3 className="font-display text-xs font-bold text-sky-950 tracking-wide">
              III. RINCIAN CATATAN LEMBUR ({overtimeResult.rows.length} Catatan ·{' '}
              {overtimeResult.totalDurationHours} Jam)
            </h3>

            <div className="border border-sky-200/80 rounded-xl overflow-hidden print:overflow-visible">
              <ResponsiveTableWrapper>
                <table className="w-full text-left border-collapse text-[11.5px]">
                <thead>
                  <tr className="bg-sky-50/85 border-b border-sky-200/75 text-sky-950 font-semibold">
                    <th className="py-2 pl-3 pr-2 w-8">No</th>
                    <th className="py-2 px-2">Tanggal & Hari</th>
                    <th className="py-2 px-2">Jenis Shift</th>
                    <th className="py-2 px-2">Jam Kerja</th>
                    <th className="py-2 px-2 text-right">Durasi</th>
                    <th className="py-2 px-2 text-right">Konversi</th>
                    <th className="py-2 pl-2 pr-3 text-right">Upah Lembur</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-100/70">
                  {overtimeResult.rows.map(
                    ({ row, dayName, duration, conversion }, idx) => {
                      const formattedDate = formatShortExcelDate(row.date);
                      const preset = row.type ? OVERTIME_SHIFT_PRESETS[row.type] : null;
                      const rowPay = overtimeConfig.enabled
                        ? Math.round(conversion * overtimeResult.hourlyRate)
                        : 0;

                      return (
                        <tr key={row.id} className="odd:bg-white even:bg-sky-50/[0.18]">
                          <td className="py-1.5 pl-3 pr-2 font-mono text-slate-400 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-1.5 px-2 text-slate-900 whitespace-nowrap">
                            {dayName
                              ? `${dayName}, ${formattedDate}`
                              : `Catatan #${idx + 1}`}
                          </td>
                          <td className="py-1.5 px-2 text-slate-700 whitespace-nowrap">
                            <div>
                              {preset ? `${preset.shortCode} · ${preset.label}` : '-'}
                            </div>
                            {row.type === 'backup_man_power' && row.backupPersonName && (
                              <div className="text-[10.5px] font-medium text-sky-700">
                                Backup: {row.backupPersonName}
                              </div>
                            )}
                          </td>
                          <td className="py-1.5 px-2 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                            {row.startTime && row.endTime
                              ? `${row.startTime}–${row.endTime}`
                              : row.type === 'overtime_holiday'
                              ? 'Jam manual'
                              : '-'}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono text-slate-800 tabular-nums">
                            {duration} jam
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono text-slate-600 tabular-nums">
                            {conversion} jam
                          </td>
                          <td className="py-1.5 pl-2 pr-3 text-right font-mono font-semibold text-sky-700 tabular-nums whitespace-nowrap">
                            {formatIDR(rowPay)}
                          </td>
                        </tr>
                      );
                    }
                  )}
                </tbody>
                </table>
              </ResponsiveTableWrapper>
            </div>
          </section>
        )}

        {/* Footer Dokumen */}
        <footer className="pt-3 border-t border-slate-200 text-[10.5px] text-slate-500 space-y-1">
          <p>
            Acuan Regulasi: PPh 21 TER (PP 58/2023 & PMK 168/2023) · Lembur (PP 35/2021) · BPJS Kesehatan (Perpres 64/2020) · BPJS Ketenagakerjaan (PP 44–46/2015).
          </p>
          <p>Dokumen slip gaji digital dicetak otomatis pada {printDateStr}.</p>
        </footer>
      </div>
    </article>
  );
};
