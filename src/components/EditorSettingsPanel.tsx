import React from 'react';
import { Calendar, Lock } from 'lucide-react';
import { MONTH_NAMES } from '../utils/formatters';
import { getDynamicYearOptions } from '../hooks/useRealtimeNow';
import { ThemedSelect } from './ThemedSelect';

interface EditorSettingsPanelProps {
  selectedMonth: number;
  selectedYear: number;
  onChangeMonth: (month: number) => void;
  onChangeYear: (year: number) => void;
  cutoffRangeLabel?: string;
  isPeriodLocked?: boolean;
}

export const EditorSettingsPanel: React.FC<EditorSettingsPanelProps> = ({
  selectedMonth,
  selectedYear,
  onChangeMonth,
  onChangeYear,
  cutoffRangeLabel,
  isPeriodLocked = false,
}) => {
  return (
    <div className="bg-white border border-sky-200/80 shadow-xs rounded-2xl px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="w-8 h-8 rounded-xl bg-sky-50 border border-sky-200/80 flex items-center justify-center text-sky-700 shrink-0">
          <Calendar className="w-4 h-4" />
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-sm sm:text-[15px] font-bold text-slate-900 leading-tight">
            {isPeriodLocked ? 'Mengedit Arsip Rekap Bulanan' : 'Periode Perhitungan'}
          </h2>
          <p className="text-[11.5px] text-slate-500 leading-snug">
            Aktif:{' '}
            <strong className="text-sky-700 font-semibold">
              {MONTH_NAMES[selectedMonth]} {selectedYear}
            </strong>
            {cutoffRangeLabel ? ` · ${cutoffRangeLabel}` : ''}
          </p>
        </div>
      </div>

      {isPeriodLocked ? (
        <div className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-xl shrink-0">
          <Lock className="w-3.5 h-3.5 text-sky-600 shrink-0" />
          <span>
            Periode Arsip · {MONTH_NAMES[selectedMonth]} {selectedYear}
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:gap-2.5 shrink-0">
          <div className="sm:w-40">
            <ThemedSelect
              id="editor-month"
              popupTitle="Pilih Bulan Perhitungan"
              ariaLabel="Bulan perhitungan"
              value={String(selectedMonth)}
              onChange={(val) => onChangeMonth(Number(val))}
              options={MONTH_NAMES.map((name, index) => ({
                value: String(index),
                label: name,
              }))}
              className="w-full min-h-9.5 py-1.5 px-3 text-xs sm:text-[13px] font-semibold bg-sky-50/45 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600 transition-colors"
            />
          </div>

          <div className="sm:w-28">
            <ThemedSelect
              id="editor-year"
              popupTitle="Pilih Tahun Perhitungan"
              ariaLabel="Tahun perhitungan"
              value={String(selectedYear)}
              onChange={(val) => onChangeYear(Number(val))}
              options={getDynamicYearOptions(selectedYear).map((yr) => ({
                value: String(yr),
                label: String(yr),
              }))}
              className="w-full min-h-9.5 py-1.5 px-3 text-xs sm:text-[13px] font-mono font-semibold tabular-nums bg-sky-50/45 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600 transition-colors"
            />
          </div>
        </div>
      )}
    </div>
  );
};

