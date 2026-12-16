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
import {
  CrossYearUmkSplitBreakdown,
  getUmkDatasetForYear,
} from '../data/umkData';
import { ThemedSelect } from './ThemedSelect';
import { CompactCheckbox } from './CompactCheckbox';

function formatCompactUmkRegion(region: string): string {
  return region
    .replace(/\s*\(Seluruh Kota\/Kab\.\)/gi, '')
    .replace(/^Provinsi\s+/i, 'Prov. ')
    .replace(/^Kabupaten\s+/i, 'Kab. ')
    .trim();
}

interface IncomeLedgerTableProps {
  items: IncomeItem[];
  totalBruto: number;
  selectedYear?: number;
  liveCalendarYear?: number;
  crossYearUmkSplit?: CrossYearUmkSplitBreakdown | null;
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
  liveCalendarYear = new Date().getFullYear(),
  crossYearUmkSplit = null,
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
  const [isUmkOpen, setIsUmkOpen] = useState(false);
  const [isBaseSalaryOpen, setIsBaseSalaryOpen] = useState(false);
  const [isFixedAllowancesOpen, setIsFixedAllowancesOpen] = useState(false);
  const [isCompanyBenefitsOpen, setIsCompanyBenefitsOpen] = useState(false);
  const [isBonusOtherOpen, setIsBonusOtherOpen] = useState(false);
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
      ...umkDataset.map((u) => ({
        value: u.id,
        label: `${u.region} (${u.province})`,
      })),
    ],
    [umkDataset]
  );

  const regularItems = useMemo(
    () => items.filter((item) => item.category !== 'tunjangan_perusahaan'),
    [items]
  );

  const baseSalaryItems = useMemo(
    () => regularItems.filter((item) => item.category === 'gaji'),
    [regularItems]
  );

  const fixedAllowanceItems = useMemo(
    () => regularItems.filter((item) => item.category === 'tunjangan'),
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
    () => baseSalaryItems.find((item) => !item.autoRule) ?? null,
    [baseSalaryItems]
  );

  const baseSalaryAmount = baseSalaryItem?.amount ?? 0;

  const baseSalarySectionTotal = useMemo(
    () => baseSalaryItems.reduce((sum, item) => sum + item.amount, 0),
    [baseSalaryItems]
  );

  const fixedAllowanceTotal = useMemo(
    () => fixedAllowanceItems.reduce((sum, item) => sum + item.amount, 0),
    [fixedAllowanceItems]
  );

  const variableRegularTotal = useMemo(
    () => variableRegularItems.reduce((sum, item) => sum + item.amount, 0),
    [variableRegularItems]
  );

  const activeCompanyBenefitItems = useMemo(
    () =>
      items.filter(
        (item) => item.category === 'tunjangan_perusahaan' && item.enabled
      ),
    [items]
  );

  const companyBenefitsTotal = useMemo(
    () => activeCompanyBenefitItems.reduce((sum, item) => sum + item.amount, 0),
    [activeCompanyBenefitItems]
  );

  const variableSummaryDetailText = useMemo(() => {
    if (variableRegularItems.length === 0) {
      return 'Bonus PKWT, THR, insentif, komisi, atau tambahan lainnya';
    }
    const itemsText = variableRegularItems
      .map((item) => `${item.name} (${formatIDR(item.amount)})`)
      .join(' · ');
    return `${variableRegularItems.length} komponen aktif: ${itemsText}`;
  }, [variableRegularItems]);

  const renderIncomeItemIcon = (item: IncomeItem) => {
    const iconClass = 'w-4.5 h-4.5 text-sky-700 shrink-0 mt-0.5';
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

  const renderIncomeRow = (item: IncomeItem, isVariableItem = false) => {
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
        <div key={item.id} className="px-4 sm:px-5 py-4 bg-sky-50/40 space-y-3">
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
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono font-semibold text-emerald-600 pointer-events-none">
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
                    className="w-full h-11 pl-10 pr-3.5 text-right font-mono text-base font-bold tabular-nums bg-white border border-sky-600 ring-2 ring-sky-500/15 rounded-xl text-emerald-600 focus:outline-none"
                  />
                </div>

                {/\bpkwt\b|kompensasi\s*kontrak|\bthr\b|tunjangan\s*hari\s*raya/i.test(
                  item.name
                ) && (
                  <div className="mt-2.5 p-3 rounded-xl bg-white space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-sky-900">
                        Hitung Otomatis per Bulan (
                        {/\bpkwt\b|kompensasi\s*kontrak/i.test(item.name)
                          ? 'Bonus PKWT'
                          : 'THR'}
                        )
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
                              className={`px-2 py-0.5 text-[11px] font-mono font-medium rounded-md transition-colors ${
                                activeMo === mo
                                  ? 'bg-sky-600 text-white'
                                  : 'text-sky-700 bg-sky-50 hover:bg-sky-100'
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
            <div className="p-3.5 rounded-xl bg-white space-y-3">
              {useFullMonthlyField && (
                <div>
                  <label
                    htmlFor={`prorate-full-${item.id}`}
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Nominal Penuh Sebulan (Sebelum Potong Absen)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono font-semibold text-emerald-600 pointer-events-none">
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
                      className="w-full h-11 pl-10 pr-3.5 text-right font-mono text-base font-bold tabular-nums bg-white border border-sky-600 ring-2 ring-sky-500/15 rounded-xl text-emerald-600 focus:outline-none"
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
                <div className="p-2.5 rounded-xl bg-sky-50/70 space-y-1 text-xs tabular-nums">
                  <p className="text-[11px] text-slate-600 leading-snug pb-1 border-b border-sky-100">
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
                  <div className="pt-1 border-t border-sky-100 flex items-center justify-between gap-2 font-semibold text-emerald-700">
                    <span>Sesudah dipotong (masuk hitungan):</span>
                    <span className="font-mono text-sm font-bold text-emerald-600">
                      {formatIDR(autoPreviewAmount)}
                    </span>
                  </div>
                </div>
              )}

              {!isTransportByName && (
                <>
                  <div className="flex items-start justify-between gap-2 pt-2 border-t border-slate-100">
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
                    <div className="space-y-2.5 pt-2 border-t border-slate-100">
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

                      <div className="flex items-center justify-between gap-2 text-xs pt-1 text-slate-700">
                        <span className="font-mono tabular-nums">
                          {prorateAttended}/{prorateDiv} × {formatIDR(prorateFull)}
                        </span>
                        <span className="font-mono text-sm font-bold text-emerald-600 tabular-nums">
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
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateAmount(item.id, workUmkEntry.amount);
                      onShowToast?.(
                        `${item.name} disesuaikan ke UMK ${selectedYear} (${formatIDR(workUmkEntry.amount)})`
                      );
                    }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 h-9.5 px-3.5 text-xs font-semibold text-sky-700 bg-white hover:bg-sky-50 rounded-xl transition-colors whitespace-nowrap"
                  >
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>Pakai UMK {selectedYear} ({formatIDR(workUmkEntry.amount)})</span>
                  </button>

                  {crossYearUmkSplit?.umkPrevYear &&
                    crossYearUmkSplit?.umkNewYear && (
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateAmount(
                            item.id,
                            crossYearUmkSplit.blendedTotalAmount
                          );
                          onShowToast?.(
                            `${item.name} disesuaikan ke Prorata ${crossYearUmkSplit.prevYearRangeLabel} (UMK ${crossYearUmkSplit.prevYear}) + ${crossYearUmkSplit.newYearRangeLabel} (UMK ${crossYearUmkSplit.newYear})`
                          );
                        }}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 h-9.5 px-3.5 text-xs font-semibold text-emerald-700 bg-emerald-50/90 hover:bg-emerald-100/80 rounded-xl transition-colors whitespace-nowrap"
                      >
                        <Banknote className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Prorata {crossYearUmkSplit.prevYear}/{crossYearUmkSplit.newYear} ({formatIDR(crossYearUmkSplit.blendedTotalAmount)})
                        </span>
                      </button>
                    )}
                </div>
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
      );
    }

    return (
      <div
        key={item.id}
        className="px-4 sm:px-5 py-3.5 space-y-2.5 hover:bg-sky-50/20 transition-colors"
      >
        {/* Baris Atas: Ikon + Nama Komponen + Keterangan (Identik dengan Baris Potongan) */}
        <div className="flex items-start gap-2.5">
          {renderIncomeItemIcon(item)}
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <p className="text-sm sm:text-[15px] font-semibold text-slate-900 leading-snug break-words">
                {item.name}
              </p>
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
                <span className="text-emerald-700">
                  Sesudah dipotong:{' '}
                  <strong className="font-mono text-emerald-600">
                    {formatIDR(item.amount)}
                  </strong>
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Baris Bawah: Nominal Hijau + Edit / Hapus (Identik dengan Baris Potongan) */}
        <div className="pl-7 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {!item.autoRule ? (
              <button
                type="button"
                onClick={() => setEditingItemId(item.id)}
                title="Ketuk untuk ubah nominal atau nama"
                className="group text-left inline-flex flex-wrap items-center gap-1.5 rounded-lg transition-colors"
              >
                <span
                  className={`font-mono font-bold text-emerald-600 group-hover:text-emerald-700 tabular-nums whitespace-nowrap ${
                    isVariableItem ? 'text-base sm:text-lg' : 'text-sm sm:text-base'
                  }`}
                >
                  {formatIDR(item.amount)}
                </span>
                {(isManualProrated || (isAutoAbsenceCut && totalMissedAuto > 0)) && (
                  <span className="text-[11px] font-semibold text-emerald-700">
                    (sesudah dipotong)
                  </span>
                )}
              </button>
            ) : (
              <span
                className={`font-mono font-bold text-emerald-600 tabular-nums whitespace-nowrap ${
                  isVariableItem ? 'text-base sm:text-lg' : 'text-sm sm:text-base'
                }`}
              >
                {formatIDR(item.amount)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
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
                className="inline-flex items-center gap-1 h-9 px-2.5 text-xs font-semibold text-sky-700 bg-sky-50/90 hover:bg-sky-100 rounded-xl transition-colors whitespace-nowrap"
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
                className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-sky-700 hover:bg-sky-50 rounded-xl transition-colors shrink-0"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => onDeleteItem(item.id)}
              aria-label={`Hapus ${item.name}`}
              className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors shrink-0"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* 0. Lokasi Kerja (Acuan UMK) — Strip Ringkas & Nominal Rupiah Selalu Terlihat */}
      {onChangeWorkUmkId && (
        <section className="bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setIsUmkOpen((prev) => !prev)}
            aria-expanded={isUmkOpen}
            className="w-full px-3.5 sm:px-4 py-2.5 hover:bg-slate-50/70 transition-colors flex items-center justify-between gap-2 text-left"
          >
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span className="text-xs font-medium text-slate-600 shrink-0">
                UMK {selectedYear}:
              </span>
              <span className="text-xs font-semibold text-slate-800 truncate">
                {workUmkEntry
                  ? formatCompactUmkRegion(workUmkEntry.region)
                  : 'Belum dipilih'}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {workUmkEntry && (
                <span className="font-mono text-xs font-bold text-sky-700 tabular-nums whitespace-nowrap">
                  {formatIDR(workUmkEntry.amount)}
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 shrink-0 ${
                  isUmkOpen ? 'rotate-180' : ''
                }`}
              />
            </div>
          </button>

          {isUmkOpen && (
            <div className="border-t border-slate-100 px-3.5 sm:px-4 py-3 bg-white space-y-2.5">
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
                className="w-full min-h-9.5 py-1.5 px-3 text-xs font-medium bg-white hover:bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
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
                        `${baseSalaryItem.name} disesuaikan dengan UMK ${workUmkEntry.region} ${selectedYear} (${formatIDR(workUmkEntry.amount)})`
                      );
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 text-[11.5px] font-semibold text-sky-700 bg-sky-50/90 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span>Terapkan UMK {selectedYear}</span>
                  </button>
                </div>
              )}

              {crossYearUmkSplit?.umkPrevYear &&
                crossYearUmkSplit?.umkNewYear && (
                  <div className="p-3 rounded-xl bg-sky-50/75 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sky-900">
                        Cut-Off Lintas Tahun ({crossYearUmkSplit.prevYear} → {crossYearUmkSplit.newYear})
                      </span>
                      <span className="text-[11px] font-mono font-semibold text-sky-700 tabular-nums">
                        {crossYearUmkSplit.totalDays} hari
                      </span>
                    </div>

                    <div className="space-y-1 text-[11.5px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600">
                          {crossYearUmkSplit.prevYearRangeLabel} ({crossYearUmkSplit.prevYearDays} hr · UMK {crossYearUmkSplit.prevYear})
                        </span>
                        <span className="font-mono font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                          {formatIDR(crossYearUmkSplit.prevYearProratedAmount)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600">
                          {crossYearUmkSplit.newYearRangeLabel} ({crossYearUmkSplit.newYearDays} hr · UMK {crossYearUmkSplit.newYear})
                        </span>
                        <span className="font-mono font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                          {formatIDR(crossYearUmkSplit.newYearProratedAmount)}
                        </span>
                      </div>
                      <div className="pt-1 border-t border-sky-200/50 flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          Gabungan Prorata Periode Ini
                        </span>
                        <span className="font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                          {formatIDR(crossYearUmkSplit.blendedTotalAmount)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <p className="text-[11px] text-slate-500 leading-snug flex-1 min-w-[200px]">
                        {liveCalendarYear <= crossYearUmkSplit.prevYear
                          ? `Saat ini masih tahun ${crossYearUmkSplit.prevYear}, sehingga acuan aktif tetap UMK ${crossYearUmkSplit.prevYear}. Mulai 1 Jan ${crossYearUmkSplit.newYear}, porsi Januari memakai UMK ${crossYearUmkSplit.newYear}.`
                          : `Periode lintas tahun: tanggal akhir Desember memakai UMK ${crossYearUmkSplit.prevYear} dan 1–${crossYearUmkSplit.newYearDays} Jan memakai UMK ${crossYearUmkSplit.newYear}.`}
                      </p>
                      {baseSalaryItem && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateAmount(
                              baseSalaryItem.id,
                              crossYearUmkSplit.blendedTotalAmount
                            );
                            onShowToast?.(
                              `${baseSalaryItem.name} disesuaikan ke Prorata ${crossYearUmkSplit.prevYearRangeLabel} (UMK ${crossYearUmkSplit.prevYear}) + ${crossYearUmkSplit.newYearRangeLabel} (UMK ${crossYearUmkSplit.newYear})`
                            );
                          }}
                          className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 text-[11.5px] font-semibold text-emerald-700 bg-emerald-100/75 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          <Banknote className="w-3 h-3 shrink-0" />
                          <span>
                            Pakai Prorata ({formatIDR(crossYearUmkSplit.blendedTotalAmount)})
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
            </div>
          )}
        </section>
      )}

      {/* 1. Gaji Pokok & Tunjangan Tetap — Dipisah dalam 2 Kolom/Kartu Mandiri */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* 1A. Gaji Pokok */}
        <section className="bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setIsBaseSalaryOpen((prev) => !prev)}
            aria-expanded={isBaseSalaryOpen}
            className="w-full px-4 sm:px-5 py-3.5 bg-white hover:bg-slate-50/70 transition-colors flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Banknote className="w-4.5 h-4.5 text-sky-700 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-sm sm:text-[15px] font-bold tracking-tight text-slate-900">
                  Gaji Pokok
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 leading-snug break-words tabular-nums">
                  {baseSalaryItems.length > 0
                    ? `${baseSalaryItems.length} komponen · Dasar upah & lembur`
                    : 'Belum ada komponen gaji pokok'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <span className="font-mono text-base sm:text-lg font-bold text-emerald-600 tabular-nums whitespace-nowrap">
                {formatIDR(baseSalarySectionTotal)}
              </span>
              <ChevronDown
                className={`w-4.5 h-4.5 text-slate-500 transition-transform duration-200 shrink-0 ${
                  isBaseSalaryOpen ? 'rotate-180' : ''
                }`}
              />
            </div>
          </button>

          {isBaseSalaryOpen && (
            <div className="border-t border-slate-100 divide-y divide-slate-100">
              {baseSalaryItems.length === 0 ? (
                <div className="px-4 sm:px-5 py-5 text-center space-y-2.5">
                  <p className="text-xs sm:text-[13px] text-slate-500">
                    Belum ada komponen gaji pokok.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenAddModal}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>Tambah Gaji Pokok</span>
                  </button>
                </div>
              ) : (
                baseSalaryItems.map((item) => renderIncomeRow(item, false))
              )}
            </div>
          )}
        </section>

        {/* 1B. Tunjangan Tetap */}
        <section className="bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setIsFixedAllowancesOpen((prev) => !prev)}
            aria-expanded={isFixedAllowancesOpen}
            className="w-full px-4 sm:px-5 py-3.5 bg-white hover:bg-slate-50/70 transition-colors flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Coins className="w-4.5 h-4.5 text-sky-700 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-sm sm:text-[15px] font-bold tracking-tight text-slate-900">
                  Tunjangan Tetap
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 leading-snug break-words tabular-nums">
                  {fixedAllowanceItems.length > 0
                    ? `${fixedAllowanceItems.length} komponen · Transport, makan & tunjangan`
                    : 'Belum ada tunjangan tetap'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <span className="font-mono text-base sm:text-lg font-bold text-emerald-600 tabular-nums whitespace-nowrap">
                {formatIDR(fixedAllowanceTotal)}
              </span>
              <ChevronDown
                className={`w-4.5 h-4.5 text-slate-500 transition-transform duration-200 shrink-0 ${
                  isFixedAllowancesOpen ? 'rotate-180' : ''
                }`}
              />
            </div>
          </button>

          {isFixedAllowancesOpen && (
            <div className="border-t border-slate-100 divide-y divide-slate-100">
              {fixedAllowanceItems.length === 0 ? (
                <div className="px-4 sm:px-5 py-5 text-center space-y-2.5">
                  <p className="text-xs sm:text-[13px] text-slate-500">
                    Belum ada komponen tunjangan tetap.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenAddModal}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>Tambah Tunjangan Tetap</span>
                  </button>
                </div>
              ) : (
                fixedAllowanceItems.map((item) => renderIncomeRow(item, false))
              )}
            </div>
          )}
        </section>
      </div>

      {/* 2. Tunjangan Perusahaan (BPJS) — Ter-collapse seperti Potongan BPJS Perusahaan */}
      {activeCompanyBenefitItems.length > 0 && (
        <section className="bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setIsCompanyBenefitsOpen((prev) => !prev)}
            aria-expanded={isCompanyBenefitsOpen}
            className="w-full px-4 sm:px-5 py-3.5 bg-white hover:bg-slate-50/70 transition-colors flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <Building2 className="w-4.5 h-4.5 text-sky-700 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-sm sm:text-[15px] font-bold tracking-tight text-slate-900">
                  Tunjangan Perusahaan (BPJS)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 leading-snug break-words tabular-nums">
                  {activeCompanyBenefitItems.length} komponen aktif · Porsi{' '}
                  {(totalBruto > 0
                    ? (companyBenefitsTotal / totalBruto) * 100
                    : 0
                  )
                    .toFixed(1)
                    .replace('.', ',')}
                  % bruto
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <span className="font-mono text-base sm:text-lg font-bold text-emerald-600 tabular-nums whitespace-nowrap">
                {formatIDR(companyBenefitsTotal)}
              </span>
              <ChevronDown
                className={`w-4.5 h-4.5 text-slate-500 transition-transform duration-200 shrink-0 ${
                  isCompanyBenefitsOpen ? 'rotate-180' : ''
                }`}
              />
            </div>
          </button>

          {isCompanyBenefitsOpen && (
            <div className="border-t border-slate-100 divide-y divide-slate-100">
              <div className="px-4 sm:px-5 py-3 bg-slate-50/70 flex items-center justify-between gap-2.5">
                <p className="text-[11px] sm:text-xs text-slate-500 leading-snug">
                  Menyeimbangkan iuran BPJS yang ditanggung perusahaan pada slip gaji
                </p>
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
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50/90 hover:bg-rose-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Hapus Semua</span>
                </button>
              </div>

              {activeCompanyBenefitItems.map((item) => (
                <div
                  key={item.id}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-2.5"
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
                  <span className="font-mono text-xs sm:text-sm font-bold text-emerald-600 tabular-nums whitespace-nowrap shrink-0">
                    {formatIDR(item.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 3. Bonus & Tambahan Lainnya — Ter-collapse seperti Potongan Lainnya */}
      <section className="bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setIsBonusOtherOpen((prev) => !prev)}
          aria-expanded={isBonusOtherOpen}
          className="w-full px-4 sm:px-5 py-3.5 bg-white hover:bg-slate-50/70 transition-colors flex items-center justify-between gap-3 text-left"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Gift className="w-4.5 h-4.5 text-sky-700 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-sm sm:text-[15px] font-bold tracking-tight text-slate-900">
                Bonus &amp; Tambahan Lainnya
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed break-words tabular-nums">
                {variableSummaryDetailText}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="font-mono text-base sm:text-lg font-bold text-emerald-600 tabular-nums whitespace-nowrap">
              {formatIDR(variableRegularTotal)}
            </span>
            <ChevronDown
              className={`w-4.5 h-4.5 text-slate-500 transition-transform duration-200 shrink-0 ${
                isBonusOtherOpen ? 'rotate-180' : ''
              }`}
            />
          </div>
        </button>

        {isBonusOtherOpen && (
          <div className="border-t border-slate-100 divide-y divide-slate-100">
            {variableRegularItems.length === 0 ? (
              <p className="px-5 py-4 text-xs sm:text-[13px] text-slate-400">
                Belum ada bonus atau tambahan lainnya. Gunakan tombol Tambah di pojok kanan atas untuk menambahkan.
              </p>
            ) : (
              variableRegularItems.map((item) => renderIncomeRow(item, true))
            )}
          </div>
        )}
      </section>
    </div>
  );
};
