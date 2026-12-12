import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronUp, Clock, X } from 'lucide-react';
import { useScrollLock } from '../hooks/useScrollLock';

interface TimeScrollPickerProps {
  id?: string;
  value: string;
  defaultValue?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

export const TimeScrollPicker: React.FC<TimeScrollPickerProps> = ({
  id,
  value,
  defaultValue = '',
  onChange,
  placeholder = '--:--',
  ariaLabel,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true
  );
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const hourListRef = useRef<HTMLDivElement | null>(null);
  const minuteListRef = useRef<HTMLDivElement | null>(null);

  const [rawHour = '', rawMinute = ''] = value ? value.split(':') : [];
  const activeHour = HOURS.includes(rawHour) ? rawHour : '00';
  const activeMinute = MINUTES.includes(rawMinute) ? rawMinute : '00';

  const updatePopoverPosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popoverWidth = 276;
    const popoverHeight = 310;
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow >= popoverHeight || rect.top < popoverHeight
        ? Math.min(rect.bottom + 6, window.innerHeight - popoverHeight - 12)
        : Math.max(12, rect.top - popoverHeight - 6);
    const left = Math.min(
      Math.max(12, rect.left),
      window.innerWidth - popoverWidth - 12
    );
    setCoords({ top, left });
  };

  useScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;

    setIsDesktop(window.innerWidth >= 640);
    updatePopoverPosition();

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handleResize = () => {
      setIsDesktop(window.innerWidth >= 640);
      updatePopoverPosition();
    };
    const handleScroll = (e: Event) => {
      if (e.target instanceof Node && popoverRef.current?.contains(e.target)) {
        return;
      }
      updatePopoverPosition();
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, true);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const raf = window.requestAnimationFrame(() => {
      const hourEl = hourListRef.current?.querySelector<HTMLElement>(
        `[data-hour="${activeHour}"]`
      );
      hourEl?.scrollIntoView({ block: 'center' });

      const minuteEl = minuteListRef.current?.querySelector<HTMLElement>(
        `[data-minute="${activeMinute}"]`
      );
      minuteEl?.scrollIntoView({ block: 'center' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen, activeHour, activeMinute]);

  const handleSelectHour = (h: string) => {
    const nextMin = value && MINUTES.includes(rawMinute) ? rawMinute : '00';
    onChange(`${h}:${nextMin}`);
  };

  const handleSelectMinute = (m: string) => {
    const nextHour = value && HOURS.includes(rawHour) ? rawHour : '00';
    onChange(`${nextHour}:${m}`);
  };

  const stepHour = (delta: number) => {
    const idx = HOURS.indexOf(activeHour);
    const nextIdx = (idx + delta + HOURS.length) % HOURS.length;
    handleSelectHour(HOURS[nextIdx]);
  };

  const stepMinute = (delta: number) => {
    const idx = MINUTES.indexOf(activeMinute);
    const nextIdx = (idx + delta + MINUTES.length) % MINUTES.length;
    handleSelectMinute(MINUTES[nextIdx]);
  };

  const popoverNode =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          <>
            <div
              className="fixed inset-0 z-[70] bg-slate-900/30 sm:bg-transparent touch-none overscroll-none"
              onClick={() => setIsOpen(false)}
              aria-hidden="true"
            />

            <div
              ref={popoverRef}
              role="dialog"
              aria-label="Pilih jam dan menit"
              style={
                coords && isDesktop
                  ? { top: `${coords.top}px`, left: `${coords.left}px` }
                  : undefined
              }
              className="fixed inset-x-4 top-1/2 -translate-y-1/2 sm:translate-y-0 sm:inset-x-auto z-[75] sm:w-[276px] max-h-[85dvh] overflow-y-auto overscroll-contain touch-pan-y bg-white border border-sky-200 rounded-xl shadow-xl"
            >
              {/* Header */}
              <div className="px-3.5 py-2.5 bg-sky-50/70 border-b border-sky-100 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-sky-950 font-mono tabular-nums">
                  Jam: {value || placeholder}
                </span>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Tutup pemilih jam"
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Dua Kolom Scroll Vertikal Atas & Bawah */}
              <div className="p-3 grid grid-cols-2 gap-2.5">
                {/* Kolom Jam */}
                <div className="flex flex-col border border-sky-100 rounded-lg bg-sky-50/20 overflow-hidden">
                  <div className="px-2 py-1.5 bg-sky-50/80 border-b border-sky-100 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-600">
                      Jam
                    </span>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => stepHour(-1)}
                        aria-label="Kurangi 1 jam"
                        className="p-0.5 text-slate-500 hover:text-sky-700 hover:bg-white rounded"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => stepHour(1)}
                        aria-label="Tambah 1 jam"
                        className="p-0.5 text-slate-500 hover:text-sky-700 hover:bg-white rounded"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div
                    ref={hourListRef}
                    className="h-48 overflow-y-auto overscroll-contain p-1 space-y-0.5 scroll-smooth"
                  >
                    {HOURS.map((h) => {
                      const selected = value ? rawHour === h : activeHour === h;
                      return (
                        <button
                          key={h}
                          type="button"
                          data-hour={h}
                          onClick={() => handleSelectHour(h)}
                          className={`w-full h-9 flex items-center justify-center font-mono text-xs sm:text-[13px] font-semibold tabular-nums rounded-lg transition-colors ${
                            selected
                              ? 'bg-sky-600 text-white shadow-xs'
                              : 'text-slate-700 hover:bg-sky-100/70 hover:text-sky-950'
                          }`}
                        >
                          {h}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Kolom Menit */}
                <div className="flex flex-col border border-sky-100 rounded-lg bg-sky-50/20 overflow-hidden">
                  <div className="px-2 py-1.5 bg-sky-50/80 border-b border-sky-100 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-600">
                      Menit
                    </span>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => stepMinute(-5)}
                        aria-label="Kurangi 5 menit"
                        className="p-0.5 text-slate-500 hover:text-sky-700 hover:bg-white rounded"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => stepMinute(5)}
                        aria-label="Tambah 5 menit"
                        className="p-0.5 text-slate-500 hover:text-sky-700 hover:bg-white rounded"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div
                    ref={minuteListRef}
                    className="h-48 overflow-y-auto overscroll-contain p-1 space-y-0.5 scroll-smooth"
                  >
                    {MINUTES.map((m) => {
                      const selected = value ? rawMinute === m : activeMinute === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          data-minute={m}
                          onClick={() => handleSelectMinute(m)}
                          className={`w-full h-9 flex items-center justify-center font-mono text-xs sm:text-[13px] font-semibold tabular-nums rounded-lg transition-colors ${
                            selected
                              ? 'bg-sky-600 text-white shadow-xs'
                              : 'text-slate-700 hover:bg-sky-100/70 hover:text-sky-950'
                          }`}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="px-3 py-2 bg-sky-50/40 border-t border-sky-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {['00', '30'].map((quickMin) => (
                    <button
                      key={quickMin}
                      type="button"
                      onClick={() => handleSelectMinute(quickMin)}
                      className="px-2 py-1 text-[11px] font-mono font-medium text-sky-700 bg-white hover:bg-sky-100 border border-sky-200 rounded-md transition-colors"
                    >
                      :{quickMin}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChange(defaultValue)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white hover:bg-slate-100 hover:text-slate-900 border border-sky-200 rounded-lg transition-colors"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!value) {
                        onChange(`${activeHour}:${activeMinute}`);
                      }
                      setIsOpen(false);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors"
                  >
                    Pilih
                  </button>
                </div>
              </div>
            </div>
          </>,
          document.body
        )
      : null;

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full h-9 px-2.5 flex items-center justify-between gap-2 text-xs font-mono tabular-nums bg-white border rounded-lg transition-colors focus:outline-none ${
          isOpen
            ? 'border-sky-600 ring-2 ring-sky-500/20 text-slate-900'
            : 'border-sky-200 text-slate-900 hover:border-sky-300'
        }`}
      >
        <span className={value ? 'font-medium text-slate-900' : 'text-slate-400'}>
          {value || placeholder}
        </span>
        <Clock className="w-3.5 h-3.5 text-sky-600 shrink-0" />
      </button>

      {popoverNode}
    </div>
  );
};
