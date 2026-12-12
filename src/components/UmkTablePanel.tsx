import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  Clock,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  ResolvedUmkEntry,
  UMK_DATA_2026,
  UMK_GOV_FORMULA_DEFAULTS,
  UMK_OFFICIAL_YEAR,
  UmkFormulaParams,
  computeGovernmentAdjustmentPct,
  getUmkDatasetForYear,
} from '../data/umkData';
import { MONTH_NAMES, formatIDR } from '../utils/formatters';
import { ThemedSelect } from './ThemedSelect';
import { useScrollLock } from '../hooks/useScrollLock';

type SortOrder = 'highest' | 'lowest' | 'name';

interface UmkTablePanelProps {
  selectedWorkUmkId?: string;
  onChangeWorkUmkId?: (id: string) => void;
  baseSalary?: number;
}

export const UmkTablePanel: React.FC<UmkTablePanelProps> = ({
  selectedWorkUmkId = '',
  onChangeWorkUmkId,
  baseSalary = 0,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const liveYear = now.getFullYear();
  const liveDateLabel = `${now.getDate()} ${MONTH_NAMES[now.getMonth()]} ${liveYear}`;

  const [selectedYear, setSelectedYear] = useState<number>(() =>
    Math.max(UMK_OFFICIAL_YEAR, new Date().getFullYear())
  );
  const [formulaParams, setFormulaParams] = useState<UmkFormulaParams>(
    UMK_GOV_FORMULA_DEFAULTS
  );
  const [showFormulaEditor, setShowFormulaEditor] = useState(false);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedProvince, setSelectedProvince] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'UMK' | 'UMP'>('ALL');
  const [sortOrder, setSortOrder] = useState<SortOrder>('highest');

  // State untuk Popup Pemilih Lokasi Kerja Saat Ini
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [modalSearch, setModalSearch] = useState('');
  const [modalProvince, setModalProvince] = useState('ALL');
  const [modalTypeFilter, setModalTypeFilter] = useState<'ALL' | 'UMK' | 'UMP'>('ALL');
  const modalSearchInputRef = useRef<HTMLInputElement | null>(null);

  useScrollLock(isLocationModalOpen);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isLocationModalOpen) return;
    const raf = window.requestAnimationFrame(() => {
      modalSearchInputRef.current?.focus();
    });
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsLocationModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isLocationModalOpen]);

  const availableYears = useMemo(() => {
    const maxYear = Math.max(2028, liveYear + 1);
    const years: number[] = [];
    for (let y = UMK_OFFICIAL_YEAR; y <= maxYear; y += 1) {
      years.push(y);
    }
    return years;
  }, [liveYear]);

  const annualFormulaPct = useMemo(
    () => computeGovernmentAdjustmentPct(formulaParams),
    [formulaParams]
  );

  const activeDataset = useMemo(
    () => getUmkDatasetForYear(selectedYear, formulaParams),
    [selectedYear, formulaParams]
  );

  const provinceList = useMemo(() => {
    const set = new Set<string>();
    UMK_DATA_2026.forEach((row) => set.add(row.province));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, []);

  const selectedWorkEntry = useMemo(
    () => activeDataset.find((entry) => entry.id === selectedWorkUmkId) ?? null,
    [activeDataset, selectedWorkUmkId]
  );

  const getComparisonMeta = (entry: ResolvedUmkEntry) => {
    if (baseSalary <= 0) return null;
    const diff = baseSalary - entry.amount;
    const pct = ((diff / entry.amount) * 100).toFixed(1).replace('.', ',');
    if (diff > 0) {
      return {
        label: `+${formatIDR(diff)} (${pct}%) di atas ${entry.type} ${entry.year}`,
        shortLabel: `+${formatIDR(diff)} di atas ${entry.type}`,
        compactLabel: `+${formatIDR(diff)} (> ${entry.type})`,
        toneClass: 'text-emerald-700',
      };
    }
    if (diff < 0) {
      return {
        label: `-${formatIDR(Math.abs(diff))} (${pct}%) di bawah ${entry.type} ${entry.year}`,
        shortLabel: `-${formatIDR(Math.abs(diff))} di bawah ${entry.type}`,
        compactLabel: `-${formatIDR(Math.abs(diff))} (< ${entry.type})`,
        toneClass: 'text-amber-700',
      };
    }
    return {
      label: `Sesuai tepat dengan ${entry.type} ${entry.year}`,
      shortLabel: `Sesuai ${entry.type}`,
      compactLabel: `Sesuai ${entry.type}`,
      toneClass: 'text-sky-700',
    };
  };

  const salaryComparison = useMemo(
    () => (selectedWorkEntry ? getComparisonMeta(selectedWorkEntry) : null),
    [selectedWorkEntry, baseSalary]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = activeDataset.filter((row) => {
      if (selectedProvince !== 'ALL' && row.province !== selectedProvince) {
        return false;
      }
      if (typeFilter !== 'ALL' && row.type !== typeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.region.toLowerCase().includes(q) ||
        row.province.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortOrder === 'highest') return b.amount - a.amount;
      if (sortOrder === 'lowest') return a.amount - b.amount;
      return a.region.localeCompare(b.region, 'id');
    });
  }, [activeDataset, searchQuery, selectedProvince, typeFilter, sortOrder]);

  const modalFilteredEntries = useMemo(() => {
    const q = modalSearch.trim().toLowerCase();
    return activeDataset
      .filter((entry) => {
        if (modalProvince !== 'ALL' && entry.province !== modalProvince) {
          return false;
        }
        if (modalTypeFilter !== 'ALL' && entry.type !== modalTypeFilter) {
          return false;
        }
        if (!q) return true;
        return (
          entry.region.toLowerCase().includes(q) ||
          entry.province.toLowerCase().includes(q) ||
          entry.type.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.id === selectedWorkUmkId) return -1;
        if (b.id === selectedWorkUmkId) return 1;
        return a.region.localeCompare(b.region, 'id');
      });
  }, [activeDataset, modalSearch, modalProvince, modalTypeFilter, selectedWorkUmkId]);

  const highestUmk = useMemo(
    () =>
      activeDataset
        .filter((r) => r.type === 'UMK')
        .reduce((max, cur) => (cur.amount > max.amount ? cur : max), activeDataset[0]),
    [activeDataset]
  );

  const highestUmp = useMemo(
    () =>
      activeDataset
        .filter((r) => r.type === 'UMP')
        .reduce((max, cur) => (cur.amount > max.amount ? cur : max), activeDataset[0]),
    [activeDataset]
  );

  const handleOpenLocationModal = () => {
    setModalSearch('');
    setModalProvince('ALL');
    setModalTypeFilter('ALL');
    setIsLocationModalOpen(true);
  };

  const handleSelectLocation = (entryId: string) => {
    onChangeWorkUmkId?.(entryId);
    setIsLocationModalOpen(false);
  };

  const getYearOptionLabel = (yr: number) => {
    if (yr === UMK_OFFICIAL_YEAR) {
      return `Tahun ${yr} (SK Resmi)`;
    }
    if (yr === 2027) {
      return `Tahun ${yr} (SK Resmi 2027 & PP 49/2025)`;
    }
    return `Tahun ${yr} (Formula PP 49/2025 & UU 27/2026)`;
  };

  return (
    <div className="space-y-6">
      {/* Header Judul, Pilihan Tahun & Tanggal Realtime */}
      <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl px-4 sm:px-6 py-4.5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-[15px] font-semibold text-slate-900">
              Daftar UMK &amp; UMP Indonesia · Tahun {selectedYear}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {selectedYear === UMK_OFFICIAL_YEAR
                ? `Data resmi Upah Minimum Kabupaten/Kota (UMK) & Provinsi (UMP) berlaku efektif 1 Januari ${UMK_OFFICIAL_YEAR}.`
                : selectedYear === 2027
                ? 'Menggunakan SK Gubernur resmi 2027 untuk wilayah terverifikasi serta formula PP No. 49/2025 & UU No. 27/2026 untuk wilayah lainnya.'
                : `Proyeksi tahun ${selectedYear} dihitung realtime per tahun berdasarkan formula pemerintah PP No. 49/2025 & UU No. 27/2026.`}
            </p>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-sky-50 border border-sky-200/70 text-xs font-medium text-sky-900 tabular-nums whitespace-nowrap self-start md:self-auto shrink-0">
            <Clock className="w-3.5 h-3.5 text-sky-600 shrink-0" />
            <span>Realtime: {liveDateLabel}</span>
          </div>
        </div>

        {/* Kontrol Pemilihan Tahun & Aturan Pemerintah */}
        <div className="pt-3 border-t border-sky-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
            <label
              htmlFor="umk-year-selector"
              className="text-xs font-semibold text-slate-700 whitespace-nowrap"
            >
              Tahun Berlaku:
            </label>
            <div className="w-full sm:w-80">
              <ThemedSelect
                id="umk-year-selector"
                ariaLabel="Pilih tahun acuan UMK dan UMP"
                popupTitle="Pilih Tahun Acuan UMK / UMP"
                value={String(selectedYear)}
                onChange={(val) => setSelectedYear(Number(val))}
                options={availableYears.map((yr) => ({
                  value: String(yr),
                  label: getYearOptionLabel(yr),
                }))}
                className="w-full h-9 px-3 text-xs font-semibold bg-sky-50/70 hover:bg-sky-50 border border-sky-200 rounded-xl text-sky-950 focus:outline-none focus:border-sky-600"
              />
            </div>

            {selectedYear !== liveYear + 1 && (
              <button
                type="button"
                onClick={() => setSelectedYear(liveYear + 1)}
                className="px-3 py-2 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200/80 rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto"
              >
                Lihat Tahun {liveYear + 1}
              </button>
            )}

            {selectedYear !== Math.max(UMK_OFFICIAL_YEAR, liveYear) && (
              <button
                type="button"
                onClick={() => setSelectedYear(Math.max(UMK_OFFICIAL_YEAR, liveYear))}
                className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-sky-800 bg-white hover:bg-sky-50 border border-slate-200 rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto"
              >
                Tahun Realtime ({Math.max(UMK_OFFICIAL_YEAR, liveYear)})
              </button>
            )}
          </div>

          {selectedYear > UMK_OFFICIAL_YEAR && (
            <button
              type="button"
              onClick={() => setShowFormulaEditor((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-sky-800 bg-sky-50/80 hover:bg-sky-100 border border-sky-200/80 rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-sky-600" />
              <span>
                Aturan Pemerintah (+{annualFormulaPct.toFixed(2).replace('.', ',')}%/thn)
              </span>
            </button>
          )}
        </div>

        {/* Panel Formula Pemerintah PP 49/2025 & UU 27/2026 (dapat disesuaikan) */}
        {selectedYear > UMK_OFFICIAL_YEAR && showFormulaEditor && (
          <div className="rounded-xl bg-sky-50/60 border border-sky-200/80 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-sky-950">
                  Formula Pemerintah Berlaku (PP No. 49/2025 &amp; UU No. 27/2026 Pasal 139)
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5 font-mono">
                  UM(t+1) = UM(t) × [1 + Inflasi + (Pertumbuhan Ekonomi × α)] · Rentang α: 0,50 – 1,00
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormulaParams(UMK_GOV_FORMULA_DEFAULTS)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-sky-700 bg-white hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Default</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="umk-inflation"
                  className="block text-[11px] font-medium text-slate-600 mb-1"
                >
                  Inflasi Daerah (%)
                </label>
                <input
                  id="umk-inflation"
                  type="number"
                  step="0.1"
                  min="0"
                  max="20"
                  value={formulaParams.inflationPct}
                  onChange={(e) =>
                    setFormulaParams((prev) => ({
                      ...prev,
                      inflationPct: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full h-9 px-3 text-xs font-mono bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <label
                  htmlFor="umk-growth"
                  className="block text-[11px] font-medium text-slate-600 mb-1"
                >
                  Pertumbuhan Ekonomi (%)
                </label>
                <input
                  id="umk-growth"
                  type="number"
                  step="0.1"
                  min="0"
                  max="20"
                  value={formulaParams.economicGrowthPct}
                  onChange={(e) =>
                    setFormulaParams((prev) => ({
                      ...prev,
                      economicGrowthPct: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full h-9 px-3 text-xs font-mono bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                />
              </div>

              <div>
                <label
                  htmlFor="umk-alpha"
                  className="block text-[11px] font-medium text-slate-600 mb-1"
                >
                  Indeks Tertentu / Alfa (0,50 – 1,00)
                </label>
                <input
                  id="umk-alpha"
                  type="number"
                  step="0.05"
                  min="0.5"
                  max="1"
                  value={formulaParams.alpha}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setFormulaParams((prev) => ({
                      ...prev,
                      alpha: Number.isFinite(val)
                        ? Math.min(1, Math.max(0.5, val))
                        : 0.75,
                    }));
                  }}
                  className="w-full h-9 px-3 text-xs font-mono bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                />
              </div>
            </div>

            <p className="text-[11px] text-slate-600">
              Estimasi kenaikan formula:{' '}
              <strong className="font-mono text-sky-800">
                +{annualFormulaPct.toFixed(2).replace('.', ',')}% per tahun
              </strong>{' '}
              (berlaku untuk wilayah tanpa SK Gubernur tahun {selectedYear} terverifikasi serta proyeksi tahun-tahun berikutnya).
            </p>
          </div>
        )}
      </section>

      {/* Lokasi Kerja Anda Saat Ini — Tema Terintegrasi + Tombol Buka Popup */}
      <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-sky-100/80 bg-sky-50/35 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-sky-100 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm sm:text-[15px] font-semibold text-slate-900">
                Lokasi Kerja Anda Saat Ini ({selectedYear})
              </h3>
              <p className="text-xs text-slate-500">
                Pilih kota atau kabupaten tempat Anda bekerja untuk melihat UMK/UMP tahun {selectedYear}
              </p>
            </div>
          </div>

          {selectedWorkEntry && (
            <button
              type="button"
              onClick={() => onChangeWorkUmkId?.('')}
              className="text-xs font-medium text-slate-500 hover:text-rose-700 transition-colors"
            >
              Reset Lokasi
            </button>
          )}
        </div>

        <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-6 space-y-2">
            <span className="block text-xs font-semibold text-slate-700">
              Kota / Kabupaten Tempat Bekerja
            </span>
            <button
              type="button"
              onClick={handleOpenLocationModal}
              aria-label="Pilih atau cari kota dan kabupaten lokasi kerja"
              className="w-full min-h-10 py-2 px-3.5 bg-sky-50/60 hover:bg-sky-100/60 border border-sky-200 rounded-xl flex items-center justify-between gap-3 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <Search className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                <span
                  className={`text-xs sm:text-[13px] leading-snug break-words ${
                    selectedWorkEntry
                      ? 'font-semibold text-slate-900'
                      : 'font-medium text-slate-500'
                  }`}
                >
                  {selectedWorkEntry
                    ? `${selectedWorkEntry.region} · ${selectedWorkEntry.province}`
                    : 'Ketik atau pilih kota / kabupaten...'}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-sky-700 bg-white border border-sky-200/80 rounded-md shrink-0">
                <span>{selectedWorkEntry ? 'Ubah' : 'Pilih'}</span>
                <ChevronDown className="w-3 h-3" />
              </span>
            </button>
            <p className="text-[11px] text-slate-500">
              Klik kotak di atas untuk membuka popup pencarian kota/kabupaten, atau klik baris di tabel.
            </p>
          </div>

          <div className="lg:col-span-6 rounded-xl bg-sky-50/70 border border-sky-200/80 px-4 sm:px-5 py-4">
            {selectedWorkEntry ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-sky-700">
                      {selectedWorkEntry.type} {selectedWorkEntry.year}
                    </span>
                    <span className="text-sky-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-slate-500">
                      {selectedWorkEntry.province}
                    </span>
                    {selectedWorkEntry.sourceStatus === 'official_2027' && (
                      <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded">
                        SK Resmi 2027
                      </span>
                    )}
                    {selectedWorkEntry.sourceStatus === 'formula' && (
                      <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-sky-100 text-sky-800 border border-sky-200 rounded">
                        Formula Pemerintah
                      </span>
                    )}
                  </div>
                  <p className="font-display text-sm sm:text-base font-bold text-slate-900 leading-snug">
                    {selectedWorkEntry.region}
                  </p>
                  {selectedWorkEntry.year > UMK_OFFICIAL_YEAR && (
                    <p className="text-[11px] font-mono text-emerald-700 tabular-nums">
                      Naik +{formatIDR(selectedWorkEntry.yoyDiffAmount)} (+
                      {selectedWorkEntry.yoyDiffPct.toFixed(2).replace('.', ',')}%) vs{' '}
                      {selectedWorkEntry.year - 1}
                    </p>
                  )}
                  {salaryComparison && (
                    <p
                      className={`text-[11.5px] font-medium tabular-nums ${salaryComparison.toneClass}`}
                    >
                      {salaryComparison.label}
                    </p>
                  )}
                </div>

                <div className="sm:text-right shrink-0">
                  <p className="text-[11px] text-slate-500">
                    Nominal {selectedWorkEntry.type} {selectedWorkEntry.year}
                  </p>
                  <p className="font-mono text-lg sm:text-xl font-bold text-sky-700 tabular-nums whitespace-nowrap">
                    {formatIDR(selectedWorkEntry.amount)}
                  </p>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-600 leading-relaxed">
                Belum ada lokasi kerja dipilih. Klik tombol pencarian di samping untuk memilih kota atau kabupaten tempat Anda bekerja.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Ringkasan Angka Acuan Tertinggi */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-sky-200/80 shadow-xs rounded-2xl p-4.5">
          <p className="text-xs text-slate-500">Tahun Acuan Ditampilkan</p>
          <p className="mt-1 font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums">
            Tahun {selectedYear}
            {selectedYear === liveYear ? ' (Berjalan)' : ''}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {selectedYear === UMK_OFFICIAL_YEAR
              ? `${UMK_DATA_2026.length} wilayah resmi SK Gubernur`
              : `Realtime · acuan SK & PP 49/2025`}
          </p>
        </div>

        <div className="bg-white border border-sky-200/80 shadow-xs rounded-2xl p-4.5">
          <p className="text-xs text-slate-500">UMK Tertinggi ({selectedYear})</p>
          <p className="mt-1 font-mono text-base sm:text-lg font-bold text-sky-700 tabular-nums">
            {formatIDR(highestUmk.amount)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {highestUmk.region} · {highestUmk.province}
          </p>
        </div>

        <div className="bg-white border border-sky-200/80 shadow-xs rounded-2xl p-4.5">
          <p className="text-xs text-slate-500">UMP Tertinggi ({selectedYear})</p>
          <p className="mt-1 font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums">
            {formatIDR(highestUmp.amount)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {highestUmp.province}
          </p>
        </div>
      </section>

      {/* Tabel UMK — Fit dengan Layar Tanpa Geser Kanan/Kiri */}
      <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
        {/* Toolbar Pencarian & Filter */}
        <div className="px-4 sm:px-6 py-4 border-b border-sky-100/80 bg-sky-50/35 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          <div className="sm:col-span-2 lg:col-span-5 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kota, kabupaten, atau provinsi..."
              aria-label="Cari wilayah UMK"
              className="w-full h-9 pl-8.5 pr-3 text-xs bg-white border border-sky-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
            />
          </div>

          <div className="lg:col-span-3">
            <ThemedSelect
              ariaLabel="Filter provinsi"
              popupTitle="Filter Provinsi"
              value={selectedProvince}
              onChange={(val) => setSelectedProvince(val)}
              options={[
                { value: 'ALL', label: `Semua Provinsi (${provinceList.length})` },
                ...provinceList.map((prov) => ({ value: prov, label: prov })),
              ]}
              className="w-full h-9 px-2.5 text-xs bg-white hover:bg-sky-50/40 border border-sky-200 rounded-lg text-slate-800 focus:outline-none focus:border-sky-600"
            />
          </div>

          <div className="lg:col-span-2">
            <ThemedSelect
              ariaLabel="Filter jenis upah minimum"
              popupTitle="Filter Jenis Upah Minimum"
              value={typeFilter}
              onChange={(val) => setTypeFilter(val as 'ALL' | 'UMK' | 'UMP')}
              options={[
                { value: 'ALL', label: 'UMK & UMP' },
                { value: 'UMK', label: 'Khusus UMK' },
                { value: 'UMP', label: 'Khusus UMP' },
              ]}
              className="w-full h-9 px-2.5 text-xs bg-white hover:bg-sky-50/40 border border-sky-200 rounded-lg text-slate-800 focus:outline-none focus:border-sky-600"
            />
          </div>

          <div className="lg:col-span-2">
            <ThemedSelect
              ariaLabel="Urutkan tabel UMK"
              popupTitle="Urutkan Tabel UMK"
              value={sortOrder}
              onChange={(val) => setSortOrder(val as SortOrder)}
              options={[
                { value: 'highest', label: 'Nominal Tertinggi' },
                { value: 'lowest', label: 'Nominal Terendah' },
                { value: 'name', label: 'Nama Wilayah A–Z' },
              ]}
              className="w-full h-9 px-2.5 text-xs bg-white hover:bg-sky-50/40 border border-sky-200 rounded-lg text-slate-800 focus:outline-none focus:border-sky-600"
            />
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-slate-500">
            Tidak ditemukan wilayah yang cocok dengan pencarian Anda.
          </div>
        ) : (
          <div className="w-full overflow-hidden">
            <table className="w-full text-left border-collapse table-auto">
              <thead>
                <tr className="bg-sky-50/85 border-y border-sky-200/75 text-sky-900 text-[11px] sm:text-xs font-semibold tracking-wide">
                  <th className="py-3 pl-2.5 sm:pl-6 pr-1 sm:pr-2 w-8 sm:w-11 text-center">
                    No
                  </th>
                  <th className="py-3 px-2 sm:px-4 min-w-0">Kabupaten / Kota</th>
                  <th className="py-3 px-3 sm:px-4 hidden md:table-cell">Provinsi</th>
                  <th className="py-3 px-2 sm:px-3 text-center w-16 sm:w-20 hidden sm:table-cell">
                    Jenis
                  </th>
                  <th className="py-3 pl-1.5 pr-3 sm:pr-6 text-right">
                    Besaran {selectedYear}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100/80 text-xs sm:text-[13.5px] select-text">
                {filteredRows.map((entry, idx) => {
                  const isSelectedWork = entry.id === selectedWorkUmkId;
                  const rowDiff = getComparisonMeta(entry);
                  return (
                    <tr
                      key={entry.id}
                      onClick={() => onChangeWorkUmkId?.(entry.id)}
                      title="Klik untuk pilih sebagai lokasi kerja saat ini"
                      className={`cursor-pointer transition-colors ${
                        isSelectedWork
                          ? 'bg-sky-50/75 hover:bg-sky-100/55'
                          : 'odd:bg-white even:bg-sky-50/[0.18] hover:bg-sky-50/60'
                      }`}
                    >
                      <td className="py-3 sm:py-3.5 pl-2.5 sm:pl-6 pr-1 sm:pr-2 text-center font-mono text-[11px] sm:text-xs text-slate-500 tabular-nums align-middle">
                        {idx + 1}
                      </td>
                      <td className="py-3 sm:py-3.5 px-2 sm:px-4 min-w-0 align-middle">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900 leading-snug break-words">
                            {entry.region}
                          </span>
                          {isSelectedWork && (
                            <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-sky-200/75 text-sky-900 rounded shrink-0">
                              Lokasi Kerja
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] sm:text-[11px] text-slate-500 mt-0.5 md:hidden">
                          <span>{entry.province}</span>
                          <span className="text-sky-300 sm:hidden" aria-hidden="true">
                            ·
                          </span>
                          <span
                            className={`sm:hidden font-mono font-semibold ${
                              entry.type === 'UMK' ? 'text-sky-700' : 'text-slate-600'
                            }`}
                          >
                            {entry.type}
                          </span>
                        </div>
                        {entry.year > UMK_OFFICIAL_YEAR && (
                          <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">
                            {entry.sourceStatus === 'official_2027'
                              ? entry.regulation
                              : 'Formula PP 49/2025'}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 sm:px-4 text-xs text-slate-600 hidden md:table-cell align-middle">
                        {entry.province}
                      </td>
                      <td className="py-3.5 px-2 sm:px-3 text-center align-middle whitespace-nowrap hidden sm:table-cell">
                        <span
                          className={`inline-block px-2 py-0.5 text-[11px] font-mono font-semibold rounded border ${
                            entry.type === 'UMK'
                              ? 'bg-sky-50 text-sky-800 border-sky-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {entry.type}
                        </span>
                      </td>
                      <td className="py-3 sm:py-3.5 pl-1.5 pr-3 sm:pr-6 text-right align-middle">
                        <div className="font-mono text-xs sm:text-[13.5px] font-semibold text-sky-800 tabular-nums whitespace-nowrap">
                          {formatIDR(entry.amount)}
                        </div>
                        {entry.year > UMK_OFFICIAL_YEAR && (
                          <div className="text-[10px] sm:text-[10.5px] font-mono text-emerald-700 tabular-nums leading-tight mt-0.5">
                            +{entry.yoyDiffPct.toFixed(1).replace('.', ',')}%{' '}
                            <span className="hidden sm:inline">
                              (+{formatIDR(entry.yoyDiffAmount)})
                            </span>
                          </div>
                        )}
                        {rowDiff && (
                          <div
                            className={`text-[10px] sm:text-[10.5px] font-mono tabular-nums leading-tight mt-0.5 ${rowDiff.toneClass}`}
                          >
                            <span className="sm:hidden">{rowDiff.compactLabel}</span>
                            <span className="hidden sm:inline">{rowDiff.shortLabel}</span>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="px-4 sm:px-6 py-3 bg-sky-50/40 border-t border-sky-100 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-slate-500">
          <span>
            Menampilkan {filteredRows.length} dari {activeDataset.length} wilayah ({selectedYear})
          </span>
          <span>
            Klik baris wilayah atau gunakan pemilih lokasi kerja di atas untuk menandai kota Anda
          </span>
        </div>
      </section>

      {/* Popup Pencarian & Pemilihan Kota / Kabupaten Lokasi Kerja */}
      {isLocationModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-xs overscroll-none"
          role="dialog"
          aria-modal="true"
          aria-labelledby="work-umk-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsLocationModalOpen(false);
            }
          }}
        >
          <div className="w-full max-w-lg max-h-[85dvh] bg-white border border-sky-200/80 shadow-xl rounded-2xl flex flex-col overflow-hidden overscroll-contain">
            {/* Header Modal */}
            <div className="px-5 py-3.5 bg-sky-50/90 border-b border-sky-100 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-sky-100 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="work-umk-modal-title"
                    className="font-display text-sm font-bold text-slate-900 leading-snug"
                  >
                    Pilih Lokasi Kerja (Kota / Kabupaten)
                  </h3>
                  <p className="text-[11px] text-slate-500 leading-snug">
                    Ketik nama wilayah atau pilih dari daftar UMK/UMP {selectedYear}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsLocationModalOpen(false)}
                aria-label="Tutup popup pilih lokasi kerja"
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-sky-100 rounded-lg transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Area Pencarian & Filter Simpel */}
            <div className="p-4 border-b border-sky-100 bg-white space-y-2.5 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-sky-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={modalSearchInputRef}
                  type="text"
                  value={modalSearch}
                  onChange={(e) => setModalSearch(e.target.value)}
                  placeholder="Ketik kota/kabupaten atau provinsi (misal: Bekasi, Karawang, Surabaya)..."
                  aria-label="Ketik nama kota atau kabupaten"
                  className="w-full h-10 pl-9.5 pr-8 text-xs sm:text-[13px] bg-sky-50/50 focus:bg-white border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                />
                {modalSearch && (
                  <button
                    type="button"
                    onClick={() => setModalSearch('')}
                    aria-label="Hapus kata kunci pencarian"
                    className="p-1 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 rounded"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <div className="sm:col-span-7">
                  <ThemedSelect
                    ariaLabel="Filter provinsi di popup"
                    popupTitle="Filter Provinsi"
                    value={modalProvince}
                    onChange={(val) => setModalProvince(val)}
                    options={[
                      { value: 'ALL', label: `Semua Provinsi (${provinceList.length})` },
                      ...provinceList.map((prov) => ({ value: prov, label: prov })),
                    ]}
                    className="w-full min-h-8.5 py-1.5 px-2.5 text-xs bg-sky-50/40 hover:bg-white border border-sky-200 rounded-lg text-slate-800 focus:outline-none focus:border-sky-600"
                  />
                </div>

                <div className="sm:col-span-5 grid grid-cols-3 gap-1 p-0.5 bg-sky-50 border border-sky-200/70 rounded-lg">
                  {(['ALL', 'UMK', 'UMP'] as const).map((t) => {
                    const active = modalTypeFilter === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setModalTypeFilter(t)}
                        className={`py-1 text-[11px] font-semibold rounded-md transition-colors ${
                          active
                            ? 'bg-sky-600 text-white shadow-xs'
                            : 'text-slate-600 hover:text-sky-900'
                        }`}
                      >
                        {t === 'ALL' ? 'Semua' : t}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Daftar Kota / Kabupaten Detail & Informatif */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y divide-y divide-sky-100">
              {modalFilteredEntries.length === 0 ? (
                <div className="px-6 py-10 text-center text-xs text-slate-500">
                  Kota atau kabupaten tidak ditemukan. Coba ubah kata kunci atau pilih &ldquo;Semua Provinsi&rdquo;.
                </div>
              ) : (
                modalFilteredEntries.map((entry) => {
                  const isActive = entry.id === selectedWorkUmkId;
                  const diffInfo = getComparisonMeta(entry);
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => handleSelectLocation(entry.id)}
                      className={`w-full px-4 sm:px-5 py-3 text-left flex items-center justify-between gap-3 transition-colors ${
                        isActive
                          ? 'bg-sky-100/70 hover:bg-sky-100'
                          : 'hover:bg-sky-50/70'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs sm:text-[13.5px] font-semibold text-slate-900 leading-snug break-words">
                            {entry.region}
                          </span>
                          {isActive && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold bg-sky-600 text-white rounded shrink-0">
                              <Check className="w-2.5 h-2.5" />
                              Dipilih
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span>{entry.province}</span>
                          <span className="text-sky-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono font-semibold text-sky-800">
                            {entry.type} {entry.year}
                          </span>
                          {diffInfo && (
                            <>
                              <span className="text-sky-300" aria-hidden="true">
                                ·
                              </span>
                              <span className={`font-mono ${diffInfo.toneClass}`}>
                                {diffInfo.shortLabel}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-mono text-xs sm:text-[13.5px] font-bold text-sky-800 tabular-nums whitespace-nowrap">
                          {formatIDR(entry.amount)}
                        </div>
                        <div className="text-[10.5px] text-slate-400">per bulan</div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer Modal */}
            <div className="px-4 sm:px-5 py-2.5 bg-sky-50/60 border-t border-sky-100 flex items-center justify-between gap-2 text-[11.5px] text-slate-500 shrink-0">
              <span>
                {modalFilteredEntries.length} dari {activeDataset.length} wilayah tersedia
              </span>
              <div className="flex items-center gap-2">
                {selectedWorkUmkId && (
                  <button
                    type="button"
                    onClick={() => {
                      onChangeWorkUmkId?.('');
                      setIsLocationModalOpen(false);
                    }}
                    className="px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                  >
                    Hapus Pilihan
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsLocationModalOpen(false)}
                  className="px-3 py-1 text-xs font-semibold text-sky-800 bg-white hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
