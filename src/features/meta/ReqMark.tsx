import { REQUIRED_META } from "@/domain/validate";
import type { SopMeta } from "@/domain/sop";

/** Penanda Wajib atau Opsional di samping label, memakai daftar yang sama dengan validasi pengajuan. */
export function ReqMark({ field, optionalText = "Opsional" }: { field: Exclude<keyof SopMeta, "recordingRecords">; optionalText?: string }) {
  const required = REQUIRED_META.some((m) => m.key === field);
  return <span className={required ? "ml-1.5 text-xs font-semibold text-danger" : "ml-1.5 text-xs text-muted"}>{required ? "Wajib" : optionalText}</span>;
}
