import { Capacitor, registerPlugin } from '@capacitor/core';

export type BiometricModality = 'fingerprint' | 'face' | 'biometric';
export type BiometricIconMode = 'auto' | 'fingerprint' | 'face';

export interface BiometricSupportStatus {
  supported: boolean;
  modality: BiometricModality;
  hasFingerprint?: boolean;
  hasFace?: boolean;
  source: 'native' | 'web';
  reason?: string;
}

export interface BiometricRegisterResult {
  ok: boolean;
  credentialId?: string;
  modality?: BiometricModality;
  errorMessage?: string;
}

export interface BiometricVerifyResult {
  ok: boolean;
  cancelled?: boolean;
  notAllowed?: boolean;
  modality?: BiometricModality;
  errorMessage?: string;
}

interface BiometricAuthNativePlugin {
  checkAvailability(): Promise<{
    available: boolean;
    modality?: string;
    hasFingerprint?: boolean;
    hasFace?: boolean;
    hasIris?: boolean;
    fingerprintEnrolled?: boolean;
    reason?: string;
  }>;
  authenticate(options?: {
    title?: string;
    subtitle?: string;
    negativeButtonText?: string;
  }): Promise<{
    ok: boolean;
    cancelled?: boolean;
    modality?: string;
    errorMessage?: string;
  }>;
  cancel(): Promise<void>;
}

const BiometricAuth = registerPlugin<BiometricAuthNativePlugin>('BiometricAuth');

export function supportsNativeBiometric(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'android' &&
      Capacitor.isPluginAvailable('BiometricAuth')
    );
  } catch {
    return false;
  }
}

function normalizeModality(raw?: string | null): BiometricModality {
  if (raw === 'face') return 'face';
  if (raw === 'fingerprint') return 'fingerprint';
  return 'biometric';
}

export function detectBiometricModalityWeb(): BiometricModality {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return 'biometric';
  }
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const maxTouchPoints = navigator.maxTouchPoints || 0;
  const maxSide = Math.max(window.screen?.width || 0, window.screen?.height || 0);
  const minSide = Math.min(window.screen?.width || 0, window.screen?.height || 0);

  const isIPhone = /iPhone/i.test(ua);
  const isIPad =
    /iPad/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isMac = /Macintosh|MacIntel/i.test(platform) || /Mac OS X/i.test(ua);

  // iPhone dengan Face ID (tanpa tombol Home: iPhone X / 11 / 12 / 13 / 14 / 15 / 16 / 17)
  if (isIPhone) {
    if (maxSide >= 780) return 'face';
    return 'fingerprint';
  }

  // iPad Pro / modern iPad dengan Face ID (rasio layar besar) vs Touch ID
  if (isIPad) {
    if (maxSide >= 1180 && minSide >= 820) return 'face';
    return 'fingerprint';
  }

  // Android browser / PWA umumnya menggunakan sensor sidik jari
  if (isAndroid) {
    return 'fingerprint';
  }

  // MacBook / Mac Desktop umumnya menggunakan Touch ID
  if (isMac) {
    return 'fingerprint';
  }

  return 'biometric';
}

export function resolveBiometricModality(
  detected: BiometricModality,
  iconMode?: BiometricIconMode
): BiometricModality {
  if (iconMode === 'face') return 'face';
  if (iconMode === 'fingerprint') return 'fingerprint';
  return detected;
}

export function getBiometricLabel(modality: BiometricModality): string {
  if (modality === 'face') return 'Face ID';
  if (modality === 'fingerprint') return 'Sidik Jari';
  return 'Biometrik';
}

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBuffer(base64Url: string): ArrayBuffer {
  const padded = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const base64 = padded + '='.repeat(padLen);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function createChallenge(length = 32): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(length);
  const arr = new Uint8Array(buf);
  crypto.getRandomValues(arr);
  return arr;
}

function isInsideCrossOriginFrame(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function formatBiometricError(err: unknown): {
  cancelled: boolean;
  notAllowed: boolean;
  message: string;
} {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError') {
      if (isInsideCrossOriginFrame()) {
        return {
          cancelled: false,
          notAllowed: true,
          message:
            'Sensor biometrik dibatasi saat berjalan di dalam pratinjau/iframe. Buka di browser HTTPS, instal PWA, atau gunakan APK Android.',
        };
      }
      return {
        cancelled: true,
        notAllowed: true,
        message: 'Verifikasi biometrik dibatalkan atau waktu habis. Gunakan PIN 6 digit atau coba lagi.',
      };
    }
    if (err.name === 'SecurityError') {
      return {
        cancelled: false,
        notAllowed: true,
        message:
          'Akses biometrik memerlukan koneksi HTTPS yang aman dan tidak dibatasi kebijakan frame.',
      };
    }
    if (err.name === 'InvalidStateError') {
      return {
        cancelled: false,
        notAllowed: false,
        message: 'Kredensial biometrik perangkat tidak cocok. Silakan aktifkan ulang biometrik di Pengaturan.',
      };
    }
    if (err.name === 'NotSupportedError') {
      return {
        cancelled: false,
        notAllowed: false,
        message: 'Perangkat atau browser ini belum mendukung autentikasi biometrik WebAuthn.',
      };
    }
  }
  return {
    cancelled: false,
    notAllowed: false,
    message: 'Verifikasi biometrik gagal. Silakan buka menggunakan PIN 6 digit.',
  };
}

export async function checkBiometricSupport(): Promise<BiometricSupportStatus> {
  if (supportsNativeBiometric()) {
    try {
      const res = await BiometricAuth.checkAvailability();
      const modality = normalizeModality(res?.modality);
      return {
        supported: Boolean(res?.available),
        modality,
        hasFingerprint: Boolean(res?.hasFingerprint),
        hasFace: Boolean(res?.hasFace),
        source: 'native',
        reason: res?.reason,
      };
    } catch {
      return {
        supported: false,
        modality: 'biometric',
        source: 'native',
        reason: 'Sensor biometrik belum tersedia di versi APK ini. Perbarui APK untuk mengaktifkannya.',
      };
    }
  }

  const webModality = detectBiometricModalityWeb();

  if (typeof window === 'undefined') {
    return {
      supported: false,
      modality: webModality,
      source: 'web',
      reason: 'Lingkungan browser tidak tersedia.',
    };
  }
  if (!window.isSecureContext) {
    return {
      supported: false,
      modality: webModality,
      source: 'web',
      reason: 'Buka Kunci Biometrik memerlukan koneksi HTTPS atau localhost yang aman.',
    };
  }
  if (
    typeof window.PublicKeyCredential === 'undefined' ||
    !navigator.credentials ||
    typeof navigator.credentials.create !== 'function' ||
    typeof navigator.credentials.get !== 'function'
  ) {
    return {
      supported: false,
      modality: webModality,
      source: 'web',
      reason: 'Browser ini belum mendukung kunci biometrik (WebAuthn).',
    };
  }
  try {
    const available =
      await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    if (!available) {
      return {
        supported: false,
        modality: webModality,
        source: 'web',
        reason:
          'Sensor sidik jari, Face ID, atau kunci layar biometrik belum aktif di perangkat ini.',
      };
    }
    return {
      supported: true,
      modality: webModality,
      hasFingerprint: webModality === 'fingerprint',
      hasFace: webModality === 'face',
      source: 'web',
    };
  } catch {
    return {
      supported: false,
      modality: webModality,
      source: 'web',
      reason: 'Tidak dapat memeriksa ketersediaan sensor biometrik pada perangkat ini.',
    };
  }
}

export async function registerBiometricCredential(
  userLabel?: string,
  iconMode?: BiometricIconMode
): Promise<BiometricRegisterResult> {
  const support = await checkBiometricSupport();
  if (!support.supported) {
    return {
      ok: false,
      modality: support.modality,
      errorMessage: support.reason,
    };
  }

  const effectiveModality = resolveBiometricModality(support.modality, iconMode);
  const label = getBiometricLabel(effectiveModality);

  if (support.source === 'native') {
    try {
      const res = await BiometricAuth.authenticate({
        title: `Aktifkan ${label}`,
        subtitle: `Konfirmasi ${label} untuk membuka kunci Kalkulator GajiKu`,
        negativeButtonText: 'Batal',
      });
      if (!res?.ok) {
        return {
          ok: false,
          modality: support.modality,
          errorMessage:
            res?.errorMessage || 'Aktivasi biometrik dibatalkan sebelum selesai.',
        };
      }
      return {
        ok: true,
        credentialId: 'native',
        modality: normalizeModality(res.modality || support.modality),
      };
    } catch {
      return {
        ok: false,
        modality: support.modality,
        errorMessage: 'Gagal mengaktifkan biometrik pada perangkat ini.',
      };
    }
  }

  try {
    const cleanName = userLabel?.trim() || 'Pengguna Kalkulator GajiKu';
    const userId = createChallenge(16);
    const challenge = createChallenge(32);

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: 'Kalkulator GajiKu',
          id: window.location.hostname,
        },
        user: {
          id: userId,
          name: cleanName.toLowerCase().replace(/\s+/g, '.').slice(0, 48) || 'user.gajiku',
          displayName: cleanName.slice(0, 64),
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'discouraged',
        },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!credential || !credential.rawId) {
      return {
        ok: false,
        modality: support.modality,
        errorMessage: 'Pendaftaran biometrik dibatalkan sebelum selesai.',
      };
    }

    return {
      ok: true,
      credentialId: bufferToBase64Url(credential.rawId),
      modality: support.modality,
    };
  } catch (err) {
    const formatted = formatBiometricError(err);
    return {
      ok: false,
      modality: support.modality,
      errorMessage: formatted.message,
    };
  }
}

export async function verifyBiometricCredential(
  credentialIdBase64Url: string,
  options?: {
    title?: string;
    subtitle?: string;
    iconMode?: BiometricIconMode;
  }
): Promise<BiometricVerifyResult> {
  if (supportsNativeBiometric()) {
    const support = await checkBiometricSupport();
    if (!support.supported) {
      return {
        ok: false,
        modality: support.modality,
        errorMessage: support.reason,
      };
    }
    const effectiveModality = resolveBiometricModality(
      support.modality,
      options?.iconMode
    );
    const label = getBiometricLabel(effectiveModality);

    try {
      const res = await BiometricAuth.authenticate({
        title: options?.title || `Buka dengan ${label}`,
        subtitle:
          options?.subtitle ||
          'Verifikasi identitas Anda untuk membuka Kalkulator GajiKu',
        negativeButtonText: 'Gunakan PIN',
      });
      return {
        ok: Boolean(res?.ok),
        cancelled: Boolean(res?.cancelled),
        modality: normalizeModality(res?.modality || support.modality),
        errorMessage: res?.errorMessage,
      };
    } catch {
      return {
        ok: false,
        modality: support.modality,
        errorMessage: 'Verifikasi biometrik gagal. Silakan buka menggunakan PIN 6 digit.',
      };
    }
  }

  if (!credentialIdBase64Url || credentialIdBase64Url === 'native') {
    return {
      ok: false,
      errorMessage: 'Data kunci biometrik belum terdaftar di perangkat ini. Gunakan PIN 6 digit.',
    };
  }

  const support = await checkBiometricSupport();
  if (!support.supported) {
    return {
      ok: false,
      modality: support.modality,
      errorMessage: support.reason,
    };
  }

  try {
    const rawIdBuffer = base64UrlToBuffer(credentialIdBase64Url);
    const challenge = createChallenge(32);

    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId: window.location.hostname,
        allowCredentials: [
          {
            type: 'public-key',
            id: rawIdBuffer,
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });

    if (!assertion) {
      return {
        ok: false,
        cancelled: true,
        modality: support.modality,
        errorMessage: 'Verifikasi biometrik tidak selesai.',
      };
    }

    return { ok: true, modality: support.modality };
  } catch (err) {
    const formatted = formatBiometricError(err);
    return {
      ok: false,
      cancelled: formatted.cancelled,
      notAllowed: formatted.notAllowed,
      modality: support.modality,
      errorMessage: formatted.message,
    };
  }
}
