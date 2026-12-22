// Shared strict input sanitizers and validators for both client forms and server API routes.

const LETTERS_AND_DEVANAGARI_RE = /[^a-zA-Z\u0900-\u097F\s.'-]/g;
const ALPHA_NUM_UPPER_RE = /[^A-Z0-9]/g;
const ALPHA_NUM_DASH_UPPER_RE = /[^A-Z0-9-]/g;
const NON_DIGIT_RE = /\D/g;

export function digitsOnly(raw: string, maxLen: number): string {
  return raw.replace(NON_DIGIT_RE, '').slice(0, maxLen);
}

/**
 * Strips all non-digits and enforces a strict maximum of 10 digits for Indian mobile numbers.
 */
export function sanitizeIndianPhone(raw: string): string {
  const digits = raw.replace(NON_DIGIT_RE, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2, 12);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1, 11);
  }
  return digits.slice(0, 10);
}

export function isValidIndianPhone(raw: string): boolean {
  const cleaned = raw.trim();
  return /^[6-9]\d{9}$/.test(cleaned);
}

export function sanitizeEmail(raw: string): string {
  return raw.replace(/\s+/g, '').slice(0, 180);
}

export function isValidEmail(raw: string): boolean {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.length > 180) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function sanitizeLettersOnly(raw: string, maxLen = 100): string {
  return raw.replace(LETTERS_AND_DEVANAGARI_RE, '').slice(0, maxLen);
}

export function sanitizeGstin(raw: string): string {
  return raw.toUpperCase().replace(ALPHA_NUM_UPPER_RE, '').slice(0, 15);
}

export function isValidGstin(raw: string): boolean {
  const clean = raw.trim().toUpperCase();
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(clean);
}

export function sanitizeAlphaNumDash(raw: string, maxLen = 30): string {
  return raw.toUpperCase().replace(ALPHA_NUM_DASH_UPPER_RE, '').slice(0, maxLen);
}

export function sanitizeBoundedIntString(
  raw: string,
  maxDigits: number,
  maxVal?: number
): string {
  const digits = digitsOnly(raw, maxDigits);
  if (!digits) return '';
  if (typeof maxVal === 'number') {
    const parsed = Number(digits);
    if (Number.isFinite(parsed) && parsed > maxVal) {
      return String(maxVal);
    }
  }
  return digits;
}

/**
 * Prevents non-digit keys from being entered into numeric-only inputs while allowing navigation/shortcuts.
 */
export function allowDigitsKeyDown(
  e: React.KeyboardEvent<HTMLInputElement>
): void {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const allowedKeys = [
    'Backspace',
    'Delete',
    'Tab',
    'Enter',
    'Escape',
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'Home',
    'End',
  ];
  if (allowedKeys.includes(e.key)) return;
  if (!/^[0-9]$/.test(e.key)) {
    e.preventDefault();
  }
}

export function sanitizeCorridorText(raw: string, maxLen = 100): string {
  return raw.replace(/[^a-zA-Z\u0900-\u097F\s,.\-↔>/&]/g, '').slice(0, maxLen);
}

export function sanitizeCompanyText(raw: string, maxLen = 120): string {
  return raw.replace(/[^a-zA-Z0-9\u0900-\u097F\s&.,'()\-/]/g, '').slice(0, maxLen);
}
