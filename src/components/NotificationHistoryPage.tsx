import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BellOff,
  CalendarClock,
  CalendarRange,
  CheckCheck,
  Clock,
  Trash2,
  X,
} from 'lucide-react';
import { AppTab } from '../types/income';
import { useScrollLock } from '../hooks/useScrollLock';
import {
  NotificationHistoryCategory,
  NotificationHistoryEntry,
} from '../utils/reminderNotifications';

interface NotificationHistoryPageProps {
  isOpen: boolean;
  history: NotificationHistoryEntry[];
  onClose: () => void;
  onNavigateTab: (tab: AppTab) => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
}

type HistoryFilter = 'all' | 'unread' | 'overtime' | 'cutoff';

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function formatTriggeredTimestamp(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');

  const isSameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();

  if (isSameDay) {
    return `Hari ini, ${hh}.${mm}`;
  }

  const yesterday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 1
  );
  const isYesterday =
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate();

  if (isYesterday) {
    return `Kemarin, ${hh}.${mm}`;
  }

  const month = SHORT_MONTHS[d.getMonth()] ?? '';
  return `${d.getDate()} ${month} ${d.getFullYear()}, ${hh}.${mm}`;
}

function getCategoryLabel(category: NotificationHistoryCategory): string {
  switch (category) {
    case 'holiday':
      return 'Libur Nasional';
    case 'weekend':
      return 'Akhir Pekan';
    case 'cutoff':
      return 'Batas Cut-Off';
    case 'test':
    default:
      return 'Tes Notifikasi';
  }
}

function getTargetTabLabel(tab: AppTab): string {
  switch (tab) {
    case 'lembur':
      return 'Buka Lembur';
    case 'pemasukan':
      return 'Buka Pemasukan';
    case 'riwayat':
      return 'Buka Riwayat Gaji';
    case 'kalender':
      return 'Buka Kalender Shift';
    case 'app_settings':
      return 'Buka Setelan';
    default:
      return 'Buka Ringkasan';
  }
}

function renderCategoryIcon(category: NotificationHistoryCategory) {
  switch (category) {
    case 'holiday':
    case 'weekend':
      return <Clock className="w-4 h-4" />;
    case 'cutoff':
      return <CalendarClock className="w-4 h-4" />;
    case 'test':
    default:
      return <Bell className="w-4 h-4" />;
  }
}

export const NotificationHistoryPage: React.FC<NotificationHistoryPageProps> = ({
  isOpen,
  history,
  onClose,
  onNavigateTab,
  onMarkRead,
  onMarkAllRead,
  onDeleteEntry,
  onClearAll,
}) => {
  useScrollLock(isOpen);
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setConfirmClear(false);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const unreadCount = useMemo(
    () => history.filter((item) => !item.isRead).length,
    [history]
  );

  const filteredHistory = useMemo(() => {
    if (filter === 'unread') {
      return history.filter((item) => !item.isRead);
    }
    if (filter === 'overtime') {
      return history.filter(
        (item) => item.category === 'holiday' || item.category === 'weekend'
      );
    }
    if (filter === 'cutoff') {
      return history.filter((item) => item.category === 'cutoff');
    }
    return history;
  }, [history, filter]);

  if (!isOpen) return null;

  return (
    <div
      id="notif-history-fullscreen-page"
      className="fixed inset-0 z-50 w-full h-[100dvh] bg-[#F5FAFF] text-slate-900 flex flex-col overflow-hidden no-print"
      role="region"
      aria-labelledby="notif-history-page-title"
    >
      {/* Fullscreen Top App Bar */}
      <header className="bg-white border-b border-sky-200/80 shrink-0">
        <div className="max-w-4xl mx-auto w-full px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1
              id="notif-history-page-title"
              className="font-display text-base sm:text-lg font-bold text-slate-900 leading-tight truncate"
            >
              Riwayat Notifikasi
            </h1>
            <p className="text-xs text-slate-500 tabular-nums truncate">
              {history.length === 0
                ? 'Belum ada pengingat tercatat'
                : `${history.length} pengingat tercatat · ${unreadCount} belum dibaca`}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {history.length > 0 && unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-semibold text-sky-700 hover:text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CheckCheck className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Tandai semua dibaca</span>
                <span className="sm:hidden">Tandai dibaca</span>
              </button>
            )}

            <button
              type="button"
              id="notif-history-close-btn"
              onClick={onClose}
              aria-label="Tutup halaman notifikasi"
              className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-sky-50 border border-sky-200/80 rounded-xl transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Scrollable Fullscreen Content */}
      <div className="flex-1 overflow-y-auto overscroll-contain">
        <div className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-4 sm:py-6 space-y-4 pb-12">
          {/* Filter & Clear Controls */}
          {history.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Filter riwayat notifikasi"
                className="flex items-center gap-1 p-1 bg-white border border-sky-200/80 rounded-xl overflow-x-auto"
              >
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    {
                      id: 'unread',
                      label:
                        unreadCount > 0
                          ? `Belum Dibaca (${unreadCount})`
                          : 'Belum Dibaca',
                    },
                    { id: 'overtime', label: 'Lembur' },
                    { id: 'cutoff', label: 'Cut-Off' },
                  ] as const
                ).map((tab) => {
                  const active = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setFilter(tab.id)}
                      className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-sky-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-sky-900 hover:bg-sky-50/70'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-end shrink-0">
                {confirmClear ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-rose-700">
                      Hapus seluruh riwayat?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onClearAll();
                        setConfirmClear(false);
                      }}
                      className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Ya, Hapus
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-rose-700 bg-white hover:bg-rose-50 border border-sky-200/80 hover:border-rose-200 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Bersihkan riwayat</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Main Notification List Surface */}
          <div className="bg-white border border-sky-200/80 rounded-2xl overflow-hidden divide-y divide-slate-100 shadow-xs">
            {filteredHistory.length > 0 ? (
              filteredHistory.map((item) => {
                const iconBgClass =
                  item.category === 'cutoff'
                    ? 'bg-amber-50 text-amber-700 border-amber-200/80'
                    : item.category === 'holiday'
                    ? 'bg-rose-50 text-rose-700 border-rose-200/80'
                    : item.category === 'weekend'
                    ? 'bg-sky-50 text-sky-700 border-sky-200/80'
                    : 'bg-slate-100 text-slate-700 border-slate-200';

                return (
                  <article
                    key={item.id}
                    className={`px-4 sm:px-6 py-4 transition-colors ${
                      item.isRead ? 'bg-white' : 'bg-sky-50/45'
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <span
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${iconBgClass}`}
                        aria-hidden="true"
                      >
                        {renderCategoryIcon(item.category)}
                      </span>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
                          <span
                            className={`font-semibold ${
                              item.isRead ? 'text-slate-600' : 'text-sky-700'
                            }`}
                          >
                            {getCategoryLabel(item.category)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatTriggeredTimestamp(item.triggeredAtMs)}</span>
                          {item.shiftShort && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-slate-600">
                                {item.shiftShort}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>
                            {item.deliveredVia === 'system'
                              ? 'Notifikasi Sistem'
                              : 'Di Dalam Aplikasi'}
                          </span>
                          {!item.isRead && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-sky-700">
                                Baru
                              </span>
                            </>
                          )}
                        </div>

                        <h2 className="text-sm font-semibold text-slate-900 leading-snug">
                          {item.title}
                        </h2>

                        {item.body && (
                          <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                            {item.body}
                          </p>
                        )}

                        <div className="pt-1.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                onMarkRead(item.id);
                                onClose();
                                onNavigateTab(item.targetTab);
                              }}
                              className="inline-flex items-center gap-1 min-h-[36px] text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer whitespace-nowrap"
                            >
                              <span>{getTargetTabLabel(item.targetTab)}</span>
                              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                            </button>

                            {!item.isRead && (
                              <button
                                type="button"
                                onClick={() => onMarkRead(item.id)}
                                className="min-h-[36px] text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer whitespace-nowrap"
                              >
                                Tandai dibaca
                              </button>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => onDeleteEntry(item.id)}
                            aria-label={`Hapus notifikasi ${item.title}`}
                            className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })
            ) : (
              <div className="px-6 py-16 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-200/80 text-sky-600 flex items-center justify-center mx-auto">
                  {history.length === 0 ? (
                    <BellOff className="w-5 h-5" />
                  ) : (
                    <CalendarRange className="w-5 h-5" />
                  )}
                </div>
                <div className="max-w-sm mx-auto space-y-1">
                  <p className="text-sm font-semibold text-slate-900">
                    {history.length === 0
                      ? 'Belum ada riwayat notifikasi'
                      : 'Tidak ada notifikasi pada filter ini'}
                  </p>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {history.length === 0
                      ? 'Semua pengingat libur nasional, lembur akhir pekan, batas cut-off, maupun tes notifikasi yang pernah muncul akan tercatat di sini.'
                      : 'Coba pilih filter "Semua" untuk melihat pengingat lain yang pernah tercatat.'}
                  </p>
                </div>
                {history.length > 0 && (
                  <div className="pt-1 flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => setFilter('all')}
                      className="min-h-[40px] px-4 py-2 text-xs font-semibold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors cursor-pointer"
                    >
                      Tampilkan Semua
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
