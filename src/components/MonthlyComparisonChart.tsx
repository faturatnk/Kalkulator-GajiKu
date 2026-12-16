import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MonthlySnapshot } from '../types/income';
import { MONTH_NAMES, formatCompactIDR, formatIDR } from '../utils/formatters';

interface MonthlyComparisonChartProps {
  selectedMonth: number;
  selectedYear: number;
  snapshots: MonthlySnapshot[];
  currentSnapshot: MonthlySnapshot;
}

interface ChartDatum {
  monthKey: string;
  shortLabel: string;
  shortMonth: string;
  yearLabel: string;
  fullLabel: string;
  bruto: number;
  potongan: number;
  netto: number;
  statusLabel: string;
}

const SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    dataKey?: string;
    value?: number;
    payload?: ChartDatum;
  }>;
}

const CustomBarTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) {
    return null;
  }

  const datum = payload[0].payload;

  return (
    <div className="bg-white rounded-xl shadow-[0_10px_28px_-6px_rgba(15,23,42,0.16)] p-3.5 min-w-[220px] space-y-2">
      <div className="pb-1.5 border-b border-slate-100">
        <p className="font-display text-xs font-bold text-slate-900">
          {datum.fullLabel}
        </p>
        <p className="text-[11px] text-slate-400 mt-0.5">{datum.statusLabel}</p>
      </div>

      <div className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="w-2.5 h-2.5 rounded-xs bg-sky-400 shrink-0" />
            Bruto
          </span>
          <span className="font-mono font-semibold text-slate-900 tabular-nums">
            {formatIDR(datum.bruto)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 shrink-0" />
            Potongan
          </span>
          <span className="font-mono font-semibold text-rose-700 tabular-nums">
            {formatIDR(datum.potongan)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4 pt-1 border-t border-sky-100">
          <span className="inline-flex items-center gap-1.5 font-semibold text-sky-900">
            <span className="w-2.5 h-2.5 rounded-xs bg-sky-700 shrink-0" />
            Netto
          </span>
          <span className="font-mono font-bold text-sky-800 tabular-nums">
            {formatIDR(datum.netto)}
          </span>
        </div>
      </div>
    </div>
  );
};

interface CustomAxisTickProps {
  x?: number;
  y?: number;
  payload?: { value?: string };
}

const CustomMonthYearTick: React.FC<CustomAxisTickProps> = ({
  x = 0,
  y = 0,
  payload,
}) => {
  const raw = payload?.value ?? '';
  const [monthPart, yearPart] = raw.split('|');
  return (
    <g transform={`translate(${x},${y})`}>
      <text
        x={0}
        y={0}
        dy={12}
        textAnchor="middle"
        fill="#334155"
        fontSize={11}
        fontWeight={600}
      >
        {monthPart || raw}
      </text>
      {yearPart && (
        <text
          x={0}
          y={0}
          dy={26}
          textAnchor="middle"
          fill="#64748B"
          fontSize={10}
          fontWeight={500}
        >
          {yearPart}
        </text>
      )}
    </g>
  );
};

export const MonthlyComparisonChart: React.FC<MonthlyComparisonChartProps> = ({
  selectedMonth,
  selectedYear,
  snapshots,
  currentSnapshot,
}) => {
  const chartData = useMemo<ChartDatum[]>(() => {
    const snapshotByKey = new Map<string, MonthlySnapshot>();
    snapshots.forEach((snap) => {
      snapshotByKey.set(snap.monthKey, snap);
    });

    const result: ChartDatum[] = [];
    for (let offset = 5; offset >= 0; offset -= 1) {
      const date = new Date(selectedYear, selectedMonth - offset, 1);
      const y = date.getFullYear();
      const m = date.getMonth();
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      const shortMonth = SHORT_MONTHS_ID[m] ?? '';
      const yearLabel = String(y);
      const shortLabel = `${shortMonth}|${yearLabel}`;
      const fullLabel = `${MONTH_NAMES[m]} ${y}`;

      const saved = snapshotByKey.get(key);
      if (key === currentSnapshot.monthKey) {
        result.push({
          monthKey: key,
          shortLabel,
          shortMonth,
          yearLabel,
          fullLabel,
          bruto: currentSnapshot.bruto,
          potongan: currentSnapshot.deductions,
          netto: currentSnapshot.netto,
          statusLabel: saved
            ? 'Periode aktif (tersimpan di arsip)'
            : 'Periode aktif saat ini',
        });
      } else if (saved) {
        result.push({
          monthKey: key,
          shortLabel,
          shortMonth,
          yearLabel,
          fullLabel,
          bruto: saved.bruto,
          potongan: saved.deductions,
          netto: saved.netto,
          statusLabel: 'Data tersimpan',
        });
      } else {
        result.push({
          monthKey: key,
          shortLabel,
          shortMonth,
          yearLabel,
          fullLabel,
          bruto: 0,
          potongan: 0,
          netto: 0,
          statusLabel: 'Belum ada data tersimpan',
        });
      }
    }

    return result;
  }, [selectedMonth, selectedYear, snapshots, currentSnapshot]);

  const populatedMonthsCount = chartData.filter(
    (d) => d.bruto > 0 || d.potongan > 0 || d.netto > 0
  ).length;

  return (
    <section
      aria-label="Grafik Perbandingan 6 Bulan Terakhir"
      className="bg-white shadow-[0_1px_3px_rgba(15,23,42,0.05)] rounded-2xl overflow-hidden"
    >
      <div className="px-6 pt-5 pb-2 bg-white flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-[15px] font-semibold text-slate-900">
            Perbandingan Pendapatan 6 Bulan Terakhir
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {chartData[0]?.fullLabel} – {chartData[chartData.length - 1]?.fullLabel} · Bruto, Potongan, dan Netto
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-sky-400" aria-hidden="true" />
            Bruto
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" aria-hidden="true" />
            Potongan
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-sky-700" aria-hidden="true" />
            Netto
          </span>
        </div>
      </div>

      <div className="px-3.5 py-5 sm:p-6">
        <div className="w-full h-[285px] sm:h-[310px] select-none [&_*]:outline-none">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 10, left: -2, bottom: 8 }}
              barGap={3}
              barCategoryGap="24%"
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#F1F5F9"
              />
              <XAxis
                dataKey="shortLabel"
                interval={0}
                height={42}
                padding={{ left: 8, right: 8 }}
                tickLine={false}
                axisLine={{ stroke: '#E2E8F0' }}
                tick={<CustomMonthYearTick />}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={62}
                tickFormatter={(value: number) =>
                  value === 0 ? 'Rp 0' : formatCompactIDR(value)
                }
                tick={{ fill: '#64748B', fontSize: 10.5 }}
              />
              <Tooltip
                content={<CustomBarTooltip />}
                cursor={{ fill: 'rgba(224, 242, 254, 0.45)' }}
              />
              <Bar
                dataKey="bruto"
                name="Bruto"
                fill="#38BDF8"
                radius={[6, 6, 0, 0]}
                maxBarSize={24}
              />
              <Bar
                dataKey="potongan"
                name="Potongan"
                fill="#F43F5E"
                radius={[6, 6, 0, 0]}
                maxBarSize={24}
              />
              <Bar
                dataKey="netto"
                name="Netto"
                fill="#0369A1"
                radius={[6, 6, 0, 0]}
                maxBarSize={24}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {populatedMonthsCount <= 1 && (
          <p className="mt-3 text-center text-[11.5px] text-slate-400">
            Data bulan lainnya akan otomatis terisi setelah Anda menyimpan arsip bulanan melalui tombol Simpan.
          </p>
        )}
      </div>
    </section>
  );
};
