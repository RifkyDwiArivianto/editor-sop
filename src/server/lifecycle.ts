import type { Sop } from "@/domain/sop";
import type { DocRecord } from "@/store/workspace";

/**
 * Aturan yang tidak boleh dilanggar lewat PUT /api/workspace: status, cap persetujuan, dan riwayat terbit
 * hanya berubah lewat /api/approval. Mengembalikan alasan penolakan, atau null bila perubahan sah.
 */
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

const LOCKED = "SOP sedang dalam proses persetujuan, jadi isinya terkunci.";
const FORGED = "Status dan persetujuan SOP hanya bisa diubah lewat alur persetujuan.";

export function lifecycleError(server: DocRecord | null, next: DocRecord): string | null {
  const known: Sop[] = server ? [...server.drafts, ...server.versions].map((entry) => entry.sop) : [];
  const revisionSources = server ? known.map((sop) => sop.revisions ?? []) : [[]];

  /** Isi baru atau yang berubah harus Draf bersih: tanpa cap, tanpa riwayat terbit karangan. */
  const dirtyContent = (sop: Sop, previous?: Sop): string | null => {
    if (previous && same(previous, sop)) return null;
    if (previous && previous.status !== "draft") return previous.status === "review" || previous.status === "approved" ? LOCKED : FORGED;
    /* salinan persis dari isi yang pernah terbit (gandakan draf lama) tetap sah */
    if ((sop.status === "published" || sop.status === "obsolete") && known.some((k) => same(k, sop))) return null;
    if (sop.status !== "draft") return FORGED;
    const approval = sop.approval ?? {};
    if (approval.submittedAt || approval.ownerSignature || approval.reviewedStamp || approval.approvedStamp) return FORGED;
    if (approval.rejection && !known.some((k) => same(k.approval?.rejection, approval.rejection))) return FORGED;
    const owner = approval.owner?.accountId;
    if (owner && owner !== next.ownerId && owner !== previous?.approval?.owner?.accountId) return FORGED;
    if (!revisionSources.some((source) => same(source, sop.revisions ?? []))) return FORGED;
    return null;
  };

  for (const draft of next.drafts) {
    const error = dirtyContent(draft.sop, server?.drafts.find((d) => d.id === draft.id)?.sop);
    if (error) return error;
  }
  for (const version of next.versions) {
    const previous = server?.versions.find((v) => v.id === version.id);
    if (previous) {
      if (!same(previous, version)) return FORGED;
    } else {
      const error = dirtyContent(version.sop);
      if (error || version.sop.status !== "draft") return error ?? FORGED;
    }
  }
  if (!server) return null;
  if (server.versions.some((v) => !next.versions.some((n) => n.id === v.id))) return FORGED;

  /* draf yang sedang ditinjau tidak boleh hilang atau ditinggalkan */
  const active = server.drafts.find((d) => d.id === server.activeDraftId);
  const status = active?.sop.status;
  if (status === "review" || status === "approved") {
    if (next.activeDraftId !== server.activeDraftId || !next.drafts.some((d) => d.id === server.activeDraftId)) return LOCKED;
  } else if ((status === "published" || status === "obsolete") && next.activeDraftId !== server.activeDraftId) {
    /* dari SOP terbit hanya boleh pindah ke draf yang benar-benar baru (versi baru) */
    if (server.drafts.some((d) => d.id === next.activeDraftId)) return FORGED;
  }
  if (!next.drafts.some((d) => d.id === next.activeDraftId) && next.activeDraftId !== server.activeDraftId) return FORGED;
  return null;
}
