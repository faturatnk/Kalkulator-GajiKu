import React from 'react';
import { Eye, EyeOff, Wallet } from 'lucide-react';
import { formatIDR } from '../utils/formatters';

interface SidebarTakeHomeCardProps {
  periodLabel: string;
  totalNetto: number;
  isAmountsHidden: boolean;
  onToggleHideAmounts: () => void;
}

export const SidebarTakeHomeCard: React.FC<SidebarTakeHomeCardProps> = ({
  periodLabel,
  totalNetto,
  isAmountsHidden,
  onToggleHideAmounts,
}) => {
  return (
    <div className="relative overflow-hidden mx-3 mb-3 mt-1 px-3.5 py-3 rounded-2xl bg-gradient-to-br from-white via-white to-sky-50/95 text-slate-900 border border-white/85 shadow-[0_12px_28px_-8px_rgba(7,89,133,0.45)] space-y-1.5 shrink-0">
      {/* Subtle Topographic Wave & Sky Glow Accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full bg-sky-200/40 blur-2xl"
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 220 110"
        fill="none"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-80"
        preserveAspectRatio="none"
      >
        <path
          d="M115 -10 C145 26, 185 18, 230 52"
          stroke="#BAE6FD"
          strokeOpacity="0.6"
          strokeWidth="1.2"
        />
        <path
          d="M140 -14 C168 28, 200 24, 235 60"
          stroke="#E0F2FE"
          strokeOpacity="0.9"
          strokeWidth="1"
        />
        <circle
          cx="206"
          cy="16"
          r="42"
          stroke="#BAE6FD"
          strokeOpacity="0.45"
          strokeWidth="1"
          strokeDasharray="3 4"
        />
      </svg>

      {/* Card Header */}
      <div className="relative flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className="w-6 h-6 rounded-lg bg-gradient-to-br from-sky-500 to-sky-700 text-white flex items-center justify-center shadow-xs shrink-0"
          >
            <Wallet className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-slate-800 leading-tight truncate">
              Take-Home Pay
            </p>
            <p className="text-[10px] font-medium text-sky-700 leading-tight truncate">
              {periodLabel}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleHideAmounts}
          aria-label={isAmountsHidden ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
          title={isAmountsHidden ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
          className="w-6.5 h-6.5 inline-flex items-center justify-center text-sky-700 hover:text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200/80 rounded-lg transition-colors shrink-0 cursor-pointer"
        >
          {isAmountsHidden ? (
            <EyeOff className="w-3.5 h-3.5" />
          ) : (
            <Eye className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Total Netto Only */}
      <div className="relative pt-0.5">
        <p className="font-mono text-[18px] font-bold tracking-tight text-sky-950 tabular-nums leading-tight break-words">
          {isAmountsHidden ? 'Rp ••••••••' : formatIDR(totalNetto)}
        </p>
      </div>
    </div>
  );
};
