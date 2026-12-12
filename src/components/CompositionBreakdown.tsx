import React, { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import { IncomeCategory, IncomeItem } from '../types/income';
import {
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  formatCompactIDR,
  formatIDR,
} from '../utils/formatters';

interface CompositionBreakdownProps {
  byCategory: Record<IncomeCategory, number>;
  items: IncomeItem[];
  totalBruto: number;
  totalNetto: number;
  totalDeductions: number;
}

interface CompositionSlice {
  cat: IncomeCategory;
  label: string;
  amount: number;
  pct: number;
  color: string;
}

const CATEGORIES: IncomeCategory[] = [
  'gaji',
  'tunjangan',
  'lembur',
  'lainnya',
];

const EMPTY_RING_DATA = [{ name: 'Kosong', value: 1 }];

export const CompositionBreakdown: React.FC<CompositionBreakdownProps> = ({
  byCategory,
  items,
  totalBruto,
  totalNetto,
  totalDeductions,
}) => {
  const [isAllowanceOpen, setIsAllowanceOpen] = useState(false);
  const [hoveredCat, setHoveredCat] = useState<IncomeCategory | null>(null);

  const allowanceItems = items.filter(
    (item) =>
      item.enabled &&
      (item.category === 'tunjangan' || item.category === 'tunjangan_perusahaan')
  );

  const slices = useMemo<CompositionSlice[]>(() => {
    return CATEGORIES.map((cat) => {
      const amount =
        cat === 'tunjangan'
          ? (byCategory.tunjangan || 0) + (byCategory.tunjangan_perusahaan || 0)
          : byCategory[cat] || 0;
      const pct = totalBruto > 0 ? (amount / totalBruto) * 100 : 0;
      return {
        cat,
        label: CATEGORY_LABELS[cat],
        amount,
        pct,
        color: CATEGORY_COLORS[cat],
      };
    });
  }, [byCategory, totalBruto]);

  const activeChartData = useMemo(
    () => slices.filter((s) => s.amount > 0),
    [slices]
  );

  const focusedSlice = useMemo(
    () =>
      hoveredCat
        ? activeChartData.find((s) => s.cat === hoveredCat) ?? null
        : null,
    [hoveredCat, activeChartData]
  );

  const takeHomeRatioPct =
    totalBruto > 0 ? Math.max(0, Math.min(100, (totalNetto / totalBruto) * 100)) : 0;

  return (
    <section className="bg-white border border-sky-200/80 shadow-xs rounded-2xl h-full flex flex-col overflow-hidden">
      <div className="px-6 py-4.5 border-b border-sky-100/80 bg-sky-50/35 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-[15px] font-semibold text-slate-900">
            Komposisi Pendapatan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Proporsi tiap kategori terhadap pendapatan kotor
          </p>
        </div>
        {totalBruto > 0 && (
          <span className="font-mono text-[11px] font-semibold text-sky-700 bg-sky-50 border border-sky-200/70 rounded-lg px-2 py-1 tabular-nums whitespace-nowrap shrink-0">
            Netto {takeHomeRatioPct.toFixed(0)}%
          </span>
        )}
      </div>

      <div className="p-5 sm:p-6 space-y-5 flex-1 flex flex-col justify-between">
        <div className="space-y-4">
          {/* Interactive Donut Chart with Center Readout */}
          <div
            className="relative w-full h-[204px] select-none [&_*]:outline-none"
            role="img"
            aria-label="Grafik donat proporsi pendapatan per kategori"
          >
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
              <PieChart>
                {activeChartData.length > 0 ? (
                  <Pie
                    data={activeChartData}
                    dataKey="amount"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius={62}
                    outerRadius={88}
                    paddingAngle={activeChartData.length > 1 ? 3 : 0}
                    cornerRadius={6}
                    stroke="none"
                    startAngle={90}
                    endAngle={-270}
                    animationDuration={420}
                    onMouseLeave={() => setHoveredCat(null)}
                  >
                    {activeChartData.map((entry) => {
                      const isDimmed =
                        hoveredCat !== null && hoveredCat !== entry.cat;
                      return (
                        <Cell
                          key={entry.cat}
                          fill={entry.color}
                          opacity={isDimmed ? 0.3 : 1}
                          onMouseEnter={() => setHoveredCat(entry.cat)}
                          onClick={() =>
                            setHoveredCat((prev) =>
                              prev === entry.cat ? null : entry.cat
                            )
                          }
                          style={{
                            transition: 'opacity 180ms ease',
                            cursor: 'pointer',
                            outline: 'none',
                          }}
                        />
                      );
                    })}
                  </Pie>
                ) : (
                  <Pie
                    data={EMPTY_RING_DATA}
                    dataKey="value"
                    cx="50%"
                    cy="50%"
                    innerRadius={62}
                    outerRadius={88}
                    stroke="none"
                    isAnimationActive={false}
                  >
                    <Cell fill="#E0F2FE" />
                  </Pie>
                )}
              </PieChart>
            </ResponsiveContainer>

            {/* Dynamic Center Readout */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
              {focusedSlice ? (
                <>
                  <div className="inline-flex items-center gap-1.5 max-w-[118px]">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: focusedSlice.color }}
                    />
                    <span className="text-[11px] font-medium text-slate-500 truncate">
                      {focusedSlice.label}
                    </span>
                  </div>
                  <span className="font-mono text-sm sm:text-[15px] font-bold text-slate-900 tabular-nums mt-0.5 leading-tight">
                    {formatCompactIDR(focusedSlice.amount)}
                  </span>
                  <span
                    className="font-mono text-[11px] font-bold tabular-nums mt-0.5"
                    style={{ color: focusedSlice.color }}
                  >
                    {focusedSlice.pct.toFixed(1).replace('.', ',')}%
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[11px] font-medium text-slate-400">
                    {totalBruto > 0 ? 'Total Bruto' : 'Belum ada data'}
                  </span>
                  <span className="font-mono text-sm sm:text-base font-bold text-slate-900 tabular-nums mt-0.5 leading-tight">
                    {totalBruto > 0 ? formatCompactIDR(totalBruto) : 'Rp 0'}
                  </span>
                  {totalBruto > 0 && (
                    <span className="font-mono text-[10.5px] font-semibold text-sky-700 tabular-nums mt-0.5">
                      {activeChartData.length} kategori
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Category breakdown list with mini proportion bars */}
          <div className="divide-y divide-sky-100">
            {slices.map(({ cat, label, amount, pct, color }) => {
              const isHighlighted = hoveredCat === cat && amount > 0;
              const barWidth =
                amount > 0 ? Math.max(3, Math.min(100, pct)) : 0;

              return (
                <div
                  key={cat}
                  onMouseEnter={() => {
                    if (amount > 0) setHoveredCat(cat);
                  }}
                  onMouseLeave={() => setHoveredCat(null)}
                  className={`py-2.5 px-2 -mx-2 rounded-xl transition-colors ${
                    isHighlighted ? 'bg-sky-50/75' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 text-[13.5px]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: color }}
                        aria-hidden="true"
                      />
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-medium text-slate-800 leading-snug">
                          {label}
                        </span>
                        {cat === 'tunjangan' && allowanceItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setIsAllowanceOpen((prev) => !prev)}
                            aria-expanded={isAllowanceOpen}
                            aria-controls="collapse-composition-allowance-details"
                            aria-label={
                              isAllowanceOpen
                                ? 'Tutup rincian tunjangan'
                                : 'Lihat rincian tunjangan'
                            }
                            title={
                              isAllowanceOpen
                                ? 'Tutup rincian tunjangan'
                                : 'Lihat rincian tunjangan'
                            }
                            className={`w-5.5 h-5.5 rounded-full inline-flex items-center justify-center border transition-all duration-200 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/30 ${
                              isAllowanceOpen
                                ? 'bg-sky-500 border-sky-500 text-white shadow-xs hover:bg-sky-600'
                                : 'bg-sky-50/90 border-sky-200/70 text-sky-600 hover:bg-sky-100 hover:text-sky-700 hover:border-sky-300'
                            }`}
                          >
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                isAllowanceOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0 font-mono tabular-nums whitespace-nowrap">
                      <span className="text-xs text-slate-400 text-right">
                        {pct.toFixed(1).replace('.', ',')}%
                      </span>
                      <span className="text-xs font-semibold text-slate-900 min-w-[104px] text-right">
                        {formatIDR(amount)}
                      </span>
                    </div>
                  </div>

                  {/* Mini horizontal share bar */}
                  <div
                    aria-hidden="true"
                    className="mt-1.5 ml-5 h-1.5 rounded-full bg-sky-50 overflow-hidden"
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${barWidth}%`,
                        backgroundColor: color,
                      }}
                    />
                  </div>

                  {/* Rincian Jenis Tunjangan di dalam Tunjangan (Collapsible) */}
                  {cat === 'tunjangan' &&
                    allowanceItems.length > 0 &&
                    isAllowanceOpen && (
                      <div
                        id="collapse-composition-allowance-details"
                        className="mt-2.5 ml-3 pl-3 border-l border-sky-200/80 space-y-2"
                      >
                        {allowanceItems.map((allowance) => {
                          const itemPct =
                            totalBruto > 0
                              ? (allowance.amount / totalBruto) * 100
                              : 0;
                          return (
                            <div
                              key={allowance.id}
                              className="flex items-start justify-between gap-2.5 text-xs"
                            >
                              <span className="text-xs sm:text-[12.5px] font-medium text-slate-600 leading-snug break-words min-w-0 flex-1">
                                {allowance.name}
                              </span>
                              <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums whitespace-nowrap pt-0.5">
                                <span className="text-[11px] text-slate-400 text-right">
                                  {itemPct.toFixed(1).replace('.', ',')}%
                                </span>
                                <span className="text-xs font-medium text-slate-700 min-w-[84px] text-right">
                                  {formatIDR(allowance.amount)}
                                </span>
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

        {/* Net vs Bruto Summary */}
        <div className="pt-4 border-t border-sky-100 space-y-2.5 text-xs">
          <div className="flex items-center justify-between text-slate-500 px-1">
            <span>Total Bruto</span>
            <span className="font-mono font-medium text-slate-900 tabular-nums">
              {formatIDR(totalBruto)}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-500 px-1">
            <span>Potongan & Pajak</span>
            <span className="font-mono font-medium text-rose-600 tabular-nums">
              {totalDeductions > 0 ? `-${formatIDR(totalDeductions)}` : formatIDR(0)}
            </span>
          </div>
          <div className="px-3.5 py-2.5 rounded-xl bg-sky-50/80 border border-sky-200/75 flex items-center justify-between text-sm font-semibold text-slate-900">
            <span>Take-Home Pay</span>
            <span className="font-mono text-base font-bold text-sky-700 tabular-nums">
              {formatIDR(totalNetto)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
