import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Download,
  FileSpreadsheet,
  HardDriveDownload,
  HardDriveUpload,
  Lock,
  Plus,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  AppTab,
  MonthlySnapshot,
  PayslipProfile,
} from '../types/income';
import { formatCompactIDR, formatIDR } from '../utils/formatters';
import { formatLastBackupSummary } from '../utils/autoBackupFile';
import { downloadBlobFile } from '../utils/nativeFileDownload';
import { MonthDetailModal } from './MonthDetailModal';
import { MonthMutationReceipt } from './MonthMutationReceipt';
import {
  OnboardingFlowEmptyState,
  WorkflowCompletionState,
} from './OnboardingFlowEmptyState';

interface HistoryViewProps {
  snapshots: MonthlySnapshot[];
  currentSnapshot: MonthlySnapshot;
  payslipProfile: PayslipProfile;
  payrollCutoffDay?: number;
  focusMonthKey?: string | null;
  compactNumbers?: boolean;
  isDetailLocked?: boolean;
  isDetailLockActive?: boolean;
  onRequestUnlockDetail?: (onSuccess?: () => void) => void;
  onLockDetail?: () => void;
  onSaveCurrentSnapshot: () => void;
  onEditSnapshot: (snapshot: MonthlySnapshot) => void;
  onEditUnsavedActive: () => void;
  onDeleteSnapshot: (id: string) => void;
  onExportBackup: () => void;
  isExportingBackup?: boolean;
  onRequestRestoreBackup: (rawData: unknown, fileName: string) => void;
  onDownloadedPDF: (label: string) => void;
  onSharedImage?: (label: string, mode: 'shared' | 'downloaded') => void;
  onNavigateTab?: (tab: AppTab, targetElementId?: string) => void;
  isDemoMode?: boolean;
  onLoadDemoSample?: () => void;
  onClearDemoSample?: () => void;
  workflowCompletion?: WorkflowCompletionState;
  lastBackupAt?: string;
  autoBackupOnArchive?: boolean;
  linkedBackupFileName?: string | null;
}

interface ListedMonth {
  snapshot: MonthlySnapshot;
  isUnsavedActive: boolean;
  isCurrentPeriod: boolean;
}

function getEntryKey(entry: ListedMonth): string {
  return `${entry.snapshot.id}-${entry.isUnsavedActive ? 'live' : 'saved'}`;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  snapshots,
  currentSnapshot,
  payslipProfile,
  payrollCutoffDay = 1,
  focusMonthKey,
  compactNumbers = false,
  isDetailLocked = false,
  isDetailLockActive = false,
  onRequestUnlockDetail,
  onLockDetail,
  onSaveCurrentSnapshot,
  onEditSnapshot,
  onEditUnsavedActive,
  onDeleteSnapshot,
  onExportBackup,
  isExportingBackup = false,
  onRequestRestoreBackup,
  onDownloadedPDF,
  onSharedImage,
  onNavigateTab,
  isDemoMode = false,
  onLoadDemoSample,
  onClearDemoSample,
  workflowCompletion,
  lastBackupAt,
  autoBackupOnArchive = false,
  linkedBackupFileName = null,
}) => {
  const [modalEntry, setModalEntry] = useState<ListedMonth | null>(null);
  const [selectedDesktopKey, setSelectedDesktopKey] = useState<string | null>(null);
  const [hoveredChartIdx, setHoveredChartIdx] = useState<number | null>(null);
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isDetailLocked) {
      setModalEntry(null);
    }
  }, [isDetailLocked]);

  const savedSorted = useMemo(
    () => [...snapshots].sort((a, b) => b.monthKey.localeCompare(a.monthKey)),
    [snapshots]
  );

  const hasSavedCurrent = snapshots.some(
    (s) => s.monthKey === currentSnapshot.monthKey
  );

  const listEntries: ListedMonth[] = useMemo(
    () =>
      [
        ...(hasSavedCurrent
          ? []
          : [
              {
                snapshot: currentSnapshot,
                isUnsavedActive: true,
                isCurrentPeriod: true,
              },
            ]),
        ...savedSorted.map((snap) => ({
          snapshot: snap,
          isUnsavedActive: false,
          isCurrentPeriod: snap.monthKey === currentSnapshot.monthKey,
        })),
      ].sort((a, b) => b.snapshot.monthKey.localeCompare(a.snapshot.monthKey)),
    [hasSavedCurrent, currentSnapshot, savedSorted]
  );

  useEffect(() => {
    if (!focusMonthKey) return;
    const match = listEntries.find(
      (entry) => entry.snapshot.monthKey === focusMonthKey
    );
    if (match) {
      setSelectedDesktopKey(getEntryKey(match));
    }
  }, [focusMonthKey, listEntries]);

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    for (const entry of listEntries) {
      const yr = entry.snapshot.monthKey.slice(0, 4);
      if (yr) set.add(yr);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [listEntries]);

  const activeYearFilter =
    yearFilter === 'all' || availableYears.includes(yearFilter)
      ? yearFilter
      : 'all';

  const filteredEntries = useMemo(() => {
    if (activeYearFilter === 'all') return listEntries;
    return listEntries.filter(
      (entry) => entry.snapshot.monthKey.slice(0, 4) === activeYearFilter
    );
  }, [listEntries, activeYearFilter]);

  const groupedByYear = useMemo(() => {
    const groups: { year: string; entries: ListedMonth[] }[] = [];
    for (const entry of filteredEntries) {
      const year = entry.snapshot.monthKey.slice(0, 4) || 'Lainnya';
      const existing = groups.find((g) => g.year === year);
      if (existing) {
        existing.entries.push(entry);
      } else {
        groups.push({ year, entries: [entry] });
      }
    }
    return groups;
  }, [filteredEntries]);

  const desktopSelectedEntry = useMemo(() => {
    if (filteredEntries.length === 0) return null;
    if (selectedDesktopKey) {
      const found = filteredEntries.find(
        (entry) => getEntryKey(entry) === selectedDesktopKey
      );
      if (found) return found;
    }
    return filteredEntries[0];
  }, [filteredEntries, selectedDesktopKey]);

  const chartSorted = useMemo(
    () =>
      [...filteredEntries]
        .map((e) => e.snapshot)
        .sort((a, b) => a.monthKey.localeCompare(b.monthKey)),
    [filteredEntries]
  );

  const maxBruto = Math.max(1, ...chartSorted.map((s) => s.bruto));
  const totalNetto = filteredEntries.reduce(
    (sum, e) => sum + e.snapshot.netto,
    0
  );
  const avgNetto =
    filteredEntries.length > 0
      ? Math.round(totalNetto / filteredEntries.length)
      : 0;

  const handleSelectMutationRow = (entry: ListedMonth) => {
    const key = getEntryKey(entry);
    setSelectedDesktopKey(key);
    const isDesktop =
      typeof window !== 'undefined' &&
      window.matchMedia('(min-width: 1024px)').matches;

    if (isDetailLocked) {
      onRequestUnlockDetail?.(() => {
        if (!isDesktop) {
          setModalEntry(entry);
        }
      });
      return;
    }

    if (!isDesktop) {
      setModalEntry(entry);
    }
  };

  const handleExportRecapCSV = () => {
    setRestoreError(null);
    try {
      const escapeCSV = (val: string) => `"${val.replace(/"/g, '""')}"`;
      const header = [
        'Periode',
        'Status',
        'Pendapatan Bruto (IDR)',
        'Upah Lembur (IDR)',
        'Bonus & Lainnya (IDR)',
        'Total Potongan & Pajak (IDR)',
        'Pendapatan Bersih Netto (IDR)',
      ]
        .map(escapeCSV)
        .join(',');

      const dataRows = listEntries.map((entry) => {
        const { snapshot, isUnsavedActive, isCurrentPeriod } = entry;
        const status = isUnsavedActive
          ? 'Periode aktif (belum diarsipkan)'
          : isCurrentPeriod
          ? 'Periode aktif (tersimpan)'
          : 'Tersimpan';

        return [
          snapshot.label,
          status,
          String(snapshot.bruto),
          String(snapshot.overtimeTotal),
          String(snapshot.bonusTotal),
          String(snapshot.deductions),
          String(snapshot.netto),
        ]
          .map(escapeCSV)
          .join(',');
      });

      const csvContent = '\uFEFF' + [header, ...dataRows].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const dateStamp = new Date().toISOString().slice(0, 10);
      void downloadBlobFile(blob, `rekap-gaji-per-bulan-${dateStamp}.csv`, {
        saveToDocuments: true,
        shareTitle: 'Rekap Gaji Per Bulan (CSV)',
      });
    } catch {
      setRestoreError('Gagal mengekspor rekap CSV bulanan. Silakan coba lagi.');
    }
  };

  const handleRestoreFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setRestoreError(null);
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      onRequestRestoreBackup(parsed, file.name);
    } catch {
      setRestoreError(
        'File backup tidak valid. Pastikan Anda memilih file .json hasil backup dari Kalkulator GajiKu.'
      );
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Panduan Alur & Contoh Data Uji Coba saat belum ada arsip bulanan tersimpan */}
      {snapshots.length === 0 && (
        <OnboardingFlowEmptyState
          title="Belum Ada Arsip Riwayat Gaji Bulanan"
          description="Periode berjalan saat ini ditampilkan sementara di daftar di bawah. Arsipkan bulan saat gajian agar tren dan slip PDF tiap bulan tersimpan permanen."
          completion={
            workflowCompletion ?? {
              hasBaseSalary: currentSnapshot.bruto > 0,
              hasOvertime: currentSnapshot.overtimeTotal > 0,
              hasHrComparison: false,
              hasHistorySnapshots: false,
            }
          }
          onNavigateTab={onNavigateTab}
          primaryAction={{
            label: `Simpan ${currentSnapshot.label}`,
            onClick: onSaveCurrentSnapshot,
          }}
          isDemoMode={isDemoMode}
          onLoadDemoSample={onLoadDemoSample}
          onClearDemoSample={onClearDemoSample}
          compact
        />
      )}

      {/* Baris Filter Tahun & Simpan Bulan + Strip Rata-rata Bersih ala m-Banking */}
      <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-2.5">
          {/* Filter Tahun */}
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-sky-50/90 border border-sky-200/70 rounded-xl"
            role="tablist"
            aria-label="Filter tahun mutasi gaji"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeYearFilter === 'all'}
              onClick={() => setYearFilter('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                activeYearFilter === 'all'
                  ? 'bg-white text-sky-900 shadow-xs border border-sky-200/70'
                  : 'text-slate-600 hover:text-sky-900'
              }`}
            >
              Semua
            </button>
            {availableYears.map((yr) => (
              <button
                key={yr}
                type="button"
                role="tab"
                aria-selected={activeYearFilter === yr}
                onClick={() => setYearFilter(yr)}
                className={`px-3 py-1.5 text-xs font-mono font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  activeYearFilter === yr
                    ? 'bg-white text-sky-900 shadow-xs border border-sky-200/70'
                    : 'text-slate-600 hover:text-sky-900'
                }`}
              >
                {yr}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onSaveCurrentSnapshot}
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>
              {hasSavedCurrent
                ? `Perbarui ${currentSnapshot.label}`
                : `Simpan ${currentSnapshot.label}`}
            </span>
          </button>
        </div>

        {/* Strip Rata-rata Bersih & Info Auto-Cutoff */}
        <div className="px-4 sm:px-6 py-3 bg-sky-50/65 border-t border-sky-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span className="font-medium text-slate-600">
              Rata-rata Bersih{' '}
              <span className="text-slate-400">({filteredEntries.length} bln)</span>
            </span>
            <span className="text-[11px] text-sky-700">
              · Tersimpan otomatis tiap lewat cutoff (
              {payrollCutoffDay <= 1
                ? 'akhir bulan'
                : `tgl ${payrollCutoffDay - 1}`}
              )
            </span>
          </div>
          <span className="font-mono font-bold text-slate-900 tabular-nums">
            {formatIDR(avgNetto)} / bln
          </span>
        </div>
      </section>

      {/* Master-Detail Mutasi Bulanan: List Bersih (Mobile & Kiri Desktop) + Resi Detail (Kanan Desktop) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Daftar Mutasi Bulanan */}
        <section className="lg:col-span-6 bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
          {groupedByYear.length === 0 ? (
            <div className="px-4 sm:px-6 py-10 text-center text-xs text-slate-500">
              Belum ada data mutasi untuk periode ini.
            </div>
          ) : (
            <div>
              {groupedByYear.map((group, groupIdx) => (
                <div key={group.year}>
                  <div
                    className={`px-4 sm:px-5 py-2.5 bg-sky-50/60 ${
                      groupIdx === 0 ? 'border-b' : 'border-y'
                    } border-sky-100 flex items-center justify-between`}
                  >
                    <span className="font-display text-xs font-bold text-sky-950 tracking-wide">
                      {group.year}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {group.entries.length} periode
                    </span>
                  </div>
                  <div className="divide-y divide-sky-100/80">
                    {group.entries.map((entry) => {
                      const { snapshot, isUnsavedActive, isCurrentPeriod } = entry;
                      const entryKey = getEntryKey(entry);
                      const isDesktopSelected =
                        desktopSelectedEntry &&
                        getEntryKey(desktopSelectedEntry) === entryKey;

                      return (
                        <button
                          key={entryKey}
                          type="button"
                          onClick={() => handleSelectMutationRow(entry)}
                          className={`w-full text-left px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                            isDesktopSelected
                              ? 'bg-sky-50/75 lg:bg-sky-50/90 hover:bg-sky-100/60'
                              : 'bg-white/40 hover:bg-sky-50/60 active:bg-sky-50/80'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span
                              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                                isCurrentPeriod
                                  ? 'bg-sky-600 text-white border-sky-600'
                                  : 'bg-sky-50 text-sky-600 border-sky-200/75'
                              }`}
                              aria-hidden="true"
                            >
                              <Wallet className="w-4 h-4" />
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <span className="font-semibold text-[13.5px] sm:text-sm text-slate-900 leading-snug break-words">
                                  {snapshot.label}
                                </span>
                                {isCurrentPeriod && (
                                  <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-sky-100 text-sky-800 border border-sky-200/70 rounded shrink-0">
                                    Aktif
                                  </span>
                                )}
                              </div>
                              <p className="text-[11.5px] text-slate-500 mt-0.5 leading-snug break-words tabular-nums">
                                Bruto {formatCompactIDR(snapshot.bruto)} · Potongan{' '}
                                {snapshot.deductions > 0
                                  ? `-${formatCompactIDR(snapshot.deductions)}`
                                  : formatCompactIDR(0)}
                                {isUnsavedActive
                                  ? ' · Belum disimpan'
                                  : snapshot.isAutoSaved
                                  ? ' · Auto cutoff'
                                  : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-mono font-bold text-[13px] sm:text-sm text-emerald-700 tabular-nums whitespace-nowrap">
                              +
                              {compactNumbers
                                ? formatCompactIDR(snapshot.netto)
                                : formatIDR(snapshot.netto)}
                            </span>
                            {isDetailLocked ? (
                              <Lock
                                className="w-3.5 h-3.5 text-sky-600/80 shrink-0"
                                aria-label="Detail terkunci PIN"
                              />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Panel Kanan (Desktop Only): Resi Rincian Mutasi Terpilih */}
        <section className="hidden lg:block lg:col-span-6 min-w-0 bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden lg:sticky lg:top-24">
          {desktopSelectedEntry ? (
            isDetailLocked ? (
              <div className="p-8 text-center space-y-4">
                <div className="w-12 h-12 mx-auto rounded-full bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="space-y-1 max-w-sm mx-auto">
                  <h2 className="font-display text-[15px] font-semibold text-slate-900">
                    Rincian Mutasi Terkunci
                  </h2>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Detail gaji, rincian lembur, potongan, dan unduhan slip PDF untuk{' '}
                    <span className="font-semibold text-slate-700">
                      {desktopSelectedEntry.snapshot.label}
                    </span>{' '}
                    dilindungi PIN 6 digit.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRequestUnlockDetail?.()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Buka Rincian dengan PIN</span>
                </button>
              </div>
            ) : (
              <>
                <div className="px-6 py-4 border-b border-sky-100 bg-sky-50/40 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-[15px] font-semibold text-slate-900 leading-snug break-words">
                      Rincian Mutasi · {desktopSelectedEntry.snapshot.label}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 leading-snug break-words">
                      {desktopSelectedEntry.isUnsavedActive
                        ? 'Periode aktif saat ini (belum diarsipkan)'
                        : `${
                            desktopSelectedEntry.snapshot.isAutoSaved
                              ? 'Tersimpan otomatis setelah cutoff pada '
                              : 'Tersimpan pada '
                          }${(() => {
                            const d = desktopSelectedEntry.snapshot.savedAt
                              ? new Date(desktopSelectedEntry.snapshot.savedAt)
                              : null;
                            return d && !Number.isNaN(d.getTime())
                              ? new Intl.DateTimeFormat('id-ID', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                }).format(d)
                              : '-';
                          })()}`}
                    </p>
                  </div>

                  {isDetailLockActive && onLockDetail && (
                    <button
                      type="button"
                      onClick={onLockDetail}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-sky-700 bg-white hover:bg-sky-50 border border-sky-200 rounded-lg transition-colors shrink-0"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Kunci</span>
                    </button>
                  )}
                </div>

                <div className="p-6">
                  <MonthMutationReceipt
                    snapshot={desktopSelectedEntry.snapshot}
                    isUnsavedActive={desktopSelectedEntry.isUnsavedActive}
                    payslipProfile={payslipProfile}
                    onDownloadedPDF={onDownloadedPDF}
                    onSharedImage={onSharedImage}
                    onEdit={() =>
                      desktopSelectedEntry.isUnsavedActive
                        ? onEditUnsavedActive()
                        : onEditSnapshot(desktopSelectedEntry.snapshot)
                    }
                    onDelete={
                      !desktopSelectedEntry.isUnsavedActive
                        ? () => onDeleteSnapshot(desktopSelectedEntry.snapshot.id)
                        : undefined
                    }
                    showInlineActions={true}
                  />
                </div>
              </>
            )
          ) : (
            <div className="p-8 text-center text-xs text-slate-500">
              Pilih salah satu bulan di daftar sebelah kiri untuk melihat rincian mutasi.
            </div>
          )}
        </section>
      </div>

      {/* Grafik Tren Bruto vs Bersih — Desain SVG Kompak & Interaktif */}
      <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
        {(() => {
          const activeIdx =
            hoveredChartIdx !== null &&
            hoveredChartIdx >= 0 &&
            hoveredChartIdx < chartSorted.length
              ? hoveredChartIdx
              : Math.max(0, chartSorted.length - 1);
          const activeSnap = chartSorted[activeIdx] ?? null;
          const prevSnap = activeIdx > 0 ? chartSorted[activeIdx - 1] : null;
          const momDiffPct =
            activeSnap && prevSnap && prevSnap.netto > 0
              ? ((activeSnap.netto - prevSnap.netto) / prevSnap.netto) * 100
              : null;

          const svgW = 560;
          const svgH = 114;
          const padL = 8;
          const padR = 8;
          const padT = 12;
          const padB = 10;
          const plotW = svgW - padL - padR;
          const plotH = svgH - padT - padB;
          const baselineY = padT + plotH;

          const count = chartSorted.length;
          const points = chartSorted.map((snap, idx) => {
            const x =
              count <= 1
                ? padL + plotW / 2
                : padL + (idx / (count - 1)) * plotW;
            const brutoY =
              baselineY - Math.max(0, Math.min(1, snap.bruto / maxBruto)) * plotH;
            const nettoY =
              baselineY - Math.max(0, Math.min(1, snap.netto / maxBruto)) * plotH;
            return { x, brutoY, nettoY, snap, idx };
          });

          const buildSmoothPath = (pts: { x: number; y: number }[]) => {
            if (pts.length === 0) return '';
            if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
            let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
            for (let i = 0; i < pts.length - 1; i += 1) {
              const p0 = pts[i];
              const p1 = pts[i + 1];
              const cx = ((p0.x + p1.x) / 2).toFixed(1);
              d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
            }
            return d;
          };

          const nettoLinePts = points.map((p) => ({ x: p.x, y: p.nettoY }));
          const brutoLinePts = points.map((p) => ({ x: p.x, y: p.brutoY }));
          const nettoPath = buildSmoothPath(nettoLinePts);
          const brutoPath = buildSmoothPath(brutoLinePts);
          const nettoAreaPath =
            points.length >= 2
              ? `${nettoPath} L ${points[points.length - 1].x.toFixed(1)} ${baselineY} L ${points[0].x.toFixed(1)} ${baselineY} Z`
              : '';
          const activePt = points[activeIdx] ?? null;

          const formatShortMonthTick = (snap: MonthlySnapshot) => {
            const parts = snap.label.trim().split(/\s+/);
            if (parts.length >= 2) {
              return `${parts[0].slice(0, 3)} '${parts[1].slice(-2)}`;
            }
            return snap.label.slice(0, 6);
          };

          return (
            <>
              <div className="px-4 sm:px-5 py-3 border-b border-sky-100 bg-sky-50/40 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <TrendingUp className="w-4 h-4 text-sky-700 shrink-0" />
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-semibold text-slate-900 leading-snug">
                      Tren Bruto vs Bersih
                    </h3>
                    <p className="text-[11px] text-slate-500 tabular-nums leading-snug truncate">
                      Rata-rata bersih {formatCompactIDR(avgNetto)} · {filteredEntries.length} periode ({formatCompactIDR(totalNetto)})
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3.5 text-[11px] font-medium text-slate-600 shrink-0">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="w-3 h-0.5 border-t-2 border-dashed border-sky-400"
                      aria-hidden="true"
                    />
                    Bruto
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full bg-sky-600"
                      aria-hidden="true"
                    />
                    Bersih
                  </span>
                </div>
              </div>

              <div className="px-3.5 sm:px-5 py-3 space-y-2">
                {/* Strip Angka Periode Terpilih — Ringkas & Informatif */}
                {activeSnap && (
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2 bg-sky-50/55 border border-sky-100 rounded-xl text-xs tabular-nums">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-slate-900 truncate">
                        {activeSnap.label}
                      </span>
                      {momDiffPct !== null && (
                        <span
                          className={`text-[11px] font-semibold ${
                            momDiffPct >= 0 ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {momDiffPct >= 0 ? '+' : ''}
                          {momDiffPct.toFixed(1).replace('.', ',')}% bln sblm
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 sm:gap-4 shrink-0">
                      <span className="text-[11px] text-slate-500">
                        Bruto:{' '}
                        <strong className="font-mono font-semibold text-slate-700">
                          {formatCompactIDR(activeSnap.bruto)}
                        </strong>
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Bersih:{' '}
                        <strong className="font-mono font-bold text-sky-700">
                          {formatIDR(activeSnap.netto)}
                        </strong>
                      </span>
                    </div>
                  </div>
                )}

                {/* Area & Line SVG Kompak */}
                {points.length > 0 && (
                  <div className="w-full">
                    <svg
                      viewBox={`0 0 ${svgW} ${svgH}`}
                      className="w-full h-auto min-h-[100px] max-h-[145px] overflow-visible select-none"
                      role="img"
                      aria-label="Grafik tren pendapatan bruto dan bersih"
                    >
                      <defs>
                        <linearGradient id="historyNettoFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#0284c7" stopOpacity="0.24" />
                          <stop offset="100%" stopColor="#0284c7" stopOpacity="0.01" />
                        </linearGradient>
                      </defs>

                      {/* Grid horizontal tipis */}
                      {[0, 0.5, 1].map((ratio) => {
                        const gy = padT + ratio * plotH;
                        return (
                          <line
                            key={ratio}
                            x1={padL}
                            y1={gy}
                            x2={svgW - padR}
                            y2={gy}
                            stroke={ratio === 1 ? '#bae6fd' : '#e0f2fe'}
                            strokeWidth="1"
                            strokeDasharray={ratio === 1 ? undefined : '3 3'}
                          />
                        );
                      })}

                      {/* Kurva & Area */}
                      {points.length >= 2 ? (
                        <>
                          <path d={nettoAreaPath} fill="url(#historyNettoFill)" />
                          <path
                            d={brutoPath}
                            fill="none"
                            stroke="#38bdf8"
                            strokeWidth="1.75"
                            strokeDasharray="4 3"
                            strokeLinecap="round"
                          />
                          <path
                            d={nettoPath}
                            fill="none"
                            stroke="#0284c7"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                          />
                        </>
                      ) : (
                        /* Single-period visual bar & node */
                        (() => {
                          const p = points[0];
                          return (
                            <>
                              <rect
                                x={p.x - 16}
                                y={p.brutoY}
                                width="14"
                                height={Math.max(4, baselineY - p.brutoY)}
                                rx="3"
                                fill="#bae6fd"
                              />
                              <rect
                                x={p.x + 2}
                                y={p.nettoY}
                                width="14"
                                height={Math.max(4, baselineY - p.nettoY)}
                                rx="3"
                                fill="#0284c7"
                              />
                            </>
                          );
                        })()
                      )}

                      {/* Garis penunjuk vertikal titik aktif */}
                      {activePt && points.length >= 2 && (
                        <line
                          x1={activePt.x}
                          y1={padT}
                          x2={activePt.x}
                          y2={baselineY}
                          stroke="#0284c7"
                          strokeOpacity="0.25"
                          strokeWidth="1"
                          strokeDasharray="2 2"
                        />
                      )}

                      {/* Titik interaktif */}
                      {points.map((pt) => {
                        const isActive = pt.idx === activeIdx;
                        return (
                          <g key={pt.snap.id}>
                            {points.length >= 2 && (
                              <>
                                <circle
                                  cx={pt.x}
                                  cy={pt.brutoY}
                                  r={isActive ? 3.5 : 2}
                                  fill={isActive ? '#38bdf8' : '#7dd3fc'}
                                  stroke="#ffffff"
                                  strokeWidth="1"
                                />
                                <circle
                                  cx={pt.x}
                                  cy={pt.nettoY}
                                  r={isActive ? 4.8 : 2.8}
                                  fill="#0284c7"
                                  stroke="#ffffff"
                                  strokeWidth={isActive ? '2' : '1.25'}
                                />
                              </>
                            )}
                            <rect
                              x={
                                points.length <= 1
                                  ? padL
                                  : Math.max(padL, pt.x - plotW / Math.max(2, (count - 1) * 2))
                              }
                              y={0}
                              width={
                                points.length <= 1
                                  ? plotW
                                  : plotW / Math.max(1, count - 1)
                              }
                              height={svgH}
                              fill="transparent"
                              className="cursor-pointer"
                              onMouseEnter={() => setHoveredChartIdx(pt.idx)}
                              onClick={() => setHoveredChartIdx(pt.idx)}
                            />
                          </g>
                        );
                      })}
                    </svg>

                    {/* Label sumbu X ringkas & bisa diketuk */}
                    <div className="mt-1 flex items-center justify-between gap-1 overflow-x-auto no-scrollbar">
                      {points.map((pt) => {
                        const isActive = pt.idx === activeIdx;
                        return (
                          <button
                            key={pt.snap.id}
                            type="button"
                            onClick={() => setHoveredChartIdx(pt.idx)}
                            className={`px-1.5 py-0.5 rounded-md text-[10.5px] tabular-nums whitespace-nowrap transition-colors cursor-pointer ${
                              isActive
                                ? 'font-bold text-sky-700 bg-sky-50'
                                : 'font-medium text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            {formatShortMonthTick(pt.snap)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </>
          );
        })()}
      </section>

      {/* Cadangkan, Pulihkan & Ekspor Data (Paling Bawah) */}
      <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-sky-100 bg-sky-50/40 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-[15px] font-semibold text-slate-900">
              Cadangkan &amp; Ekspor
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Terakhir dicadangkan:{' '}
              <span className="font-semibold text-slate-700">
                {formatLastBackupSummary(lastBackupAt)}
              </span>
              {linkedBackupFileName
                ? ` · Auto-sync: ${linkedBackupFileName}`
                : autoBackupOnArchive
                ? ' · Auto-backup aktif saat arsip bulan'
                : ''}
            </p>
          </div>
        </div>

        <div className="p-4 sm:p-6 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={handleExportRecapCSV}
              className="flex items-center justify-center gap-2 px-4 py-3 text-xs font-semibold text-sky-800 bg-sky-50/80 hover:bg-sky-100 border border-sky-200/80 rounded-xl transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 text-sky-600 shrink-0" />
              <span>Unduh Rekap CSV</span>
            </button>

            <button
              type="button"
              disabled={isExportingBackup}
              onClick={onExportBackup}
              className="flex items-center justify-center gap-2 px-4 py-3 text-xs font-semibold text-slate-800 bg-white hover:bg-sky-50/60 disabled:opacity-60 disabled:cursor-not-allowed border border-sky-200/80 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <HardDriveDownload className="w-4 h-4 text-sky-600 shrink-0" />
              <span>{isExportingBackup ? 'Menyimpan...' : 'Cadangkan JSON'}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-2 px-4 py-3 text-xs font-semibold text-slate-800 bg-white hover:bg-sky-50/60 border border-sky-200/80 rounded-xl transition-colors whitespace-nowrap"
            >
              <HardDriveUpload className="w-4 h-4 text-sky-600 shrink-0" />
              <span>Pulihkan JSON</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleRestoreFileChange}
              className="hidden"
              aria-label="Pilih file backup JSON"
            />
          </div>

          {restoreError && (
            <p role="alert" className="text-xs font-medium text-rose-700">
              {restoreError}
            </p>
          )}

          <p className="text-[11.5px] text-slate-400 flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              Ketuk bulan di daftar mutasi untuk melihat rincian &amp; mengunduh Slip Gaji PDF.
            </span>
          </p>
        </div>
      </section>

      <MonthDetailModal
        snapshot={isDetailLocked ? null : modalEntry?.snapshot ?? null}
        isUnsavedActive={modalEntry?.isUnsavedActive}
        payslipProfile={payslipProfile}
        onClose={() => setModalEntry(null)}
        onEdit={
          modalEntry
            ? () =>
                modalEntry.isUnsavedActive
                  ? onEditUnsavedActive()
                  : onEditSnapshot(modalEntry.snapshot)
            : undefined
        }
        onDelete={onDeleteSnapshot}
        onDownloadedPDF={onDownloadedPDF}
        onSharedImage={onSharedImage}
      />
    </div>
  );
};
