import { needsReviewer } from "./accounts";
import type { Sop, SopMeta } from "./sop";

export type Severity = "error" | "warning";
export type IssueCode =
  | "no-start"
  | "multiple-start"
  | "no-end"
  | "actor-unnamed"
  | "step-empty-text"
  | "decision-branches"
  | "decision-label"
  | "decision-target"
  | "no-next"
  | "unreachable"
  | "step-duration"
  | "no-control-point"
  | "recording-empty"
  | "distribution-empty"
  | "legal-basis-empty"
  | "approval-reviewer"
  | "approval-approver"
  | "approval-distinct"
  | "revision-description"
  | "date-order"
  | "meta-missing";

export interface Issue {
  code: IssueCode;
  severity: Severity;
  /** "publish": syarat wajib terbit/pengajuan; "audit": saran kelengkapan audit */
  tier?: "publish" | "audit";
  message: string;
  stepId?: string;
  field?: keyof SopMeta;
  section?: "identitas" | "dasar" | "prosedur" | "pengesahan";
}

/** Informasi wajib sebelum pengajuan SOP. */
export const REQUIRED_META: { key: Exclude<keyof SopMeta, "recordingRecords">; label: string }[] = [
  { key: "organization", label: "Nama instansi / usaha" },
  { key: "unit", label: "Unit kerja" },
  { key: "title", label: "Judul SOP" },
  { key: "number", label: "Nomor SOP" },
  { key: "effectiveAt", label: "Tanggal efektif" },
  { key: "reviewAt", label: "Tanggal tinjau ulang" },
  { key: "purpose", label: "Tujuan SOP" },
  { key: "scope", label: "Ruang lingkup" },
];

export function partitionIssues(issues: Issue[]) {
  const publishErrors = issues.filter((i) => i.severity === "error");
  const auditSuggestions = issues.filter((i) => i.severity === "warning");
  return { publishErrors, auditSuggestions };
}

/** Pemeriksaan kelengkapan untuk gerbang pengajuan dan panel dokumen. */
export function validate(sop: Sop): Issue[] {
  const issues: Issue[] = [];
  const num = new Map(sop.steps.map((s, i) => [s.id, i + 1]));
  const byId = new Map(sop.steps.map((s) => [s.id, s]));
  const label = (id: string) => `Langkah ${num.get(id)}`;

  const err = (item: Omit<Issue, "severity" | "tier">): Issue => ({
    ...item,
    severity: "error",
    tier: "publish",
  });
  const warn = (item: Omit<Issue, "severity" | "tier">): Issue => ({
    ...item,
    severity: "warning",
    tier: "audit",
  });

  // alur: Mulai / Selesai
  const starts = sop.steps.filter((s) => s.type === "start");
  if (starts.length === 0) issues.push(err({ code: "no-start", message: "Belum ada langkah bertipe Mulai.", section: "prosedur" }));
  if (starts.length > 1) {
    issues.push(err({ code: "multiple-start", message: `Ada ${starts.length} langkah Mulai; hanya boleh satu.`, stepId: starts[1].id, section: "prosedur" }));
  }
  if (!sop.steps.some((s) => s.type === "end")) issues.push(err({ code: "no-end", message: "Belum ada langkah bertipe Selesai.", section: "prosedur" }));

  // pelaksana
  const unnamed = new Set(sop.actors.filter((a) => a.name.trim() === "").map((a) => a.id));
  const actorIds = new Set(sop.actors.map((a) => a.id));
  for (const s of sop.steps) {
    if (!actorIds.has(s.actorId) || unnamed.has(s.actorId)) {
      issues.push(err({ code: "actor-unnamed", stepId: s.id, message: `${label(s.id)} belum punya pelaksana yang bernama.`, section: "prosedur" }));
    }
  }

  // isi langkah
  for (const s of sop.steps) {
    if (s.text.trim() === "") issues.push(err({ code: "step-empty-text", stepId: s.id, message: `${label(s.id)} belum punya uraian kegiatan.` }));
    if ((s.type === "process" || s.type === "decision") && !(s.duration ?? "").trim()) {
      issues.push(err({ code: "step-duration", stepId: s.id, message: `${label(s.id)} belum mencantumkan waktu.` }));
    }
  }

  // keputusan
  for (const s of sop.steps.filter((x) => x.type === "decision")) {
    if (s.next.length < 2) {
      issues.push(err({ code: "decision-branches", stepId: s.id, message: `${label(s.id)} adalah keputusan tetapi cabangnya kurang dari dua.` }));
    }
    if (s.next.some((n) => (n.label ?? "").trim() === "")) {
      issues.push(err({ code: "decision-label", stepId: s.id, message: `${label(s.id)}: setiap cabang keputusan harus punya label (mis. Ya / Tidak).` }));
    }
    if (s.next.some((n) => !n.to || !byId.has(n.to))) {
      issues.push(err({ code: "decision-target", stepId: s.id, message: `${label(s.id)}: ada cabang yang belum diarahkan ke langkah tujuan.` }));
    }
  }

  // simbol terputus
  for (const s of sop.steps) {
    if (s.type === "end" || s.type === "decision") continue;
    if (!s.next.some((n) => n.to && byId.has(n.to))) {
      issues.push(err({ code: "no-next", stepId: s.id, message: `${label(s.id)} tidak punya langkah berikutnya (simbol terputus).` }));
    }
  }
  if (starts.length >= 1) {
    const seen = new Set<string>();
    const queue = starts.map((s) => s.id);
    while (queue.length) {
      const id = queue.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      for (const n of byId.get(id)?.next ?? []) if (n.to && byId.has(n.to)) queue.push(n.to);
    }
    for (const s of sop.steps) {
      if (!seen.has(s.id)) issues.push(warn({ code: "unreachable", stepId: s.id, message: `${label(s.id)} tidak dapat dicapai dari langkah Mulai.` }));
    }
  }

  const canReachEnd = new Set(sop.steps.filter((s) => s.type === "end").map((s) => s.id));
  let grew = true;
  while (grew) {
    grew = false;
    for (const s of sop.steps) {
      if (!canReachEnd.has(s.id) && s.next.some((branch) => branch.to && canReachEnd.has(branch.to))) {
        canReachEnd.add(s.id);
        grew = true;
      }
    }
  }
  for (const s of sop.steps) {
    if (s.type !== "end" && !canReachEnd.has(s.id) && !issues.some((i) => i.code === "no-next" && i.stepId === s.id)) {
      issues.push(err({ code: "no-next", stepId: s.id, message: `${label(s.id)} tidak memiliki jalur menuju langkah Selesai.` }));
    }
  }

  // saran kelengkapan audit ISO 9001
  if (!sop.steps.some((s) => s.controlPoint)) {
    issues.push(warn({ code: "no-control-point", message: "Belum ada titik kontrol pada prosedur.", section: "prosedur" }));
  }
  if (sop.meta.recordingRecords.length === 0 && !sop.meta.recording.trim()) {
    issues.push(warn({ code: "recording-empty", message: "Pencatatan dan pendataan belum diisi.", section: "dasar" }));
  }
  if (sop.distribution.length === 0) {
    issues.push(warn({ code: "distribution-empty", message: "Daftar distribusi belum diisi.", section: "pengesahan" }));
  }
  if (!sop.meta.legalBasis.trim()) {
    issues.push(warn({ code: "legal-basis-empty", message: "Dasar hukum atau acuan belum dicantumkan.", section: "dasar" }));
  }

  // syarat wajib pengesahan saat berstatus draf
  if (sop.status === "draft") {
    const reviewed = needsReviewer(sop.approval.owner?.accountId);
    if (reviewed && !sop.approval.reviewer?.accountId) {
      issues.push(err({ code: "approval-reviewer", message: "Pemeriksa belum dipilih.", section: "pengesahan" }));
    }
    if (!sop.approval.approver?.accountId) {
      issues.push(err({ code: "approval-approver", message: "Pengesah belum dipilih.", section: "pengesahan" }));
    }
    const approvalIds = [sop.approval.owner?.accountId, reviewed ? sop.approval.reviewer?.accountId : undefined, sop.approval.approver?.accountId].filter(Boolean);
    if (new Set(approvalIds).size !== approvalIds.length) {
      issues.push(err({ code: "approval-distinct", message: "Penyusun, pemeriksa, dan pengesah harus orang yang berbeda.", section: "pengesahan" }));
    }
    if (sop.meta.version !== "1.0" && !sop.approval.changeDescription?.trim()) {
      issues.push(err({ code: "revision-description", message: "Uraian perubahan wajib diisi untuk versi baru.", section: "pengesahan" }));
    }
  }

  // bidang identitas dan maksud wajib sebelum pengajuan
  for (const m of REQUIRED_META) {
    if (sop.meta[m.key].trim() === "") {
      const section = ["purpose", "scope"].includes(m.key) ? "dasar" as const : "identitas" as const;
      issues.push(err({ code: "meta-missing", field: m.key, section, message: `Informasi SOP: "${m.label}" masih kosong.` }));
    }
  }

  // urutan tanggal: pembuatan <= revisi terakhir <= efektif < tinjau ulang. Hanya peringatan: tanggal sering diisi bertahap.
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  const dates = ([["createdAt", "tanggal pembuatan"], ["revisedAt", "tanggal revisi"], ["effectiveAt", "tanggal efektif"], ["reviewAt", "tanggal tinjau ulang"]] as const)
    .map(([key, name]) => ({ key, name, value: sop.meta[key].trim() }))
    .filter((d) => ISO.test(d.value) && !Number.isNaN(Date.parse(d.value)));
  for (let i = 1; i < dates.length; i++) {
    const [before, after] = [dates[i - 1], dates[i]];
    const bad = after.key === "reviewAt" ? after.value <= before.value : after.value < before.value;
    if (bad) {
      const rel = after.key === "reviewAt" ? "harus setelah" : "tidak boleh lebih awal dari";
      issues.push(warn({ code: "date-order", field: after.key, section: "identitas", message: `Urutan tanggal: ${after.name} ${rel} ${before.name}.` }));
    }
  }

  // syarat wajib terbit dulu, lalu saran kelengkapan audit
  return [...issues.filter((i) => i.severity === "error"), ...issues.filter((i) => i.severity === "warning")];
}
