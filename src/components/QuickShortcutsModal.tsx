import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  QuickShortcutIconKey,
  QuickShortcutItem,
  QuickShortcutLayout,
  QuickShortcutsConfig,
} from '../types/income';
import {
  DEFAULT_QUICK_SHORTCUTS_CONFIG,
  SHORTCUT_CATALOG,
  SHORTCUT_ICON_LIST,
  SHORTCUT_ICON_MAP,
  SHORTCUT_LAYOUT_OPTIONS,
  SHORTCUT_TARGET_PRESETS,
  describeShortcutTarget,
} from '../data/shortcutsCatalog';
import { useScrollLock } from '../hooks/useScrollLock';
import { ThemedSelect } from './ThemedSelect';

interface QuickShortcutsModalProps {
  isOpen: boolean;
  config: QuickShortcutsConfig;
  onClose: () => void;
  onSave: (next: QuickShortcutsConfig) => void;
}

const LayoutSchematic: React.FC<{ layout: QuickShortcutLayout; active: boolean }> = ({
  layout,
  active,
}) => {
  const blockCls = active ? 'bg-sky-500/80' : 'bg-slate-300';
  if (layout === 'grid_4') {
    return (
      <div className="grid grid-cols-4 gap-1 w-10 h-6" aria-hidden="true">
        {Array.from({ length: 8 }).map((_, idx) => (
          <span key={idx} className={`rounded-[3px] ${blockCls}`} />
        ))}
      </div>
    );
  }
  if (layout === 'grid_3') {
    return (
      <div className="grid grid-cols-3 gap-1 w-10 h-6" aria-hidden="true">
        {Array.from({ length: 6 }).map((_, idx) => (
          <span key={idx} className={`rounded-[3px] ${blockCls}`} />
        ))}
      </div>
    );
  }
  if (layout === 'cards_2') {
    return (
      <div className="grid grid-cols-2 gap-1 w-10 h-6" aria-hidden="true">
        {Array.from({ length: 4 }).map((_, idx) => (
          <span key={idx} className={`rounded-[3px] ${blockCls}`} />
        ))}
      </div>
    );
  }
  return (
    <div className="flex flex-col justify-between gap-1 w-10 h-6" aria-hidden="true">
      {Array.from({ length: 3 }).map((_, idx) => (
        <span key={idx} className={`h-1.5 w-full rounded-[2px] ${blockCls}`} />
      ))}
    </div>
  );
};

export const QuickShortcutsModal: React.FC<QuickShortcutsModalProps> = ({
  isOpen,
  config,
  onClose,
  onSave,
}) => {
  const [draftLayout, setDraftLayout] = useState<QuickShortcutLayout>(config.layout);
  const [draftItems, setDraftItems] = useState<QuickShortcutItem[]>(config.items);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [addSectionTab, setAddSectionTab] = useState<'catalog' | 'custom'>('catalog');
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  // Form Buat Pintasan Kustom
  const [customLabel, setCustomLabel] = useState('');
  const [customDescription, setCustomDescription] = useState('');
  const [customTargetKey, setCustomTargetKey] = useState<string>(
    SHORTCUT_TARGET_PRESETS[0].key
  );
  const [customIcon, setCustomIcon] = useState<QuickShortcutIconKey>(
    SHORTCUT_TARGET_PRESETS[0].defaultIcon
  );
  const [iconManuallyPicked, setIconManuallyPicked] = useState(false);

  useScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    setDraftLayout(config.layout);
    setDraftItems(config.items.map((item) => ({ ...item })));
    setEditingItemId(null);
    setDraggedIndex(null);
    setCustomLabel('');
    setCustomDescription('');
    setCustomTargetKey(SHORTCUT_TARGET_PRESETS[0].key);
    setCustomIcon(SHORTCUT_TARGET_PRESETS[0].defaultIcon);
    setIconManuallyPicked(false);
  }, [isOpen, config]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const moveItem = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= draftItems.length || fromIndex === toIndex) return;
    setDraftItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const handleUpdateItem = (
    id: string,
    patch: Partial<Pick<QuickShortcutItem, 'label' | 'description' | 'icon'>>
  ) => {
    setDraftItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleRemoveItem = (id: string) => {
    setDraftItems((prev) => prev.filter((item) => item.id !== id));
    if (editingItemId === id) setEditingItemId(null);
  };

  const isCatalogActive = (cat: QuickShortcutItem) =>
    draftItems.some(
      (item) =>
        item.id === cat.id ||
        (!item.isCustom &&
          item.actionType === cat.actionType &&
          item.tab === cat.tab &&
          item.targetId === cat.targetId)
    );

  const handleToggleCatalogItem = (cat: QuickShortcutItem) => {
    if (isCatalogActive(cat)) {
      setDraftItems((prev) =>
        prev.filter(
          (item) =>
            !(
              item.id === cat.id ||
              (!item.isCustom &&
                item.actionType === cat.actionType &&
                item.tab === cat.tab &&
                item.targetId === cat.targetId)
            )
        )
      );
    } else {
      setDraftItems((prev) => [...prev, { ...cat }]);
    }
  };

  const handleTargetPresetChange = (nextKey: string) => {
    setCustomTargetKey(nextKey);
    const preset = SHORTCUT_TARGET_PRESETS.find((p) => p.key === nextKey);
    if (preset && !iconManuallyPicked) {
      setCustomIcon(preset.defaultIcon);
    }
  };

  const handleCreateCustomShortcut = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = customLabel.trim();
    if (!cleanLabel) return;
    const preset =
      SHORTCUT_TARGET_PRESETS.find((p) => p.key === customTargetKey) ??
      SHORTCUT_TARGET_PRESETS[0];

    const newItem: QuickShortcutItem = {
      id: `sc-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: cleanLabel.slice(0, 32),
      description: customDescription.trim().slice(0, 70) || preset.label,
      icon: customIcon,
      actionType: preset.actionType,
      tab: preset.tab,
      targetId: preset.targetId,
      isCustom: true,
    };

    setDraftItems((prev) => [...prev, newItem]);
    setCustomLabel('');
    setCustomDescription('');
    setIconManuallyPicked(false);
  };

  const handleResetDefault = () => {
    setDraftLayout(DEFAULT_QUICK_SHORTCUTS_CONFIG.layout);
    setDraftItems(DEFAULT_QUICK_SHORTCUTS_CONFIG.items.map((item) => ({ ...item })));
    setEditingItemId(null);
  };

  const handleSaveAndClose = () => {
    const cleaned = draftItems.map((item) => ({
      ...item,
      label: item.label.trim() || 'Pintasan',
      description: item.description?.trim() || undefined,
    }));
    onSave({
      layout: draftLayout,
      items: cleaned,
    });
    onClose();
  };

  const targetSelectOptions = SHORTCUT_TARGET_PRESETS.map((p) => ({
    value: p.key,
    label: p.label,
  }));

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-shortcuts-modal-title"
    >
      {/* Dimmed Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Container */}
      <div className="relative w-full max-w-2xl max-h-[92vh] sm:max-h-[88vh] bg-white border border-sky-200/80 shadow-xl rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
        <div
          aria-hidden="true"
          className="sm:hidden w-10 h-1 bg-slate-300 rounded-full mx-auto mt-2.5 shrink-0"
        />

        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-sky-100 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id="quick-shortcuts-modal-title"
              className="font-display text-base font-bold text-slate-900"
            >
              Atur Kartu Pintasan Cepat
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ubah tata letak tampilan, atur urutan, pilih fitur, atau buat pintasan baru
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan pintasan"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {/* 1. Pilih Tata Letak */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-800">
              1. Tata Letak Kartu
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {SHORTCUT_LAYOUT_OPTIONS.map((opt) => {
                const isSelected = draftLayout === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDraftLayout(opt.value)}
                    aria-pressed={isSelected}
                    className={`flex flex-col items-start gap-2 p-3 rounded-xl border text-left transition-colors ${
                      isSelected
                        ? 'bg-sky-50/85 border-sky-500 text-sky-900'
                        : 'bg-white border-sky-200/75 hover:bg-sky-50/40 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full gap-2">
                      <LayoutSchematic layout={opt.value} active={isSelected} />
                      {isSelected && (
                        <Check className="w-4 h-4 text-sky-600 shrink-0" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-semibold leading-snug">
                        {opt.label}
                      </p>
                      <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
                        {opt.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Urutan & Daftar Pintasan Aktif */}
          <section className="pt-5 border-t border-sky-100 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-800">
                2. Urutan Pintasan Aktif ({draftItems.length})
              </h3>
              <span className="text-[11px] text-slate-400">
                Tarik atau tekan panah untuk mengubah urutan
              </span>
            </div>

            {draftItems.length === 0 ? (
              <div className="py-6 px-4 border border-dashed border-sky-200 rounded-xl text-center text-xs text-slate-500">
                Belum ada pintasan yang dipilih. Pilih fitur atau buat pintasan baru di bagian bawah.
              </div>
            ) : (
              <div className="divide-y divide-sky-100 border border-sky-200/75 rounded-xl overflow-hidden bg-white">
                {draftItems.map((item, idx) => {
                  const Icon = SHORTCUT_ICON_MAP[item.icon] ?? SHORTCUT_ICON_MAP.star;
                  const isEditingThis = editingItemId === item.id;
                  const isDragged = draggedIndex === idx;

                  return (
                    <div
                      key={item.id}
                      draggable
                      onDragStart={() => setDraggedIndex(idx)}
                      onDragOver={(e) => {
                        e.preventDefault();
                      }}
                      onDrop={() => {
                        if (draggedIndex !== null && draggedIndex !== idx) {
                          moveItem(draggedIndex, idx);
                        }
                        setDraggedIndex(null);
                      }}
                      onDragEnd={() => setDraggedIndex(null)}
                      className={`transition-colors ${
                        isDragged ? 'bg-sky-50/90 opacity-70' : 'bg-white'
                      }`}
                    >
                      <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <span
                            title="Seret untuk urutkan"
                            className="hidden sm:inline-flex items-center justify-center text-slate-300 hover:text-slate-500 cursor-grab active:cursor-grabbing shrink-0"
                          >
                            <GripVertical className="w-4 h-4" />
                          </span>

                          <span className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200/75 flex items-center justify-center text-sky-700 shrink-0">
                            <Icon className="w-4 h-4" />
                          </span>

                          <div className="min-w-0 flex-1">
                            <p className="text-xs sm:text-[13px] font-semibold text-slate-900 truncate">
                              {item.label}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {describeShortcutTarget(item)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveItem(idx, idx - 1)}
                            disabled={idx === 0}
                            aria-label={`Geser ${item.label} ke atas`}
                            title="Geser naik"
                            className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center text-slate-500 hover:text-sky-700 hover:bg-sky-50 disabled:opacity-30 disabled:pointer-events-none rounded-lg transition-colors"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => moveItem(idx, idx + 1)}
                            disabled={idx === draftItems.length - 1}
                            aria-label={`Geser ${item.label} ke bawah`}
                            title="Geser turun"
                            className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center text-slate-500 hover:text-sky-700 hover:bg-sky-50 disabled:opacity-30 disabled:pointer-events-none rounded-lg transition-colors"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setEditingItemId((curr) =>
                                curr === item.id ? null : item.id
                              )
                            }
                            aria-label={`Ubah nama atau ikon ${item.label}`}
                            title="Ubah nama & ikon"
                            className={`min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg transition-colors ${
                              isEditingThis
                                ? 'bg-sky-100 text-sky-800'
                                : 'text-slate-500 hover:text-sky-700 hover:bg-sky-50'
                            }`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            aria-label={`Hapus ${item.label}`}
                            title="Hapus dari beranda"
                            className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Inline Edit Label & Ikon */}
                      {isEditingThis && (
                        <div className="px-3.5 pb-3.5 pt-2 bg-sky-50/45 border-t border-sky-100 space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Nama Pintasan
                              </label>
                              <input
                                type="text"
                                maxLength={32}
                                value={item.label}
                                onChange={(e) =>
                                  handleUpdateItem(item.id, {
                                    label: e.target.value,
                                  })
                                }
                                placeholder="Nama pintasan"
                                className="w-full h-9 px-3 text-xs bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-500"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Keterangan Singkat
                              </label>
                              <input
                                type="text"
                                maxLength={70}
                                value={item.description ?? ''}
                                onChange={(e) =>
                                  handleUpdateItem(item.id, {
                                    description: e.target.value,
                                  })
                                }
                                placeholder="Keterangan singkat (opsional)"
                                className="w-full h-9 px-3 text-xs bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-500"
                              />
                            </div>
                          </div>

                          <div>
                            <p className="text-[11px] font-medium text-slate-600 mb-1.5">
                              Pilih Ikon
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {SHORTCUT_ICON_LIST.map((iconOpt) => {
                                const IconComp = SHORTCUT_ICON_MAP[iconOpt.key];
                                const active = item.icon === iconOpt.key;
                                return (
                                  <button
                                    key={iconOpt.key}
                                    type="button"
                                    onClick={() =>
                                      handleUpdateItem(item.id, {
                                        icon: iconOpt.key,
                                      })
                                    }
                                    title={iconOpt.label}
                                    aria-label={iconOpt.label}
                                    className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors ${
                                      active
                                        ? 'bg-sky-600 text-white border-sky-600'
                                        : 'bg-white text-slate-600 border-sky-200/80 hover:bg-sky-50'
                                    }`}
                                  >
                                    <IconComp className="w-4 h-4" />
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => setEditingItemId(null)}
                              className="px-3 py-1.5 text-xs font-semibold text-sky-800 bg-white hover:bg-sky-50 border border-sky-200 rounded-lg transition-colors"
                            >
                              Selesai Ubah
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. Tambah / Buat Pintasan */}
          <section className="pt-5 border-t border-sky-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-800">
                3. Tambah atau Buat Pintasan
              </h3>

              <div className="flex items-center gap-1 p-1 bg-sky-100/70 rounded-xl">
                <button
                  type="button"
                  onClick={() => setAddSectionTab('catalog')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    addSectionTab === 'catalog'
                      ? 'bg-white text-sky-900 font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pilih Fitur ({SHORTCUT_CATALOG.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAddSectionTab('custom')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    addSectionTab === 'custom'
                      ? 'bg-white text-sky-900 font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Buat Pintasan Baru
                </button>
              </div>
            </div>

            {addSectionTab === 'catalog' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SHORTCUT_CATALOG.map((cat) => {
                  const Icon = SHORTCUT_ICON_MAP[cat.icon] ?? SHORTCUT_ICON_MAP.star;
                  const active = isCatalogActive(cat);

                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleToggleCatalogItem(cat)}
                      aria-pressed={active}
                      className={`flex items-center justify-between gap-2.5 p-2.5 rounded-xl border text-left transition-colors ${
                        active
                          ? 'bg-sky-50/75 border-sky-300 text-sky-950'
                          : 'bg-white border-sky-200/70 hover:bg-sky-50/40 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-sky-600 text-white border-sky-600'
                              : 'bg-sky-50 text-sky-700 border-sky-200/80'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">
                            {cat.label}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {cat.description}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`text-[11px] font-semibold shrink-0 px-2 py-1 rounded-lg ${
                          active
                            ? 'text-sky-700 bg-white border border-sky-200'
                            : 'text-slate-500'
                        }`}
                      >
                        {active ? 'Dipasang' : '+ Tambah'}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <form
                onSubmit={handleCreateCustomShortcut}
                className="p-4 bg-sky-50/55 rounded-xl space-y-3.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Nama Kartu Pintasan
                    </label>
                    <input
                      type="text"
                      maxLength={32}
                      value={customLabel}
                      onChange={(e) => setCustomLabel(e.target.value)}
                      placeholder="Contoh: Audit Slip HR"
                      className="w-full h-9 px-3 text-xs bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Tujuan Saat Diklik
                    </label>
                    <ThemedSelect
                      ariaLabel="Tujuan pintasan baru"
                      popupTitle="Pilih Halaman atau Aksi Pintasan"
                      value={customTargetKey}
                      options={targetSelectOptions}
                      onChange={handleTargetPresetChange}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Keterangan Singkat (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={70}
                    value={customDescription}
                    onChange={(e) => setCustomDescription(e.target.value)}
                    placeholder="Tampil pada tata letak Kartu 2 Kolom dan Daftar"
                    className="w-full h-9 px-3 text-xs bg-white border border-sky-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <p className="text-[11px] font-medium text-slate-600 mb-1.5">
                    Pilih Ikon Pintasan
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {SHORTCUT_ICON_LIST.map((iconOpt) => {
                      const IconComp = SHORTCUT_ICON_MAP[iconOpt.key];
                      const active = customIcon === iconOpt.key;
                      return (
                        <button
                          key={iconOpt.key}
                          type="button"
                          onClick={() => {
                            setCustomIcon(iconOpt.key);
                            setIconManuallyPicked(true);
                          }}
                          title={iconOpt.label}
                          aria-label={iconOpt.label}
                          className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors ${
                            active
                              ? 'bg-sky-600 text-white border-sky-600'
                              : 'bg-white text-slate-600 border-sky-200/80 hover:bg-sky-50'
                          }`}
                        >
                          <IconComp className="w-4 h-4" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={!customLabel.trim()}
                    className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Buat &amp; Tambahkan ke Daftar</span>
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-sky-100 bg-sky-50/40 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleResetDefault}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-white rounded-xl transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Default</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSaveAndClose}
              className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors shadow-xs whitespace-nowrap"
            >
              Simpan Perubahan
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
