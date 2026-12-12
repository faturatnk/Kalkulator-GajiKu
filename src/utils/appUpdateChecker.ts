const viteEnv =
  ((import.meta as unknown as { env?: Record<string, string | undefined> }).env) ??
  {};

export const APP_CURRENT_VERSION = (
  viteEnv.VITE_APP_VERSION || '1.0.0'
).trim();

export const APP_CURRENT_BUILD = Math.max(
  0,
  Number.parseInt(viteEnv.VITE_APP_BUILD || '0', 10) || 0
);

export const GITHUB_REPO_SLUG = (viteEnv.VITE_GITHUB_REPO || '').trim();

export interface RemoteReleaseInfo {
  version: string;
  buildNumber: number;
  releaseKey: string;
  title: string;
  changelog: string;
  publishedAt: string;
  htmlUrl: string;
  apkDownloadUrl: string;
  apkFileName: string;
  apkSizeBytes: number;
  isSignedRelease: boolean;
}

export type AppUpdateCheckStatus =
  | 'update_available'
  | 'up_to_date'
  | 'private_or_not_found'
  | 'no_repo'
  | 'network_error';

export interface AppUpdateCheckResult {
  status: AppUpdateCheckStatus;
  release?: RemoteReleaseInfo;
  releasesPageUrl?: string;
  errorMessage?: string;
}

export function normalizeSemverParts(raw: string): number[] {
  const cleaned = raw.trim().replace(/^v/i, '');
  const match = cleaned.match(/\d+(?:\.\d+)*/);
  if (!match) return [0, 0, 0];
  return match[0].split('.').map((part) => Number.parseInt(part, 10) || 0);
}

export function compareSemver(a: string, b: string): number {
  const pa = normalizeSemverParts(a);
  const pb = normalizeSemverParts(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function formatApkFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1).replace('.', ',')} MB`;
}

export function formatReleasePublishedDate(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getGithubReleasesPageUrl(repoSlug = GITHUB_REPO_SLUG): string {
  if (!repoSlug) return '';
  return `https://github.com/${repoSlug}/releases/latest`;
}

export function parseGithubReleasePayload(
  payload: Record<string, unknown>,
  repoSlug: string
): RemoteReleaseInfo | null {
  const tagName = typeof payload.tag_name === 'string' ? payload.tag_name : '';
  const title = typeof payload.name === 'string' ? payload.name : '';
  const body = typeof payload.body === 'string' ? payload.body : '';
  const htmlUrl =
    typeof payload.html_url === 'string' && payload.html_url
      ? payload.html_url
      : getGithubReleasesPageUrl(repoSlug);
  const publishedAt =
    typeof payload.published_at === 'string' ? payload.published_at : '';

  const assets = Array.isArray(payload.assets)
    ? (payload.assets as Array<Record<string, unknown>>)
    : [];
  const apkAsset = assets.find(
    (asset) =>
      typeof asset?.name === 'string' &&
      asset.name.toLowerCase().endsWith('.apk') &&
      typeof asset?.browser_download_url === 'string'
  );

  const apkFileName =
    typeof apkAsset?.name === 'string'
      ? apkAsset.name
      : 'Kalkulator-GajiKu.apk';
  const apkDownloadUrl =
    typeof apkAsset?.browser_download_url === 'string'
      ? apkAsset.browser_download_url
      : htmlUrl;
  const apkSizeBytes =
    typeof apkAsset?.size === 'number' && Number.isFinite(apkAsset.size)
      ? apkAsset.size
      : 0;

  if (!apkDownloadUrl && !htmlUrl) return null;

  const versionMatch =
    title.match(/v?(\d+\.\d+(?:\.\d+)?)/i) ||
    tagName.match(/v?(\d+\.\d+(?:\.\d+)?)/i) ||
    apkFileName.match(/v?(\d+\.\d+(?:\.\d+)?)/i) ||
    body.match(/v(\d+\.\d+(?:\.\d+)?)/i);
  const version = versionMatch?.[1] || APP_CURRENT_VERSION;

  const buildMatch = body.match(/(?:Run|Build)\s*#(\d+)/i);
  const buildNumber = buildMatch ? Number.parseInt(buildMatch[1], 10) || 0 : 0;

  const isSignedRelease = /Mode Signed Release/i.test(body);

  let changelog = '';
  const changelogMatch = body.match(/Catatan Pembaruan:\s*([^\n\r]+)/i);
  if (changelogMatch?.[1]) {
    changelog = changelogMatch[1].replace(/[*`]/g, '').trim();
  }

  const releaseKey = `${version}#${buildNumber}`;

  return {
    version,
    buildNumber,
    releaseKey,
    title: title || `Kalkulator GajiKu v${version}`,
    changelog,
    publishedAt,
    htmlUrl,
    apkDownloadUrl,
    apkFileName,
    apkSizeBytes,
    isSignedRelease,
  };
}

export function isRemoteReleaseNewer(
  remote: RemoteReleaseInfo,
  currentVersion = APP_CURRENT_VERSION,
  currentBuild = APP_CURRENT_BUILD
): boolean {
  const semverDiff = compareSemver(remote.version, currentVersion);
  if (semverDiff > 0) return true;
  if (semverDiff < 0) return false;
  if (remote.buildNumber > 0 && currentBuild > 0) {
    return remote.buildNumber > currentBuild;
  }
  return false;
}

export async function checkForAppUpdate(
  repoSlug = GITHUB_REPO_SLUG,
  currentVersion = APP_CURRENT_VERSION,
  currentBuild = APP_CURRENT_BUILD
): Promise<AppUpdateCheckResult> {
  if (!repoSlug) {
    return { status: 'no_repo' };
  }

  const releasesPageUrl = getGithubReleasesPageUrl(repoSlug);
  const apiUrl = `https://api.github.com/repos/${repoSlug}/releases/latest`;

  try {
    const controller =
      typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId =
      controller !== null
        ? window.setTimeout(() => controller.abort(), 10000)
        : null;

    const response = await fetch(apiUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
      },
      cache: 'no-store',
      signal: controller?.signal,
    });

    if (timeoutId !== null) {
      window.clearTimeout(timeoutId);
    }

    if (response.status === 404 || response.status === 401 || response.status === 403) {
      return {
        status: 'private_or_not_found',
        releasesPageUrl,
      };
    }

    if (!response.ok) {
      return {
        status: 'network_error',
        releasesPageUrl,
        errorMessage: `Gagal memeriksa pembaruan (kode ${response.status}).`,
      };
    }

    const data = (await response.json()) as Record<string, unknown>;
    const parsed = parseGithubReleasePayload(data, repoSlug);
    if (!parsed) {
      return {
        status: 'private_or_not_found',
        releasesPageUrl,
      };
    }

    if (isRemoteReleaseNewer(parsed, currentVersion, currentBuild)) {
      return {
        status: 'update_available',
        release: parsed,
        releasesPageUrl: parsed.htmlUrl || releasesPageUrl,
      };
    }

    return {
      status: 'up_to_date',
      release: parsed,
      releasesPageUrl: parsed.htmlUrl || releasesPageUrl,
    };
  } catch {
    return {
      status: 'network_error',
      releasesPageUrl,
      errorMessage: 'Tidak dapat terhubung ke server pembaruan. Periksa koneksi internet Anda.',
    };
  }
}

export function openExternalUpdateUrl(url: string): void {
  if (!url) return;
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
