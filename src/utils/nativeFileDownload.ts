import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

interface DeviceStoragePlugin {
  saveFileToInternalStorage(options: {
    fileName: string;
    base64Data: string;
    mimeType?: string;
    folder?: string;
    overwrite?: boolean;
  }): Promise<{ saved: boolean; path?: string }>;
  printPdfBase64(options: {
    base64Data: string;
    jobName: string;
  }): Promise<{ printed: boolean }>;
}

const DeviceStorage = registerPlugin<DeviceStoragePlugin>('DeviceStorage');

export function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function supportsNativeDeviceStorage(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.isPluginAvailable('DeviceStorage')
    );
  } catch {
    return false;
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      if (commaIndex >= 0) {
        resolve(result.slice(commaIndex + 1));
      } else {
        reject(new Error('Gagal mengonversi file untuk disimpan di perangkat.'));
      }
    };
    reader.onerror = () =>
      reject(reader.error ?? new Error('Gagal membaca file.'));
    reader.readAsDataURL(blob);
  });
}

function triggerBrowserBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface NativeDownloadOptions {
  /** If provided on native Android APK AND openShareSheet is true, opens the native Android Share sheet. */
  shareTitle?: string;
  /** Explicitly request opening the Android Share sheet instead of silent direct save. */
  openShareSheet?: boolean;
  /** Also save a persistent copy in internal storage (Download/KalkulatorGajiKu/ or Documents/KalkulatorGajiKu/) on native Android APK. */
  saveToDocuments?: boolean;
  /** Overwrite existing file of same name in internal storage (useful for auto-backup). */
  overwrite?: boolean;
  /** Subfolder inside internal Download/ (default KalkulatorGajiKu). */
  folder?: string;
}

export interface DownloadBlobResult {
  status: 'downloaded' | 'saved' | 'shared' | 'cancelled';
  savedPath?: string;
}

/**
 * Downloads a Blob on web browsers via <a download>, or saves directly into phone internal storage
 * (or shares via Share sheet when openShareSheet is explicitly requested) inside Capacitor Android APK.
 */
export async function downloadBlobFileDetailed(
  blob: Blob,
  fileName: string,
  options: NativeDownloadOptions = {}
): Promise<DownloadBlobResult> {
  if (!isCapacitorNative()) {
    triggerBrowserBlobDownload(blob, fileName);
    return { status: 'downloaded' };
  }

  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '-');
  const base64Data = await blobToBase64(blob);
  const shouldOpenShare = Boolean(options.openShareSheet && options.shareTitle);

  let savedToDevice = false;
  let savedPath: string | undefined;

  if (options.saveToDocuments !== false) {
    if (supportsNativeDeviceStorage()) {
      try {
        const res = await DeviceStorage.saveFileToInternalStorage({
          fileName: safeName,
          base64Data,
          mimeType: blob.type || 'application/octet-stream',
          folder: options.folder || 'KalkulatorGajiKu',
          overwrite: Boolean(options.overwrite),
        });
        if (res?.saved) {
          savedToDevice = true;
          savedPath = res.path || `Download/KalkulatorGajiKu/${safeName}`;
        }
      } catch {
        // Fallback to Capacitor Filesystem below
      }
    }

    if (!savedToDevice) {
      try {
        await Filesystem.writeFile({
          path: `KalkulatorGajiKu/${safeName}`,
          data: base64Data,
          directory: Directory.Documents,
          recursive: true,
        });
        savedToDevice = true;
        savedPath = `Documents/KalkulatorGajiKu/${safeName}`;
      } catch {
        // Fallback to Directory.Data if public Documents is restricted on scoped storage
        try {
          await Filesystem.writeFile({
            path: `KalkulatorGajiKu/${safeName}`,
            data: base64Data,
            directory: Directory.Data,
            recursive: true,
          });
          savedToDevice = true;
          savedPath = `KalkulatorGajiKu/${safeName}`;
        } catch {
          // Ignore if all storage writes fail
        }
      }
    }
  }

  // Never open Android Share sheet unless explicitly requested
  if (!shouldOpenShare) {
    if (savedToDevice) {
      return { status: 'saved', savedPath };
    }
    throw new Error('Gagal menyimpan file ke penyimpanan internal perangkat.');
  }

  const cached = await Filesystem.writeFile({
    path: safeName,
    data: base64Data,
    directory: Directory.Cache,
    recursive: true,
  });

  try {
    await Share.share({
      title: options.shareTitle || safeName,
      url: cached.uri,
      dialogTitle: options.shareTitle || `Simpan atau Bagikan ${safeName}`,
    });
    return { status: 'shared', savedPath };
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('cancel')) {
      return { status: savedToDevice ? 'saved' : 'cancelled', savedPath };
    }
    if (savedToDevice) {
      return { status: 'saved', savedPath };
    }
    throw err;
  }
}

export async function downloadBlobFile(
  blob: Blob,
  fileName: string,
  options: NativeDownloadOptions = {}
): Promise<'downloaded' | 'saved' | 'shared' | 'cancelled'> {
  const result = await downloadBlobFileDetailed(blob, fileName, options);
  return result.status;
}

export interface JsPdfLike {
  save: (filename: string) => unknown;
  output: (type: 'blob') => Blob;
}

function normalizePdfBlob(doc: JsPdfLike): Blob {
  const rawBlob = doc.output('blob');
  if (rawBlob.type === 'application/pdf') {
    return rawBlob;
  }
  return new Blob([rawBlob], { type: 'application/pdf' });
}

/**
 * Saves a jsPDF document on web or directly to internal phone storage on Capacitor APK.
 */
export async function saveJsPdfDocument(
  doc: JsPdfLike,
  fileName: string,
  shareTitle?: string,
  openShareSheet = false
): Promise<DownloadBlobResult> {
  if (!isCapacitorNative()) {
    doc.save(fileName);
    return { status: 'downloaded' };
  }
  const blob = normalizePdfBlob(doc);
  return downloadBlobFileDetailed(blob, fileName, {
    saveToDocuments: true,
    shareTitle: openShareSheet ? shareTitle || fileName : undefined,
    openShareSheet,
  });
}

/**
 * Opens Android native PrintManager for a jsPDF document (with Share fallback if running
 * on an older APK binary), or falls back to window.print() on web browsers.
 */
export async function printJsPdfDocument(
  doc: JsPdfLike,
  fileName: string,
  jobName: string
): Promise<'printed' | 'shared' | 'cancelled'> {
  if (!isCapacitorNative()) {
    if (typeof window === 'undefined' || typeof window.print !== 'function') {
      throw new Error('Fitur cetak tidak tersedia di browser ini.');
    }
    window.print();
    return 'printed';
  }

  const blob = normalizePdfBlob(doc);
  const base64Data = await blobToBase64(blob);

  if (supportsNativeDeviceStorage()) {
    try {
      const res = await DeviceStorage.printPdfBase64({
        base64Data,
        jobName,
      });
      if (res?.printed) {
        return 'printed';
      }
    } catch {
      // Older installed APK binary may not include printPdfBase64 yet; fallback below
    }
  }

  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '-');
  const cached = await Filesystem.writeFile({
    path: safeName,
    data: base64Data,
    directory: Directory.Cache,
    recursive: true,
  });

  try {
    await Share.share({
      title: `Cetak ${jobName}`,
      url: cached.uri,
      dialogTitle: `Cetak atau Buka PDF · ${jobName}`,
    });
    return 'shared';
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('cancel')) {
      return 'cancelled';
    }
    throw err;
  }
}
