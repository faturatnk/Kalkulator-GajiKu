import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FileDown,
  FileSearch,
  FileUp,
  Image,
  KeyRound,
  Plus,
  RefreshCw,
  Scale,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  AppTab,
  ComparisonBucketKey,
  HrComparisonHistoryRecord,
  HrPayslipData,
  HrPayslipLineItem,
  MonthlySnapshot,
  PayslipProfile,
} from '../types/income';
import { formatIDR } from '../utils/formatters';
import {
  BUCKET_ORDER,
  COMPARISON_BUCKET_META,
  HrPdfPasswordError,
  NormalizedAppSource,
  buildNormalizedAppSourceFromSnapshot,
  computePayslipComparison,
  normalizeComparisonBucket,
  parseHrPayslipPdf,
  reconcileHrPayslipItems,
} from '../utils/hrPayslipParser';
import {
  downloadComparisonReportImage,
  exportComparisonReportPDF,
} from '../utils/comparisonReportExport';
import { ThemedSelect } from './ThemedSelect';
import {
  OnboardingFlowEmptyState,
  WorkflowCompletionState,
} from './OnboardingFlowEmptyState';

interface PayslipComparisonPanelProps {
  activeAppSource: NormalizedAppSource;
  activePeriodLabel: string;
  snapshots: MonthlySnapshot[];
  payslipProfile: PayslipProfile;
  holidayDates?: Set<string>;
  hourlyDivisor?: number;
  hrData: HrPayslipData | null;
  onChangeHrData: (next: HrPayslipData | null) => void;
  hrComparisonsByMonth?: Record<string, HrComparisonHistoryRecord>;
  onSaveMonthComparison?: (record: HrComparisonHistoryRecord) => void;
  onDeleteMonthComparison?: (monthKey: string) => void;
  initialSourceMonthKey?: string | null;
  onConsumedInitialMonth?: () => void;
  isDemoMode?: boolean;
  onLoadDemoSample?: () => void;
  onClearDemoSample?: () => void;
  onNavigateTab?: (tab: AppTab, targetElementId?: string) => void;
  workflowCompletion?: WorkflowCompletionState;
  hideAmounts?: boolean;
  onShowToast?: (msg: string) => void;
}

type TableFilter = 'all' | 'diff' | 'income' | 'deduction';

function formatSignedIDR(diff: number): string {
  if (diff === 0) return formatIDR(0);
  if (diff > 0) return `+${formatIDR(diff)}`;
  return `-${formatIDR(Math.abs(diff))}`;
}

function formatHours(val: number | null | undefined): string {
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

function getDiffPresentation(
  side: 'income' | 'deduction',
  appAmount: number,
  hrAmount: number,
  diff: number
): {
  isMatch: boolean;
  isNegativeImpact: boolean;
  toneClass: string;
  statusText: string;
} {
  if (diff === 0) {
    return {
      isMatch: true,
      isNegativeImpact: false,
      toneClass: 'text-emerald-600',
      statusText: 'Cocok',
    };
  }

  const isNegativeImpact =
    (side === 'income' && diff < 0) || (side === 'deduction' && diff > 0);
  const toneClass = isNegativeImpact ? 'text-rose-600' : 'text-sky-700';

  let statusText = diff > 0 ? 'Lebih besar di slip HR' : 'Lebih kecil di slip HR';
  if (appAmount === 0 && hrAmount > 0) {
    statusText = 'Lebih besar di slip HR (hanya di HR)';
  } else if (hrAmount === 0 && appAmount > 0) {
    statusText = 'Lebih besar di aplikasi (hanya di App)';
  }

  return {
    isMatch: false,
    isNegativeImpact,
    toneClass,
    statusText,
  };
}

export const PayslipComparisonPanel: React.FC<PayslipComparisonPanelProps> = ({
  activeAppSource,
  activePeriodLabel,
  snapshots,
  payslipProfile,
  holidayDates,
  hourlyDivisor = 173,
  hrData,
  onChangeHrData,
  hrComparisonsByMonth = {},
  onSaveMonthComparison,
  onDeleteMonthComparison,
  initialSourceMonthKey,
  onConsumedInitialMonth,
  isDemoMode = false,
  onLoadDemoSample,
  onClearDemoSample,
  onNavigateTab,
  workflowCompletion,
  hideAmounts = false,
  onShowToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedSourceId, setSelectedSourceId] = useState<string>('active');
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isDownloadingReportImg, setIsDownloadingReportImg] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  // Password-protected PDF flow
  const [pendingLockedFile, setPendingLockedFile] = useState<File | null>(null);
  const [pdfPassword, setPdfPassword] = useState('');
  const [showPdfPassword, setShowPdfPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Table filter & detail drawers
  const [tableFilter, setTableFilter] = useState<TableFilter>('all');
  const [showAllSubDetails, setShowAllSubDetails] = useState<boolean>(false);
  const [collapsedBuckets, setCollapsedBuckets] = useState<Record<string, boolean>>({});
  const [isOvertimeEditOpen, setIsOvertimeEditOpen] = useState(false);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isRawTextOpen, setIsRawTextOpen] = useState(false);

  // Add item form inside HR editor
  const [newItemLabel, setNewItemLabel] = useState('');
  const [newItemBucket, setNewItemBucket] = useState<ComparisonBucketKey>('tunjangan');
  const [newItemAmount, setNewItemAmount] = useState('');

  const [localPrivacyMask, setLocalPrivacyMask] = useState(false);
  const effectiveHidden = hideAmounts || localPrivacyMask;

  const maskValue = (text: string) => (effectiveHidden ? 'Rp ••••••••' : text);

  const selectedSnapshot = useMemo(() => {
    if (selectedSourceId === 'active') return null;
    return snapshots.find((s) => s.id === selectedSourceId) ?? null;
  }, [selectedSourceId, snapshots]);

  const selectedAppSource = useMemo<NormalizedAppSource>(() => {
    if (selectedSourceId === 'active') return activeAppSource;
    return selectedSnapshot
      ? buildNormalizedAppSourceFromSnapshot(
          selectedSnapshot,
          holidayDates,
          hourlyDivisor
        )
      : activeAppSource;
  }, [selectedSourceId, activeAppSource, selectedSnapshot, holidayDates, hourlyDivisor]);

  const appSourceOptions = useMemo(() => {
    const activeSaved = hrComparisonsByMonth[activeAppSource.monthKey];
    const opts = [
      {
        value: 'active',
        label: `Periode Aktif (${activePeriodLabel})${
          activeSaved ? ' · Ada Slip HR' : ''
        }`,
      },
    ];
    const sortedSnaps = [...snapshots].sort((a, b) =>
      b.monthKey.localeCompare(a.monthKey)
    );
    sortedSnaps.forEach((snap) => {
      const hasSavedHr = Boolean(hrComparisonsByMonth[snap.monthKey]);
      opts.push({
        value: snap.id,
        label: `Arsip · ${snap.label} (${formatIDR(snap.netto)})${
          hasSavedHr ? ' · Ada Slip HR' : ''
        }`,
      });
    });
    return opts;
  }, [activePeriodLabel, activeAppSource.monthKey, snapshots, hrComparisonsByMonth]);

  const bucketOptions = useMemo(
    () =>
      BUCKET_ORDER.map((key) => ({
        value: key,
        label: `${COMPARISON_BUCKET_META[key].side === 'income' ? 'Pemasukan' : 'Potongan'} · ${
          COMPARISON_BUCKET_META[key].label
        }`,
      })),
    []
  );

  const reconciledHrData = useMemo(
    () => (hrData ? reconcileHrPayslipItems(hrData) : null),
    [hrData]
  );

  const comparison = useMemo(() => {
    if (!reconciledHrData) return null;
    return computePayslipComparison(selectedAppSource, reconciledHrData);
  }, [selectedAppSource, reconciledHrData]);

  const savedMonthRecords = useMemo(
    () =>
      Object.values(hrComparisonsByMonth).sort((a, b) =>
        b.monthKey.localeCompare(a.monthKey)
      ),
    [hrComparisonsByMonth]
  );

  // Sync when navigating here with a specific target monthKey (e.g. from Riwayat Gaji)
  useEffect(() => {
    if (!initialSourceMonthKey) return;
    if (initialSourceMonthKey === activeAppSource.monthKey) {
      setSelectedSourceId('active');
    } else {
      const snap = snapshots.find((s) => s.monthKey === initialSourceMonthKey);
      if (snap) {
        setSelectedSourceId(snap.id);
      }
    }
    const saved = hrComparisonsByMonth[initialSourceMonthKey];
    onChangeHrData(saved ? saved.hrData : null);
    setParseError(null);
    setPendingLockedFile(null);
    setPdfPassword('');
    setPasswordError(null);
    onConsumedInitialMonth?.();
  }, [
    initialSourceMonthKey,
    activeAppSource.monthKey,
    snapshots,
    hrComparisonsByMonth,
    onChangeHrData,
    onConsumedInitialMonth,
  ]);

  // Reset selectedSourceId to 'active' if the referenced snapshot was deleted or demo data cleared
  useEffect(() => {
    if (selectedSourceId === 'active') return;
    const stillExists = snapshots.some((s) => s.id === selectedSourceId);
    if (!stillExists) {
      setSelectedSourceId('active');
    }
  }, [selectedSourceId, snapshots]);

  // Persist current month's comparison result automatically into hrComparisonsByMonth
  useEffect(() => {
    if (!reconciledHrData || !comparison || !onSaveMonthComparison) return;
    const currentMonthKey = selectedAppSource.monthKey;
    const existing = hrComparisonsByMonth[currentMonthKey];
    const sourceType: 'active' | 'snapshot' =
      selectedSourceId === 'active' || !selectedSnapshot ? 'active' : 'snapshot';

    const isSameAsExisting =
      existing &&
      existing.sourceType === sourceType &&
      existing.snapshotId === selectedSnapshot?.id &&
      existing.appBruto === comparison.appBruto &&
      existing.appDeductions === comparison.appDeductions &&
      existing.appNetto === comparison.appNetto &&
      existing.hrBruto === comparison.hrBruto &&
      existing.hrDeductions === comparison.hrDeductions &&
      existing.hrNetto === comparison.hrNetto &&
      existing.matchedCount === comparison.matchedCount &&
      existing.discrepancyCount === comparison.discrepancyCount &&
      existing.hrData.uploadedAt === reconciledHrData.uploadedAt &&
      existing.hrData.items.length === reconciledHrData.items.length &&
      JSON.stringify(existing.hrData.items) ===
        JSON.stringify(reconciledHrData.items) &&
      existing.hrData.useManualSummaryOverride ===
        reconciledHrData.useManualSummaryOverride &&
      existing.hrData.manualBrutoOverride ===
        reconciledHrData.manualBrutoOverride &&
      existing.hrData.manualDeductionsOverride ===
        reconciledHrData.manualDeductionsOverride &&
      existing.hrData.manualNettoOverride ===
        reconciledHrData.manualNettoOverride &&
      existing.hrData.manualOvertimeHoursOverride ===
        reconciledHrData.manualOvertimeHoursOverride &&
      existing.hrData.manualOvertimeConversionOverride ===
        reconciledHrData.manualOvertimeConversionOverride &&
      existing.hrData.manualOvertimeRateOverride ===
        reconciledHrData.manualOvertimeRateOverride;

    if (isSameAsExisting) return;

    onSaveMonthComparison({
      monthKey: currentMonthKey,
      periodLabel: selectedAppSource.sourceLabel,
      sourceType,
      snapshotId: selectedSnapshot?.id,
      hrData: reconciledHrData,
      appBruto: comparison.appBruto,
      appDeductions: comparison.appDeductions,
      appNetto: comparison.appNetto,
      hrBruto: comparison.hrBruto,
      hrDeductions: comparison.hrDeductions,
      hrNetto: comparison.hrNetto,
      brutoDiff: comparison.brutoDiff,
      deductionsDiff: comparison.deductionsDiff,
      nettoDiff: comparison.nettoDiff,
      matchedCount: comparison.matchedCount,
      discrepancyCount: comparison.discrepancyCount,
      updatedAt: new Date().toISOString(),
    });
  }, [
    reconciledHrData,
    comparison,
    selectedAppSource,
    selectedSourceId,
    selectedSnapshot,
    hrComparisonsByMonth,
    onSaveMonthComparison,
  ]);

  useEffect(() => {
    setCollapsedBuckets({});
  }, [hrData?.uploadedAt]);

  const filteredRows = useMemo(() => {
    if (!comparison) return [];
    return comparison.rows.filter((row) => {
      if (tableFilter === 'diff') return row.diff !== 0;
      if (tableFilter === 'income') return row.side === 'income';
      if (tableFilter === 'deduction') return row.side === 'deduction';
      return true;
    });
  }, [comparison, tableFilter]);

  const groupedSections = useMemo(() => {
    const income = filteredRows.filter((r) => r.side === 'income');
    const deduction = filteredRows.filter((r) => r.side === 'deduction');
    const groups: {
      key: 'income' | 'deduction';
      title: string;
      rows: typeof filteredRows;
    }[] = [];
    if (income.length > 0) {
      groups.push({ key: 'income', title: 'Pemasukan', rows: income });
    }
    if (deduction.length > 0) {
      groups.push({
        key: 'deduction',
        title: 'Potongan & Pajak',
        rows: deduction,
      });
    }
    return groups;
  }, [filteredRows]);

  const getRowHrOriginText = (row: (typeof filteredRows)[number]): string | null => {
    const labels: string[] = [];
    const seen = new Set<string>();
    row.detailPairs.forEach((pair) => {
      if (!pair.hrLabel || pair.hrAmount <= 0) return;
      const clean = pair.hrLabel.trim();
      const key = clean.toLowerCase();
      if (!clean || key === row.label.toLowerCase() || seen.has(key)) return;
      seen.add(key);
      labels.push(clean);
    });
    if (labels.length === 0) return null;
    if (labels.length <= 2) return `Slip HR: ${labels.join(' + ')}`;
    return `Slip HR: ${labels.slice(0, 2).join(', ')} (+${labels.length - 2} lagi)`;
  };

  const hasMeaningfulDetails = (row: (typeof filteredRows)[number]): boolean => {
    if (row.detailPairs.length > 1) return true;
    if (row.detailPairs.length === 1) {
      const only = row.detailPairs[0];
      if (only.metaNote) return true;
      if (only.label.toLowerCase() !== row.label.toLowerCase()) return true;
      if (only.hrLabel && only.hrLabel.toLowerCase() !== row.label.toLowerCase()) {
        return true;
      }
    }
    return false;
  };

  const hasAnyExpandableRow = useMemo(
    () => filteredRows.some(hasMeaningfulDetails),
    [filteredRows]
  );

  const isBucketDefaultExpanded = (bucket: ComparisonBucketKey): boolean =>
    showAllSubDetails || bucket === 'potongan_absensi_lainnya';

  const isRowExpanded = (
    bucket: ComparisonBucketKey,
    expandable: boolean
  ): boolean =>
    expandable &&
    (collapsedBuckets[bucket] !== undefined
      ? !collapsedBuckets[bucket]
      : isBucketDefaultExpanded(bucket));

  const toggleBucketExpanded = (bucket: ComparisonBucketKey) => {
    setCollapsedBuckets((prev) => {
      const currentlyExpanded =
        prev[bucket] !== undefined
          ? !prev[bucket]
          : isBucketDefaultExpanded(bucket);
      return {
        ...prev,
        [bucket]: currentlyExpanded,
      };
    });
  };

  const handleToggleAllSubDetails = () => {
    const nextVal = !showAllSubDetails;
    setShowAllSubDetails(nextVal);
    setCollapsedBuckets({});
  };

  const processPdfFile = async (file: File, password?: string) => {
    if (
      file.type !== 'application/pdf' &&
      !file.name.toLowerCase().endsWith('.pdf')
    ) {
      setParseError('Format file harus PDF (.pdf).');
      return;
    }

    setIsParsing(true);
    setParseError(null);
    setPasswordError(null);

    try {
      const parsed = await parseHrPayslipPdf(file, password);
      onChangeHrData(parsed);
      setPendingLockedFile(null);
      setPdfPassword('');
      setPasswordError(null);

      if (parsed.items.length === 0) {
        setIsEditorOpen(true);
        onShowToast?.(
          'PDF terbaca namun komponen tidak terdeteksi otomatis. Silakan isi manual di editor.'
        );
      } else {
        setIsEditorOpen(false);
        onShowToast?.(
          `Slip gaji HR "${file.name}" berhasil dibaca (${parsed.items.length} komponen)`
        );
      }
    } catch (err: unknown) {
      if (err instanceof HrPdfPasswordError) {
        setPendingLockedFile(file);
        setPasswordError(
          err.code === 'INCORRECT_PASSWORD' ? err.message : null
        );
      } else {
        const message =
          err instanceof Error
            ? err.message
            : 'Gagal memproses file PDF slip gaji HR.';
        setParseError(message);
      }
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processPdfFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processPdfFile(file);
    }
  };

  const handleCreateManualTemplate = () => {
    const template: HrPayslipData = {
      fileName: 'Input Manual Slip HR',
      pageCount: 1,
      uploadedAt: new Date().toISOString(),
      detectedPeriod: selectedAppSource.sourceLabel,
      detectedOvertimeHours: selectedAppSource.overtimeHours || undefined,
      detectedOvertimeConversionHours:
        selectedAppSource.overtimeConversionHours || undefined,
      detectedOvertimeHourlyRate:
        selectedAppSource.overtimeHourlyRate || undefined,
      items: [
        {
          id: `hr-manual-gapok-${Date.now()}`,
          label: 'Gaji Pokok (Slip HR)',
          amount: selectedAppSource.baseSalary,
          bucket: 'gaji_pokok',
          side: 'income',
        },
        ...(selectedAppSource.overtimePayTotal > 0
          ? [
              {
                id: `hr-manual-lembur-${Date.now()}`,
                label: 'Upah Lembur (Slip HR)',
                amount: selectedAppSource.overtimePayTotal,
                bucket: 'lembur' as const,
                side: 'income' as const,
              },
            ]
          : []),
      ],
      parsedSummaryBruto: null,
      parsedSummaryDeductions: null,
      parsedSummaryNetto: null,
      rawLines: [],
    };
    onChangeHrData(template);
    setIsEditorOpen(true);
    setParseError(null);
    setPendingLockedFile(null);
  };

  const handleUpdateHrItem = (
    id: string,
    patch: Partial<Pick<HrPayslipLineItem, 'label' | 'amount' | 'bucket'>>
  ) => {
    if (!hrData) return;
    const nextItems = hrData.items.map((item) => {
      if (item.id !== id) return item;
      const nextBucket = normalizeComparisonBucket(patch.bucket ?? item.bucket);
      return {
        ...item,
        ...patch,
        bucket: nextBucket,
        side: COMPARISON_BUCKET_META[nextBucket].side,
      };
    });
    onChangeHrData({ ...hrData, items: nextItems });
  };

  const handleUpsertHrOvertimePay = (newPay: number) => {
    if (!hrData) return;
    const cleanPay = Math.max(0, Math.round(newPay));
    const existingIdx = hrData.items.findIndex((i) => i.bucket === 'lembur');
    if (existingIdx >= 0) {
      const updated = hrData.items.map((item, idx) =>
        idx === existingIdx ? { ...item, amount: cleanPay } : item
      );
      onChangeHrData({ ...hrData, items: updated });
    } else {
      onChangeHrData({
        ...hrData,
        items: [
          ...hrData.items,
          {
            id: `hr-ot-manual-${Date.now()}`,
            label: 'Upah Lembur (Slip HR)',
            amount: cleanPay,
            bucket: 'lembur',
            side: 'income',
          },
        ],
      });
    }
  };

  const handleDeleteHrItem = (id: string) => {
    if (!hrData) return;
    onChangeHrData({
      ...hrData,
      items: hrData.items.filter((i) => i.id !== id),
    });
  };

  const handleAddHrItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hrData) return;
    const cleanLabel = newItemLabel.trim();
    const numeric = Number(newItemAmount.replace(/[^\d]/g, '')) || 0;
    if (!cleanLabel) return;

    const nextItem: HrPayslipLineItem = {
      id: `hr-custom-${Date.now()}`,
      label: cleanLabel,
      amount: numeric,
      bucket: newItemBucket,
      side: COMPARISON_BUCKET_META[newItemBucket].side,
    };

    onChangeHrData({
      ...hrData,
      items: [...hrData.items, nextItem],
    });
    setNewItemLabel('');
    setNewItemAmount('');
  };

  const handleSelectSourceId = (nextSourceId: string) => {
    setSelectedSourceId(nextSourceId);
    const targetMonthKey =
      nextSourceId === 'active'
        ? activeAppSource.monthKey
        : snapshots.find((s) => s.id === nextSourceId)?.monthKey ??
          activeAppSource.monthKey;
    const saved = hrComparisonsByMonth[targetMonthKey];
    onChangeHrData(saved ? saved.hrData : null);
    setParseError(null);
    setPendingLockedFile(null);
    setPdfPassword('');
    setPasswordError(null);
    setIsEditorOpen(false);
    setIsOvertimeEditOpen(false);
    setIsRawTextOpen(false);
  };

  const handleOpenSavedMonthRecord = (rec: HrComparisonHistoryRecord) => {
    if (rec.monthKey === activeAppSource.monthKey) {
      setSelectedSourceId('active');
    } else {
      const matchSnap = snapshots.find((s) => s.monthKey === rec.monthKey);
      if (matchSnap) {
        setSelectedSourceId(matchSnap.id);
      }
    }
    onChangeHrData(rec.hrData);
    setParseError(null);
    setPendingLockedFile(null);
    setIsEditorOpen(false);
    setIsOvertimeEditOpen(false);
    setIsRawTextOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleClearHrData = () => {
    onDeleteMonthComparison?.(selectedAppSource.monthKey);
    onChangeHrData(null);
    setPendingLockedFile(null);
    setPdfPassword('');
    setPasswordError(null);
    setParseError(null);
    setIsRawTextOpen(false);
    setIsEditorOpen(false);
    setIsOvertimeEditOpen(false);
  };

  const handleDownloadComparisonPDF = async () => {
    if (!reconciledHrData || !comparison) return;
    try {
      const res = await exportComparisonReportPDF({
        periodLabel: selectedAppSource.sourceLabel,
        monthKey: selectedAppSource.monthKey,
        profile: payslipProfile,
        appSource: selectedAppSource,
        hrData: reconciledHrData,
        comparison,
      });
      onShowToast?.(
        res?.savedPath
          ? `Laporan selisih PDF tersimpan ke ${res.savedPath}`
          : `Laporan selisih PDF periode ${selectedAppSource.sourceLabel} berhasil diunduh`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal membuat laporan selisih PDF.';
      setParseError(msg);
      onShowToast?.('Gagal mengunduh laporan selisih PDF');
    }
  };

  const handleDownloadComparisonImage = async () => {
    if (!reconciledHrData || !comparison || isDownloadingReportImg) return;
    setIsDownloadingReportImg(true);
    try {
      const res = await downloadComparisonReportImage({
        periodLabel: selectedAppSource.sourceLabel,
        monthKey: selectedAppSource.monthKey,
        profile: payslipProfile,
        appSource: selectedAppSource,
        hrData: reconciledHrData,
        comparison,
      });
      onShowToast?.(
        res?.savedPath
          ? `Gambar laporan selisih tersimpan ke ${res.savedPath}`
          : `Gambar laporan selisih ${selectedAppSource.sourceLabel} (.png) berhasil diunduh`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengunduh gambar laporan selisih.';
      setParseError(msg);
      onShowToast?.('Gagal mengunduh gambar laporan selisih');
    } finally {
      setIsDownloadingReportImg(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Bar Atas: Kontrol Sumber Aplikasi & Upload PDF HR */}
      <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h2 className="font-display text-base font-bold text-slate-900">
              Bandingkan Slip Gaji Aplikasi vs Slip HR (PDF)
            </h2>
            <p className="text-xs sm:text-[13px] text-slate-500 leading-relaxed">
              Unggah PDF slip gaji dari HRD untuk memeriksa kecocokan gaji pokok, tunjangan, rincian upah lemburan, BPJS, PPh 21, dan Take-Home Pay. Hasil perbandingan otomatis tersimpan per bulan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="w-full sm:w-72">
              <ThemedSelect
                ariaLabel="Pilih data slip gaji aplikasi pembanding"
                popupTitle="Pilih Periode Data Aplikasi"
                value={selectedSourceId}
                options={appSourceOptions}
                onChange={handleSelectSourceId}
              />
            </div>

            {hrData && (
              <>
                <button
                  type="button"
                  onClick={() => setLocalPrivacyMask((p) => !p)}
                  aria-label={
                    effectiveHidden ? 'Tampilkan nominal' : 'Sembunyikan nominal'
                  }
                  className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-sky-50 border border-sky-200 rounded-xl transition-colors"
                >
                  {effectiveHidden ? (
                    <EyeOff className="w-4 h-4 text-slate-500" />
                  ) : (
                    <Eye className="w-4 h-4 text-sky-600" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Ganti PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearHrData}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-medium text-rose-700 bg-rose-50/70 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Password Prompt for Encrypted HR Payslip PDF */}
        {pendingLockedFile && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void processPdfFile(pendingLockedFile, pdfPassword);
            }}
            className="p-4 sm:p-5 bg-amber-50/70 border border-amber-200 rounded-xl space-y-3"
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4 text-amber-700" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <h3 className="text-sm font-bold text-slate-900">
                  PDF Dilindungi Kata Sandi
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  File <span className="font-medium text-slate-900">{pendingLockedFile.name}</span> terkunci (umumnya HR menggunakan NIK atau tanggal lahir <span className="font-mono">DDMMYYYY</span>). Masukkan sandi untuk membacanya secara lokal.
                </p>
              </div>
            </div>

            {passwordError && (
              <p className="text-xs font-medium text-rose-700">{passwordError}</p>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <input
                  type={showPdfPassword ? 'text' : 'password'}
                  value={pdfPassword}
                  onChange={(e) => setPdfPassword(e.target.value)}
                  placeholder="Masukkan kata sandi PDF..."
                  autoFocus
                  className="w-full h-10 pl-3.5 pr-10 text-sm bg-white border border-amber-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPdfPassword((p) => !p)}
                  aria-label={showPdfPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                >
                  {showPdfPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="submit"
                  disabled={!pdfPassword || isParsing}
                  className="h-10 px-4 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                >
                  {isParsing ? 'Membuka...' : 'Buka & Bandingkan'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPendingLockedFile(null);
                    setPdfPassword('');
                    setPasswordError(null);
                  }}
                  className="h-10 px-3.5 text-xs font-medium text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors whitespace-nowrap"
                >
                  Batal
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Parse Error Banner */}
        {parseError && (
          <div
            role="alert"
            className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800"
          >
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Upload Dropzone (when no HR data loaded yet) */}
        {!hrData && !pendingLockedFile && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-2xl p-6 sm:p-10 text-center transition-colors ${
              isDragging
                ? 'border-sky-500 bg-sky-50/80'
                : 'border-sky-200 bg-sky-50/30 hover:bg-sky-50/50'
            }`}
          >
            <div className="mx-auto w-12 h-12 rounded-2xl bg-sky-100 border border-sky-200/80 flex items-center justify-center text-sky-700 mb-3.5">
              <FileUp className="w-6 h-6" />
            </div>

            {isParsing ? (
              <div className="space-y-1.5">
                <p className="font-display text-sm font-semibold text-slate-900">
                  Sedang membaca isi PDF slip gaji HR...
                </p>
                <p className="text-xs text-slate-500">
                  Mengekstrak gaji pokok, tunjangan, detail upah lembur, potongan, pajak, dan Take-Home Pay secara lokal
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-1 max-w-md mx-auto">
                  <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
                    Pilih atau Tarik File PDF Slip Gaji HR ke Sini
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Mendukung format PDF slip gaji HRIS maupun PDF berpassword (NIK/tanggal lahir). Semua pembacaan diproses 100% di perangkat Anda tanpa koneksi internet.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2.5 text-xs sm:text-[13px] font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap shadow-xs"
                  >
                    <FileUp className="w-4 h-4" />
                    <span>Pilih File PDF Slip HR</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCreateManualTemplate}
                    className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2.5 text-xs sm:text-[13px] font-medium text-sky-800 bg-white hover:bg-sky-50 border border-sky-200 rounded-xl transition-colors whitespace-nowrap"
                  >
                    <Scale className="w-4 h-4 text-sky-600" />
                    <span>Atau Input Angka HR Manual</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Hasil Perbandingan */}
      {hrData && comparison && (
        <>
          {/* File Metadata Strip */}
          <div className="px-4 sm:px-5 py-3 bg-white border border-sky-200/70 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <FileCheck2 className="w-4 h-4 text-sky-600 shrink-0" />
              <span className="font-semibold text-slate-900 truncate max-w-[240px] sm:max-w-xs">
                {hrData.fileName}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="tabular-nums">{hrData.pageCount} halaman</span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="tabular-nums">{hrData.items.length} item terdeteksi</span>
              {hrData.detectedPeriod && (
                <>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span>Periode PDF: {hrData.detectedPeriod}</span>
                </>
              )}
              {hrData.detectedEmployeeName && (
                <>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span>{hrData.detectedEmployeeName}</span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsEditorOpen((p) => !p)}
              className="text-xs font-semibold text-sky-700 hover:text-sky-900 hover:underline whitespace-nowrap shrink-0"
            >
              {isEditorOpen ? 'Tutup Editor Item HR' : 'Koreksi / Edit Item HR'}
            </button>
          </div>

          {/* Warning if PDF has 0 extracted text */}
          {hrData.rawLines.length === 0 && hrData.fileName !== 'Input Manual Slip HR' && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-3 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">
                  Teks PDF tidak terbaca (kemungkinan PDF berupa gambar hasil scan atau foto).
                </p>
                <p className="text-amber-800/90 leading-relaxed">
                  Gunakan panel <span className="font-semibold">Koreksi / Edit Item Slip HR</span> di bawah untuk memasukkan nominal dari gambar slip gaji Anda agar tetap bisa dibandingkan dengan data aplikasi.
                </p>
              </div>
            </div>
          )}

          {/* Ringkasan Eksekutif & Status Kecocokan */}
          <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
            <div
              className={`px-5 sm:px-6 py-4 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                comparison.nettoDiff === 0 && comparison.discrepancyCount === 0
                  ? 'bg-emerald-50/75 border-emerald-200/80'
                  : comparison.nettoDiff < 0
                  ? 'bg-rose-50/75 border-rose-200/80'
                  : 'bg-sky-50/75 border-sky-200/80'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                {comparison.nettoDiff === 0 && comparison.discrepancyCount === 0 ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : comparison.nettoDiff < 0 ? (
                  <TrendingDown className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                ) : comparison.nettoDiff > 0 ? (
                  <TrendingUp className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                )}

                <div className="min-w-0 space-y-1">
                  <h3 className="font-display text-sm sm:text-[15px] font-bold text-slate-900">
                    {comparison.nettoDiff === 0 && comparison.discrepancyCount === 0
                      ? 'Slip Gaji Aplikasi & Slip HR Cocok 100%'
                      : comparison.nettoDiff === 0
                      ? 'Take-Home Pay Sama, Ada Perbedaan Komponen Rincian'
                      : comparison.nettoDiff < 0
                      ? `Take-Home Pay HR Lebih Kecil ${maskValue(
                          formatIDR(Math.abs(comparison.nettoDiff))
                        )}`
                      : `Take-Home Pay HR Lebih Besar ${maskValue(
                          formatIDR(comparison.nettoDiff)
                        )}`}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {comparison.topCauses.length > 0 ? (
                      <>
                        Faktor selisih utama:{' '}
                        {comparison.topCauses
                          .map(
                            (c) =>
                              `${c.label} (${
                                effectiveHidden
                                  ? '•••'
                                  : formatSignedIDR(c.impactOnNetto)
                              })`
                          )
                          .join(' · ')}
                      </>
                    ) : (
                      `Seluruh ${comparison.matchedCount} kategori pemasukan dan potongan antara aplikasi (${selectedAppSource.sourceLabel}) dan slip HR sudah sama.`
                    )}
                  </p>
                  {comparison.companyBpjsNoteNeeded && (
                    <p className="text-[11.5px] text-sky-800 leading-relaxed">
                      Catatan: Komponen BPJS Ditanggung Perusahaan tercatat di aplikasi tetapi tidak tercantum di slip HR (otomatis seimbang dan tidak mengubah Take-Home Pay).
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:items-end gap-2 shrink-0 pl-8 sm:pl-0">
                <div className="text-left sm:text-right">
                  <p className="text-[11px] font-medium text-slate-500">
                    Pembanding Aplikasi
                  </p>
                  <p className="text-xs font-bold text-slate-900">
                    {selectedAppSource.sourceLabel}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadComparisonPDF}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shadow-xs"
                  >
                    <FileDown className="w-3.5 h-3.5 shrink-0" />
                    <span>Unduh Laporan PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadComparisonImage}
                    disabled={isDownloadingReportImg}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-800 bg-white hover:bg-sky-50 border border-sky-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                  >
                    {isDownloadingReportImg ? (
                      <Image className="w-3.5 h-3.5 text-sky-600 animate-pulse shrink-0" />
                    ) : (
                      <Download className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    )}
                    <span>
                      {isDownloadingReportImg ? 'Mengunduh...' : 'Unduh Gambar'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* 3-Column Headline Comparison */}
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-sky-100">
              {/* 1. Bruto */}
              <div className="p-5 sm:p-6 space-y-2.5">
                <p className="text-xs font-medium text-slate-500">
                  Pendapatan Kotor (Bruto)
                </p>
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Versi Aplikasi</span>
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {maskValue(formatIDR(comparison.appBruto))}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Versi Slip HR</span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {maskValue(formatIDR(comparison.hrBruto))}
                    </span>
                  </div>
                </div>
                <div className="pt-2 border-t border-sky-100 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">Selisih (HR − App)</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      comparison.brutoDiff === 0
                        ? 'text-emerald-600'
                        : comparison.brutoDiff > 0
                        ? 'text-sky-700'
                        : 'text-rose-600'
                    }`}
                  >
                    {comparison.brutoDiff === 0
                      ? 'Cocok Rp 0'
                      : maskValue(formatSignedIDR(comparison.brutoDiff))}
                  </span>
                </div>
              </div>

              {/* 2. Total Potongan */}
              <div className="p-5 sm:p-6 space-y-2.5">
                <p className="text-xs font-medium text-slate-500">
                  Total Potongan &amp; Pajak
                </p>
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Versi Aplikasi</span>
                    <span className="font-mono font-semibold text-rose-700 tabular-nums">
                      {maskValue(formatIDR(comparison.appDeductions))}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Versi Slip HR</span>
                    <span className="font-mono font-bold text-rose-800 tabular-nums">
                      {maskValue(formatIDR(comparison.hrDeductions))}
                    </span>
                  </div>
                </div>
                <div className="pt-2 border-t border-sky-100 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">Selisih (HR − App)</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      comparison.deductionsDiff === 0
                        ? 'text-emerald-600'
                        : comparison.deductionsDiff > 0
                        ? 'text-rose-600'
                        : 'text-sky-700'
                    }`}
                  >
                    {comparison.deductionsDiff === 0
                      ? 'Cocok Rp 0'
                      : maskValue(formatSignedIDR(comparison.deductionsDiff))}
                  </span>
                </div>
              </div>

              {/* 3. Netto / Take-Home Pay */}
              <div className="p-5 sm:p-6 space-y-2.5 bg-sky-50/40">
                <p className="text-xs font-semibold text-sky-900">
                  Gaji Bersih (Take-Home Pay)
                </p>
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600">Versi Aplikasi</span>
                    <span className="font-mono font-semibold text-sky-900 tabular-nums">
                      {maskValue(formatIDR(comparison.appNetto))}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600">Versi Slip HR</span>
                    <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {maskValue(formatIDR(comparison.hrNetto))}
                    </span>
                  </div>
                </div>
                <div className="pt-2 border-t border-sky-200/70 flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-600">Selisih Bersih</span>
                  <span
                    className={`font-mono text-sm font-bold tabular-nums ${
                      comparison.nettoDiff === 0
                        ? 'text-emerald-600'
                        : comparison.nettoDiff > 0
                        ? 'text-sky-700'
                        : 'text-rose-600'
                    }`}
                  >
                    {comparison.nettoDiff === 0
                      ? 'Cocok Rp 0'
                      : maskValue(formatSignedIDR(comparison.nettoDiff))}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Tabel Perbandingan Ringkas & Mudah Dibaca */}
          <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-sky-100/80 bg-sky-50/35 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-[15px] font-semibold text-slate-900">
                  Perbandingan Komponen Gaji
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {comparison.matchedCount} cocok · {comparison.discrepancyCount} selisih
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {hasAnyExpandableRow && (
                  <button
                    type="button"
                    onClick={handleToggleAllSubDetails}
                    className="px-3 py-1.5 text-xs font-medium text-sky-800 bg-white hover:bg-sky-50 border border-sky-200 rounded-xl transition-colors whitespace-nowrap"
                  >
                    {showAllSubDetails ? 'Ringkas' : 'Lihat Rincian'}
                  </button>
                )}

                <div className="flex flex-wrap items-center gap-1 p-1 bg-sky-100/70 rounded-xl w-fit">
                  {(
                    [
                      { key: 'all', label: 'Semua' },
                      { key: 'diff', label: 'Selisih' },
                      { key: 'income', label: 'Pemasukan' },
                      { key: 'deduction', label: 'Potongan' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setTableFilter(tab.key)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                        tableFilter === tab.key
                          ? 'bg-white text-sky-900 font-semibold shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredRows.length === 0 ? (
              <div className="px-6 py-10 text-center text-xs text-slate-500">
                {tableFilter === 'diff'
                  ? 'Tidak ada selisih komponen pada filter ini.'
                  : 'Belum ada komponen untuk dibandingkan.'}
              </div>
            ) : (
              <>
                {/* Desktop: 4-column clean table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-sky-50/85 border-b border-sky-200/75 text-sky-900 text-xs font-semibold">
                        <th className="py-3 pl-6 pr-3">Komponen</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">
                          Aplikasi
                        </th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">
                          Slip HR
                        </th>
                        <th className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                          Selisih (HR − App)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sky-100/80 text-[13px]">
                      {groupedSections.map((group) => (
                        <React.Fragment key={group.key}>
                          {groupedSections.length > 1 && (
                            <tr className="bg-sky-50/55">
                              <td
                                colSpan={4}
                                className="py-2 px-6 text-[11px] font-semibold uppercase tracking-wider text-sky-900/75"
                              >
                                {group.title}
                              </td>
                            </tr>
                          )}

                          {group.rows.map((row) => {
                            const rowPres = getDiffPresentation(
                              row.side,
                              row.appAmount,
                              row.hrAmount,
                              row.diff
                            );
                            const expandable = hasMeaningfulDetails(row);
                            const isExpanded = isRowExpanded(row.bucket, expandable);
                            const hrOriginHint = !isExpanded ? getRowHrOriginText(row) : null;

                            return (
                              <React.Fragment key={row.bucket}>
                                <tr className="bg-white hover:bg-sky-50/35 transition-colors">
                                  <td className="py-3.5 pl-6 pr-3 align-middle">
                                    {expandable ? (
                                      <button
                                        type="button"
                                        onClick={() => toggleBucketExpanded(row.bucket)}
                                        className="flex items-start gap-2 text-left group w-full"
                                      >
                                        <span className="text-slate-400 group-hover:text-sky-700 shrink-0 mt-0.5">
                                          {isExpanded ? (
                                            <ChevronDown className="w-4 h-4" />
                                          ) : (
                                            <ChevronRight className="w-4 h-4" />
                                          )}
                                        </span>
                                        <div className="min-w-0">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="font-semibold text-slate-900">
                                              {row.label}
                                            </span>
                                            {row.detailPairs.length > 1 && (
                                              <span className="text-[11px] font-normal text-slate-400 tabular-nums">
                                                ({row.detailPairs.length} item)
                                              </span>
                                            )}
                                          </div>
                                          {hrOriginHint && (
                                            <p className="text-[11px] font-normal text-slate-500 mt-0.5 truncate max-w-md">
                                              {hrOriginHint}
                                            </p>
                                          )}
                                        </div>
                                      </button>
                                    ) : (
                                      <div className="pl-6">
                                        <div className="font-semibold text-slate-900">
                                          {row.label}
                                        </div>
                                        {hrOriginHint && (
                                          <p className="text-[11px] font-normal text-slate-500 mt-0.5 truncate max-w-md">
                                            {hrOriginHint}
                                          </p>
                                        )}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-3.5 px-3 align-middle text-right font-mono font-medium tabular-nums text-slate-700 whitespace-nowrap">
                                    {maskValue(formatIDR(row.appAmount))}
                                  </td>
                                  <td className="py-3.5 px-3 align-middle text-right font-mono font-bold tabular-nums text-slate-900 whitespace-nowrap">
                                    {maskValue(formatIDR(row.hrAmount))}
                                  </td>
                                  <td className="py-3.5 pl-3 pr-6 align-middle text-right whitespace-nowrap">
                                    {rowPres.isMatch ? (
                                      <span className="inline-flex items-center justify-end gap-1.5 text-xs font-semibold text-emerald-600">
                                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                        <span>Cocok</span>
                                      </span>
                                    ) : (
                                      <div className="inline-flex flex-col items-end">
                                        <span
                                          className={`inline-flex items-center gap-1 font-mono font-bold tabular-nums ${rowPres.toneClass}`}
                                        >
                                          {row.diff > 0 ? (
                                            <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                                          ) : (
                                            <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                                          )}
                                          <span>{maskValue(formatSignedIDR(row.diff))}</span>
                                        </span>
                                        <span className={`text-[11px] font-medium ${rowPres.toneClass}`}>
                                          {rowPres.statusText}
                                        </span>
                                      </div>
                                    )}
                                  </td>
                                </tr>

                                {isExpanded &&
                                  row.detailPairs.map((pair) => {
                                    const pairPres = getDiffPresentation(
                                      row.side,
                                      pair.appAmount,
                                      pair.hrAmount,
                                      pair.diff
                                    );

                                    return (
                                      <tr
                                        key={pair.id}
                                        className="bg-sky-50/30 text-xs"
                                      >
                                        <td className="py-2.5 pl-12 pr-3 align-middle">
                                          <p className="font-medium text-slate-700">
                                            {pair.appLabel || pair.hrLabel || pair.label}
                                          </p>
                                          {pair.appLabel &&
                                            pair.hrLabel &&
                                            pair.appLabel.toLowerCase() !==
                                              pair.hrLabel.toLowerCase() && (
                                              <p className="text-[11px] text-slate-500">
                                                Slip HR: {pair.hrLabel}
                                              </p>
                                            )}
                                          {pair.metaNote && (
                                            <p className="text-[11px] text-slate-500">
                                              {pair.metaNote}
                                            </p>
                                          )}
                                        </td>
                                        <td className="py-2.5 px-3 align-middle text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                                          {maskValue(formatIDR(pair.appAmount))}
                                        </td>
                                        <td className="py-2.5 px-3 align-middle text-right font-mono font-medium tabular-nums text-slate-800 whitespace-nowrap">
                                          {maskValue(formatIDR(pair.hrAmount))}
                                        </td>
                                        <td
                                          className={`py-2.5 pl-3 pr-6 align-middle text-right whitespace-nowrap ${pairPres.toneClass}`}
                                        >
                                          {pairPres.isMatch ? (
                                            <span className="inline-flex items-center justify-end gap-1 font-semibold">
                                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                              <span>Cocok</span>
                                            </span>
                                          ) : (
                                            <div className="inline-flex flex-col items-end">
                                              <span className="font-mono font-semibold tabular-nums">
                                                {maskValue(formatSignedIDR(pair.diff))}
                                              </span>
                                              <span className="text-[10.5px] font-medium">
                                                {pairPres.statusText}
                                              </span>
                                            </div>
                                          )}
                                        </td>
                                      </tr>
                                    );
                                  })}
                              </React.Fragment>
                            );
                          })}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile: Clean zero-scroll stacked list */}
                <div className="md:hidden divide-y divide-sky-100">
                  {groupedSections.map((group) => (
                    <div key={group.key}>
                      {groupedSections.length > 1 && (
                        <div className="px-4 py-2 bg-sky-50/65 text-[11px] font-semibold uppercase tracking-wider text-sky-900/75 border-b border-sky-100">
                          {group.title}
                        </div>
                      )}
                      <div className="divide-y divide-sky-100">
                        {group.rows.map((row) => {
                          const rowPres = getDiffPresentation(
                            row.side,
                            row.appAmount,
                            row.hrAmount,
                            row.diff
                          );
                          const expandable = hasMeaningfulDetails(row);
                          const isExpanded = isRowExpanded(row.bucket, expandable);
                          const hrOriginHint = !isExpanded ? getRowHrOriginText(row) : null;

                          return (
                            <div key={row.bucket} className="p-4 space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                {expandable ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleBucketExpanded(row.bucket)}
                                    className="flex items-start gap-1.5 text-left min-w-0"
                                  >
                                    <span className="mt-0.5 shrink-0">
                                      {isExpanded ? (
                                        <ChevronDown className="w-4 h-4 text-slate-400" />
                                      ) : (
                                        <ChevronRight className="w-4 h-4 text-slate-400" />
                                      )}
                                    </span>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-[13px] font-semibold text-slate-900 truncate">
                                          {row.label}
                                        </span>
                                        {row.detailPairs.length > 1 && (
                                          <span className="text-[11px] text-slate-400 shrink-0">
                                            ({row.detailPairs.length})
                                          </span>
                                        )}
                                      </div>
                                      {hrOriginHint && (
                                        <p className="text-[11px] text-slate-500 truncate">
                                          {hrOriginHint}
                                        </p>
                                      )}
                                    </div>
                                  </button>
                                ) : (
                                  <div className="min-w-0">
                                    <span className="text-[13px] font-semibold text-slate-900 block">
                                      {row.label}
                                    </span>
                                    {hrOriginHint && (
                                      <p className="text-[11px] text-slate-500 truncate">
                                        {hrOriginHint}
                                      </p>
                                    )}
                                  </div>
                                )}

                                {rowPres.isMatch ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 shrink-0">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Cocok</span>
                                  </span>
                                ) : (
                                  <div className={`inline-flex flex-col items-end shrink-0 ${rowPres.toneClass}`}>
                                    <span className="inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums">
                                      {row.diff > 0 ? (
                                        <TrendingUp className="w-3.5 h-3.5" />
                                      ) : (
                                        <TrendingDown className="w-3.5 h-3.5" />
                                      )}
                                      <span>{maskValue(formatSignedIDR(row.diff))}</span>
                                    </span>
                                    <span className="text-[10.5px] font-medium text-right">
                                      {rowPres.statusText}
                                    </span>
                                  </div>
                                )}
                              </div>

                              <div className="grid grid-cols-2 gap-3 px-3 py-2 bg-sky-50/45 rounded-xl text-xs">
                                <div>
                                  <span className="block text-[11px] text-slate-500">
                                    Aplikasi
                                  </span>
                                  <span className="font-mono font-semibold text-slate-800 tabular-nums">
                                    {maskValue(formatIDR(row.appAmount))}
                                  </span>
                                </div>
                                <div className="text-right">
                                  <span className="block text-[11px] text-slate-500">
                                    Slip HR
                                  </span>
                                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                                    {maskValue(formatIDR(row.hrAmount))}
                                  </span>
                                </div>
                              </div>

                              {isExpanded && (
                                <div className="pl-3 border-l-2 border-sky-200 space-y-2 pt-0.5">
                                  {row.detailPairs.map((pair) => {
                                    const pairPres = getDiffPresentation(
                                      row.side,
                                      pair.appAmount,
                                      pair.hrAmount,
                                      pair.diff
                                    );
                                    return (
                                      <div
                                        key={pair.id}
                                        className="text-xs space-y-1"
                                      >
                                        <div className="flex items-start justify-between gap-2">
                                          <div className="min-w-0">
                                            <span className="font-medium text-slate-700 block truncate">
                                              {pair.appLabel || pair.hrLabel || pair.label}
                                            </span>
                                            {pair.appLabel &&
                                              pair.hrLabel &&
                                              pair.appLabel.toLowerCase() !==
                                                pair.hrLabel.toLowerCase() && (
                                                <span className="text-[10.5px] text-slate-500 block truncate">
                                                  Slip HR: {pair.hrLabel}
                                                </span>
                                              )}
                                          </div>
                                          <div className={`text-right shrink-0 ${pairPres.toneClass}`}>
                                            <span className="font-mono font-semibold tabular-nums block">
                                              {pairPres.isMatch
                                                ? 'Cocok'
                                                : maskValue(formatSignedIDR(pair.diff))}
                                            </span>
                                            {!pairPres.isMatch && (
                                              <span className="text-[10px] font-medium block">
                                                {pairPres.statusText}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                        <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                                          <span>App: {maskValue(formatIDR(pair.appAmount))}</span>
                                          <span>HR: {maskValue(formatIDR(pair.hrAmount))}</span>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>

          {/* Bagian Khusus: Perbandingan Detail Upah Lemburan */}
          <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-sky-100/80 bg-sky-50/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-700 shrink-0">
                  <Clock className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-display text-[15px] font-semibold text-slate-900">
                    Perbandingan Detail Upah Lemburan
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Cek kecocokan total upah lembur, durasi jam, jam konversi PP 35/2021, tarif per jam, hingga rincian per tanggal
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsOvertimeEditOpen((p) => !p)}
                className="self-start sm:self-center px-3 py-1.5 text-xs font-semibold text-sky-800 bg-white hover:bg-sky-50 border border-sky-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                {isOvertimeEditOpen
                  ? 'Tutup Koreksi Lembur HR'
                  : 'Sesuaikan Angka Lembur HR'}
              </button>
            </div>

            {/* 4-Metric Overtime Comparison Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-sky-100">
              {/* 1. Total Upah Lembur */}
              <div className="p-4 sm:p-5 space-y-2">
                <p className="text-xs font-medium text-slate-500">
                  Total Upah Lembur
                </p>
                <div className="space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Aplikasi</span>
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {maskValue(formatIDR(comparison.overtimeDetail.appPay))}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Slip HR</span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {maskValue(formatIDR(comparison.overtimeDetail.hrPay))}
                    </span>
                  </div>
                </div>
                <div className="pt-2 border-t border-sky-100 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">Selisih</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      comparison.overtimeDetail.payDiff === 0
                        ? 'text-emerald-600'
                        : comparison.overtimeDetail.payDiff > 0
                        ? 'text-sky-700'
                        : 'text-rose-600'
                    }`}
                  >
                    {comparison.overtimeDetail.payDiff === 0
                      ? 'Cocok Rp 0'
                      : maskValue(formatSignedIDR(comparison.overtimeDetail.payDiff))}
                  </span>
                </div>
              </div>

              {/* 2. Durasi Jam Aktual */}
              <div className="p-4 sm:p-5 space-y-2">
                <p className="text-xs font-medium text-slate-500">
                  Durasi Jam Lembur
                </p>
                <div className="space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">
                      Aplikasi ({comparison.overtimeDetail.appRowCount} hari)
                    </span>
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {formatHours(comparison.overtimeDetail.appDurationHours)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">
                      Slip HR
                      {comparison.overtimeDetail.hrRowCount > 0
                        ? ` (${comparison.overtimeDetail.hrRowCount} hari)`
                        : ''}
                    </span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {comparison.overtimeDetail.hrDurationHours !== null
                        ? formatHours(comparison.overtimeDetail.hrDurationHours)
                        : 'Tidak tercantum'}
                    </span>
                  </div>
                </div>
                <div className="pt-2 border-t border-sky-100 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">Selisih Jam</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      comparison.overtimeDetail.durationDiff === 0
                        ? 'text-emerald-600'
                        : comparison.overtimeDetail.durationDiff === null
                        ? 'text-slate-400'
                        : comparison.overtimeDetail.durationDiff > 0
                        ? 'text-sky-700'
                        : 'text-rose-600'
                    }`}
                  >
                    {comparison.overtimeDetail.durationDiff === null
                      ? '-'
                      : comparison.overtimeDetail.durationDiff === 0
                      ? 'Cocok 0 jam'
                      : formatSignedHours(comparison.overtimeDetail.durationDiff)}
                  </span>
                </div>
              </div>

              {/* 3. Jam Konversi PP 35/2021 */}
              <div className="p-4 sm:p-5 space-y-2">
                <p className="text-xs font-medium text-slate-500">
                  Jam Konversi (PP 35/2021)
                </p>
                <div className="space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Aplikasi</span>
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {formatHours(comparison.overtimeDetail.appConversionHours)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Slip HR</span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {comparison.overtimeDetail.hrConversionHours !== null
                        ? formatHours(comparison.overtimeDetail.hrConversionHours)
                        : 'Tidak tercantum'}
                    </span>
                  </div>
                </div>
                <div className="pt-2 border-t border-sky-100 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">Selisih Konversi</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      comparison.overtimeDetail.conversionDiff === 0
                        ? 'text-emerald-600'
                        : comparison.overtimeDetail.conversionDiff === null
                        ? 'text-slate-400'
                        : comparison.overtimeDetail.conversionDiff > 0
                        ? 'text-sky-700'
                        : 'text-rose-600'
                    }`}
                  >
                    {comparison.overtimeDetail.conversionDiff === null
                      ? '-'
                      : comparison.overtimeDetail.conversionDiff === 0
                      ? 'Cocok 0 jam'
                      : formatSignedHours(comparison.overtimeDetail.conversionDiff)}
                  </span>
                </div>
              </div>

              {/* 4. Tarif Per Jam */}
              <div className="p-4 sm:p-5 space-y-2">
                <p className="text-xs font-medium text-slate-500">
                  Tarif Lembur Per Jam (1/{comparison.overtimeDetail.appDivisor})
                </p>
                <div className="space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Aplikasi</span>
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {maskValue(formatIDR(comparison.overtimeDetail.appHourlyRate))}/jam
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Slip HR</span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {comparison.overtimeDetail.hrHourlyRate !== null
                        ? `${maskValue(formatIDR(comparison.overtimeDetail.hrHourlyRate))}/jam`
                        : 'Tidak tercantum'}
                    </span>
                  </div>
                </div>
                <div className="pt-2 border-t border-sky-100 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">Selisih Tarif</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      comparison.overtimeDetail.hourlyRateDiff === 0
                        ? 'text-emerald-600'
                        : comparison.overtimeDetail.hourlyRateDiff === null
                        ? 'text-slate-400'
                        : comparison.overtimeDetail.hourlyRateDiff > 0
                        ? 'text-sky-700'
                        : 'text-rose-600'
                    }`}
                  >
                    {comparison.overtimeDetail.hourlyRateDiff === null
                      ? '-'
                      : comparison.overtimeDetail.hourlyRateDiff === 0
                      ? 'Cocok Rp 0'
                      : `${maskValue(
                          formatSignedIDR(comparison.overtimeDetail.hourlyRateDiff)
                        )}/jam`}
                  </span>
                </div>
              </div>
            </div>

            {/* Diagnosis Banner & Variance Attribution */}
            <div className="px-4 sm:px-6 py-3.5 bg-sky-50/50 border-t border-sky-100 flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-xs">
              <p className="text-slate-700 leading-relaxed">
                <span className="font-semibold text-sky-900">Analisis Lembur: </span>
                {comparison.overtimeDetail.diagnosisText}
              </p>

              {(comparison.overtimeDetail.rateVarianceImpact !== null ||
                comparison.overtimeDetail.hoursVarianceImpact !== null) &&
                comparison.overtimeDetail.payDiff !== 0 && (
                  <div className="flex flex-wrap items-center gap-3 text-[11.5px] font-mono tabular-nums shrink-0">
                    {comparison.overtimeDetail.rateVarianceImpact !== null && (
                      <span className="text-slate-600">
                        Dampak Tarif:{' '}
                        <strong className="text-slate-900">
                          {maskValue(
                            formatSignedIDR(comparison.overtimeDetail.rateVarianceImpact)
                          )}
                        </strong>
                      </span>
                    )}
                    {comparison.overtimeDetail.hoursVarianceImpact !== null && (
                      <span className="text-slate-600">
                        Dampak Jam:{' '}
                        <strong className="text-slate-900">
                          {maskValue(
                            formatSignedIDR(comparison.overtimeDetail.hoursVarianceImpact)
                          )}
                        </strong>
                      </span>
                    )}
                  </div>
                )}
            </div>

            {/* Inline Quick Adjustment for HR Overtime Details */}
            {isOvertimeEditOpen && (
              <div className="px-4 sm:px-6 py-4 bg-slate-50/70 border-t border-sky-100 space-y-3">
                <p className="text-xs font-semibold text-slate-900">
                  Sesuaikan Data Lembur Slip HR (jika tidak tertulis lengkap di PDF HR)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Total Upah Lembur HR (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={comparison.overtimeDetail.hrPay}
                      onChange={(e) =>
                        handleUpsertHrOvertimePay(Number(e.target.value) || 0)
                      }
                      className="w-full h-9 px-3 text-xs font-mono bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Durasi Jam Lembur HR
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.5"
                      value={comparison.overtimeDetail.hrDurationHours ?? ''}
                      placeholder="Contoh: 12"
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        onChangeHrData({
                          ...hrData,
                          manualOvertimeHoursOverride:
                            raw === '' ? null : Math.max(0, Number(raw) || 0),
                        });
                      }}
                      className="w-full h-9 px-3 text-xs font-mono bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Jam Konversi HR (PP 35/2021)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.5"
                      value={comparison.overtimeDetail.hrConversionHours ?? ''}
                      placeholder="Contoh: 27"
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        onChangeHrData({
                          ...hrData,
                          manualOvertimeConversionOverride:
                            raw === '' ? null : Math.max(0, Number(raw) || 0),
                        });
                      }}
                      className="w-full h-9 px-3 text-xs font-mono bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Tarif Lembur/Jam HR (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={comparison.overtimeDetail.hrHourlyRate ?? ''}
                      placeholder="Contoh: 28902"
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        onChangeHrData({
                          ...hrData,
                          manualOvertimeRateOverride:
                            raw === '' ? null : Math.max(0, Number(raw) || 0),
                        });
                      }}
                      className="w-full h-9 px-3 text-xs font-mono bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Per-Date Matched Overtime Records (Simplified & Mobile-Friendly) */}
            {comparison.overtimeDetail.matchedRows.length > 0 && (() => {
              const rowHasHrDetail = comparison.overtimeDetail.hrRowCount > 0;
              return (
                <div className="border-t border-sky-100">
                  <div className="px-4 sm:px-6 py-3 bg-white flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-slate-800">
                      Catatan Lembur Per Tanggal ({comparison.overtimeDetail.matchedRows.length} hari)
                    </h4>
                    <span className="text-[11px] text-slate-500">
                      {rowHasHrDetail
                        ? 'Cocokkan tanggal, jam, dan upah Aplikasi vs PDF HR'
                        : 'Rincian log aplikasi (slip HR hanya mencantumkan total lembur)'}
                    </span>
                  </div>

                  {/* Desktop: 3 or 4 clean columns */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-sky-50/75 border-y border-sky-200/75 text-sky-900 text-xs font-semibold">
                          <th className="py-2.5 pl-6 pr-3">Tanggal &amp; Shift</th>
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">
                            Durasi → Konversi
                          </th>
                          {rowHasHrDetail ? (
                            <>
                              <th className="py-2.5 px-3 text-right whitespace-nowrap">
                                Upah (App / HR)
                              </th>
                              <th className="py-2.5 pl-3 pr-6 text-right whitespace-nowrap">
                                Selisih
                              </th>
                            </>
                          ) : (
                            <th className="py-2.5 pl-3 pr-6 text-right whitespace-nowrap">
                              Upah Lembur (App)
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sky-100/80 text-xs">
                        {comparison.overtimeDetail.matchedRows.map((otRow) => (
                          <tr
                            key={otRow.key}
                            className="bg-white hover:bg-sky-50/35 transition-colors"
                          >
                            <td className="py-3 pl-6 pr-3 align-middle">
                              <p className="font-semibold text-slate-900">
                                {otRow.dateLabel}
                              </p>
                              {(otRow.appShiftLabel || otRow.hrLabel) && (
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                  {otRow.appShiftLabel || ''}
                                  {otRow.appWorkHours && otRow.appWorkHours !== '-'
                                    ? ` · ${otRow.appWorkHours}`
                                    : ''}
                                  {otRow.hrLabel ? ` · HR: ${otRow.hrLabel}` : ''}
                                </p>
                              )}
                            </td>

                            <td className="py-3 px-3 align-middle text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                              <div>
                                {rowHasHrDetail && (
                                  <span className="text-[11px] text-slate-400 mr-1.5">
                                    App:
                                  </span>
                                )}
                                {otRow.appDuration !== null
                                  ? formatHours(otRow.appDuration)
                                  : '-'}
                                {' → '}
                                <span className="font-semibold text-slate-900">
                                  {otRow.appConversion !== null
                                    ? formatHours(otRow.appConversion)
                                    : '-'}
                                </span>
                              </div>
                              {rowHasHrDetail && (
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  <span className="text-slate-400 mr-1.5">HR:</span>
                                  {otRow.hrDuration !== null
                                    ? formatHours(otRow.hrDuration)
                                    : '-'}
                                  {' → '}
                                  {otRow.hrConversion !== null
                                    ? formatHours(otRow.hrConversion)
                                    : '-'}
                                </div>
                              )}
                            </td>

                            {rowHasHrDetail ? (
                              <>
                                <td className="py-3 px-3 align-middle text-right font-mono tabular-nums whitespace-nowrap">
                                  <div className="text-slate-600">
                                    <span className="text-[11px] text-slate-400 mr-1.5">
                                      App:
                                    </span>
                                    {maskValue(formatIDR(otRow.appAmount))}
                                  </div>
                                  <div className="font-bold text-slate-900 mt-0.5">
                                    <span className="text-[11px] font-normal text-slate-400 mr-1.5">
                                      HR:
                                    </span>
                                    {maskValue(formatIDR(otRow.hrAmount))}
                                  </div>
                                </td>
                                <td
                                  className={`py-3 pl-3 pr-6 align-middle text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                                    otRow.diff === 0
                                      ? 'text-emerald-600'
                                      : otRow.diff > 0
                                      ? 'text-sky-700'
                                      : 'text-rose-600'
                                  }`}
                                >
                                  {otRow.diff === 0 ? (
                                    'Cocok'
                                  ) : (
                                    <div className="inline-flex flex-col items-end">
                                      <span>{maskValue(formatSignedIDR(otRow.diff))}</span>
                                      <span className="font-sans text-[10.5px] font-medium">
                                        {otRow.diff > 0
                                          ? 'Lebih besar di slip HR'
                                          : 'Lebih kecil di slip HR'}
                                      </span>
                                    </div>
                                  )}
                                </td>
                              </>
                            ) : (
                              <td className="py-3 pl-3 pr-6 align-middle text-right font-mono font-bold tabular-nums text-slate-900 whitespace-nowrap">
                                {maskValue(formatIDR(otRow.appAmount))}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile: Clean zero-scroll per-date overtime list */}
                  <div className="md:hidden divide-y divide-sky-100 border-t border-sky-100">
                    {comparison.overtimeDetail.matchedRows.map((otRow) => (
                      <div key={otRow.key} className="p-4 space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">
                              {otRow.dateLabel}
                            </p>
                            {(otRow.appShiftLabel || otRow.hrLabel) && (
                              <p className="text-[11px] text-slate-500">
                                {otRow.appShiftLabel || otRow.hrLabel}
                                {otRow.appWorkHours && otRow.appWorkHours !== '-'
                                  ? ` · ${otRow.appWorkHours}`
                                  : ''}
                              </p>
                            )}
                          </div>

                          {rowHasHrDetail ? (
                            <div
                              className={`text-right shrink-0 ${
                                otRow.diff === 0
                                  ? 'text-emerald-600'
                                  : otRow.diff > 0
                                  ? 'text-sky-700'
                                  : 'text-rose-600'
                              }`}
                            >
                              <span className="font-mono font-bold tabular-nums block">
                                {otRow.diff === 0
                                  ? 'Cocok'
                                  : maskValue(formatSignedIDR(otRow.diff))}
                              </span>
                              {otRow.diff !== 0 && (
                                <span className="text-[10px] font-medium block">
                                  {otRow.diff > 0
                                    ? 'Lebih besar di slip HR'
                                    : 'Lebih kecil di slip HR'}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="font-mono font-bold tabular-nums text-slate-900 shrink-0">
                              {maskValue(formatIDR(otRow.appAmount))}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-sky-50/45 rounded-xl text-[11px] text-slate-600 font-mono tabular-nums">
                          <span>
                            Durasi:{' '}
                            <strong className="text-slate-900">
                              {otRow.appDuration !== null
                                ? formatHours(otRow.appDuration)
                                : '-'}
                            </strong>
                            {' → '}
                            <strong className="text-slate-900">
                              {otRow.appConversion !== null
                                ? formatHours(otRow.appConversion)
                                : '-'}
                            </strong>
                          </span>
                          {rowHasHrDetail && (
                            <span>
                              App {maskValue(formatIDR(otRow.appAmount))} · HR{' '}
                              <strong className="text-slate-900">
                                {maskValue(formatIDR(otRow.hrAmount))}
                              </strong>
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </section>

          {/* Koreksi & Editor Item Slip HR (Collapsible) */}
          <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setIsEditorOpen((p) => !p)}
              aria-expanded={isEditorOpen}
              className="w-full px-4 sm:px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-sky-50/40 transition-colors"
            >
              <div>
                <h3 className="font-display text-sm sm:text-[15px] font-semibold text-slate-900">
                  Koreksi &amp; Rincian Item Slip HR ({hrData.items.length} item)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Sesuaikan pengelompokan kategori, ubah nominal jika ada salah baca PDF, atau tambah item secara manual
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                  isEditorOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isEditorOpen && (
              <div className="px-4 sm:px-6 pb-6 pt-2 border-t border-sky-100 space-y-5">
                {/* Summary Override Option */}
                <div className="p-3.5 sm:p-4 bg-sky-50/50 border border-sky-200/70 rounded-xl space-y-3">
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900">
                        Gunakan Total Ringkasan Manual (Bruto / Potongan / Take-Home Pay)
                      </p>
                      <p className="text-[11.5px] text-slate-500">
                        Aktifkan jika angka total di PDF HR berbeda karena pembulatan atau format tabel khusus
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(hrData.useManualSummaryOverride)}
                      onChange={(e) =>
                        onChangeHrData({
                          ...hrData,
                          useManualSummaryOverride: e.target.checked,
                          manualBrutoOverride:
                            hrData.manualBrutoOverride ?? comparison.hrBruto,
                          manualDeductionsOverride:
                            hrData.manualDeductionsOverride ??
                            comparison.hrDeductions,
                          manualNettoOverride:
                            hrData.manualNettoOverride ?? comparison.hrNetto,
                        })
                      }
                      className="w-4 h-4 accent-sky-600 rounded shrink-0"
                    />
                  </label>

                  {hrData.useManualSummaryOverride && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Total Bruto HR
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={hrData.manualBrutoOverride ?? 0}
                          onChange={(e) =>
                            onChangeHrData({
                              ...hrData,
                              manualBrutoOverride: Math.max(
                                0,
                                Number(e.target.value) || 0
                              ),
                            })
                          }
                          className="w-full h-9 px-3 text-xs font-mono bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Total Potongan HR
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={hrData.manualDeductionsOverride ?? 0}
                          onChange={(e) =>
                            onChangeHrData({
                              ...hrData,
                              manualDeductionsOverride: Math.max(
                                0,
                                Number(e.target.value) || 0
                              ),
                            })
                          }
                          className="w-full h-9 px-3 text-xs font-mono bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Take-Home Pay HR
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={hrData.manualNettoOverride ?? 0}
                          onChange={(e) =>
                            onChangeHrData({
                              ...hrData,
                              manualNettoOverride: Math.max(
                                0,
                                Number(e.target.value) || 0
                              ),
                            })
                          }
                          className="w-full h-9 px-3 text-xs font-mono bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-500"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Line items list */}
                <div className="divide-y divide-sky-100 border border-sky-100 rounded-xl overflow-hidden">
                  {hrData.items.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500 text-center">
                      Belum ada item slip HR. Tambahkan item melalui form di bawah.
                    </p>
                  ) : (
                    hrData.items.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 sm:p-3.5 bg-white flex flex-col md:flex-row md:items-center gap-2.5"
                      >
                        <input
                          type="text"
                          value={item.label}
                          onChange={(e) =>
                            handleUpdateHrItem(item.id, { label: e.target.value })
                          }
                          aria-label="Nama komponen slip HR"
                          className="flex-1 min-w-0 h-9 px-3 text-xs font-medium text-slate-900 bg-slate-50/70 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-sky-500"
                        />

                        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                          <div className="w-full sm:w-56">
                            <ThemedSelect
                              ariaLabel="Kategori perbandingan"
                              popupTitle="Pilih Kelompok Komponen"
                              value={normalizeComparisonBucket(item.bucket)}
                              options={bucketOptions}
                              onChange={(val) =>
                                handleUpdateHrItem(item.id, {
                                  bucket: val as ComparisonBucketKey,
                                })
                              }
                            />
                          </div>

                          <input
                            type="number"
                            min={0}
                            value={item.amount}
                            onChange={(e) =>
                              handleUpdateHrItem(item.id, {
                                amount: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            aria-label="Nominal komponen slip HR"
                            className="w-32 sm:w-36 h-9 px-3 text-xs font-mono font-semibold text-right text-slate-900 bg-slate-50/70 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-sky-500 tabular-nums"
                          />

                          <button
                            type="button"
                            onClick={() => handleDeleteHrItem(item.id)}
                            aria-label={`Hapus ${item.label}`}
                            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Add new HR line item */}
                <form
                  onSubmit={handleAddHrItem}
                  className="pt-2 flex flex-col md:flex-row items-stretch md:items-end gap-2.5"
                >
                  <div className="flex-1 min-w-0">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Tambah Komponen Slip HR
                    </label>
                    <input
                      type="text"
                      value={newItemLabel}
                      onChange={(e) => setNewItemLabel(e.target.value)}
                      placeholder="Misal: Tunjangan Makan / Upah Lembur / Potongan Koperasi"
                      className="w-full h-9 px-3 text-xs bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div className="w-full md:w-56">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Kategori Pembanding
                    </label>
                    <ThemedSelect
                      ariaLabel="Kategori item baru"
                      popupTitle="Pilih Kategori"
                      value={newItemBucket}
                      options={bucketOptions}
                      onChange={(val) =>
                        setNewItemBucket(val as ComparisonBucketKey)
                      }
                    />
                  </div>

                  <div className="w-full md:w-36">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Nominal (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={newItemAmount}
                      onChange={(e) => setNewItemAmount(e.target.value)}
                      placeholder="0"
                      className="w-full h-9 px-3 text-xs font-mono bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={!newItemLabel.trim()}
                    className="h-9 px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </button>
                </form>
              </div>
            )}
          </section>

          {/* Inspeksi Teks Mentah PDF (Collapsible) */}
          {hrData.rawLines.length > 0 && (
            <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setIsRawTextOpen((p) => !p)}
                aria-expanded={isRawTextOpen}
                className="w-full px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-sky-50/40 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileSearch className="w-4 h-4 text-sky-600 shrink-0" />
                  <span className="text-xs sm:text-[13px] font-semibold text-slate-800">
                    Lihat Teks Asli yang Terbaca dari PDF ({hrData.rawLines.length} baris)
                  </span>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                    isRawTextOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isRawTextOpen && (
                <div className="px-4 sm:px-6 pb-4 pt-2 border-t border-sky-100">
                  <div className="max-h-72 overflow-y-auto p-3 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[11.5px] text-slate-700 space-y-1">
                    {hrData.rawLines.map((line, index) => (
                      <div key={index} className="flex gap-3">
                        <span className="text-slate-400 select-none w-6 text-right shrink-0 tabular-nums">
                          {index + 1}
                        </span>
                        <span className="break-words min-w-0">{line}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Panduan Alur Pengguna Baru & Contoh Data Uji Coba saat Slip HR belum dimuat */}
      {!hrData && !pendingLockedFile && (
        <OnboardingFlowEmptyState
          title="Belum Ada Slip HR untuk Periode Ini"
          description="Unggah file PDF slip gaji HRD Anda di atas untuk mencocokkan komponen pendapatan, potongan, dan jam lemburan, atau ikuti alur singkat di bawah ini."
          completion={
            workflowCompletion ?? {
              hasBaseSalary: selectedAppSource.baseSalary > 0,
              hasOvertime: selectedAppSource.overtimeRows.length > 0,
              hasHrComparison: savedMonthRecords.length > 0,
              hasHistorySnapshots: snapshots.length > 0,
            }
          }
          onNavigateTab={onNavigateTab}
          primaryAction={{
            label: 'Pilih File PDF Slip HR',
            onClick: () => fileInputRef.current?.click(),
          }}
          isDemoMode={isDemoMode}
          onLoadDemoSample={onLoadDemoSample}
          onClearDemoSample={onClearDemoSample}
        />
      )}

      {/* Riwayat Perbandingan Slip HR Per Bulan (Tersambung dengan Arsip Gaji) */}
      {savedMonthRecords.length > 0 && (
        <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-sky-100 bg-sky-50/40 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <CalendarRange className="w-4 h-4 text-sky-700 shrink-0" />
              <div className="min-w-0">
                <h3 className="font-display text-sm sm:text-[15px] font-semibold text-slate-900">
                  Riwayat Perbandingan Slip HR Per Bulan ({savedMonthRecords.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Catatan rekonsiliasi tiap bulan tersimpan otomatis dan terhubung dengan arsip Riwayat Gaji
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-sky-100/80">
            {savedMonthRecords.map((rec) => {
              const isCurrentSelected = rec.monthKey === selectedAppSource.monthKey;
              const isMatched =
                rec.nettoDiff === 0 && rec.discrepancyCount === 0;
              const isNegative = rec.nettoDiff < 0;
              const hasSourceData =
                rec.monthKey === activeAppSource.monthKey ||
                snapshots.some((s) => s.monthKey === rec.monthKey);

              return (
                <div
                  key={rec.monthKey}
                  className={`px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    isCurrentSelected ? 'bg-sky-50/60' : 'hover:bg-sky-50/35'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-display text-[13.5px] font-bold text-slate-900">
                        {rec.periodLabel}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span
                        className={`text-xs font-semibold tabular-nums ${
                          isMatched
                            ? 'text-emerald-600'
                            : isNegative
                            ? 'text-rose-600'
                            : 'text-sky-700'
                        }`}
                      >
                        {isMatched
                          ? 'Cocok 100%'
                          : rec.nettoDiff === 0
                          ? `Netto sama (${rec.discrepancyCount} komponen beda)`
                          : `Selisih ${maskValue(formatSignedIDR(rec.nettoDiff))}`}
                      </span>
                      {!hasSourceData && (
                        <>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="text-[11px] text-amber-700">
                            Arsip bulan sudah dihapus
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-[11.5px] text-slate-500 truncate">
                      {rec.hrData.fileName} · App{' '}
                      <span className="font-mono text-slate-700 tabular-nums">
                        {maskValue(formatIDR(rec.appNetto))}
                      </span>{' '}
                      vs HR{' '}
                      <span className="font-mono text-slate-900 font-semibold tabular-nums">
                        {maskValue(formatIDR(rec.hrNetto))}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {hasSourceData && (
                      <button
                        type="button"
                        onClick={() => handleOpenSavedMonthRecord(rec)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                          isCurrentSelected && hrData
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'bg-white text-sky-800 border-sky-200 hover:bg-sky-50'
                        }`}
                      >
                        {isCurrentSelected && hrData ? 'Sedang Dibuka' : 'Buka Perbandingan'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteMonthComparison?.(rec.monthKey);
                        if (rec.monthKey === selectedAppSource.monthKey) {
                          onChangeHrData(null);
                        }
                        onShowToast?.(
                          `Riwayat perbandingan ${rec.periodLabel} dihapus`
                        );
                      }}
                      aria-label={`Hapus riwayat perbandingan ${rec.periodLabel}`}
                      className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
