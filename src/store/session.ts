/** Tujuan setelah masuk hanya boleh halaman editor di situs ini. */
export function safeNextPath(next: string | null | undefined): string {
  return next && /^\/editor\/[^/?#\s]+$/.test(next) ? next : "/";
}
