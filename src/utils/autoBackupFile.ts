/**
 * Auto-backup JSON helper:
 * 1. Requests persistent browser storage (`navigator.storage.persist()`) so the browser
 *    does not automatically evict local data under storage pressure.
 * 2. On supported Chromium desktop browsers (outside cross-origin iframes), supports
 *    linking a local `.json` file via the File System Access API so data updates are
 *    written automatically to that exact file without re-downloading duplicates.
 * 3. Formats Indonesian backup timestamps and evaluates periodic reminder schedules.
 */

const HANDLE_DB_NAME = 'kalkulator-gajiku-backup-handles';
const HANDLE_STORE_NAME = 'fileHandles';
const AUTO_BACKUP_HANDLE_KEY = 'auto-backup-json';

interface FileSystemWritableFileStreamLike {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
}

interface FileSystemFileHandleLike {
  name: string;
  createWritable: () => Promise<FileSystemWritableFileStreamLike>;
  queryPermission?: (opts: {
    mode: 'read' | 'readwrite';
  }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (opts: {
    mode: 'read' | 'readwrite';
  }) => Promise<'granted' | 'denied' | 'prompt'>;
}

interface WindowWithFilePicker extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: {
      description?: string;
      accept: Record<string, string[]>;
    }[];
  }) => Promise<FileSystemFileHandleLike>;
}

export interface LinkedAutoBackupFileInfo {
  name: string;
  needsReconnect: boolean;
}

export function supportsAutoBackupFileSync(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as WindowWithFilePicker;
  if (typeof win.showSaveFilePicker !== 'function') return false;
  try {
    // File System Access API is blocked in cross-origin iframes
    return window.self === window.top;
  } catch {
    return false;
  }
}

export async function requestPersistentBrowserStorage(): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.persist !== 'function'
  ) {
    return false;
  }
  try {
    const already =
      typeof navigator.storage.persisted === 'function'
        ? await navigator.storage.persisted()
        : false;
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

function openHandleDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(HANDLE_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(HANDLE_STORE_NAME)) {
          db.createObjectStore(HANDLE_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function saveStoredHandle(
  handle: FileSystemFileHandleLike
): Promise<void> {
  const db = await openHandleDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(HANDLE_STORE_NAME, 'readwrite');
      tx.objectStore(HANDLE_STORE_NAME).put(handle, AUTO_BACKUP_HANDLE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function loadStoredHandle(): Promise<FileSystemFileHandleLike | null> {
  const db = await openHandleDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(HANDLE_STORE_NAME, 'readonly');
      const req = tx.objectStore(HANDLE_STORE_NAME).get(AUTO_BACKUP_HANDLE_KEY);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as FileSystemFileHandleLike) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function unlinkAutoBackupFile(): Promise<void> {
  const db = await openHandleDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(HANDLE_STORE_NAME, 'readwrite');
      tx.objectStore(HANDLE_STORE_NAME).delete(AUTO_BACKUP_HANDLE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function getLinkedAutoBackupFileInfo(): Promise<LinkedAutoBackupFileInfo | null> {
  if (!supportsAutoBackupFileSync()) return null;
  const handle = await loadStoredHandle();
  if (!handle) return null;
  let needsReconnect = false;
  try {
    if (typeof handle.queryPermission === 'function') {
      const perm = await handle.queryPermission({ mode: 'readwrite' });
      needsReconnect = perm !== 'granted';
    }
  } catch {
    needsReconnect = true;
  }
  return {
    name: handle.name || 'kalkulator-gajiku-auto-backup.json',
    needsReconnect,
  };
}

async function writeToHandle(
  handle: FileSystemFileHandleLike,
  jsonContent: string
): Promise<boolean> {
  const writable = await handle.createWritable();
  await writable.write(jsonContent);
  await writable.close();
  return true;
}

export async function pickAndLinkAutoBackupFile(
  initialJsonContent: string
): Promise<{
  status: 'linked' | 'cancelled' | 'unsupported' | 'error';
  fileName?: string;
}> {
  if (!supportsAutoBackupFileSync()) {
    return { status: 'unsupported' };
  }
  const win = window as WindowWithFilePicker;
  try {
    const handle = await win.showSaveFilePicker?.({
      suggestedName: 'kalkulator-gajiku-auto-backup.json',
      types: [
        {
          description: 'Backup JSON Kalkulator GajiKu',
          accept: { 'application/json': ['.json'] },
        },
      ],
    });
    if (!handle) return { status: 'cancelled' };
    await writeToHandle(handle, initialJsonContent);
    await saveStoredHandle(handle);
    return { status: 'linked', fileName: handle.name };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { status: 'cancelled' };
    }
    return { status: 'error' };
  }
}

export async function syncLinkedAutoBackupFile(
  jsonContent: string,
  requestPermissionIfNeeded = false
): Promise<'written' | 'permission_needed' | 'unlinked' | 'error'> {
  if (!supportsAutoBackupFileSync()) return 'unlinked';
  const handle = await loadStoredHandle();
  if (!handle) return 'unlinked';

  try {
    if (typeof handle.queryPermission === 'function') {
      let perm = await handle.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted') {
        if (
          requestPermissionIfNeeded &&
          typeof handle.requestPermission === 'function'
        ) {
          perm = await handle.requestPermission({ mode: 'readwrite' });
        }
        if (perm !== 'granted') {
          return 'permission_needed';
        }
      }
    }
    await writeToHandle(handle, jsonContent);
    return 'written';
  } catch {
    return 'error';
  }
}

export function formatLastBackupSummary(iso?: string): string {
  if (!iso) return 'Belum pernah dicadangkan';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Belum pernah dicadangkan';

  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  const diffHours = Math.floor(diffMs / 3_600_000);
  const diffDays = Math.floor(diffMs / 86_400_000);

  if (diffMin < 1) return 'Baru saja dicadangkan';
  if (diffMin < 60) return `${diffMin} menit yang lalu`;
  if (diffHours < 24) {
    const timeStr = new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
    return `Hari ini, ${timeStr}`;
  }
  const dateStr = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
  return `${dateStr} (${diffDays} hari lalu)`;
}

export function getBackupReminderStatus(params: {
  intervalDays: number;
  lastBackupAt?: string;
  snoozedUntil?: string;
  baselineAt?: string;
  snapshotCount: number;
  hasActiveUserData: boolean;
  nowMs?: number;
}): {
  shouldRemind: boolean;
  daysSinceBackup: number | null;
  reason: 'never_with_archive' | 'overdue' | 'never_overdue' | null;
} {
  const {
    intervalDays,
    lastBackupAt,
    snoozedUntil,
    baselineAt,
    snapshotCount,
    hasActiveUserData,
    nowMs = Date.now(),
  } = params;

  if (!intervalDays || intervalDays <= 0) {
    return { shouldRemind: false, daysSinceBackup: null, reason: null };
  }

  if (snoozedUntil) {
    const snoozeTs = new Date(snoozedUntil).getTime();
    if (!Number.isNaN(snoozeTs) && nowMs < snoozeTs) {
      return { shouldRemind: false, daysSinceBackup: null, reason: null };
    }
  }

  const DAY_MS = 86_400_000;

  if (lastBackupAt) {
    const lastTs = new Date(lastBackupAt).getTime();
    if (!Number.isNaN(lastTs)) {
      const daysSince = Math.floor((nowMs - lastTs) / DAY_MS);
      if (daysSince >= intervalDays) {
        return {
          shouldRemind: true,
          daysSinceBackup: daysSince,
          reason: 'overdue',
        };
      }
      return {
        shouldRemind: false,
        daysSinceBackup: daysSince,
        reason: null,
      };
    }
  }

  // Belum pernah backup sama sekali
  if (snapshotCount > 0) {
    return {
      shouldRemind: true,
      daysSinceBackup: null,
      reason: 'never_with_archive',
    };
  }

  if (hasActiveUserData && baselineAt) {
    const baseTs = new Date(baselineAt).getTime();
    if (!Number.isNaN(baseTs)) {
      const daysSinceBase = Math.floor((nowMs - baseTs) / DAY_MS);
      if (daysSinceBase >= intervalDays) {
        return {
          shouldRemind: true,
          daysSinceBackup: null,
          reason: 'never_overdue',
        };
      }
    }
  }

  return { shouldRemind: false, daysSinceBackup: null, reason: null };
}
