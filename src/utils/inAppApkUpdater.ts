import { Capacitor, registerPlugin } from '@capacitor/core';
import { downloadBlobFile } from './nativeFileDownload';

export interface ApkDownloadProgress {
  percent: number;
  bytesDownloaded: number;
  totalBytes: number;
}

export interface NativeInstallResult {
  status: 'ready' | 'installing' | 'needs_permission' | 'cancelled';
  filePath?: string;
}

interface InAppUpdaterPlugin {
  downloadAndInstall(options: {
    url: string;
    fileName: string;
  }): Promise<NativeInstallResult>;
  installSavedApk(options: {
    filePath: string;
  }): Promise<{ status: 'installing' | 'needs_permission' }>;
  openInstallPermissionSettings(): Promise<void>;
  cancelDownload(): Promise<void>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (data: ApkDownloadProgress) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const InAppUpdater = registerPlugin<InAppUpdaterPlugin>('InAppUpdater');

export function supportsNativeInAppApkUpdate(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.isPluginAvailable('InAppUpdater')
    );
  } catch {
    return false;
  }
}

export async function startNativeInAppApkUpdate(
  url: string,
  fileName: string,
  expectedTotalBytes: number,
  onProgress: (progress: ApkDownloadProgress) => void
): Promise<NativeInstallResult> {
  const listener = await InAppUpdater.addListener('downloadProgress', (data) => {
    const total =
      data.totalBytes > 0 ? data.totalBytes : Math.max(0, expectedTotalBytes);
    const downloaded = Math.max(0, data.bytesDownloaded || 0);
    const pct =
      data.percent >= 0
        ? Math.min(100, Math.round(data.percent))
        : total > 0
        ? Math.min(100, Math.round((downloaded / total) * 100))
        : 0;
    onProgress({
      percent: pct,
      bytesDownloaded: downloaded,
      totalBytes: total,
    });
  });

  try {
    return await InAppUpdater.downloadAndInstall({ url, fileName });
  } finally {
    await listener.remove().catch(() => {});
  }
}

export async function installSavedNativeApk(
  filePath: string
): Promise<{ status: 'installing' | 'needs_permission' }> {
  return InAppUpdater.installSavedApk({ filePath });
}

export async function openAndroidInstallPermissionSettings(): Promise<void> {
  await InAppUpdater.openInstallPermissionSettings();
}

export async function cancelNativeInAppApkDownload(): Promise<void> {
  if (!supportsNativeInAppApkUpdate()) return;
  await InAppUpdater.cancelDownload().catch(() => {});
}

export async function downloadApkInBrowserWithProgress(
  url: string,
  fileName: string,
  expectedTotalBytes: number,
  onProgress: (progress: ApkDownloadProgress) => void,
  signal?: AbortSignal
): Promise<void> {
  const proxyUrl = `/api/apk-proxy?url=${encodeURIComponent(url)}&fileName=${encodeURIComponent(fileName)}`;

  let response: Response;
  try {
    response = await fetch(proxyUrl, {
      method: 'GET',
      cache: 'no-store',
      signal,
    });
    if (!response.ok) {
      throw new Error(`Proxy status ${response.status}`);
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    response = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal,
    });
    if (!response.ok) {
      throw new Error(`Gagal mengunduh file APK (kode ${response.status}).`);
    }
  }

  const headerLength = Number.parseInt(
    response.headers.get('content-length') || '0',
    10
  );
  const totalBytes =
    Number.isFinite(headerLength) && headerLength > 0
      ? headerLength
      : Math.max(0, expectedTotalBytes);

  if (!response.body) {
    const blob = await response.blob();
    onProgress({
      percent: 100,
      bytesDownloaded: blob.size,
      totalBytes: blob.size || totalBytes,
    });
    await downloadBlobFile(blob, fileName, {
      saveToDocuments: true,
      shareTitle: `Update ${fileName}`,
    });
    return;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let bytesDownloaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      const copy = new Uint8Array(new ArrayBuffer(value.byteLength));
      copy.set(value);
      chunks.push(copy);
      bytesDownloaded += value.byteLength;
      const percent =
        totalBytes > 0
          ? Math.min(99, Math.round((bytesDownloaded / totalBytes) * 100))
          : 0;
      onProgress({
        percent,
        bytesDownloaded,
        totalBytes,
      });
    }
  }

  onProgress({
    percent: 100,
    bytesDownloaded,
    totalBytes: totalBytes || bytesDownloaded,
  });

  const apkBlob = new Blob(chunks, {
    type: 'application/vnd.android.package-archive',
  });
  await downloadBlobFile(apkBlob, fileName, {
    saveToDocuments: true,
    shareTitle: `Update ${fileName}`,
  });
}
