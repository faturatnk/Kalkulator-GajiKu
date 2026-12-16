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
    <div className="relative overflow-hidden mx-3 mb-3 mt-1 px-4 py-3.5 rounded-2xl bg-gradient-to-br from-[#3EA1FC] via-[#0284C7] to-[#0369A1] text-white shadow-[0_12px_24px_-10px_rgba(2,132,199,0.45)] flex flex-col gap-2 shrink-0">
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/20"
      />

      {/* Card Header */}
      <div className="relative flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className="w-7 h-7 rounded-lg bg-white/18 border border-white/30 text-white flex items-center justify-center shadow-xs shrink-0"
          >
            <Wallet className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[13.5px] font-bold text-white leading-tight truncate">
              Take-Home Pay
            </p>
            <p className="text-[12px] font-semibold text-sky-100 leading-tight truncate mt-0.5">
              {periodLabel}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleHideAmounts}
          aria-label={isAmountsHidden ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
          title={isAmountsHidden ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
          className="w-7.5 h-7.5 inline-flex items-center justify-center text-white bg-white/16 hover:bg-white/26 border border-white/28 rounded-lg transition-colors shrink-0 cursor-pointer"
        >
          {isAmountsHidden ? (
            <EyeOff className="w-4 h-4" />
          ) : (
            <Eye className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Total Netto Only */}
      <div className="relative pt-0.5">
        <p className="font-display text-[21px] font-extrabold tracking-tight text-white tabular-nums leading-tight break-words">
          {isAmountsHidden ? 'Rp ••••••••' : formatIDR(totalNetto)}
        </p>
      </div>
    </div>
  );
};

