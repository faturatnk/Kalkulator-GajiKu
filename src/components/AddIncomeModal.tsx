import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { MapPin, X } from 'lucide-react';
import { IncomeCategory, IncomeItem } from '../types/income';
import {
  CATEGORY_LABELS,
  formatIDR,
  formatNumberID,
  parseCurrencyDigits,
} from '../utils/formatters';
import { UMK_DATA_2026, getUmkDatasetForYear } from '../data/umkData';
import { ThemedSelect } from './ThemedSelect';
import { useScrollLock } from '../hooks/useScrollLock';

interface AddIncomeModalProps {
  isOpen: boolean;
  selectedYear?: number;
  selectedWorkUmkId?: string;
  baseSalary?: number;
  onChangeWorkUmkId?: (id: string) => void;
  onClose: () => void;
  onAdd: (item: Omit<IncomeItem, 'id'>) => void;
}

const QUICK_SUGGESTIONS: {
  label: string;
  category: IncomeCategory;
  defaultAmount: number;
  notes: string;
}[] = [
  {
    label: 'Tunjangan Makan',
    category: 'tunjangan',
    defaultAmount: 0,
    notes: 'Tunjangan makan bulanan / harian',
  },
  {
    label: 'Tunjangan Transportasi',
    category: 'tunjangan',
    defaultAmount: 0,
    notes: 'Tunjangan transportasi kerja',
  },
  {
    label: 'THR / Tunjangan Hari Raya',
    category: 'bonus',
    defaultAmount: 0,
    notes: 'Tunjangan Hari Raya tahunan',
  },
  {
    label: 'Bonus PKWT',
    category: 'bonus',
    defaultAmount: 0,
    notes: 'Bonus atau kompensasi kontrak PKWT',
  },
  {
    label: 'Bonus Tahunan',
    category: 'bonus',
    defaultAmount: 0,
    notes: 'Bonus kinerja atau pencapaian tahunan',
  },
];

export const AddIncomeModal: React.FC<AddIncomeModalProps> = ({
  isOpen,
  selectedYear = new Date().getFullYear(),
  selectedWorkUmkId = '',
  baseSalary = 0,
  onChangeWorkUmkId,
  onClose,
  onAdd,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<IncomeCategory>('tunjangan');
  const [inputMode, setInputMode] = useState<'fixed' | 'commission'>('fixed');
  const [amount, setAmount] = useState(0);
  const [bonusMonthsInput, setBonusMonthsInput] = useState('12');
  const [salesBase, setSalesBase] = useState(0);
  const [commissionPct, setCommissionPct] = useState(0);
  const [notes, setNotes] = useState('');

  useScrollLock(isOpen);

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

  if (!isOpen || typeof document === 'undefined') return null;

  const isPkwtBonus = /\bpkwt\b|kompensasi\s*kontrak/i.test(name);
  const isThrBonus = /\bthr\b|tunjangan\s*hari\s*raya/i.test(name);
  const isMonthBasedBonus = inputMode === 'fixed' && (isPkwtBonus || isThrBonus);
  const maxBonusMonths = isThrBonus ? 12 : 120;
  const parsedBonusMonths = Math.min(
    maxBonusMonths,
    Math.max(0, Number(bonusMonthsInput.replace(',', '.')) || 0)
  );
  const bonusWageBasis = Math.max(0, baseSalary);

  const computeBonusFromMonths = (monthsVal: number) => {
    if (bonusWageBasis <= 0 || monthsVal <= 0) return 0;
    return Math.round((monthsVal / 12) * bonusWageBasis);
  };

  const applyBonusMonths = (nextMonthsStr: string) => {
    setBonusMonthsInput(nextMonthsStr);
    const parsed = Math.min(
      maxBonusMonths,
      Math.max(0, Number(nextMonthsStr.replace(',', '.')) || 0)
    );
    if (nextMonthsStr !== '' && baseSalary > 0) {
      setAmount(computeBonusFromMonths(parsed));
    }
  };

  const computedCommission = Math.round((salesBase * commissionPct) / 100);
  const finalAmount = inputMode === 'commission' ? computedCommission : amount;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const finalNotes =
      inputMode === 'commission'
        ? `${commissionPct}% dari omzet ${formatIDR(salesBase)}${
            notes.trim() ? ` · ${notes.trim()}` : ''
          }`
        : notes.trim();

    onAdd({
      name: name.trim(),
      category,
      amount: Math.max(0, finalAmount),
      enabled: true,
      notes: finalNotes || undefined,
    });

    setName('');
    setNotes('');
    setAmount(0);
    setBonusMonthsInput('12');
    setSalesBase(0);
    setCommissionPct(0);
    setInputMode('fixed');
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-income-title"
    >
      <div className="w-full max-w-lg max-h-[85dvh] sm:max-h-[88dvh] bg-white border border-sky-200/80 shadow-xl rounded-2xl flex flex-col overflow-hidden overscroll-contain">
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-sky-100 bg-sky-50/40 shrink-0">
          <h2 id="add-income-title" className="font-display text-sm sm:text-base font-semibold text-slate-900 leading-snug break-words">
            Tambah Sumber Pendapatan Baru
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-sky-100 rounded-lg transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-6 space-y-4">
            <div>
              <p className="text-xs font-medium text-slate-500 mb-2">
                Isi cepat contoh umum:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_SUGGESTIONS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => {
                      const nextIsPkwt = /\bpkwt\b/i.test(s.label);
                      const nextIsThr = /\bthr\b/i.test(s.label);
                      setName(s.label);
                      setCategory(s.category);
                      setNotes(s.notes);
                      setInputMode('fixed');
                      if (nextIsPkwt || nextIsThr) {
                        const defaultMo = 12;
                        setBonusMonthsInput(String(defaultMo));
                        setAmount(
                          baseSalary > 0 ? Math.round((defaultMo / 12) * baseSalary) : 0
                        );
                      } else {
                        setAmount(s.defaultAmount);
                      }
                    }}
                    className="px-2.5 py-1 text-xs font-medium text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200/70 rounded-lg transition-colors"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
              <div>
                <label
                  htmlFor="inc-name"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Nama Sumber Pemasukan
                </label>
                <input
                  id="inc-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    const becameMonthBonus =
                      /\bpkwt\b|kompensasi\s*kontrak|\bthr\b|tunjangan\s*hari\s*raya/i.test(
                        nextName
                      );
                    setName(nextName);
                    if (becameMonthBonus && amount === 0 && baseSalary > 0) {
                      const mo = Math.max(
                        0,
                        Number(bonusMonthsInput.replace(',', '.')) || 12
                      );
                      setAmount(computeBonusFromMonths(mo));
                    }
                  }}
                  placeholder="Misal: Tunjangan Makan"
                  className="w-full h-10 px-3 text-sm bg-slate-50 border border-sky-200/80 rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                />
              </div>

              <div>
                <label
                  htmlFor="inc-cat"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Kategori
                </label>
                <ThemedSelect
                  id="inc-cat"
                  popupTitle="Pilih Kategori Pemasukan"
                  ariaLabel="Kategori sumber pemasukan"
                  value={category}
                  onChange={(val) => setCategory(val as IncomeCategory)}
                  options={(
                    ['gaji', 'tunjangan', 'bonus', 'lainnya'] as IncomeCategory[]
                  ).map((cat) => ({
                    value: cat,
                    label: CATEGORY_LABELS[cat],
                  }))}
                  className="w-full min-h-10 py-2 px-3 text-sm bg-slate-50 hover:bg-white border border-sky-200/80 rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600 transition-colors"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                Cara Hitung Nominal
              </span>
              <div className="flex items-center p-1 bg-sky-50/70 rounded-xl border border-sky-200/70">
                <button
                  type="button"
                  onClick={() => setInputMode('fixed')}
                  className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-lg transition-colors ${
                    inputMode === 'fixed'
                      ? 'bg-white text-sky-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Nominal Langsung (Rp)
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('commission')}
                  className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-lg transition-colors ${
                    inputMode === 'commission'
                      ? 'bg-white text-sky-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Persentase (%)
                </button>
              </div>
            </div>

            {inputMode === 'fixed' ? (
              <div className="space-y-3">
                {isMonthBasedBonus && (
                  <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200/80 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-sky-900">
                        {isPkwtBonus
                          ? 'Durasi Kontrak PKWT (Bulan)'
                          : 'Masa Kerja THR (Bulan)'}
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {(isPkwtBonus ? [3, 6, 12, 24, 36] : [3, 6, 9, 12]).map(
                          (mo) => (
                            <button
                              key={mo}
                              type="button"
                              onClick={() => applyBonusMonths(String(mo))}
                              className={`px-2 py-0.5 text-[11px] font-mono font-medium rounded-md border transition-colors ${
                                parsedBonusMonths === mo
                                  ? 'bg-sky-600 text-white border-sky-600'
                                  : 'text-sky-700 bg-white hover:bg-sky-100 border-sky-200/80'
                              }`}
                            >
                              {mo} bln
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="relative w-32">
                        <input
                          id="inc-bonus-months"
                          type="text"
                          inputMode="decimal"
                          aria-label="Jumlah bulan perhitungan"
                          value={bonusMonthsInput}
                          onChange={(e) => {
                            const normalized = e.target.value
                              .replace(/,/g, '.')
                              .replace(/[^0-9.]/g, '');
                            if (!normalized) {
                              setBonusMonthsInput('');
                              return;
                            }
                            const dotIdx = normalized.indexOf('.');
                            const cleanDecimal =
                              dotIdx === -1
                                ? normalized
                                : `${normalized.slice(0, dotIdx + 1)}${normalized
                                    .slice(dotIdx + 1)
                                    .replace(/\./g, '')}`;
                            const stripped = cleanDecimal.replace(/^0+(?=\d)/, '');
                            const parsed = Number(stripped);
                            if (Number.isFinite(parsed) && parsed > maxBonusMonths) {
                              applyBonusMonths(String(maxBonusMonths));
                              return;
                            }
                            applyBonusMonths(
                              stripped.startsWith('.') ? `0${stripped}` : stripped
                            );
                          }}
                          placeholder="3"
                          className="w-full h-9 pl-3 pr-11 text-right font-mono text-xs font-bold tabular-nums bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-slate-400 pointer-events-none">
                          bulan
                        </span>
                      </div>

                      <p className="text-[11.5px] text-slate-600 leading-snug tabular-nums flex-1 min-w-0">
                        {baseSalary > 0 ? (
                          <>
                            Otomatis:{' '}
                            <strong className="font-mono text-sky-800">
                              {bonusMonthsInput || '0'}/12 × {formatIDR(bonusWageBasis)}
                            </strong>{' '}
                            ={' '}
                            <strong className="font-mono text-sky-700">
                              {formatIDR(computeBonusFromMonths(parsedBonusMonths))}
                            </strong>
                          </>
                        ) : (
                          'Isi Gaji Pokok terlebih dahulu agar otomatis terhitung, atau ketik nominal langsung di bawah.'
                        )}
                      </p>
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="inc-amount"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Nominal Pemasukan (IDR){isMonthBasedBonus ? ' · Bisa Diedit' : ''}
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                      Rp
                    </span>
                    <input
                      id="inc-amount"
                      type="text"
                      inputMode="numeric"
                      required
                      value={formatNumberID(amount)}
                      onChange={(e) => setAmount(parseCurrencyDigits(e.target.value))}
                      className="w-full h-10 pl-9 pr-3 text-sm font-mono font-medium tabular-nums bg-slate-50 border border-sky-200/80 rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                    />
                  </div>
                </div>

                {category === 'gaji' && (
                  <div className="mt-3 p-3 rounded-xl bg-sky-50/70 border border-sky-200/80 space-y-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-900">
                      <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>
                        UMK Lokasi Kerja ({Math.max(2026, selectedYear)})
                      </span>
                    </span>
                    {onChangeWorkUmkId && (
                      <ThemedSelect
                        id="modal-umk-loc"
                        popupTitle="Pilih Lokasi Kerja (Acuan UMK)"
                        ariaLabel="Lokasi kerja acuan UMK"
                        searchable
                        leadingSearchIcon
                        searchPlaceholder="Cari kota, kabupaten, atau provinsi..."
                        value={selectedWorkUmkId}
                        onChange={(val) => onChangeWorkUmkId(val)}
                        options={umkSelectOptions}
                        className="w-full min-h-9 py-1.5 px-3 text-xs font-medium bg-white hover:bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                      />
                    )}
                    {workUmkEntry ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11.5px] text-slate-600">
                          {workUmkEntry.region}:{' '}
                          <strong className="font-mono text-sky-800 tabular-nums">
                            {formatIDR(workUmkEntry.amount)}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setAmount(workUmkEntry.amount)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Masukan Sesuai UMK</span>
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500">
                        Pilih kota/kabupaten lokasi kerja untuk memakai nominal UMK otomatis.
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-3.5 sm:p-4 bg-sky-50/50 border border-sky-200/80 rounded-xl">
                <div>
                  <label
                    htmlFor="comm-base"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Total Penjualan / Basis (Rp)
                  </label>
                  <input
                    id="comm-base"
                    type="text"
                    inputMode="numeric"
                    value={formatNumberID(salesBase)}
                    onChange={(e) => setSalesBase(parseCurrencyDigits(e.target.value))}
                    className="w-full h-9 px-3 text-sm font-mono tabular-nums bg-white border border-sky-200/80 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="comm-pct"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Tarif Persentase (%)
                  </label>
                  <input
                    id="comm-pct"
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={commissionPct}
                    onChange={(e) =>
                      setCommissionPct(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full h-9 px-3 text-sm font-mono tabular-nums bg-white border border-sky-200/80 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                  />
                </div>
                <div className="sm:col-span-2 flex items-center justify-between pt-2 border-t border-sky-200/70 text-xs">
                  <span className="text-slate-600">Hasil Perhitungan Otomatis:</span>
                  <span className="font-mono text-sm font-bold text-sky-700 tabular-nums">
                    {formatIDR(computedCommission)}
                  </span>
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="inc-notes"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Catatan Tambahan (Opsional)
              </label>
              <input
                id="inc-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Misal: Dibayarkan setiap tanggal 25"
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-sky-200/80 rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
              />
            </div>
          </div>

          <div className="px-4 sm:px-6 py-3 sm:py-3.5 bg-slate-50/70 border-t border-sky-100 flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors"
            >
              Tambahkan ke Kalkulator
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
