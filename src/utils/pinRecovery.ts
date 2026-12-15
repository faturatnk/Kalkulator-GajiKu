export const PRESET_SECURITY_QUESTIONS = [
  'Apa nama kota tempat Anda lahir?',
  'Apa nama hewan peliharaan pertama Anda?',
  'Apa makanan favorit Anda?',
  'Siapa nama panggilan masa kecil Anda?',
  'Apa nama sekolah dasar (SD) pertama Anda?',
] as const;

export function normalizeSecurityAnswer(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function hashSecurityAnswer(raw: string): string {
  const normalized = normalizeSecurityAnswer(raw);
  if (!normalized) return '';

  const payload = `kg_sec_q_2026:${normalized}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;

  for (let i = 0; i < payload.length; i += 1) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i + 1) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }

  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `v1:${hex1}${hex2}`;
}

export function verifySecurityAnswer(
  input: string,
  storedHash?: string
): boolean {
  if (!storedHash) return false;
  const candidate = hashSecurityAnswer(input);
  if (!candidate) return false;
  return candidate === storedHash;
}

const RECOVERY_CHARSET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateRecoveryCode(): string {
  const chars: string[] = [];
  const totalChars = 8;

  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.getRandomValues === 'function'
  ) {
    const bytes = new Uint8Array(totalChars);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < totalChars; i += 1) {
      chars.push(RECOVERY_CHARSET[bytes[i] % RECOVERY_CHARSET.length]);
    }
  } else {
    for (let i = 0; i < totalChars; i += 1) {
      const idx = Math.floor(Math.random() * RECOVERY_CHARSET.length);
      chars.push(RECOVERY_CHARSET[idx]);
    }
  }

  return `KG-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}`;
}

export function normalizeRecoveryCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function verifyRecoveryCode(
  input: string,
  storedCode?: string
): boolean {
  if (!storedCode) return false;
  const normalizedStored = normalizeRecoveryCode(storedCode);
  const normalizedInput = normalizeRecoveryCode(input);
  if (normalizedStored.length < 8 || normalizedInput.length < 8) {
    return false;
  }
  return normalizedInput === normalizedStored;
}
