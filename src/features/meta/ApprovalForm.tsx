"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { accountById, approverCandidates, needsReviewer, reviewerCandidates, type Account, isInactiveAccount } from "@/domain/accounts";
import type { AuditEntry, AuditKind } from "@/domain/audit";
import type { Sop } from "@/domain/sop";
import ConflictCheck from "./ConflictCheck";
import { partitionIssues, type Issue } from "@/domain/validate";
import { bumpVersion } from "@/domain/version";
import { APPROVAL_STAGES } from "@/store/workspace";
import { useSopStore } from "@/store/sopStore";

type Decision = "approve" | "reject";

export default function ApprovalForm({
  sop,
  account,
  readOnly = false,
  actionsDisabled = false,
  canSubmit,
  onSubmit,
  onDecision,
  onWithdraw,
  onCreateVersion,
  issues = [],
  onGo,
  onOpenSettings,
  audit = [],
}: {
  sop: Sop;
  account: Account | null;
  readOnly?: boolean;
  actionsDisabled?: boolean;
  canSubmit: boolean;
  onSubmit: () => void;
  onDecision: (decision: Decision, reason: string) => void;
  onWithdraw: () => void;
  onCreateVersion: (version: string, description: string, sections?: string) => void;
  /** hasil validate(): dipakai menampilkan bidang wajib yang masih kurang saat pengajuan nonaktif */
  issues?: Issue[];
  onGo?: (issue: Issue) => void;
  /** membuka Pengaturan untuk membuat tanda tangan */
  onOpenSettings?: () => void;
  /** log audit dokumen ini; dipakai untuk riwayat keputusan per orang */
  audit?: AuditEntry[];
}) {
  const apply = useSopStore((s) => s.apply);
  const [reason, setReason] = useState("");
  const [distributionUnit, setDistributionUnit] = useState("");
  const [distributionForm, setDistributionForm] = useState<"cetak" | "elektronik">("elektronik");
  const [revisionDescription, setRevisionDescription] = useState("");
  const [revisionSections, setRevisionSections] = useState("");
  const [versionKind, setVersionKind] = useState<"minor" | "major">("minor");

  const reviewer = sop.approval.reviewer;
  const approver = sop.approval.approver;
  const owns = !!account && sop.approval.owner?.accountId === account.id;
  const canReview = !!account && sop.status === "review" && reviewer?.accountId === account.id && !owns;
  const canApprove = !!account && sop.status === "approved" && approver?.accountId === account.id && !owns;
  const waiting = sop.status === "review" ? reviewer : sop.status === "approved" ? approver : undefined;
  const ownerAccount = accountById(sop.approval.owner?.accountId);
  const reviewerOptions = reviewerCandidates(ownerAccount);
  const reviewed = needsReviewer(sop.approval.owner?.accountId);
  const approverOptions = approverCandidates(ownerAccount);

  /* Bila hanya ada satu kandidat (Manager departemen yang sama; Direktur), orangnya sudah pasti: ditetapkan otomatis dan
     tidak perlu dropdown. Dropdown baru muncul bila kandidatnya lebih dari satu. Jabatan disamakan dengan data akun terbaru. */
  const soleReviewer = reviewed && reviewerOptions.length === 1 ? reviewerOptions[0] : undefined;
  const soleApprover = approverOptions.length === 1 ? approverOptions[0] : undefined;
  const autoAssignable = !readOnly && sop.status === "draft" && !!ownerAccount;
  useEffect(() => {
    if (!autoAssignable) return;
    const stale = (cur: { accountId?: string; name: string; title: string } | undefined, sole: Account | undefined) =>
      !!sole && (cur?.accountId !== sole.id || cur.name !== sole.name || cur.title !== sole.title);
    const fixReviewer = stale(reviewer, soleReviewer);
    const fixApprover = stale(approver, soleApprover);
    if (!fixReviewer && !fixApprover) return;
    apply((cur) => ({
      ...cur,
      approval: {
        ...cur.approval,
        ...(fixReviewer && soleReviewer ? { reviewer: { accountId: soleReviewer.id, name: soleReviewer.name, title: soleReviewer.title } } : {}),
        ...(fixApprover && soleApprover ? { approver: { accountId: soleApprover.id, name: soleApprover.name, title: soleApprover.title } } : {}),
      },
    }));
  }, [autoAssignable, soleReviewer, soleApprover, reviewer, approver, apply]);

  const setReviewer = (id: string) => {
    const selected = accountById(id);
    apply((cur) => ({
      ...cur,
      approval: {
        ...cur.approval,
        reviewer: selected ? { accountId: selected.id, name: selected.name, title: selected.title } : undefined,
      },
    }));
  };
  const setApprover = (id: string) => {
    const selected = accountById(id);
    apply((cur) => ({
      ...cur,
      approval: {
        ...cur.approval,
        approver: selected ? { accountId: selected.id, name: selected.name, title: selected.title } : undefined,
      },
    }));
  };
  const addDistribution = () => {
    const unit = distributionUnit.trim();
    if (!unit) return;
    apply((cur) => ({ ...cur, distribution: [...cur.distribution, { unit, form: distributionForm }] }));
    setDistributionUnit("");
  };
  const createVersion = () => {
    const description = revisionDescription.trim();
    if (!description) return;
    const version = bumpVersion(sop.meta.version || "1.0", versionKind);
    onCreateVersion(version, description, revisionSections.trim());
    setRevisionDescription("");
    setRevisionSections("");
  };
  const missing = partitionIssues(issues).publishErrors;
  const stage = sop.status === "draft" ? 0 : sop.status === "review" ? 1 : sop.status === "approved" ? 2 : 3;
  const statusLabel = sop.status === "draft" ? "Draf" : sop.status === "review" ? "Ditinjau" : sop.status === "approved" ? "Disetujui" : sop.status === "published" ? "Terbit" : "Tidak berlaku";

  return (
    <div className="mx-auto grid max-w-[760px] grid-cols-1 content-start gap-8 @min-[900px]:max-w-[1180px] @min-[900px]:grid-cols-2 @min-[900px]:gap-x-10">
      <header className="flex flex-wrap items-center justify-between gap-3 @min-[900px]:col-span-2">
        <div>
          <h2 className="text-2xl font-semibold">Pengesahan dan revisi</h2>
          <p className="text-sm text-muted">Penugasan pemeriksa, cap persetujuan, riwayat versi, dan distribusi.</p>
        </div>
        <span className="rounded-full bg-action-soft px-3 py-1 text-sm font-semibold text-action-strong">{statusLabel}</span>
      </header>

      {sop.status === "draft" && sop.approval.rejection && (
        <div role="alert" className="rounded-lg border border-danger bg-danger-soft p-3 text-sm text-danger @min-[900px]:col-span-2">
          <b>Dikembalikan oleh {sop.approval.rejection.name}{sop.approval.rejection.stage === "review" ? " (pemeriksa)" : " (pengesah)"}.</b>
          <p className="mt-1 whitespace-pre-wrap text-ink">{sop.approval.rejection.reason}</p>
          <p className="mt-1 text-xs">Perbaiki SOP lalu ajukan kembali.</p>
        </div>
      )}

      <ol className={`grid gap-2 ${reviewed ? "grid-cols-4" : "grid-cols-3"} @min-[900px]:col-span-2`} aria-label="Tahap persetujuan">
        {APPROVAL_STAGES.map(([name, who], i) => ({ name, who, i })).filter((s) => reviewed || s.i !== 1).map(({ name, who, i }, n) => (
          <li key={name} aria-current={i === stage ? "step" : undefined} className={`rounded-lg border p-2 text-xs ${i === stage ? "border-action bg-action-soft text-ink" : i < stage ? "border-line bg-surface text-ok" : "border-line bg-surface text-muted"}`}>
            <b className="block text-sm">{i < stage ? "✓ " : `${n + 1}. `}{name}</b>
            <span className="hidden @min-[640px]:block">{who}</span>
          </li>
        ))}
      </ol>

      {account && (account.isAdmin || account.role !== "staf") && <ConflictCheck docId={sop.id} version={sop.status} />}

      <section className="grid min-w-0 grid-cols-1 content-start gap-4 border-t border-ink pt-3 @min-[900px]:col-start-1 @min-[900px]:row-start-3">
        <h3 className="text-xl font-semibold">Blok pengesahan</h3>
        <div className="grid grid-cols-1 gap-3">
          <PersonCard label="Disusun oleh · otomatis" name={sop.approval.owner?.name || account?.name || "Belum ditetapkan"} title={sop.approval.owner?.title || account?.title || ""} entries={historyOf(audit, sop.id, sop.approval.owner?.accountId || account?.id)} />
          {reviewed && soleReviewer && (
            <PersonCard label="Diperiksa oleh · otomatis" name={reviewer?.name || soleReviewer.name} title={reviewer?.title || soleReviewer.title} entries={historyOf(audit, sop.id, reviewer?.accountId || soleReviewer.id)}>
            </PersonCard>
          )}
          {reviewed && !soleReviewer && (
            <PersonCard labelFor="approval-reviewer" label="Diperiksa oleh" entries={historyOf(audit, sop.id, reviewer?.accountId)} control={
              <select id="approval-reviewer" className="field mt-1" title={reviewer ? `${reviewer.name} · ${reviewer.title}` : undefined} disabled={readOnly || sop.status !== "draft"} value={reviewer?.accountId ?? ""} onChange={(e) => setReviewer(e.target.value)}>
                <option value="">Pilih pemeriksa</option>
                {reviewerOptions.map((person) => <option key={person.id} value={person.id}>{person.name} · {person.title}</option>)}
              </select>
            }>
            </PersonCard>
          )}
          {!reviewed && <p className="self-center text-sm text-muted">SOP buatan Manager langsung disahkan Direktur.</p>}
          {soleApprover && (
            <PersonCard label="Disahkan oleh · otomatis" name={approver?.name || soleApprover.name} title={approver?.title || soleApprover.title} entries={historyOf(audit, sop.id, approver?.accountId || soleApprover.id)}>
            </PersonCard>
          )}
          {!soleApprover && (
            <PersonCard labelFor="approval-approver" label="Disahkan oleh" entries={historyOf(audit, sop.id, approver?.accountId)} control={
              <select id="approval-approver" className="field mt-1" title={approver ? `${approver.name} · ${approver.title}` : undefined} disabled={readOnly || sop.status !== "draft"} value={approver?.accountId ?? ""} onChange={(e) => setApprover(e.target.value)}>
                <option value="">Pilih pengesah</option>
                {approverOptions.map((person) => <option key={person.id} value={person.id}>{person.name} · {person.title}</option>)}
              </select>
            }>
            </PersonCard>
          )}
        </div>
        {sop.status === "draft" && (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-primary" disabled={readOnly || !canSubmit} onClick={onSubmit}>{reviewed ? "Ajukan untuk ditinjau" : "Ajukan untuk disahkan"}</button>
            {!canSubmit && <p className="text-sm text-muted">Lengkapi {missing.length > 0 ? `${missing.length} syarat wajib berikut` : "semua bidang wajib"} sebelum mengajukan.</p>}
          </div>
        )}
        {sop.status === "draft" && !canSubmit && missing.length > 0 && (
          <ul aria-label="Syarat wajib yang belum terpenuhi" className="grid gap-1 rounded-lg border border-line bg-surface p-3 text-sm">
            {missing.map((issue, k) => (
              <li key={`${issue.code}-${k}`} className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 flex-1 basis-56">{issue.message}</span>
                {onGo && (issue.stepId || issue.field || issue.section) && issue.section !== "pengesahan" && <button type="button" className="btn btn-quiet min-h-8" onClick={() => onGo(issue)}>Isi sekarang</button>}
              </li>
            ))}
          </ul>
        )}
        {(canReview || canApprove) && (
          <div className="grid gap-3 rounded-lg border border-line bg-surface p-4">
            <p className="font-semibold">{canReview ? "Tinjauan pemeriksa" : "Pengesahan akhir"}</p>
            <label className="label" htmlFor="rejection-reason">Catatan untuk penyusun (wajib bila menolak, opsional bila setuju)</label>
            <textarea id="rejection-reason" className="field" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
            {!account?.hasSignature && (
              <p role="status" className="flex flex-wrap items-center gap-2 rounded-md bg-decision-soft p-3 text-sm">
                <span>Buat tanda tangan digital Anda dulu (Pengaturan &gt; Akun) sebelum menyetujui. Menolak tidak memerlukannya.</span>
                {onOpenSettings && <button type="button" className="btn min-h-9 text-sm" onClick={onOpenSettings}>Buka Pengaturan</button>}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" disabled={actionsDisabled || !account?.hasSignature} onClick={() => { onDecision("approve", reason.trim()); setReason(""); }}>{canReview ? "Setuju dan teruskan" : "Setuju dan terbitkan"}</button>
              <button type="button" className="btn btn-danger" disabled={actionsDisabled || !reason.trim()} onClick={() => { onDecision("reject", reason.trim()); setReason(""); }}>Tolak dan kembalikan ke Draf</button>
              {!reason.trim() && <p className="basis-full text-xs text-muted">Tulis catatan di atas agar bisa menolak.</p>}
            </div>
          </div>
        )}
        {owns && (sop.status === "review" || sop.status === "approved") && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface p-3">
            <button type="button" className="btn" disabled={actionsDisabled} onClick={onWithdraw}>Tarik kembali pengajuan</button>
            <p className="text-sm text-muted">Mengembalikan SOP ke Draf agar bisa disunting lagi. Cap tinjauan yang sudah ada dihapus dan pengajuan harus diulang.</p>
          </div>
        )}
        {sop.status !== "draft" && !canReview && !canApprove && (
          <p className="text-sm text-muted">Isi dokumen terkunci selama proses persetujuan.{waiting
            ? waiting.accountId && isInactiveAccount(waiting.accountId)
              ? ` Akun ${waiting.name} sudah nonaktif. SOP menunggu ${sop.status === "review" ? "Manager departemen yang sama" : "Direktur"} pengganti; setelah admin membuat akunnya, tahap ini diteruskan otomatis.`
              : ` Menunggu keputusan ${waiting.name} (${sop.status === "review" ? "pemeriksa" : "pengesah"}).`
            : ""}{account ? ` Anda masuk sebagai ${account.name}.` : ""}</p>
        )}
      </section>

      <section className="grid min-w-0 grid-cols-1 content-start gap-3 border-t border-ink pt-3 @min-[900px]:col-span-2 @min-[900px]:row-start-4">
        <h3 className="text-xl font-semibold">Riwayat revisi</h3>
        {sop.revisions.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line-strong p-4 text-sm text-muted">Belum ada versi terbit. Riwayat perubahan muncul di sini setelah SOP ini terbit.</p>
        ) : (
        <div>
          <table className="w-full table-fixed border-collapse text-sm [&_td]:break-words [&_th]:break-words">
            <colgroup><col className="w-[9%]" /><col className="w-[15%]" /><col className="w-[26%]" /><col className="w-[16%]" /><col className="w-[17%]" /><col className="w-[17%]" /></colgroup>
            <thead><tr className="text-left"><th className="p-2">Versi</th><th className="p-2">Tanggal</th><th className="p-2">Uraian perubahan</th><th className="p-2">Bagian diubah</th><th className="p-2">Dibuat oleh</th><th className="p-2">Disahkan oleh</th></tr></thead>
            <tbody>
              {sop.revisions.map((revision, index) => <tr key={`${revision.version}-${index}`} className="border-t border-line"><td className="p-2">{revision.version}</td><td className="p-2">{revision.date}</td><td className="p-2">{revision.description}</td><td className="p-2">{revision.sections || "–"}</td><td className="p-2">{revision.createdBy}</td><td className="p-2">{revision.approvedBy}</td></tr>)}
            </tbody>
          </table>
        </div>
        )}
        {sop.status === "published" && (
          <div className="grid gap-2 rounded-lg bg-surface p-3 @min-[640px]:grid-cols-[minmax(0,1fr)_auto_auto]">
            <input className="field" aria-label="Uraian perubahan versi baru" placeholder="Uraian perubahan wajib" value={revisionDescription} onChange={(e) => setRevisionDescription(e.target.value)} />
            <select className="field" aria-label="Jenis kenaikan versi" value={versionKind} onChange={(e) => setVersionKind(e.target.value as "minor" | "major")}><option value="minor">Versi minor</option><option value="major">Versi mayor</option></select>
            <button type="button" className="btn btn-primary" disabled={!revisionDescription.trim()} onClick={createVersion}>Buat versi baru</button>
            <input className="field @min-[640px]:col-span-3" aria-label="Bagian yang diubah (opsional)" placeholder="Bagian yang diubah, opsional. Contoh: Bagian 6.1 dan 7" value={revisionSections} onChange={(e) => setRevisionSections(e.target.value)} />
          </div>
        )}
      </section>

      <section className="grid min-w-0 grid-cols-1 content-start gap-3 border-t border-ink pt-3 @min-[900px]:col-start-2 @min-[900px]:row-start-3">
        <div><h3 className="text-xl font-semibold">Daftar distribusi</h3><p className="text-sm text-muted">Unit atau jabatan penerima salinan.</p></div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2">
          <input className="field" aria-label="Unit atau jabatan penerima" placeholder="Unit / jabatan" value={distributionUnit} disabled={readOnly} onChange={(e) => setDistributionUnit(e.target.value)} />
          <select className="field" aria-label="Bentuk distribusi" value={distributionForm} disabled={readOnly} onChange={(e) => setDistributionForm(e.target.value as "cetak" | "elektronik")}><option value="elektronik">Elektronik</option><option value="cetak">Cetak</option></select>
          <button type="button" className="btn" disabled={readOnly || !distributionUnit.trim()} onClick={addDistribution}>Tambah</button>
        </div>
        <ul className="grid gap-2">
          {sop.distribution.map((entry, index) => <li key={`${entry.unit}-${index}`} className="flex items-center gap-2 rounded-md border border-line p-2 text-sm"><span className="flex-1">{entry.unit}</span><span>{entry.form}</span><button type="button" className="btn btn-danger" disabled={readOnly} aria-label={`Hapus distribusi ${entry.unit}`} onClick={() => apply((cur) => ({ ...cur, distribution: cur.distribution.filter((_, i) => i !== index) }))}>Hapus</button></li>)}
          {sop.distribution.length === 0 && <li className="text-sm text-muted">Daftar distribusi belum diisi.</li>}
        </ul>
      </section>
    </div>
  );
}

const HISTORY_LABEL: Partial<Record<AuditKind, string>> = {
  submitted: "Mengajukan",
  withdrawn: "Menarik pengajuan",
  approved: "Menyetujui",
  rejected: "Menolak",
  published: "Mengesahkan dan menerbitkan",
};

/** Keputusan dan pengajuan satu orang pada dokumen ini, terbaru di atas. */
function historyOf(audit: AuditEntry[], docId: string, accountId: string | undefined): AuditEntry[] {
  if (!accountId) return [];
  return audit.filter((e) => e.docId === docId && e.actorId === accountId && e.kind in HISTORY_LABEL).sort((a, b) => b.at.localeCompare(a.at));
}

/** Catatan dari field `note`; entri lama hanya menyimpan alasan penolakan di teks. */
function noteOf(entry: AuditEntry): string {
  return entry.note ?? (entry.kind === "rejected" ? entry.detail.replace(/^SOP ditolak:\s*/, "") : "");
}

function PersonCard({ label, labelFor, name, title, control, entries, children }: {
  label: string;
  labelFor?: string;
  name?: string;
  title?: string;
  control?: ReactNode;
  entries: AuditEntry[];
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <div className="rounded-lg border border-line bg-surface p-3">
      <div className="flex items-start justify-between gap-3">
        {labelFor ? <label className="label" htmlFor={labelFor}>{label}</label> : <p className="label">{label}</p>}
        {entries.length > 0 && (
          <button type="button" className="btn btn-quiet min-h-8 shrink-0 text-xs" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((v) => !v)}>
            {`Riwayat (${entries.length})`}
          </button>
        )}
      </div>
      {control ?? (
        <>
          <p className="mt-1 font-semibold">{name}</p>
          <p className="text-sm text-muted">{title}</p>
        </>
      )}
      {children}
      {open && (
        <ol id={listId} aria-label={`Riwayat ${label}`} className="mt-3 grid gap-2 border-t border-line pt-3 text-sm">
          {entries.map((entry) => {
            const note = noteOf(entry);
            const rejected = entry.kind === "rejected";
            return (
              <li key={entry.id}>
                <p>
                  <b className={rejected ? "text-danger" : undefined}>{HISTORY_LABEL[entry.kind]}</b>
                  <span className="text-xs text-muted"> · {new Date(entry.at).toLocaleString("id-ID")}</span>
                </p>
                {note && <p className={`mt-0.5 whitespace-pre-wrap rounded-md p-2 ${rejected ? "bg-danger-soft text-danger" : "bg-action-soft text-ink"}`}>{note}</p>}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
