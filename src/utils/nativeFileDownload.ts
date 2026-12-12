import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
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
  /** If provided on native Android APK, opens the native Android Share/Save sheet after writing. */
  shareTitle?: string;
  /** Also save a persistent copy in Documents/KalkulatorGajiKu/ on native Android APK. */
  saveToDocuments?: boolean;
}

/**
 * Downloads a Blob on web browsers via <a download>, or saves/shares natively
 * via Capacitor Filesystem + Share when running inside the Android APK.
 */
export async function downloadBlobFile(
  blob: Blob,
  fileName: string,
  options: NativeDownloadOptions = {}
): Promise<'downloaded' | 'saved' | 'shared' | 'cancelled'> {
  if (!isCapacitorNative()) {
    triggerBrowserBlobDownload(blob, fileName);
    return 'downloaded';
  }

  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '-');
  const base64Data = await blobToBase64(blob);

  let savedToDocs = false;
  if (options.saveToDocuments !== false) {
    try {
      await Filesystem.writeFile({
        path: `KalkulatorGajiKu/${safeName}`,
        data: base64Data,
        directory: Directory.Documents,
        recursive: true,
      });
      savedToDocs = true;
    } catch {
      // Fallback to cache + share sheet if Documents permission is unavailable
    }
  }

  if (!options.shareTitle && savedToDocs) {
    return 'saved';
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
    return 'shared';
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('cancel')) {
      return savedToDocs ? 'saved' : 'cancelled';
    }
    if (savedToDocs) {
      return 'saved';
    }
    throw err;
  }
}

export interface JsPdfLike {
  save: (filename: string) => unknown;
  output: (type: 'blob') => Blob;
}

/**
 * Saves a jsPDF document on web or via native Android Filesystem/Share on Capacitor APK.
 */
export async function saveJsPdfDocument(
  doc: JsPdfLike,
  fileName: string,
  shareTitle?: string
): Promise<void> {
  if (!isCapacitorNative()) {
    doc.save(fileName);
    return;
  }
  const blob = doc.output('blob');
  await downloadBlobFile(blob, fileName, {
    saveToDocuments: true,
    shareTitle: shareTitle || fileName,
  });
}
