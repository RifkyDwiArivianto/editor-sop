/** Nomor versi "mayor.minor". Dibandingkan sebagai bilangan bulat: 1.10 lebih baru dari 1.9. */

export type VersionParts = [number, number];

export function parseVersion(v: string): VersionParts | null {
  const m = /^(\d+)\.(\d+)$/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2])] : null;
}

export const isValidVersion = (v: string) => parseVersion(v) !== null;

/** Negatif bila a lebih lama dari b, 0 bila sama, positif bila lebih baru. Tidak valid dianggap paling lama. */
export function compareVersions(a: string, b: string): number {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa && !pb) return 0;
  if (!pa) return -1;
  if (!pb) return 1;
  return pa[0] - pb[0] || pa[1] - pb[1];
}

export function bumpVersion(current: string, kind: "minor" | "major"): string {
  const p = parseVersion(current);
  if (!p) return kind === "major" ? "2.0" : "1.1";
  return kind === "major" ? `${p[0] + 1}.0` : `${p[0]}.${p[1] + 1}`;
}

/** Pilihan versi berikutnya dari versi terbaru yang pernah terbit; belum ada versi → 1.0 atau 2.0. */
export function nextVersionOptions(latest: string | undefined): { minor: string; major: string } {
  if (!latest) return { minor: "1.0", major: "2.0" };
  return { minor: bumpVersion(latest, "minor"), major: bumpVersion(latest, "major") };
}

/** Versi tertinggi dari daftar entri versi (urutan daftar tidak diandalkan). */
export function latestVersionOf(versions: { version: string }[]): string | undefined {
  return versions.map((v) => v.version).filter(isValidVersion).sort(compareVersions).pop();
}
