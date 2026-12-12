import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useScrollLock } from '../hooks/useScrollLock';

export interface ThemedSelectOption {
  value: string;
  label: string;
}

interface ThemedSelectProps {
  id?: string;
  ariaLabel?: string;
  title?: string;
  popupTitle?: string;
  value: string;
  options: ThemedSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptySearchText?: string;
  leadingSearchIcon?: boolean;
}

export const ThemedSelect: React.FC<ThemedSelectProps> = ({
  id,
  ariaLabel,
  title,
  popupTitle,
  value,
  options,
  onChange,
  placeholder = 'Pilih...',
  className = '',
  disabled = false,
  autoFocus = false,
  searchable = false,
  searchPlaceholder = 'Cari...',
  emptySearchText = 'Opsi tidak ditemukan.',
  leadingSearchIcon = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const activeItemRef = useRef<HTMLButtonElement>(null);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true
  );
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    minWidth: number;
    maxHeight: number;
  } | null>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  const filteredOptions = useMemo(() => {
    if (!searchable) return options;
    const trimmed = searchQuery.trim().toLowerCase();
    if (!trimmed) return options;
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    return options.filter((opt) => {
      const hay = opt.label.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    });
  }, [options, searchable, searchQuery]);

  const updatePosition = () => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const minWidth = Math.min(window.innerWidth - 16, Math.max(rect.width, 180));
    const maxW = Math.min(window.innerWidth - 16, 360);
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const preferBelow = spaceBelow >= 190 || spaceBelow >= spaceAbove;
    const maxCap = searchable ? 320 : 280;
    const availH = Math.max(140, Math.min(maxCap, preferBelow ? spaceBelow : spaceAbove));

    let left = rect.left;
    if (left + minWidth > window.innerWidth - 8) {
      left = window.innerWidth - minWidth - 8;
    }
    if (left < 8) left = 8;

    const searchHeaderH = searchable ? 52 : 0;
    const estListH = Math.min(availH, options.length * 42 + 12 + searchHeaderH);
    const top = preferBelow
      ? rect.bottom + 6
      : Math.max(8, rect.top - estListH - 6);

    setCoords({
      top,
      left,
      minWidth: Math.min(minWidth, maxW),
      maxHeight: Math.max(110, availH - searchHeaderH),
    });
  };

  useScrollLock(isOpen);

  useLayoutEffect(() => {
    if (!isOpen) return;
    setIsDesktop(window.innerWidth >= 640);
    updatePosition();
    const handleResize = () => {
      setIsDesktop(window.innerWidth >= 640);
      updatePosition();
    };
    const handleScroll = (e: Event) => {
      if (e.target instanceof Node && menuRef.current?.contains(e.target)) {
        return;
      }
      updatePosition();
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [isOpen, options.length, searchable]);

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
      return;
    }
    const frame = requestAnimationFrame(() => {
      if (searchable && window.innerWidth >= 640) {
        searchInputRef.current?.focus();
      } else {
        activeItemRef.current?.scrollIntoView({ block: 'nearest' });
      }
    });
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, searchable]);

  const headerLabel = popupTitle || ariaLabel || 'Pilih Opsi';

  const popupNode =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          <>
            <div
              data-themed-select-portal="true"
              className="fixed inset-0 z-[90] bg-slate-900/40 sm:bg-transparent backdrop-blur-[1px] sm:backdrop-blur-none touch-none overscroll-none"
              onClick={() => setIsOpen(false)}
              aria-hidden="true"
            />

            <div
              ref={menuRef}
              data-themed-select-portal="true"
              role="listbox"
              aria-label={headerLabel}
              style={
                coords && isDesktop
                  ? {
                      top: `${coords.top}px`,
                      left: `${coords.left}px`,
                      minWidth: `${coords.minWidth}px`,
                    }
                  : undefined
              }
              className="fixed inset-x-0 bottom-0 sm:inset-x-auto sm:bottom-auto z-[95] sm:max-w-[360px] max-h-[75dvh] sm:max-h-[340px] bg-white border border-sky-200/80 shadow-xl rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden overscroll-contain animate-sheet-up sm:animate-none"
            >
              {/* Drag handle & header khusus mobile agar serasi dengan m-banking bottom sheet */}
              <div className="sm:hidden pt-2.5 px-4 pb-3 bg-sky-50/90 border-b border-sky-100 shrink-0 touch-none select-none">
                <div
                  aria-hidden="true"
                  className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mb-2.5"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-bold text-sky-950 leading-snug">
                    {headerLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    aria-label="Tutup pilihan"
                    className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-white rounded-lg transition-colors shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {searchable && (
                <div className="p-2.5 sm:p-2 border-b border-sky-100 bg-sky-50/40 shrink-0">
                  <div className="relative flex items-center">
                    <Search className="w-3.5 h-3.5 text-sky-600 absolute left-2.5 pointer-events-none" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={searchPlaceholder}
                      aria-label={searchPlaceholder}
                      className="w-full h-9 sm:h-8.5 pl-8 pr-7 text-xs bg-white border border-sky-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          searchInputRef.current?.focus();
                        }}
                        aria-label="Hapus pencarian"
                        className="p-1 text-slate-400 hover:text-slate-700 absolute right-1.5 rounded"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div
                style={
                  coords && isDesktop
                    ? { maxHeight: `${coords.maxHeight}px` }
                    : undefined
                }
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y divide-y divide-sky-100/80 py-1 sm:py-1"
              >
                {filteredOptions.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-slate-500">
                    {emptySearchText}
                  </div>
                ) : (
                  filteredOptions.map((opt) => {
                    const isSelected = opt.value === value;
                    return (
                      <button
                        key={opt.value}
                        ref={isSelected ? activeItemRef : undefined}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          onChange(opt.value);
                          setIsOpen(false);
                        }}
                        className={`w-full px-4 sm:px-3 py-3 sm:py-2 text-left flex items-center justify-between gap-3 text-sm sm:text-xs transition-colors ${
                          isSelected
                            ? 'bg-sky-50 text-sky-900 font-semibold'
                            : 'bg-white text-slate-700 hover:bg-sky-50/70 hover:text-slate-900'
                        }`}
                      >
                        <span className="leading-snug">{opt.label}</span>
                        <span
                          className={`w-4.5 h-4.5 sm:w-4 sm:h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-sky-600 border-sky-600 text-white'
                              : 'bg-white border-sky-300 text-transparent'
                          }`}
                        >
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        title={title}
        disabled={disabled}
        autoFocus={autoFocus}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => {
          if (!disabled) setIsOpen((prev) => !prev);
        }}
        className={`flex items-center justify-between gap-2 text-left cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${className}`}
      >
        <span className="flex items-center gap-2 min-w-0 flex-1">
          {leadingSearchIcon && (
            <Search className="w-3.5 h-3.5 text-sky-600 shrink-0" />
          )}
          <span className={`leading-snug break-words ${selectedOption ? '' : 'text-slate-400'}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-sky-600 shrink-0 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>
      {popupNode}
    </>
  );
};
