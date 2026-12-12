import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  FileSearch,
  FileText,
  MapPin,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { BlueCardBackdrop } from './BlueCardBackdrop';
import { useScrollLock } from '../hooks/useScrollLock';

interface WelcomeScreenModalProps {
  isOpen: boolean;
  needsSetup?: boolean;
  onContinueToSetup: () => void;
}

interface HighlightSlide {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
}

const HIGHLIGHT_SLIDES: HighlightSlide[] = [
  {
    id: 'welcome-intro',
    eyebrow: 'Selamat Datang',
    title: 'Selamat Datang',
    description:
      'Hitung gaji bersih, lembur otomatis, jadwal shift, dan cek slip HR dalam satu aplikasi.',
  },
  {
    id: 'hitung-gaji',
    eyebrow: '01 · Hitung Gaji',
    title: 'Kalkulasi Gaji & Pajak Presisi',
    description:
      'Hitung gaji pokok, tunjangan tetap maupun harian, iuran BPJS, potongan absen, hingga pajak PPh 21 TER secara otomatis.',
  },
  {
    id: 'input-lembur',
    eyebrow: '02 · Input Data Lemburan',
    title: 'Catat & Konversi Lembur Otomatis',
    description:
      'Input jam lembur harian lebih praktis dengan konversi tarif PP 35/2021 untuk hari kerja, akhir pekan, dan libur nasional.',
  },
  {
    id: 'riwayat-gaji',
    eyebrow: '03 · Riwayat Gaji',
    title: 'Arsip Rekap Bulanan & Slip PDF',
    description:
      'Simpan rekap pendapatan tiap periode cut-off secara otomatis, tinjau mutasi bulanan, dan cetak slip gaji PDF format A4 kapan saja.',
  },
  {
    id: 'kalender-shift',
    eyebrow: '04 · Kalender Shift',
    title: 'Pantau Jadwal & Rotasi Shift',
    description:
      'Kelola pola Shift 1, 2, dan 3 beserta penanda tanggal merah agar hitungan lembur dan pembagi absensi selalu sinkron.',
  },
  {
    id: 'tabel-umk',
    eyebrow: '05 · Tabel UMK',
    title: 'Acuan Resmi UMK & UMP Indonesia',
    description:
      'Telusuri daftar upah minimum kota dan kabupaten terbaru di seluruh Indonesia sebagai tolok ukur gaji pokok Anda.',
  },
  {
    id: 'bandingkan-slip',
    eyebrow: '06 · Bandingkan Slip HR',
    title: 'Verifikasi & Bandingkan Slip HR',
    description:
      'Unggah file slip gaji dari HR untuk mengecek kesesuaian nominal tiap komponen dan menemukan selisih dalam hitungan detik.',
  },
];

const MINI_CALENDAR_CELLS = [
  { day: '11', shift: 'S1', cls: 'bg-sky-50 border-sky-200 text-sky-900', ot: false },
  { day: '12', shift: 'S1', cls: 'bg-sky-50 border-sky-200 text-sky-900', ot: true },
  { day: '13', shift: 'S1', cls: 'bg-sky-50 border-sky-200 text-sky-900', ot: false },
  { day: '14', shift: 'S1', cls: 'bg-sky-50 border-sky-200 text-sky-900', ot: false },
  { day: '15', shift: 'S1', cls: 'bg-sky-50 border-sky-200 text-sky-900', ot: false },
  { day: '16', shift: 'L', cls: 'bg-slate-100 border-slate-200 text-slate-600', ot: true },
  { day: '17', shift: 'L', cls: 'bg-rose-50 border-rose-200 text-rose-700', ot: false },
  { day: '18', shift: 'S3', cls: 'bg-violet-50 border-violet-200 text-violet-900', ot: false },
  { day: '19', shift: 'S3', cls: 'bg-violet-50 border-violet-200 text-violet-900', ot: false },
  { day: '20', shift: 'S3', cls: 'bg-violet-50 border-violet-200 text-violet-900', ot: true },
  { day: '21', shift: 'S3', cls: 'bg-violet-50 border-violet-200 text-violet-900', ot: false },
  { day: '22', shift: 'S3', cls: 'bg-violet-50 border-violet-200 text-violet-900', ot: false },
  { day: '23', shift: 'L', cls: 'bg-slate-100 border-slate-200 text-slate-600', ot: false },
  { day: '24', shift: 'L', cls: 'bg-slate-100 border-slate-200 text-slate-600', ot: false },
];

const InAppVisualPreview: React.FC<{ slideId: string }> = ({ slideId }) => {
  switch (slideId) {
    case 'hitung-gaji':
      return (
        <div
          className="w-full max-w-[330px] bg-white rounded-2xl border border-white/70 shadow-[0_18px_40px_-14px_rgba(12,74,110,0.45)] overflow-hidden text-left select-none"
          aria-hidden="true"
        >
          <div className="relative overflow-hidden px-4 py-3.5 bg-gradient-to-br from-[#1D63FF] via-[#0284C7] to-[#0EA5E9] text-white">
            <BlueCardBackdrop variant="compact" />
            <div className="relative flex items-center justify-between gap-2 text-[10px] text-sky-100">
              <span className="font-semibold text-white">Ringkasan Pendapatan</span>
              <span className="tabular-nums opacity-90">Cut-Off Tgl 25</span>
            </div>
            <p className="relative mt-1.5 text-[10px] text-sky-100/90">
              Pendapatan Bersih (Take-Home Pay)
            </p>
            <p className="relative font-display text-xl sm:text-[22px] font-bold tracking-tight tabular-nums leading-tight mt-0.5">
              Rp 6.845.250
            </p>
          </div>
          <div className="px-4 divide-y divide-sky-100 text-[11px]">
            <div className="py-2 flex items-center justify-between gap-2">
              <span className="text-slate-600">Gaji Pokok &amp; Tunjangan</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                Rp 6.450.000
              </span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <span className="text-slate-600">Lembur &amp; Tunj. Harian</span>
              <span className="font-semibold text-emerald-700 tabular-nums">
                + Rp 920.500
              </span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <span className="text-slate-600">BPJS &amp; PPh 21 TER</span>
              <span className="font-semibold text-rose-600 tabular-nums">
                − Rp 525.250
              </span>
            </div>
          </div>
        </div>
      );

    case 'input-lembur':
      return (
        <div
          className="w-full max-w-[330px] bg-white rounded-2xl border border-white/70 shadow-[0_18px_40px_-14px_rgba(12,74,110,0.45)] overflow-hidden text-left select-none"
          aria-hidden="true"
        >
          <div className="px-4 py-3 bg-gradient-to-r from-sky-50 to-white border-b border-sky-100 flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-medium text-slate-500">
                Total Upah Lembur (29,5 jam)
              </p>
              <p className="font-display text-base sm:text-lg font-bold text-sky-900 tabular-nums leading-tight">
                Rp 920.500
              </p>
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-100/80 text-[10px] font-semibold text-sky-800 tabular-nums">
              <Clock className="w-3 h-3 text-sky-600" />
              Tarif 1/173
            </span>
          </div>
          <div className="px-4 divide-y divide-sky-100 text-[11px]">
            <div className="py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 truncate">
                  Sel, 12 Nov · LS1
                </p>
                <p className="text-[10px] text-slate-500 tabular-nums">
                  17:00 – 22:00 · 10,5 jam konv.
                </p>
              </div>
              <span className="font-mono font-semibold text-sky-800 tabular-nums shrink-0">
                Rp 327.138
              </span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 truncate">
                  Sab, 16 Nov · OT Libur
                </p>
                <p className="text-[10px] text-amber-700 font-medium tabular-nums">
                  Akhir pekan · 15,0 jam konv.
                </p>
              </div>
              <span className="font-mono font-semibold text-sky-800 tabular-nums shrink-0">
                Rp 467.340
              </span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 truncate">
                  Rab, 20 Nov · Biasa
                </p>
                <p className="text-[10px] text-slate-500 tabular-nums">
                  2 jam aktual · 4,0 jam konv.
                </p>
              </div>
              <span className="font-mono font-semibold text-sky-800 tabular-nums shrink-0">
                Rp 126.022
              </span>
            </div>
          </div>
        </div>
      );

    case 'riwayat-gaji':
      return (
        <div
          className="w-full max-w-[330px] bg-white rounded-2xl border border-white/70 shadow-[0_18px_40px_-14px_rgba(12,74,110,0.45)] overflow-hidden text-left select-none"
          aria-hidden="true"
        >
          <div className="px-4 py-2.5 bg-sky-50/75 border-b border-sky-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-sky-700 shrink-0" />
              <span className="font-display text-xs font-bold text-slate-900">
                Riwayat Gaji Bulanan
              </span>
            </div>
            <span className="text-[10px] font-semibold text-sky-700">
              Arsip Cut-Off
            </span>
          </div>
          <div className="px-4 divide-y divide-sky-100 text-[11px]">
            <div className="py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">November 2026</p>
                <p className="text-[9.5px] text-sky-700 font-medium">
                  Periode Aktif · Bruto Rp 7,37 Jt
                </p>
              </div>
              <span className="font-mono font-bold text-sky-800 tabular-nums shrink-0">
                Rp 6.845.250
              </span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">Oktober 2026</p>
                <p className="text-[9.5px] text-slate-500">
                  Otomatis Tersimpan · Slip PDF
                </p>
              </div>
              <span className="font-mono font-semibold text-slate-800 tabular-nums shrink-0">
                Rp 6.410.800
              </span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">September 2026</p>
                <p className="text-[9.5px] text-slate-500">
                  Otomatis Tersimpan · Slip PDF
                </p>
              </div>
              <span className="font-mono font-semibold text-slate-800 tabular-nums shrink-0">
                Rp 6.185.000
              </span>
            </div>
          </div>
          <div className="px-4 py-2 bg-sky-50/50 border-t border-sky-100 flex items-center justify-between text-[10px] text-slate-500">
            <span>Cetak Slip Gaji Format A4</span>
            <span className="font-semibold text-sky-700">Siap Unduh</span>
          </div>
        </div>
      );

    case 'kalender-shift':
      return (
        <div
          className="w-full max-w-[330px] bg-white rounded-2xl border border-white/70 shadow-[0_18px_40px_-14px_rgba(12,74,110,0.45)] overflow-hidden text-left select-none"
          aria-hidden="true"
        >
          <div className="px-4 py-2.5 bg-sky-50/70 border-b border-sky-100 flex items-center justify-between gap-2">
            <span className="font-display text-xs font-bold text-slate-900">
              November 2026
            </span>
            <span className="text-[10px] font-medium text-sky-700">
              Rotasi Mingguan Aktif
            </span>
          </div>
          <div className="p-3">
            <div className="grid grid-cols-7 gap-1 text-center text-[9px] font-semibold text-slate-400 mb-1">
              {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {MINI_CALENDAR_CELLS.map((cell) => (
                <div
                  key={cell.day}
                  className={`relative rounded-lg border px-1 py-1 text-center ${cell.cls}`}
                >
                  <div className="text-[9px] font-medium opacity-75 tabular-nums leading-none">
                    {cell.day}
                  </div>
                  <div className="text-[10px] font-bold leading-tight mt-0.5">
                    {cell.shift}
                  </div>
                  {cell.ot && (
                    <span className="block text-[7.5px] font-bold text-amber-700 leading-none mt-0.5">
                      +OT
                    </span>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-2.5 pt-2 border-t border-sky-100 flex items-center justify-between text-[10px] text-slate-500">
              <span>Libur Nasional &amp; OT Akhir Pekan</span>
              <span className="font-semibold text-sky-700">Otomatis</span>
            </div>
          </div>
        </div>
      );

    case 'tabel-umk':
      return (
        <div
          className="w-full max-w-[330px] bg-white rounded-2xl border border-white/70 shadow-[0_18px_40px_-14px_rgba(12,74,110,0.45)] overflow-hidden text-left select-none"
          aria-hidden="true"
        >
          <div className="px-3.5 py-2.5 bg-sky-50/60 border-b border-sky-100">
            <div className="h-7 px-2.5 rounded-lg bg-white border border-sky-200 flex items-center gap-2 text-[10.5px] text-slate-400">
              <Search className="w-3 h-3 text-sky-600 shrink-0" />
              <span className="truncate">Cari kota, kabupaten, atau provinsi...</span>
            </div>
          </div>
          <div className="px-3.5 py-1 divide-y divide-sky-100 text-[11px]">
            <div className="py-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-6 h-6 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                  <MapPin className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="font-bold text-sky-900 truncate">Kab. Bekasi</p>
                  <p className="text-[9.5px] text-slate-500">Jawa Barat · Lokasi Aktif</p>
                </div>
              </div>
              <span className="font-mono font-bold text-sky-800 tabular-nums shrink-0">
                Rp 5.558.515
              </span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <div className="min-w-0 pl-8">
                <p className="font-semibold text-slate-900 truncate">DKI Jakarta</p>
                <p className="text-[9.5px] text-slate-500">UMP Provinsi</p>
              </div>
              <span className="font-mono font-semibold text-slate-800 tabular-nums shrink-0">
                Rp 5.396.761
              </span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <div className="min-w-0 pl-8">
                <p className="font-semibold text-slate-900 truncate">Kota Surabaya</p>
                <p className="text-[9.5px] text-slate-500">Jawa Timur · UMK</p>
              </div>
              <span className="font-mono font-semibold text-slate-800 tabular-nums shrink-0">
                Rp 4.961.753
              </span>
            </div>
          </div>
        </div>
      );

    case 'bandingkan-slip':
    default:
      return (
        <div
          className="w-full max-w-[330px] bg-white rounded-2xl border border-white/70 shadow-[0_18px_40px_-14px_rgba(12,74,110,0.45)] overflow-hidden text-left select-none"
          aria-hidden="true"
        >
          <div className="px-4 py-2.5 bg-sky-50/70 border-b border-sky-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <FileSearch className="w-3.5 h-3.5 text-sky-700 shrink-0" />
              <span className="font-display text-xs font-bold text-slate-900">
                GajiKu vs Slip PDF HR
              </span>
            </div>
            <span className="text-[10px] font-semibold text-emerald-700">
              Cek Otomatis
            </span>
          </div>
          <div className="px-4 divide-y divide-sky-100 text-[11px]">
            <div className="py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">Gaji Pokok</p>
                <p className="text-[9.5px] text-slate-500 font-mono tabular-nums">
                  Rp 5.558.515 vs Rp 5.558.515
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 shrink-0">
                <CheckCircle2 className="w-3 h-3" />
                Cocok
              </span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">Total Lembur</p>
                <p className="text-[9.5px] text-slate-500 font-mono tabular-nums">
                  Rp 920.500 vs Rp 890.000
                </p>
              </div>
              <span className="text-[10px] font-bold text-amber-700 font-mono tabular-nums shrink-0">
                +Rp 30.500
              </span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">Potongan PPh 21</p>
                <p className="text-[9.5px] text-slate-500 font-mono tabular-nums">
                  Rp 142.300 vs Rp 142.300
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 shrink-0">
                <CheckCircle2 className="w-3 h-3" />
                Cocok
              </span>
            </div>
          </div>
        </div>
      );
  }
};

export const WelcomeScreenModal: React.FC<WelcomeScreenModalProps> = ({
  isOpen,
  needsSetup = true,
  onContinueToSetup,
}) => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  useScrollLock(isOpen);

  useEffect(() => {
    if (isOpen) {
      setCurrentSlide(0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        setCurrentSlide((prev) => Math.min(HIGHLIGHT_SLIDES.length - 1, prev + 1));
      } else if (event.key === 'ArrowLeft') {
        setCurrentSlide((prev) => Math.max(0, prev - 1));
      } else if (event.key === 'Escape' && !needsSetup) {
        onContinueToSetup();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, needsSetup, onContinueToSetup]);

  if (!isOpen || typeof document === 'undefined') return null;

  const activeSlide = HIGHLIGHT_SLIDES[currentSlide];
  const isFirstSlide = currentSlide === 0;
  const isLastSlide = currentSlide === HIGHLIGHT_SLIDES.length - 1;

  const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    touchStartXRef.current = touch.clientX;
    touchStartYRef.current = touch.clientY;
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const touch = event.changedTouches[0];
    const deltaX = touch.clientX - touchStartXRef.current;
    const deltaY = touch.clientY - touchStartYRef.current;
    touchStartXRef.current = null;
    touchStartYRef.current = null;

    if (Math.abs(deltaX) < 42 || Math.abs(deltaX) <= Math.abs(deltaY)) {
      return;
    }
    if (deltaX < 0) {
      setCurrentSlide((prev) => Math.min(HIGHLIGHT_SLIDES.length - 1, prev + 1));
    } else {
      setCurrentSlide((prev) => Math.max(0, prev - 1));
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 h-[100dvh] bg-[#EAF4FF] sm:p-5 flex items-center justify-center overflow-hidden no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-slide-title"
    >
      <div
        className="w-full h-full sm:max-w-[440px] sm:h-[min(700px,92dvh)] bg-white sm:rounded-[32px] sm:border sm:border-sky-200/80 sm:shadow-[0_24px_60px_-20px_rgba(2,132,199,0.28)] flex flex-col overflow-hidden"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {isFirstSlide ? (
          /* Halaman Paling Depan: Kanvas biru serasi, Logo kiri atas, "Selamat / Datang" besar rata kiri + deskripsi singkat, tombol >>> bulat kanan bawah */
          <div className="relative flex-1 min-h-0 bg-gradient-to-br from-[#1D63FF] via-[#0284C7] to-[#0EA5E9] flex flex-col justify-between overflow-hidden px-6 sm:px-7 pt-7 sm:pt-8 pb-[max(1.625rem,env(safe-area-inset-bottom))] text-white">
            <BlueCardBackdrop variant="hero" />

            {/* Subtle top & bottom white edge gradients so screen blends with white status & navigation bars */}
            <div
              className="pointer-events-none select-none absolute top-0 left-0 right-0 h-12 sm:h-14 bg-gradient-to-b from-white via-white/30 to-transparent z-[5]"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none select-none absolute bottom-0 left-0 right-0 h-12 sm:h-14 bg-gradient-to-t from-white via-white/25 to-transparent z-[5]"
              aria-hidden="true"
            />

            {/* Reference-inspired geometric soft accents harmonized with feature pages */}
            <div
              className="pointer-events-none select-none absolute -top-10 -left-12 w-72 h-24 -rotate-[40deg] rounded-full bg-white/[0.08]"
              aria-hidden="true"
            />
            <svg
              viewBox="0 0 200 200"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="pointer-events-none select-none absolute top-1/2 -right-8 -translate-y-1/2 w-56 h-56 text-white/[0.07]"
              aria-hidden="true"
            >
              <path
                d="M100 0C106 54 146 94 200 100C146 106 106 146 100 200C94 146 54 106 0 100C54 94 94 54 100 0Z"
                fill="currentColor"
              />
            </svg>
            <div
              className="pointer-events-none select-none absolute -bottom-24 -left-20 w-72 h-72 rounded-full bg-white/[0.06]"
              aria-hidden="true"
            />

            <header className="relative z-10 flex items-center justify-between gap-3 shrink-0">
              <BrandLogo size="md" variant="light" />
              <button
                type="button"
                onClick={onContinueToSetup}
                aria-label={needsSetup ? 'Lewati' : 'Tutup'}
                className="w-10 h-10 rounded-full bg-white/12 hover:bg-white/22 border border-white/20 text-white inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </header>

            <div className="relative z-10 flex-1 min-h-0 flex flex-col justify-end pb-1">
              <div className="text-left">
                <h1
                  id="welcome-slide-title"
                  className="font-display text-[52px] sm:text-[62px] font-bold tracking-tight leading-[0.98] text-white"
                >
                  <span className="block">Selamat</span>
                  <span className="block">Datang</span>
                </h1>
                <p className="mt-4 text-[14px] sm:text-[15px] text-sky-50/95 leading-relaxed max-w-[30ch]">
                  {activeSlide.description}
                </p>
              </div>

              <div className="mt-7 pt-3.5 border-t border-white/15 flex items-center justify-between gap-3">
                <div
                  className="flex items-center gap-0.5"
                  role="tablist"
                  aria-label="Pilih halaman sambutan"
                >
                  {HIGHLIGHT_SLIDES.map((slide, index) => {
                    const isActive = index === currentSlide;
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        aria-label={slide.eyebrow}
                        onClick={() => setCurrentSlide(index)}
                        className="min-h-[40px] px-1 flex items-center justify-center cursor-pointer"
                      >
                        <span
                          className={`block h-2 rounded-full transition-all duration-150 ${
                            isActive
                              ? 'w-5 bg-white'
                              : 'w-2 bg-white/40 hover:bg-white/65'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setCurrentSlide(1)}
                  aria-label="Fitur berikutnya"
                  className="w-11 h-11 rounded-full bg-sky-50 hover:bg-white border border-white/80 text-sky-700 shadow-[0_8px_20px_-6px_rgba(12,74,110,0.35)] inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                >
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Halaman Penjelasan Fitur (Slide 2–7): Tetap gelombang biru serasi di atas + pratinjau UI fitur + penjelasan bersih di bawah */
          <>
            <div className="relative flex-[1.18] min-h-0 bg-gradient-to-br from-[#1D63FF] via-[#0284C7] to-[#0EA5E9] flex flex-col justify-between overflow-hidden">
              <BlueCardBackdrop variant="hero" />

              {/* Subtle top white edge gradient to blend smoothly with white status bar */}
              <div
                className="pointer-events-none select-none absolute top-0 left-0 right-0 h-12 sm:h-14 bg-gradient-to-b from-white via-white/30 to-transparent z-[5]"
                aria-hidden="true"
              />

              {/* Harmonized subtle organic motif */}
              <svg
                viewBox="0 0 320 180"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="absolute -top-6 -right-8 w-56 h-40 text-white/10 pointer-events-none select-none"
                aria-hidden="true"
              >
                <circle cx="240" cy="48" r="78" fill="currentColor" />
              </svg>

              <header className="relative z-10 px-5 sm:px-6 pt-6 sm:pt-7 flex items-center justify-between gap-3 shrink-0">
                <BrandLogo size="sm" variant="light" />
                <button
                  type="button"
                  onClick={onContinueToSetup}
                  aria-label={needsSetup ? 'Lewati' : 'Tutup'}
                  className="w-10 h-10 rounded-full bg-white/12 hover:bg-white/22 border border-white/20 text-white inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </header>

              <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center px-5 sm:px-7 pb-8 sm:pb-10">
                <InAppVisualPreview slideId={activeSlide.id} />
              </div>

              {/* Smooth Curved Wave Divider */}
              <svg
                viewBox="0 0 1440 160"
                preserveAspectRatio="none"
                className="absolute bottom-0 left-0 right-0 w-full h-9 sm:h-11 pointer-events-none"
                aria-hidden="true"
              >
                <path
                  d="M0,48 C360,152 1080,0 1440,84 L1440,160 L0,160 Z"
                  fill="#FFFFFF"
                />
              </svg>
            </div>

            <div className="relative flex-[0.92] min-h-0 bg-gradient-to-b from-white via-[#F5FAFF]/55 to-white flex flex-col justify-between px-6 sm:px-8 pt-1 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <div
                className="pointer-events-none select-none absolute bottom-0 left-0 right-0 h-8 bg-gradient-to-t from-white via-white/85 to-transparent z-[5]"
                aria-hidden="true"
              />
              <div className="relative z-10 my-auto text-center">
                <p className="inline-flex items-center justify-center gap-1.5 text-[11.5px] font-semibold tracking-wide text-sky-700">
                  <Sparkles className="w-3 h-3 text-sky-600" />
                  <span>{activeSlide.eyebrow}</span>
                </p>
                <h1
                  id="welcome-slide-title"
                  className="mt-1.5 font-display text-[20px] sm:text-[23px] font-bold text-slate-900 tracking-tight leading-snug text-balance"
                >
                  {activeSlide.title}
                </h1>
                <p className="mt-2 text-[13px] sm:text-sm text-slate-600 leading-relaxed max-w-[38ch] mx-auto">
                  {activeSlide.description}
                </p>
              </div>

              <div className="relative z-10 shrink-0 pt-2.5">
                {isLastSlide ? (
                  <div className="flex flex-col items-center">
                    <button
                      type="button"
                      onClick={onContinueToSetup}
                      className="w-full min-h-[46px] sm:min-h-[48px] px-6 rounded-full bg-gradient-to-r from-[#1D63FF] via-[#0284C7] to-[#0EA5E9] hover:opacity-95 text-white text-[14.5px] sm:text-[15px] font-semibold shadow-[0_10px_24px_-8px_rgba(2,132,199,0.55)] inline-flex items-center justify-center gap-2 transition-opacity whitespace-nowrap cursor-pointer"
                    >
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Masuk ke Aplikasi</span>
                    </button>

                    <div className="mt-2.5 flex items-center justify-center gap-1" aria-label="Navigasi fitur">
                      {HIGHLIGHT_SLIDES.map((slide, index) => (
                        <button
                          key={slide.id}
                          type="button"
                          aria-label={slide.eyebrow}
                          onClick={() => setCurrentSlide(index)}
                          className="p-1 cursor-pointer"
                        >
                          <span
                            className={`block h-1.5 rounded-full transition-all duration-150 ${
                              index === currentSlide
                                ? 'w-5 bg-sky-600'
                                : 'w-1.5 bg-sky-200 hover:bg-sky-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="flex items-center gap-0.5"
                      role="tablist"
                      aria-label="Pilih sorotan fitur"
                    >
                      {HIGHLIGHT_SLIDES.map((slide, index) => {
                        const isActive = index === currentSlide;
                        return (
                          <button
                            key={slide.id}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            aria-label={slide.eyebrow}
                            onClick={() => setCurrentSlide(index)}
                            className="min-h-[40px] px-1 flex items-center justify-center cursor-pointer"
                          >
                            <span
                              className={`block h-2 rounded-full transition-all duration-150 ${
                                isActive
                                  ? 'w-5 bg-sky-600'
                                  : 'w-2 bg-sky-200 hover:bg-sky-300'
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setCurrentSlide((prev) => Math.max(0, prev - 1))}
                        aria-label="Halaman sebelumnya"
                        className="w-11 h-11 rounded-full border border-sky-200 bg-white hover:bg-sky-50 text-slate-600 inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <ArrowLeft className="w-4.5 h-4.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCurrentSlide((prev) =>
                            Math.min(HIGHLIGHT_SLIDES.length - 1, prev + 1)
                          )
                        }
                        aria-label="Fitur berikutnya"
                        className="w-11 h-11 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200/80 text-sky-700 inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <ArrowRight className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
};
