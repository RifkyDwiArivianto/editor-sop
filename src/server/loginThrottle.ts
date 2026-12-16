/**
 * Pembatas percobaan masuk, di memori proses (cukup untuk satu server; bila nanti memakai beberapa proses,
 * pindahkan ke database). Setelah MAX_FAILURES gagal dalam WINDOW_MS, email itu dikunci sampai jendela habis.
 */
export const MAX_FAILURES = 5;
export const WINDOW_MS = 10 * 60 * 1000;

interface Entry { failures: number; firstAt: number }

declare global {
  var flowforgeLoginAttempts: Map<string, Entry> | undefined;
}
const attempts = (globalThis.flowforgeLoginAttempts ??= new Map<string, Entry>());

const keyOf = (email: string) => email.trim().toLowerCase();

/** Sisa detik terkunci, atau 0 bila boleh mencoba. */
export function lockedSeconds(email: string, now = Date.now()): number {
  const entry = attempts.get(keyOf(email));
  if (!entry) return 0;
  if (now - entry.firstAt >= WINDOW_MS) {
    attempts.delete(keyOf(email));
    return 0;
  }
  return entry.failures >= MAX_FAILURES ? Math.ceil((entry.firstAt + WINDOW_MS - now) / 1000) : 0;
}

export function recordFailure(email: string, now = Date.now()): void {
  const key = keyOf(email);
  const entry = attempts.get(key);
  if (!entry || now - entry.firstAt >= WINDOW_MS) attempts.set(key, { failures: 1, firstAt: now });
  else entry.failures += 1;
}

export function recordSuccess(email: string): void {
  attempts.delete(keyOf(email));
}

export function resetThrottle(): void {
  attempts.clear();
}
