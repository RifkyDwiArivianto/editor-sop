import type { Sop } from "@/domain/sop";
import { publishedSopOf } from "@/store/access";
import type { WorkspaceState } from "@/store/workspace";

/**
 * Penanda kemungkinan tumpang tindih antar-SOP. Hanya menandai; keputusannya tetap di pemeriksa.
 * Dibandingkan dengan SOP yang berstatus terbit di semua departemen, dan yang dikirim ke klien hanya
 * nomor, judul, unit, versi, dan alasan.
 */
export interface SimilarSop {
  number: string;
  title: string;
  unit: string;
  version: string;
  score: number;
  reasons: string[];
}

export interface ReferenceCheck {
  number: string;
  state: "berlaku" | "tidak-berlaku" | "tidak-ditemukan";
}

export interface ConflictReport {
  similar: SimilarSop[];
  references: ReferenceCheck[];
}

const STOPWORDS = new Set(
  "yang dan atau untuk dengan dari pada dalam oleh ke di ini itu akan sebagai serta agar bagi telah dapat harus setiap para adalah sop prosedur standar operasional tata cara".split(" "),
);

const tokens = (text: string): Set<string> =>
  new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length >= 3 && !STOPWORDS.has(word)),
  );

const intersection = (a: Set<string>, b: Set<string>) => [...a].filter((word) => b.has(word));
const jaccard = (a: Set<string>, b: Set<string>) => (a.size === 0 || b.size === 0 ? 0 : intersection(a, b).length / (a.size + b.size - intersection(a, b).length));
const containment = (a: Set<string>, b: Set<string>) => (Math.min(a.size, b.size) < 2 ? 0 : intersection(a, b).length / Math.min(a.size, b.size));

const profile = (sop: Sop) => ({
  title: tokens(sop.meta.title),
  scope: tokens(`${sop.meta.purpose} ${sop.meta.scope}`),
  steps: tokens(sop.steps.map((s) => s.text).join(" ")),
  legal: tokens(sop.meta.legalBasis),
  actors: new Set(sop.actors.map((a) => a.name.trim().toLowerCase()).filter(Boolean)),
});

const SOP_NUMBER = /SOP\/[A-Z0-9-]+\/\d{1,4}\/\d{4}/gi;

export function checkConflicts(ws: WorkspaceState, docId: string, target: Sop): ConflictReport {
  const mine = profile(target);
  const similar: SimilarSop[] = [];

  for (const [id, doc] of Object.entries(ws.docs)) {
    if (id === docId) continue;
    const other = publishedSopOf(doc);
    if (!other) continue;
    const theirs = profile(other);

    const title = Math.max(jaccard(mine.title, theirs.title), containment(mine.title, theirs.title) >= 0.8 ? 0.6 : 0);
    const scope = jaccard(mine.scope, theirs.scope);
    const steps = jaccard(mine.steps, theirs.steps);

    const reasons: string[] = [];
    if (title >= 0.5) reasons.push("Judul mirip");
    if (scope >= 0.3) reasons.push("Tujuan dan ruang lingkup beririsan");
    if (steps >= 0.35) reasons.push("Langkah kerja banyak yang sama");
    if (reasons.length === 0) continue;

    /* penguat saja: tidak pernah menandai sendirian */
    if (jaccard(mine.legal, theirs.legal) >= 0.5 && mine.legal.size >= 6) reasons.push("Dasar hukum sama");
    const sharedActors = intersection(mine.actors, theirs.actors);
    if (sharedActors.length >= 2) reasons.push(`Pelaksana sama: ${sharedActors.slice(0, 3).join(", ")}`);

    similar.push({
      number: doc.number,
      title: doc.title || other.meta.title,
      unit: other.meta.unit,
      version: other.meta.version,
      score: Math.round(Math.max(title, scope, steps) * 100) / 100,
      reasons,
    });
  }
  similar.sort((a, b) => b.score - a.score);

  const found = [...new Set((target.meta.relations.match(SOP_NUMBER) ?? []).map((n) => n.toUpperCase()))].filter((n) => n !== target.meta.number.toUpperCase());
  const references = found.map((number): ReferenceCheck => {
    const doc = Object.values(ws.docs).find((d) => d.number.toUpperCase() === number);
    if (!doc) return { number, state: "tidak-ditemukan" };
    return { number, state: publishedSopOf(doc) ? "berlaku" : "tidak-berlaku" };
  });

  return { similar: similar.slice(0, 5), references };
}
