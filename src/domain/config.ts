/**
 * Pengaturan yang spesifik per perusahaan. Disimpan di data, bukan di kode, supaya produk yang sama
 * bisa dipasang di perusahaan lain hanya dengan mengganti isinya.
 */
export interface Department {
  id: string;
  name: string;
  /** kode singkat untuk nomor SOP, mis. KEU */
  code: string;
  /** folder bawaan departemen di workspace */
  folderId?: string;
}

export interface AppConfig {
  companyName: string;
  /** token: {unit} kode departemen, {seq} urutan 3 digit, {year} tahun 4 digit; wajib memuat {seq} */
  numberPattern: string;
  departments: Department[];
}

export const FALLBACK_UNIT_CODE = "UMUM";
export const DEFAULT_NUMBER_PATTERN = "SOP/{unit}/{seq}/{year}";

/**
 * Satu-satunya definisi departemen. Akun contoh (domain/accounts.ts) dan folder bawaan merujuk ke sini,
 * jadi kode unit pada nomor SOP tidak bisa berbeda antar jalur.
 */
export const DEFAULT_CONFIG: AppConfig = {
  companyName: "",
  numberPattern: DEFAULT_NUMBER_PATTERN,
  departments: [
    { id: "sek", name: "Kesekretariatan", code: "SEK", folderId: "f-kesekretariatan" },
    { id: "keu", name: "Keuangan", code: "KEU", folderId: "f-keuangan" },
    { id: "pel", name: "Pelayanan Publik", code: "PLY", folderId: "f-pelayanan" },
    { id: "sdm", name: "SDM", code: "SDM", folderId: "f-sdm" },
  ],
};

export const defaultConfig = (): AppConfig => ({
  ...DEFAULT_CONFIG,
  departments: DEFAULT_CONFIG.departments.map((d) => ({ ...d })),
});

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const isValidPattern = (pattern: string): boolean => pattern.includes("{seq}");

const cleanCode = (code: string) => code.trim().toUpperCase();

/** Menerima data apa pun dari penyimpanan dan mengembalikan pengaturan yang pasti valid. */
export function normalizeConfig(raw: unknown): AppConfig {
  const base = defaultConfig();
  if (typeof raw !== "object" || raw === null) return base;
  const r = raw as Record<string, unknown>;
  const companyName = typeof r.companyName === "string" ? r.companyName : base.companyName;
  const numberPattern =
    typeof r.numberPattern === "string" && isValidPattern(r.numberPattern) ? r.numberPattern : base.numberPattern;
  let departments = base.departments;
  if (Array.isArray(r.departments)) {
    const seen = new Set<string>();
    const list: Department[] = [];
    for (const d of r.departments) {
      if (typeof d !== "object" || d === null) continue;
      const { id, name, code } = d as Record<string, unknown>;
      if (typeof id !== "string" || typeof name !== "string" || typeof code !== "string") continue;
      if (!id || !name.trim() || !cleanCode(code)) continue;
      /* data lama memakai id "d-...": samakan dengan departemen bawaan yang namanya sama */
      const builtin = DEFAULT_CONFIG.departments.find((b) => sameName(b.name, name));
      const finalId = id.startsWith("d-") && builtin ? builtin.id : id;
      if (seen.has(finalId)) continue;
      seen.add(finalId);
      const folderId = typeof (d as Record<string, unknown>).folderId === "string" ? ((d as Record<string, unknown>).folderId as string) : builtin?.folderId;
      list.push({ id: finalId, name: name.trim(), code: cleanCode(code), ...(folderId ? { folderId } : {}) });
    }
    if (list.length > 0) departments = list;
  }
  return { companyName, numberPattern, departments };
}

/**
 * Kode unit untuk nomor SOP. Mencoba tiap petunjuk berurutan (mis. unit pada SOP, lalu divisi pengguna)
 * dan memakai yang pertama cocok dengan nama atau kode departemen; tidak cocok → UMUM.
 */
export function resolveUnitCode(config: AppConfig, ...hints: string[]): string {
  for (const hint of hints) {
    const h = hint.trim().toLowerCase();
    if (!h) continue;
    const hit = config.departments.find((d) => d.name.toLowerCase() === h || d.code.toLowerCase() === h);
    if (hit) return hit.code;
  }
  return FALLBACK_UNIT_CODE;
}
