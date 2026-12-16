/** Tanda tangan digital: gambar PNG kecil (data URL) yang digoreskan pengguna di Pengaturan > Akun. */

export const SIGNATURE_MAX_CHARS = 60_000;
const PREFIX = "data:image/png;base64,";
const PNG_MAGIC = "iVBORw0KGgo"; // base64 dari 89 50 4E 47 0D 0A 1A 0A

/** Hanya PNG base64 yang ukurannya wajar. Server memeriksa ini; klien tidak dipercaya. */
export function isValidSignatureDataUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > SIGNATURE_MAX_CHARS || !value.startsWith(PREFIX)) return false;
  const body = value.slice(PREFIX.length);
  return body.startsWith(PNG_MAGIC) && /^[A-Za-z0-9+/]+={0,2}$/.test(body);
}
