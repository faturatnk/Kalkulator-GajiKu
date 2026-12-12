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
    <div className="bg-white border border-sky-200 rounded-xl shadow-lg p-3.5 min-w-[220px] space-y-2">
      <div className="pb-1.5 border-b border-sky-100">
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
      const shortLabel = `${SHORT_MONTHS_ID[m]} '${String(y).slice(-2)}`;
      const fullLabel = `${MONTH_NAMES[m]} ${y}`;

      const saved = snapshotByKey.get(key);
      if (key === currentSnapshot.monthKey) {
        result.push({
          monthKey: key,
          shortLabel,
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
      className="bg-white border border-sky-200/70 rounded-2xl overflow-hidden"
    >
      <div className="px-6 py-4.5 border-b border-sky-100 bg-sky-50/30 flex flex-wrap items-center justify-between gap-4">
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

      <div className="p-5 sm:p-6">
        <div className="w-full h-[270px] sm:h-[300px] select-none [&_*]:outline-none">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 8, left: 4, bottom: 4 }}
              barGap={4}
              barCategoryGap="22%"
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#E0F2FE"
              />
              <XAxis
                dataKey="shortLabel"
                tickLine={false}
                axisLine={{ stroke: '#BAE6FD' }}
                tick={{ fill: '#475569', fontSize: 12, fontWeight: 500 }}
                dy={6}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={76}
                tickFormatter={(value: number) =>
                  value === 0 ? 'Rp 0' : formatCompactIDR(value)
                }
                tick={{ fill: '#64748B', fontSize: 11 }}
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
