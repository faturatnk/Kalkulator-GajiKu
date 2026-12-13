import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Briefcase,
  Building2,
  Car,
  Check,
  ChevronDown,
  Coins,
  Gift,
  HeartPulse,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { IncomeItem } from '../types/income';
import {
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  calculateProratedAllowance,
  formatIDR,
  formatNumberID,
  parseCurrencyDigits,
} from '../utils/formatters';
import { UMK_DATA_2026, getUmkDatasetForYear } from '../data/umkData';
import { ThemedSelect } from './ThemedSelect';
import { CompactCheckbox } from './CompactCheckbox';

interface IncomeLedgerTableProps {
  items: IncomeItem[];
  totalBruto: number;
  selectedYear?: number;
  selectedWorkUmkId?: string;
  defaultWorkDaysDivisor?: number;
  absenceDays?: number;
  paidLeaveDays?: number;
  absenceDivisorDays?: number;
  onChangeWorkUmkId?: (id: string) => void;
  onShowToast?: (message: string) => void;
  onToggleItem?: (id: string) => void;
  onToggleGroup?: (ids: string[], enabled: boolean) => void;
  onUpdateAmount: (id: string, amount: number) => void;
  onUpdateName: (id: string, name: string) => void;
  onUpdateProrate?: (
    id: string,
    patch: Partial<
      Pick<
        IncomeItem,
        | 'prorateByAttendance'
        | 'autoCutByAbsence'
        | 'extraUnattendedDays'
        | 'fullMonthlyAmount'
        | 'attendedDays'
        | 'prorateDivisorDays'
      >
    >
  ) => void;
  onDeleteItem: (id: string) => void;
  onAddItem?: (item: Omit<IncomeItem, 'id'>) => void;
  onOpenAddModal: () => void;
}

export const IncomeLedgerTable: React.FC<IncomeLedgerTableProps> = ({
  items,
  totalBruto,
  selectedYear = new Date().getFullYear(),
  selectedWorkUmkId = '',
  defaultWorkDaysDivisor = 22,
  absenceDays = 0,
  paidLeaveDays = 0,
  absenceDivisorDays,
  onChangeWorkUmkId,
  onShowToast,
  onToggleGroup,
  onUpdateAmount,
  onUpdateName,
  onUpdateProrate,
  onDeleteItem,
  onOpenAddModal,
}) => {
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [isCompanyBenefitsOpen, setIsCompanyBenefitsOpen] = useState(false);
  const [isUmkOpen, setIsUmkOpen] = useState(false);
  const [editBonusMonthsInput, setEditBonusMonthsInput] = useState('12');

  const effectiveAbsenceDivisor = Math.max(
    1,
    absenceDivisorDays ?? defaultWorkDaysDivisor
  );

  const umkDataset = useMemo(
    () => getUmkDatasetForYear(selectedYear),
    [selectedYear]
  );

  const workUmkEntry = useMemo(
    () => umkDataset.find((u) => u.id === selectedWorkUmkId) ?? null,
    [umkDataset, selectedWorkUmkId]
  );

  const umkSelectOptions = useMemo(
    () => [
      { value: '', label: 'Belum ditentukan' },
      ...UMK_DATA_2026.map((u) => ({
        value: u.id,
        label: `${u.region} (${u.province})`,
      })),
    ],
    []
  );

  const regularItems = useMemo(
    () =>
      items.filter((item) => item.category !== 'tunjangan_perusahaan'),
    [items]
  );

  const fixedRegularItems = useMemo(
    () =>
      regularItems.filter(
        (item) => item.category === 'gaji' || item.category === 'tunjangan'
      ),
    [regularItems]
  );

  const variableRegularItems = useMemo(
    () =>
      regularItems.filter(
        (item) => item.category !== 'gaji' && item.category !== 'tunjangan'
      ),
    [regularItems]
  );

  const baseSalaryItem = useMemo(
    () => regularItems.find((item) => item.category === 'gaji' && !item.autoRule) ?? null,
    [regularItems]
  );

  const baseSalaryAmount = baseSalaryItem?.amount ?? 0;

  const renderIncomeItemIcon = (item: IncomeItem) => {
    const iconClass = 'w-4 h-4 text-sky-600 shrink-0';
    const lower = item.name.toLowerCase();
    if (item.category === 'gaji') {
      return <Banknote className={iconClass} />;
    }
    if (item.category === 'tunjangan_perusahaan') {
      return <Building2 className={iconClass} />;
    }
    if (/transport/i.test(lower)) {
      return <Car className={iconClass} />;
    }
    if (/makan|meal|konsumsi/i.test(lower)) {
      return <Utensils className={iconClass} />;
    }
    if (/kesehatan|bpjs|medis|obat/i.test(lower)) {
      return <HeartPulse className={iconClass} />;
    }
    if (/thr|pkwt|bonus|insentif|komisi|hadiah/i.test(lower) || item.category === 'bonus') {
      return <Gift className={iconClass} />;
    }
    if (item.category === 'tunjangan') {
      return <Briefcase className={iconClass} />;
    }
    return <Coins className={iconClass} />;
  };

  const orderedRegularItems = useMemo(
    () => [...fixedRegularItems, ...variableRegularItems],
    [fixedRegularItems, variableRegularItems]
  );

  const activeCompanyBenefitItems = useMemo(
    () =>
      items.filter(
        (item) => item.category === 'tunjangan_perusahaan' && item.enabled
      ),
    [items]
  );

  const companyBenefitsTotal = useMemo(
    () =>
      activeCompanyBenefitItems.reduce((sum, item) => sum + item.amount, 0),
    [activeCompanyBenefitItems]
  );

  const totalNonOvertimeActive = useMemo(
    () =>
      orderedRegularItems.reduce((sum, item) => sum + item.amount, 0) +
      companyBenefitsTotal,
    [orderedRegularItems, companyBenefitsTotal]
  );

  const visibleActiveCount =
    orderedRegularItems.length + activeCompanyBenefitItems.length;

  const showCompanyBenefitsDetail = isCompanyBenefitsOpen;

  return (
    <div className="space-y-3">
      {/* Kartu Ringkas Lokasi Kerja (Acuan UMK) Ter-collapse 1 Baris */}
      {onChangeWorkUmkId && (
        <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setIsUmkOpen((prev) => !prev)}
            aria-expanded={isUmkOpen}
            className="w-full px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-sky-50/40 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <MapPin className="w-4 h-4 text-sky-600 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs sm:text-[13px] font-semibold text-slate-800 truncate">
                  {workUmkEntry
                    ? `Lokasi Kerja: ${workUmkEntry.region}`
                    : 'Lokasi Kerja (Acuan UMK): Belum ditentukan'}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums truncate">
                  {workUmkEntry
                    ? `UMK ${selectedYear}: ${formatIDR(workUmkEntry.amount)}`
                    : 'Ketuk untuk pilih kota/kabupaten acuan UMK'}
                </p>
              </div>
            </div>

            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ${
                isUmkOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {isUmkOpen && (
            <div className="border-t border-sky-100 px-4 sm:px-5 py-3.5 bg-sky-50/25 space-y-2.5">
              <ThemedSelect
                id="kelola-umk-top"
                popupTitle="Pilih Lokasi Kerja (Acuan UMK)"
                ariaLabel="Lokasi kerja acuan UMK"
                searchable
                leadingSearchIcon
                searchPlaceholder="Cari kota, kabupaten, atau provinsi..."
                value={selectedWorkUmkId}
                onChange={(val) => onChangeWorkUmkId(val)}
                options={umkSelectOptions}
                className="w-full min-h-10 py-1.5 px-3 text-xs sm:text-[13px] font-medium bg-white hover:bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
              />
              {workUmkEntry && baseSalaryItem && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    Acuan UMK {selectedYear}:{' '}
                    <strong className="font-mono text-slate-700">
                      {formatIDR(workUmkEntry.amount)}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateAmount(baseSalaryItem.id, workUmkEntry.amount);
                      onShowToast?.(
                        `${baseSalaryItem.name} disesuaikan dengan UMK ${workUmkEntry.region} (${formatIDR(workUmkEntry.amount)})`
                      );
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 text-xs font-semibold text-sky-700 bg-white hover:bg-sky-50 border border-sky-200 rounded-xl transition-colors whitespace-nowrap"
                  >
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>Terapkan ke {baseSalaryItem.name}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden">
        {/* Header Rincian Sumber Pendapatan (Langsung Tanpa Menu + Tombol Tambah di Atas) */}
        <div className="px-4 sm:px-6 py-4 border-b border-sky-100/80 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <h3 className="font-display text-base sm:text-[17px] font-bold tracking-tight text-slate-900">
              Rincian Sumber Pendapatan
            </h3>
            <p className="text-xs sm:text-[13px] text-slate-500 tabular-nums">
              {visibleActiveCount} komponen aktif ·{' '}
              <span className="font-mono text-sm sm:text-[15px] font-bold text-sky-700">
                {formatIDR(totalNonOvertimeActive)}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 text-xs sm:text-[13px] font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Tambah</span>
          </button>
        </div>

        {/* Daftar Sumber Pendapatan Susunan Vertikal Jelas */}
        {visibleActiveCount === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-semibold text-slate-800">
              Belum ada sumber pendapatan yang dicatat
            </p>
            <p className="mt-1 text-xs sm:text-[13px] text-slate-500">
              Mulai dengan menambahkan gaji pokok, tunjangan, atau bonus.
            </p>
            <div className="mt-4 flex items-center justify-center">
              <button
                type="button"
                onClick={onOpenAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-[13px] font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Pemasukan Pertama</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-sky-100">
            {orderedRegularItems.map((item, idx) => {
              const showFixedLabel =
                idx === 0 &&
                fixedRegularItems.length > 0 &&
                variableRegularItems.length > 0;
              const showVariableLabel =
                idx === fixedRegularItems.length &&
                fixedRegularItems.length > 0 &&
                variableRegularItems.length > 0;
              const share = totalBruto > 0 ? (item.amount / totalBruto) * 100 : 0;
            const isEditing = editingItemId === item.id && !item.autoRule;
            const isBaseSalaryItem = item.category === 'gaji' && !item.autoRule;
            const isAllowanceItem = item.category === 'tunjangan' && !item.autoRule;
            const isTransportByName = /transport/i.test(item.name);
            const isManualProrated = !isTransportByName && Boolean(item.prorateByAttendance);
            const isAutoAbsenceCut =
              isAllowanceItem &&
              !isManualProrated &&
              (isTransportByName || Boolean(item.autoCutByAbsence));
            const prorateDiv = isAutoAbsenceCut
              ? effectiveAbsenceDivisor
              : Math.max(1, item.prorateDivisorDays ?? effectiveAbsenceDivisor);
            const prorateAttended = item.attendedDays ?? prorateDiv;
            const prorateFull = item.fullMonthlyAmount ?? item.amount;
            const totalMissedAuto = isAutoAbsenceCut
              ? Math.max(0, absenceDays) + Math.max(0, paidLeaveDays)
              : 0;
            const autoAttendedDays = Math.max(0, prorateDiv - totalMissedAuto);
            const autoPreviewAmount = calculateProratedAllowance(
              prorateFull,
              autoAttendedDays,
              prorateDiv
            );
            const useFullMonthlyField = isManualProrated || isAutoAbsenceCut;
            const leaveParts: string[] = [];
            if (absenceDays > 0) leaveParts.push(`Unpaid ${absenceDays} hr`);
            if (paidLeaveDays > 0) leaveParts.push(`Annual Leave ${paidLeaveDays} hr`);
            const leaveSummaryLabel = leaveParts.join(' + ');

            if (isEditing) {
              return (
                <React.Fragment key={item.id}>
                  {showFixedLabel && (
                    <div className="px-4 sm:px-6 py-2 bg-sky-50/45 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Gaji Pokok &amp; Tunjangan Tetap
                    </div>
                  )}
                  {showVariableLabel && (
                    <div className="px-4 sm:px-6 py-2 bg-sky-50/45 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Bonus &amp; Tambahan Lainnya
                    </div>
                  )}
                  <div className="px-4 sm:px-6 py-4 bg-sky-50/40 space-y-3">
                  <div className="space-y-3">
                    <div>
                      <label
                        htmlFor={`edit-name-${item.id}`}
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Nama Komponen
                      </label>
                      <input
                        id={`edit-name-${item.id}`}
                        type="text"
                        value={item.name}
                        onChange={(e) => onUpdateName(item.id, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === 'Escape') {
                            e.preventDefault();
                            setEditingItemId(null);
                          }
                        }}
                        className="w-full h-10 px-3 text-sm font-medium text-slate-900 bg-white border border-sky-200 rounded-xl focus:outline-none focus:border-sky-600"
                      />
                    </div>

                    {!useFullMonthlyField && (
                      <div>
                        <label
                          htmlFor={`edit-amount-${item.id}`}
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          Nominal Bulanan
                        </label>
                        <div className="relative">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-sky-600 pointer-events-none">
                            Rp
                          </span>
                          <input
                            id={`edit-amount-${item.id}`}
                            type="text"
                            inputMode="numeric"
                            autoFocus
                            value={formatNumberID(item.amount)}
                            onChange={(e) =>
                              onUpdateAmount(item.id, parseCurrencyDigits(e.target.value))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === 'Escape') {
                                e.preventDefault();
                                setEditingItemId(null);
                              }
                            }}
                            className="w-full h-11 pl-10 pr-3.5 text-right font-mono text-base font-bold tabular-nums bg-white border border-sky-600 ring-2 ring-sky-500/15 rounded-xl text-slate-900 focus:outline-none"
                          />
                        </div>

                        {(/\bpkwt\b|kompensasi\s*kontrak|\bthr\b|tunjangan\s*hari\s*raya/i.test(
                          item.name
                        )) && (
                          <div className="mt-2.5 p-3 rounded-xl bg-white border border-sky-200/80 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-sky-900">
                                Hitung Otomatis per Bulan ({/\bpkwt\b|kompensasi\s*kontrak/i.test(item.name) ? 'Bonus PKWT' : 'THR'})
                              </span>
                              <div className="flex flex-wrap items-center gap-1">
                                {(/\bpkwt\b|kompensasi\s*kontrak/i.test(item.name)
                                  ? [3, 6, 12, 24]
                                  : [3, 6, 9, 12]
                                ).map((mo) => {
                                  const activeMo = Number(editBonusMonthsInput.replace(',', '.')) || 0;
                                  return (
                                    <button
                                      key={mo}
                                      type="button"
                                      onClick={() => {
                                        setEditBonusMonthsInput(String(mo));
                                        if (baseSalaryAmount > 0) {
                                          onUpdateAmount(
                                            item.id,
                                            Math.round((mo / 12) * baseSalaryAmount)
                                          );
                                        }
                                      }}
                                      className={`px-2 py-0.5 text-[11px] font-mono font-medium rounded-md border transition-colors ${
                                        activeMo === mo
                                          ? 'bg-sky-600 text-white border-sky-600'
                                          : 'text-sky-700 bg-sky-50 hover:bg-sky-100 border-sky-200/80'
                                      }`}
                                    >
                                      {mo} bln
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <div className="relative w-28">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  aria-label="Jumlah bulan perhitungan"
                                  value={editBonusMonthsInput}
                                  onChange={(e) => {
                                    const normalized = e.target.value
                                      .replace(/,/g, '.')
                                      .replace(/[^0-9.]/g, '');
                                    const isPkwt = /\bpkwt\b|kompensasi\s*kontrak/i.test(item.name);
                                    const maxM = isPkwt ? 120 : 12;
                                    const num = Math.min(maxM, Math.max(0, Number(normalized) || 0));
                                    setEditBonusMonthsInput(normalized);
                                    if (baseSalaryAmount > 0 && normalized !== '') {
                                      onUpdateAmount(
                                        item.id,
                                        Math.round((num / 12) * baseSalaryAmount)
                                      );
                                    }
                                  }}
                                  placeholder="3"
                                  className="w-full h-8.5 pl-2.5 pr-9 text-right font-mono text-xs font-semibold tabular-nums bg-sky-50/40 border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                                />
                                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 pointer-events-none">
                                  bln
                                </span>
                              </div>
                              <span className="text-[11px] text-slate-500 tabular-nums">
                                {baseSalaryAmount > 0
                                  ? `(${editBonusMonthsInput || '0'}/12 × Gaji Pokok ${formatIDR(baseSalaryAmount)})`
                                  : 'Isi Gaji Pokok terlebih dahulu untuk hitung otomatis'}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {isAllowanceItem && onUpdateProrate && (
                    <div className="p-3.5 rounded-xl bg-white border border-sky-200/80 space-y-3">
                      {useFullMonthlyField && (
                        <div>
                          <label
                            htmlFor={`prorate-full-${item.id}`}
                            className="block text-xs font-semibold text-slate-700 mb-1"
                          >
                            Nominal Penuh Sebulan (Sebelum Potong Absen)
                          </label>
                          <div className="relative">
                            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-sky-600 pointer-events-none">
                              Rp
                            </span>
                            <input
                              id={`prorate-full-${item.id}`}
                              type="text"
                              inputMode="numeric"
                              autoFocus
                              value={formatNumberID(prorateFull)}
                              onChange={(e) =>
                                onUpdateProrate(item.id, {
                                  fullMonthlyAmount: parseCurrencyDigits(e.target.value),
                                })
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === 'Escape') {
                                  e.preventDefault();
                                  setEditingItemId(null);
                                }
                              }}
                              className="w-full h-11 pl-10 pr-3.5 text-right font-mono text-base font-bold tabular-nums bg-white border border-sky-600 ring-2 ring-sky-500/15 rounded-xl text-slate-900 focus:outline-none"
                            />
                          </div>
                        </div>
                      )}

                      {!isTransportByName && (
                        <div className="flex items-start justify-between gap-2">
                          <div
                            onClick={() =>
                              onUpdateProrate(item.id, {
                                autoCutByAbsence: !isAutoAbsenceCut,
                                prorateByAttendance: false,
                                fullMonthlyAmount: item.fullMonthlyAmount ?? item.amount,
                              })
                            }
                            className="min-w-0 cursor-pointer select-none"
                          >
                            <span className="block text-xs font-semibold text-slate-800">
                              Potong Otomatis saat Ada Potongan Absensi
                            </span>
                            <span className="block text-[11px] text-slate-500 mt-0.5 leading-snug">
                              Otomatis mengikuti Unpaid Leave &amp; Annual Leave di Potongan Absensi
                            </span>
                          </div>
                          <CompactCheckbox
                            checked={isAutoAbsenceCut}
                            onChange={() =>
                              onUpdateProrate(item.id, {
                                autoCutByAbsence: !isAutoAbsenceCut,
                                prorateByAttendance: false,
                                fullMonthlyAmount: item.fullMonthlyAmount ?? item.amount,
                              })
                            }
                            ariaLabel="Potong Otomatis saat Ada Potongan Absensi"
                            className="mt-0.5"
                          />
                        </div>
                      )}

                      {isAutoAbsenceCut && (
                        <div className="p-2.5 rounded-xl bg-sky-50/60 border border-sky-100 space-y-1 text-xs tabular-nums">
                          <p className="text-[11px] text-slate-600 leading-snug pb-1 border-b border-sky-200/60">
                            Otomatis menyesuaikan <strong>Potongan Absensi</strong> (Unpaid Leave + Annual Leave) ÷{' '}
                            <strong className="font-mono">{prorateDiv} hr</strong> cut-off.
                          </p>
                          <div className="flex items-center justify-between gap-2 text-slate-600 pt-0.5">
                            <span>Sebelum dipotong (default):</span>
                            <span className="font-mono font-semibold text-slate-800">
                              {formatIDR(prorateFull)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-rose-600">
                            <span>
                              Potongan ({totalMissedAuto}/{prorateDiv} hr
                              {leaveSummaryLabel ? ` · ${leaveSummaryLabel}` : ''}):
                            </span>
                            <span className="font-mono font-semibold">
                              {totalMissedAuto > 0
                                ? `-${formatIDR(Math.max(0, prorateFull - autoPreviewAmount))}`
                                : formatIDR(0)}
                            </span>
                          </div>
                          <div className="pt-1 border-t border-sky-200/70 flex items-center justify-between gap-2 font-semibold text-sky-900">
                            <span>Sesudah dipotong (masuk hitungan):</span>
                            <span className="font-mono text-sm font-bold text-sky-700">
                              {formatIDR(autoPreviewAmount)}
                            </span>
                          </div>
                        </div>
                      )}

                      {!isTransportByName && (
                        <>
                          <div className="flex items-start justify-between gap-2 pt-2 border-t border-sky-100">
                            <div
                              onClick={() => {
                                const nextChecked = !isManualProrated;
                                onUpdateProrate(item.id, {
                                  prorateByAttendance: nextChecked,
                                  autoCutByAbsence: nextChecked ? false : item.autoCutByAbsence,
                                  fullMonthlyAmount: item.fullMonthlyAmount ?? item.amount,
                                  attendedDays: item.attendedDays ?? prorateDiv,
                                  prorateDivisorDays:
                                    item.prorateDivisorDays ?? effectiveAbsenceDivisor,
                                });
                              }}
                              className="min-w-0 cursor-pointer select-none"
                            >
                              <span className="block text-xs font-semibold text-slate-800">
                                Atur Hari Hadir Manual
                              </span>
                              <span className="block text-[11px] text-slate-500 mt-0.5 leading-snug">
                                Hitung prorata tunjangan berdasarkan jumlah hari hadir
                              </span>
                            </div>
                            <CompactCheckbox
                              checked={isManualProrated}
                              onChange={() => {
                                const nextChecked = !isManualProrated;
                                onUpdateProrate(item.id, {
                                  prorateByAttendance: nextChecked,
                                  autoCutByAbsence: nextChecked ? false : item.autoCutByAbsence,
                                  fullMonthlyAmount: item.fullMonthlyAmount ?? item.amount,
                                  attendedDays: item.attendedDays ?? prorateDiv,
                                  prorateDivisorDays:
                                    item.prorateDivisorDays ?? effectiveAbsenceDivisor,
                                });
                              }}
                              ariaLabel="Atur Hari Hadir Manual"
                              className="mt-0.5"
                            />
                          </div>

                          {isManualProrated && (
                            <div className="space-y-2.5 pt-2 border-t border-sky-100">
                              <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                  <label
                                    htmlFor={`prorate-attended-${item.id}`}
                                    className="block text-xs font-semibold text-slate-700 mb-1"
                                  >
                                    Hari Hadir
                                  </label>
                                  <input
                                    id={`prorate-attended-${item.id}`}
                                    type="number"
                                    min={0}
                                    max={31}
                                    value={prorateAttended}
                                    onChange={(e) =>
                                      onUpdateProrate(item.id, {
                                        attendedDays: Math.max(
                                          0,
                                          Math.min(31, Number(e.target.value) || 0)
                                        ),
                                      })
                                    }
                                    className="w-full h-9.5 px-3 text-right font-mono text-sm font-bold tabular-nums bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:border-sky-600"
                                  />
                                </div>
                                <div>
                                  <label
                                    htmlFor={`prorate-div-${item.id}`}
                                    className="block text-xs font-semibold text-slate-700 mb-1"
                                  >
                                    Pembagi Hari
                                  </label>
                                  <input
                                    id={`prorate-div-${item.id}`}
                                    type="number"
                                    min={1}
                                    max={31}
                                    value={prorateDiv}
                                    onChange={(e) =>
                                      onUpdateProrate(item.id, {
                                        prorateDivisorDays: Math.max(
                                          1,
                                          Math.min(31, Number(e.target.value) || 22)
                                        ),
                                      })
                                    }
                                    className="w-full h-9.5 px-3 text-right font-mono text-sm font-bold tabular-nums bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:border-sky-600"
                                  />
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2 text-xs pt-1 text-sky-900">
                                <span className="font-mono tabular-nums">
                                  {prorateAttended}/{prorateDiv} × {formatIDR(prorateFull)}
                                </span>
                                <span className="font-mono text-sm font-bold text-sky-700 tabular-nums">
                                  = {formatIDR(calculateProratedAllowance(prorateFull, prorateAttended, prorateDiv))}
                                </span>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {isBaseSalaryItem && onChangeWorkUmkId && (
                    <div className="space-y-2 pt-0.5">
                      <ThemedSelect
                        id={`edit-umk-loc-${item.id}`}
                        popupTitle="Pilih Lokasi Kerja (Acuan UMK)"
                        ariaLabel="Lokasi kerja acuan UMK"
                        searchable
                        leadingSearchIcon
                        searchPlaceholder="Cari kota, kabupaten, atau provinsi..."
                        value={selectedWorkUmkId}
                        onChange={(val) => onChangeWorkUmkId(val)}
                        options={umkSelectOptions}
                        className="w-full min-h-10 py-1.5 px-3 text-xs sm:text-[13px] font-medium bg-white hover:bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                      />

                      {workUmkEntry && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateAmount(item.id, workUmkEntry.amount);
                            onShowToast?.(
                              `${item.name} diisi sesuai UMK ${workUmkEntry.region} (${formatIDR(workUmkEntry.amount)})`
                            );
                          }}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 h-9.5 px-3.5 text-xs font-semibold text-sky-700 bg-white hover:bg-sky-50 border border-sky-200 rounded-xl transition-colors whitespace-nowrap"
                        >
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span>Pakai UMK ({formatIDR(workUmkEntry.amount)})</span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditingItemId(null)}
                      className="inline-flex items-center justify-center gap-1.5 h-9.5 px-4 text-xs sm:text-[13px] font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors"
                    >
                      <Check className="w-4 h-4" />
                      <span>Selesai</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingItemId(null)}
                      aria-label="Tutup mode edit"
                      className="inline-flex items-center justify-center w-9.5 h-9.5 text-slate-500 hover:text-slate-800 hover:bg-white rounded-xl transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                </React.Fragment>
              );
            }

            return (
              <React.Fragment key={item.id}>
                {showFixedLabel && (
                  <div className="px-4 sm:px-6 py-2 bg-sky-50/45 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Gaji Pokok &amp; Tunjangan Tetap
                  </div>
                )}
                {showVariableLabel && (
                  <div className="px-4 sm:px-6 py-2 bg-sky-50/45 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Bonus &amp; Tambahan Lainnya
                  </div>
                )}
                <div className="px-4 sm:px-6 py-3.5 space-y-2.5 hover:bg-sky-50/25 transition-colors">
                {/* Baris Atas: Ikon + Nama Lengkap & Keterangan (Semua Aktif Tanpa Opsi Centang) */}
                <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      {renderIncomeItemIcon(item)}
                      <span className="text-sm sm:text-[15px] font-semibold text-slate-900 break-words leading-snug">
                        {item.name}
                      </span>
                      <span
                        className="text-xs font-semibold"
                        style={{ color: CATEGORY_COLORS[item.category] }}
                      >
                        {CATEGORY_LABELS[item.category]}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 leading-relaxed break-words tabular-nums">
                      Porsi {share.toFixed(1).replace('.', ',')}% bruto
                      {isManualProrated
                        ? ` · Sebelum dipotong: ${formatIDR(prorateFull)} · Hadir ${prorateAttended}/${prorateDiv} hr`
                        : isAutoAbsenceCut && totalMissedAuto > 0
                        ? ` · Potong absen ${leaveSummaryLabel || `${totalMissedAuto} hr`} (÷ ${prorateDiv} hr cut-off)`
                        : isAutoAbsenceCut
                        ? ` · Default utuh ${formatIDR(prorateFull)} (otomatis menyesuaikan potongan absen)`
                        : isBaseSalaryItem && workUmkEntry
                        ? ` · Acuan UMK ${workUmkEntry.region}`
                        : item.notes
                        ? ` · ${item.notes}`
                        : ''}
                    </p>

                    {(isManualProrated || (isAutoAbsenceCut && totalMissedAuto > 0)) && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                        <span className="text-slate-600">
                          Sebelum dipotong:{' '}
                          <strong className="font-mono text-slate-800">
                            {formatIDR(prorateFull)}
                          </strong>
                        </span>
                        <span className="text-rose-600">
                          Potongan:{' '}
                          <strong className="font-mono">
                            -{formatIDR(Math.max(0, prorateFull - item.amount))}
                          </strong>
                        </span>
                        <span className="text-sky-700">
                          Sesudah dipotong:{' '}
                          <strong className="font-mono text-sky-800">
                            {formatIDR(item.amount)}
                          </strong>
                        </span>
                      </div>
                    )}
                  </div>

                {/* Baris Bawah (Susunan ke Bawah Rapi): Nominal Ketuk-untuk-Edit + Tombol Aksi */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {!item.autoRule ? (
                    <button
                      type="button"
                      onClick={() => setEditingItemId(item.id)}
                      title="Ketuk untuk ubah nominal atau nama"
                      className="group text-left inline-flex flex-wrap items-center gap-1.5 min-h-[38px] px-2.5 py-1 -ml-2.5 rounded-xl bg-sky-50/45 hover:bg-sky-100/75 border border-sky-200/60 hover:border-sky-300 transition-colors"
                    >
                      <span className="font-mono text-base sm:text-lg font-bold text-slate-900 group-hover:text-sky-800 tabular-nums whitespace-nowrap">
                        {formatIDR(item.amount)}
                      </span>
                      <Pencil className="w-3.5 h-3.5 text-sky-600/70 group-hover:text-sky-700 shrink-0" />
                      {(isManualProrated || (isAutoAbsenceCut && totalMissedAuto > 0)) && (
                        <span className="text-[11px] font-semibold text-sky-700">
                          (sesudah dipotong)
                        </span>
                      )}
                    </button>
                  ) : (
                    <span className="font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatIDR(item.amount)}
                    </span>
                  )}

                  <div className="flex items-center gap-1.5">
                    {isBaseSalaryItem && (
                      <button
                        type="button"
                        onClick={() => {
                          if (workUmkEntry) {
                            onUpdateAmount(item.id, workUmkEntry.amount);
                            onShowToast?.(
                              `${item.name} diisi sesuai UMK ${workUmkEntry.region} (${formatIDR(workUmkEntry.amount)})`
                            );
                          } else {
                            setEditingItemId(item.id);
                          }
                        }}
                        title={
                          workUmkEntry
                            ? `Sesuaikan dengan UMK ${workUmkEntry.region} (${formatIDR(workUmkEntry.amount)})`
                            : 'Pilih lokasi kerja untuk acuan UMK'
                        }
                        className="inline-flex items-center gap-1 min-h-[36px] px-2.5 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200/80 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span>{workUmkEntry ? 'Ikuti UMK' : 'Pilih UMK'}</span>
                      </button>
                    )}

                    {!item.autoRule && (
                      <button
                        type="button"
                        onClick={() => setEditingItemId(item.id)}
                        aria-label={`Edit ${item.name}`}
                        className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-sky-700 hover:bg-sky-50 rounded-xl transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onDeleteItem(item.id)}
                      aria-label={`Hapus ${item.name}`}
                      className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                </div>
              </React.Fragment>
            );
          })}

          {/* Grup Tunggal Tunjangan Perusahaan (BPJS) Aktif Tanpa Opsi Centang */}
          {activeCompanyBenefitItems.length > 0 && (
            <div>
              <div className="px-4 sm:px-6 py-3.5 space-y-2.5 bg-sky-50/25">
                <button
                  type="button"
                  onClick={() => setIsCompanyBenefitsOpen((prev) => !prev)}
                  aria-expanded={showCompanyBenefitsDetail}
                  className="w-full min-w-0 text-left space-y-0.5"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <Building2 className="w-4 h-4 text-sky-600 shrink-0" />
                    <span className="text-sm sm:text-[15px] font-semibold text-slate-900 leading-snug">
                      Tunjangan Perusahaan (BPJS)
                    </span>
                    <span
                      className="text-xs font-semibold"
                      style={{ color: CATEGORY_COLORS.tunjangan_perusahaan }}
                    >
                      {CATEGORY_LABELS.tunjangan_perusahaan}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 leading-relaxed break-words tabular-nums">
                    {activeCompanyBenefitItems.length} komponen aktif · Porsi{' '}
                    {(totalBruto > 0
                      ? (companyBenefitsTotal / totalBruto) * 100
                      : 0
                    )
                      .toFixed(1)
                      .replace('.', ',')}
                    % bruto
                  </p>
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatIDR(companyBenefitsTotal)}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsCompanyBenefitsOpen((prev) => !prev)}
                      aria-expanded={showCompanyBenefitsDetail}
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-3 text-xs font-semibold text-sky-700 bg-white hover:bg-sky-50 border border-sky-200/80 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <span>
                        {showCompanyBenefitsDetail ? 'Tutup Detail' : 'Lihat Detail'}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-200 ${
                          showCompanyBenefitsDetail ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const ids = activeCompanyBenefitItems.map((i) => i.id);
                        if (onToggleGroup) {
                          onToggleGroup(ids, false);
                        } else if (activeCompanyBenefitItems[0]) {
                          onDeleteItem(activeCompanyBenefitItems[0].id);
                        }
                      }}
                      aria-label="Hapus Tunjangan Perusahaan (BPJS)"
                      title="Hapus Tunjangan Perusahaan (BPJS)"
                      className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {showCompanyBenefitsDetail && (
                <div className="border-t border-sky-100 divide-y divide-sky-100/80 bg-white">
                  {activeCompanyBenefitItems.map((item) => (
                    <div
                      key={item.id}
                      className="px-4 sm:px-6 py-2.5 flex items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-[13px] font-semibold text-slate-800 leading-snug break-words">
                          {item.name}
                        </p>
                        {item.notes && (
                          <p className="text-[11px] text-slate-500 mt-0.5 leading-snug break-words">
                            {item.notes}
                          </p>
                        )}
                      </div>
                      <span className="font-mono text-xs sm:text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap shrink-0">
                        {formatIDR(item.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Subtotal Bawah */}
      {visibleActiveCount > 0 && (
        <div className="px-4 sm:px-6 py-3.5 bg-sky-50/40 border-t border-sky-100 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs sm:text-[13px] font-medium text-slate-600">
            Subtotal ({visibleActiveCount} komponen aktif)
          </span>
          <div className="flex items-center gap-2.5 tabular-nums">
            <span className="font-mono text-xs text-slate-500">
              {totalBruto > 0
                ? `${((totalNonOvertimeActive / totalBruto) * 100).toFixed(1).replace('.', ',')}% bruto`
                : '0,0% bruto'}
            </span>
            <span className="font-mono text-base sm:text-lg font-bold text-sky-700 whitespace-nowrap">
              {formatIDR(totalNonOvertimeActive)}
            </span>
          </div>
        </div>
      )}
      </section>
    </div>
  );
};
