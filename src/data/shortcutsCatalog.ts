import React from 'react';
import {
  BookmarkPlus,
  Briefcase,
  Calculator,
  Calendar,
  CalendarRange,
  Clock,
  EyeOff,
  FileText,
  Gift,
  Receipt,
  Scale,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  TableProperties,
  TrendingUp,
  UserCheck,
  Wallet,
} from 'lucide-react';
import {
  QuickShortcutActionType,
  QuickShortcutIconKey,
  QuickShortcutItem,
  QuickShortcutLayout,
  QuickShortcutsConfig,
} from '../types/income';

export const SHORTCUT_ICON_MAP: Record<
  QuickShortcutIconKey,
  React.ComponentType<{ className?: string }>
> = {
  clock: Clock,
  calculator: Calculator,
  gift: Gift,
  calendar: Calendar,
  table: TableProperties,
  history: CalendarRange,
  sliders: SlidersHorizontal,
  settings: Settings,
  scale: Scale,
  file_text: FileText,
  bookmark: BookmarkPlus,
  wallet: Wallet,
  receipt: Receipt,
  eye: EyeOff,
  user_check: UserCheck,
  briefcase: Briefcase,
  shield: ShieldCheck,
  trending_up: TrendingUp,
  star: Star,
};

export const SHORTCUT_ICON_LIST: {
  key: QuickShortcutIconKey;
  label: string;
}[] = [
  { key: 'clock', label: 'Jam / Lembur' },
  { key: 'calculator', label: 'Kalkulator' },
  { key: 'gift', label: 'Hadiah / THR' },
  { key: 'calendar', label: 'Kalender' },
  { key: 'table', label: 'Tabel UMK' },
  { key: 'history', label: 'Riwayat' },
  { key: 'sliders', label: 'Kelola Data' },
  { key: 'settings', label: 'Pengaturan' },
  { key: 'scale', label: 'Bandingkan' },
  { key: 'file_text', label: 'Slip PDF' },
  { key: 'bookmark', label: 'Simpan' },
  { key: 'wallet', label: 'Dompet / Gaji' },
  { key: 'receipt', label: 'Potongan' },
  { key: 'eye', label: 'Privasi' },
  { key: 'user_check', label: 'Profil' },
  { key: 'briefcase', label: 'Kerja' },
  { key: 'shield', label: 'Keamanan' },
  { key: 'trending_up', label: 'Grafik' },
  { key: 'star', label: 'Favorit' },
];

export const SHORTCUT_LAYOUT_OPTIONS: {
  value: QuickShortcutLayout;
  label: string;
  subtitle: string;
}[] = [
  {
    value: 'grid_4',
    label: 'Grid 4 Kolom',
    subtitle: 'Ikon ringkas ala m-Banking (4 per baris di HP)',
  },
  {
    value: 'grid_3',
    label: 'Grid 3 Kolom',
    subtitle: 'Ikon lebih besar & label lebih lega',
  },
  {
    value: 'cards_2',
    label: 'Kartu 2 Kolom',
    subtitle: 'Kartu horizontal dengan ikon & keterangan',
  },
  {
    value: 'list',
    label: 'Daftar Rapi',
    subtitle: 'Baris daftar jelas dengan penjelasan fungsi',
  },
];

export const SHORTCUT_CATALOG: QuickShortcutItem[] = [
  {
    id: 'sc-kelola',
    label: 'Kelola Data',
    description: 'Edit gaji pokok, tunjangan & periode aktif',
    icon: 'sliders',
    actionType: 'navigate',
    tab: 'pemasukan',
  },
  {
    id: 'sc-lembur',
    label: 'Lembur',
    description: 'Catat & hitung jam lembur PP 35/2021',
    icon: 'clock',
    actionType: 'navigate',
    tab: 'lembur',
  },
  {
    id: 'sc-riwayat',
    label: 'Riwayat Gaji',
    description: 'Arsip mutasi gaji & grafik bulanan',
    icon: 'history',
    actionType: 'navigate',
    tab: 'riwayat',
  },
  {
    id: 'sc-shift',
    label: 'Kalender Shift',
    description: 'Jadwal shift mingguan & hari libur nasional',
    icon: 'calendar',
    actionType: 'navigate',
    tab: 'kalender',
  },
  {
    id: 'sc-umk',
    label: 'Tabel UMK',
    description: 'Daftar acuan resmi UMK & UMP Indonesia',
    icon: 'table',
    actionType: 'navigate',
    tab: 'umk',
  },
  {
    id: 'sc-bandingkan',
    label: 'Bandingkan Slip HR',
    description: 'Bandingkan slip aplikasi vs PDF slip HR',
    icon: 'scale',
    actionType: 'navigate',
    tab: 'bandingkan',
  },
  {
    id: 'sc-setup-profil',
    label: 'Profil',
    description: 'Atur identitas karyawan & data pada slip gaji',
    icon: 'user_check',
    actionType: 'navigate',
    tab: 'app_settings',
    targetId: 'settings-group-btn-profile',
  },
  {
    id: 'sc-pengaturan',
    label: 'Pengaturan',
    description: 'Privasi, tarif lembur, PIN & cadangan data',
    icon: 'settings',
    actionType: 'navigate',
    tab: 'app_settings',
  },
  {
    id: 'sc-simulasi',
    label: 'Simulasi',
    description: 'Simulasi skenario gaji & take-home pay',
    icon: 'calculator',
    actionType: 'navigate',
    tab: 'simulasi',
  },
  {
    id: 'sc-thr-pkwt',
    label: 'THR & PKWT',
    description: 'Kalkulator THR keagamaan & kompensasi PKWT',
    icon: 'gift',
    actionType: 'navigate',
    tab: 'simulasi',
    targetId: 'sim-thr-heading',
  },
  {
    id: 'sc-potongan',
    label: 'Potongan & PPh',
    description: 'Atur BPJS, potongan absensi & status PTKP',
    icon: 'receipt',
    actionType: 'navigate',
    tab: 'potongan',
    targetId: 'kelola-sec-potongan',
  },
  {
    id: 'sc-cetak-slip',
    label: 'Cetak Slip PDF',
    description: 'Pratinjau & unduh slip gaji resmi (PDF)',
    icon: 'file_text',
    actionType: 'open_payslip',
  },
  {
    id: 'sc-simpan-bulan',
    label: 'Simpan Periode',
    description: 'Simpan rekap gaji bulan ini ke riwayat',
    icon: 'bookmark',
    actionType: 'save_month',
  },
  {
    id: 'sc-privasi',
    label: 'Mode Privasi',
    description: 'Tampilkan atau sembunyikan nominal gaji',
    icon: 'eye',
    actionType: 'toggle_privacy',
  },
];

export const DEFAULT_QUICK_SHORTCUTS_CONFIG: QuickShortcutsConfig = {
  layout: 'grid_4',
  items: SHORTCUT_CATALOG.slice(0, 8),
};

export interface ShortcutTargetPreset {
  key: string;
  label: string;
  defaultIcon: QuickShortcutIconKey;
  actionType: QuickShortcutActionType;
  tab?: QuickShortcutItem['tab'];
  targetId?: string;
}

export const SHORTCUT_TARGET_PRESETS: ShortcutTargetPreset[] = [
  { key: 'nav:lembur', label: 'Halaman Input Data Lemburan', defaultIcon: 'clock', actionType: 'navigate', tab: 'lembur' },
  { key: 'nav:bandingkan', label: 'Halaman Bandingkan Slip HR (PDF)', defaultIcon: 'scale', actionType: 'navigate', tab: 'bandingkan' },
  { key: 'nav:pemasukan', label: 'Halaman Kelola Gaji & Pemasukan', defaultIcon: 'wallet', actionType: 'navigate', tab: 'pemasukan' },
  { key: 'nav:potongan', label: 'Bagian Potongan, Absensi & PPh 21', defaultIcon: 'receipt', actionType: 'navigate', tab: 'potongan', targetId: 'kelola-sec-potongan' },
  { key: 'nav:kalender', label: 'Kalender Shift & Tanggal Merah', defaultIcon: 'calendar', actionType: 'navigate', tab: 'kalender' },
  { key: 'nav:simulasi', label: 'Halaman Simulasi Gaji', defaultIcon: 'calculator', actionType: 'navigate', tab: 'simulasi' },
  { key: 'nav:thr_pkwt', label: 'Kalkulator THR & Bonus PKWT', defaultIcon: 'gift', actionType: 'navigate', tab: 'simulasi', targetId: 'sim-thr-heading' },
  { key: 'nav:umk', label: 'Tabel Daftar UMK & UMP Resmi', defaultIcon: 'table', actionType: 'navigate', tab: 'umk' },
  { key: 'nav:riwayat', label: 'Halaman Riwayat Gaji Bulanan', defaultIcon: 'history', actionType: 'navigate', tab: 'riwayat' },
  { key: 'nav:app_settings', label: 'Halaman Pengaturan Aplikasi', defaultIcon: 'settings', actionType: 'navigate', tab: 'app_settings' },
  { key: 'nav:app_settings_profile', label: 'Pengaturan: Profil Karyawan', defaultIcon: 'user_check', actionType: 'navigate', tab: 'app_settings', targetId: 'settings-group-btn-profile' },
  { key: 'act:open_payslip', label: 'Aksi: Buka Pratinjau & Cetak Slip PDF', defaultIcon: 'file_text', actionType: 'open_payslip' },
  { key: 'act:save_month', label: 'Aksi: Simpan & Tutup Periode Bulan Ini', defaultIcon: 'bookmark', actionType: 'save_month' },
  { key: 'act:toggle_privacy', label: 'Aksi: Sembunyikan / Tampilkan Nominal', defaultIcon: 'eye', actionType: 'toggle_privacy' },
  { key: 'act:open_setup', label: 'Aksi: Buka Setup Profil, Lokasi & Shift', defaultIcon: 'user_check', actionType: 'open_setup' },
];

export function describeShortcutTarget(item: QuickShortcutItem): string {
  const matched = SHORTCUT_TARGET_PRESETS.find(
    (p) =>
      p.actionType === item.actionType &&
      p.tab === item.tab &&
      p.targetId === item.targetId
  );
  if (matched) return matched.label;
  if (item.actionType === 'open_payslip') return 'Buka Slip Gaji PDF';
  if (item.actionType === 'save_month') return 'Simpan Periode Bulan Ini';
  if (item.actionType === 'toggle_privacy') return 'Mode Privasi Nominal';
  if (item.actionType === 'open_setup') return 'Setup Profil & Lokasi';
  return 'Buka Halaman';
}

export function sanitizeQuickShortcutsConfig(
  raw?: Partial<QuickShortcutsConfig> | null
): QuickShortcutsConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      layout: DEFAULT_QUICK_SHORTCUTS_CONFIG.layout,
      items: DEFAULT_QUICK_SHORTCUTS_CONFIG.items.map((item) => ({ ...item })),
    };
  }

  const validLayouts: QuickShortcutLayout[] = ['grid_4', 'grid_3', 'cards_2', 'list'];
  const layout: QuickShortcutLayout = validLayouts.includes(
    raw.layout as QuickShortcutLayout
  )
    ? (raw.layout as QuickShortcutLayout)
    : 'grid_4';

  if (!Array.isArray(raw.items)) {
    return {
      layout,
      items: DEFAULT_QUICK_SHORTCUTS_CONFIG.items.map((item) => ({ ...item })),
    };
  }

  const validItems: QuickShortcutItem[] = raw.items
    .filter((entry): entry is QuickShortcutItem => {
      if (!entry || typeof entry !== 'object') return false;
      if (typeof entry.id !== 'string' || typeof entry.label !== 'string') {
        return false;
      }
      return entry.label.trim().length > 0;
    })
    .map((entry) => {
      const iconKey: QuickShortcutIconKey =
        entry.icon && entry.icon in SHORTCUT_ICON_MAP ? entry.icon : 'star';
      const isLegacyProfileSetup =
        entry.id === 'sc-setup-profil' &&
        !entry.isCustom &&
        (entry.actionType === 'open_setup' ||
          entry.label.trim() === 'Profil & Lokasi');

      if (isLegacyProfileSetup) {
        return {
          id: entry.id,
          label:
            entry.label.trim() === 'Profil & Lokasi'
              ? 'Profil'
              : entry.label.trim().slice(0, 32),
          description:
            !entry.description ||
            entry.description.trim() ===
              'Atur identitas karyawan, UMK & shift saat ini'
              ? 'Atur identitas karyawan & data pada slip gaji'
              : entry.description.trim().slice(0, 70),
          icon: iconKey,
          actionType: 'navigate' as QuickShortcutActionType,
          tab: 'app_settings' as QuickShortcutItem['tab'],
          targetId: 'settings-group-btn-profile',
          isCustom: false,
        };
      }

      const actionType: QuickShortcutActionType =
        entry.actionType === 'open_payslip' ||
        entry.actionType === 'save_month' ||
        entry.actionType === 'toggle_privacy' ||
        entry.actionType === 'open_setup'
          ? entry.actionType
          : 'navigate';
      return {
        id: entry.id,
        label: entry.label.trim().slice(0, 32),
        description:
          typeof entry.description === 'string'
            ? entry.description.trim().slice(0, 70)
            : undefined,
        icon: iconKey,
        actionType,
        tab: entry.tab,
        targetId: entry.targetId,
        isCustom: Boolean(entry.isCustom),
      };
    });

  return {
    layout,
    items: validItems,
  };
}
