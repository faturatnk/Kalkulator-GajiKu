import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Trash2,
} from 'lucide-react';
import { AppTab } from '../types/income';

export interface WorkflowCompletionState {
  hasBaseSalary: boolean;
  hasOvertime: boolean;
  hasHrComparison: boolean;
  hasHistorySnapshots: boolean;
}

interface OnboardingFlowEmptyStateProps {
  title: string;
  description: string;
  completion: WorkflowCompletionState;
  onNavigateTab?: (tab: AppTab, targetElementId?: string) => void;
  primaryAction?: {
    label: string;
    onClick: () => void;
  };
  isDemoMode?: boolean;
  onLoadDemoSample?: () => void;
  onClearDemoSample?: () => void;
  compact?: boolean;
}

export const OnboardingFlowEmptyState: React.FC<OnboardingFlowEmptyStateProps> = ({
  title,
  description,
  completion,
  onNavigateTab,
  primaryAction,
  isDemoMode = false,
  onLoadDemoSample,
  onClearDemoSample,
  compact = false,
}) => {
  const steps: {
    num: number;
    title: string;
    subtitle: string;
    done: boolean;
    tab: AppTab;
    targetId?: string;
  }[] = [
    {
      num: 1,
      title: 'Atur Gaji Pokok',
      subtitle: 'Isi gaji pokok, tunjangan, & potongan',
      done: completion.hasBaseSalary,
      tab: 'pemasukan',
      targetId: 'kelola-sec-pemasukan',
    },
    {
      num: 2,
      title: 'Catat Lembur / Shift',
      subtitle: 'Rekap jam lembur otomatis 1/173',
      done: completion.hasOvertime,
      tab: 'lembur',
    },
    {
      num: 3,
      title: 'Bandingkan Slip HR',
      subtitle: 'Cek kecocokan slip aplikasi vs HRD',
      done: completion.hasHrComparison,
      tab: 'bandingkan',
    },
    {
      num: 4,
      title: 'Arsipkan Bulan',
      subtitle: 'Simpan mutasi & tren tiap bulan',
      done: completion.hasHistorySnapshots,
      tab: 'riwayat',
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;

  return (
    <section
      aria-label="Panduan Alur Pengguna Baru"
      className={`bg-white border border-sky-200/80 shadow-xs rounded-2xl overflow-hidden ${
        compact ? 'p-4 sm:p-5 space-y-4' : 'p-5 sm:p-6 space-y-5'
      }`}
    >
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-sky-700">
            <span>Panduan Langkah Cepat</span>
            <span aria-hidden="true" className="text-sky-300">
              ·
            </span>
            <span className="font-mono text-slate-500 tabular-nums">
              {completedCount}/4 selesai
            </span>
          </div>
          <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
            {title}
          </h3>
          <p className="text-xs sm:text-[13px] text-slate-500 leading-relaxed max-w-2xl">
            {description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {primaryAction && (
            <button
              type="button"
              onClick={primaryAction.onClick}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap shadow-xs"
            >
              <span>{primaryAction.label}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}

          {!isDemoMode && onLoadDemoSample && (
            <button
              type="button"
              onClick={onLoadDemoSample}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200/90 rounded-xl transition-colors whitespace-nowrap"
            >
              <FlaskConical className="w-3.5 h-3.5 text-sky-700 shrink-0" />
              <span>Muat Contoh Data Uji Coba</span>
            </button>
          )}

          {isDemoMode && onClearDemoSample && (
            <button
              type="button"
              onClick={onClearDemoSample}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Hapus Data Uji Coba</span>
            </button>
          )}
        </div>
      </div>

      {/* 4-Step Interactive Workflow Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {steps.map((step) => (
          <button
            key={step.num}
            type="button"
            disabled={!onNavigateTab}
            onClick={() => onNavigateTab?.(step.tab, step.targetId)}
            className={`group text-left p-3.5 rounded-xl border transition-all flex items-start gap-3 ${
              step.done
                ? 'bg-emerald-50/45 border-emerald-200/80 hover:bg-emerald-50/75'
                : 'bg-sky-50/35 border-sky-200/70 hover:bg-sky-50/80 hover:border-sky-300'
            } ${onNavigateTab ? 'cursor-pointer' : 'cursor-default'}`}
          >
            <span
              className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-mono font-bold shrink-0 mt-0.5 ${
                step.done
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white text-sky-700 border border-sky-200'
              }`}
            >
              {step.done ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                step.num
              )}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <p className="text-xs font-bold text-slate-900 group-hover:text-sky-900 truncate">
                  {step.title}
                </p>
                {onNavigateTab && (
                  <ArrowRight className="w-3 h-3 text-slate-400 group-hover:text-sky-700 shrink-0 transition-transform group-hover:translate-x-0.5" />
                )}
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                {step.subtitle}
              </p>
            </div>
          </button>
        ))}
      </div>

      {!isDemoMode && onLoadDemoSample && (
        <p className="text-[11.5px] text-slate-400 leading-relaxed">
          Ingin melihat contoh lengkap? Klik <span className="font-medium text-sky-700">Muat Contoh Data Uji Coba</span> untuk mencoba gaji, lembur, arsip 2 bulan, dan perbandingan slip HR — bisa dihapus kapan saja tanpa menghilangkan data asli Anda.
        </p>
      )}
    </section>
  );
};
