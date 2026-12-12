import React from 'react';
import { Check } from 'lucide-react';

interface CompactCheckboxProps {
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
  className?: string;
}

export const CompactCheckbox: React.FC<CompactCheckboxProps> = ({
  checked,
  onChange,
  ariaLabel,
  className = '',
}) => {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onChange}
      className={`-m-1 p-1 inline-flex items-center justify-center shrink-0 cursor-pointer rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 ${className}`}
    >
      <span
        aria-hidden="true"
        className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center transition-colors ${
          checked
            ? 'bg-sky-600 border-sky-600 text-white'
            : 'bg-white border-slate-300 hover:border-sky-500'
        }`}
      >
        {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
      </span>
    </button>
  );
};
