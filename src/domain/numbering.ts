/** Penomoran SOP otomatis. Murni (tanpa penyimpanan), supaya nanti bisa dipindah ke transaksi database. */

export type Counters = Record<string, number>;

export const counterKey = (unitCode: string, year: number) => `${unitCode}/${year}`;

export function formatNumber(pattern: string, unitCode: string, seq: number, year: number): string {
  return pattern
    .replaceAll("{unit}", unitCode)
    .replaceAll("{seq}", String(seq).padStart(3, "0"))
    .replaceAll("{year}", String(year));
}

const norm = (n: string) => n.trim().toLowerCase();

export interface AllocateInput {
  pattern: string;
  unitCode: string;
  year: number;
  counters: Counters;
  /** nomor yang sudah dipakai dokumen mana pun (termasuk yang diketik manual) */
  taken: Iterable<string>;
}

/**
 * Mengambil nomor berikutnya untuk unit dan tahun itu. Penghitung hanya naik, jadi nomor yang
 * pernah dibagikan tidak dipakai ulang; nomor yang sudah terpakai (mis. diketik manual) dilewati.
 */
export function allocateNumber(input: AllocateInput): { number: string; counters: Counters } {
  const used = new Set<string>();
  for (const t of input.taken) if (t.trim()) used.add(norm(t));
  const key = counterKey(input.unitCode, input.year);
  let seq = (input.counters[key] ?? 0) + 1;
  let number = formatNumber(input.pattern, input.unitCode, seq, input.year);
  while (used.has(norm(number))) {
    seq += 1;
    number = formatNumber(input.pattern, input.unitCode, seq, input.year);
  }
  return { number, counters: { ...input.counters, [key]: seq } };
}
