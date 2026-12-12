export interface BiometricSupportStatus {
  supported: boolean;
  reason?: string;
}

export interface BiometricRegisterResult {
  ok: boolean;
  credentialId?: string;
  errorMessage?: string;
}

export interface BiometricVerifyResult {
  ok: boolean;
  cancelled?: boolean;
  notAllowed?: boolean;
  errorMessage?: string;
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
            'Sensor biometrik dibatasi saat berjalan di dalam pratinjau/iframe. Instal aplikasi ke Layar Utama (PWA) atau buka langsung di tab browser HTTPS untuk memakai Sidik Jari / Face ID.',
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
  if (typeof window === 'undefined') {
    return { supported: false, reason: 'Lingkungan browser tidak tersedia.' };
  }
  if (!window.isSecureContext) {
    return {
      supported: false,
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
      reason: 'Browser ini belum mendukung kunci biometrik (WebAuthn).',
    };
  }
  try {
    const available =
      await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    if (!available) {
      return {
        supported: false,
        reason:
          'Sensor sidik jari, Face ID, atau kunci layar biometrik belum aktif di perangkat ini.',
      };
    }
    return { supported: true };
  } catch {
    return {
      supported: false,
      reason: 'Tidak dapat memeriksa ketersediaan sensor biometrik pada perangkat ini.',
    };
  }
}

export async function registerBiometricCredential(
  userLabel?: string
): Promise<BiometricRegisterResult> {
  const support = await checkBiometricSupport();
  if (!support.supported) {
    return { ok: false, errorMessage: support.reason };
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
        errorMessage: 'Pendaftaran biometrik dibatalkan sebelum selesai.',
      };
    }

    return {
      ok: true,
      credentialId: bufferToBase64Url(credential.rawId),
    };
  } catch (err) {
    const formatted = formatBiometricError(err);
    return {
      ok: false,
      errorMessage: formatted.message,
    };
  }
}

export async function verifyBiometricCredential(
  credentialIdBase64Url: string
): Promise<BiometricVerifyResult> {
  if (!credentialIdBase64Url) {
    return {
      ok: false,
      errorMessage: 'Data kunci biometrik belum terdaftar. Gunakan PIN 6 digit.',
    };
  }

  const support = await checkBiometricSupport();
  if (!support.supported) {
    return {
      ok: false,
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
        errorMessage: 'Verifikasi biometrik tidak selesai.',
      };
    }

    return { ok: true };
  } catch (err) {
    const formatted = formatBiometricError(err);
    return {
      ok: false,
      cancelled: formatted.cancelled,
      notAllowed: formatted.notAllowed,
      errorMessage: formatted.message,
    };
  }
}
