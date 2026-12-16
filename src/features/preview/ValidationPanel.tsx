import { partitionIssues, type Issue } from "@/domain/validate";
import { cx } from "@/lib/files";

interface Props {
  issues: Issue[];
  onGo: (issue: Issue) => void;
  /** true saat pengguna menekan Cetak tetapi masih ada masalah */
  confirming: boolean;
  onPrintAnyway: () => void;
  onDismiss: () => void;
}

export default function ValidationPanel({ issues, onGo, confirming, onPrintAnyway, onDismiss }: Props) {
  const { publishErrors, auditSuggestions } = partitionIssues(issues);

  if (issues.length === 0) {
    return (
      <p role="status" className="no-print mb-4 flex items-center gap-2 text-ok">
        <span aria-hidden className="inline-block h-2 w-2 rounded-full bg-ok" />
        Pemeriksaan kelengkapan: tidak ada masalah. Dokumen siap dicetak dan diaudit.
      </p>
    );
  }

  const renderGroup = (title: string, subtitle: string, items: Issue[], tone: "error" | "warning") => {
    if (items.length === 0) return null;
    const isError = tone === "error";
    return (
      <div className={cx("border-l-4 bg-surface p-4", isError ? "border-l-danger" : "border-l-decision")}>
        <h3 className="serif text-lg font-semibold">
          {title} ({items.length})
        </h3>
        <p className="mt-1 text-muted">{subtitle}</p>
        <ul className="mt-3 border-t border-line">
          {items.map((i, k) => (
            <li key={`${i.code}-${k}`} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2">
              <p className="min-w-0 flex-1 basis-60">
                <span className={cx("mr-2 font-semibold", isError ? "text-danger" : "text-decision")}>
                  {isError ? "Wajib" : "Saran"}
                </span>
                {i.message}
              </p>
              {(i.stepId || i.field || i.section) && (
                <button className="btn" onClick={() => onGo(i)}>
                  {i.stepId ? "Buka langkah" : "Buka informasi"}
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    );
  };

  return (
    <section aria-label="Pemeriksaan kelengkapan" className="no-print mb-6 max-w-3xl space-y-4">
      <div>
        <h2 className="serif text-xl font-semibold">Pemeriksaan kelengkapan</h2>
        <p className="mt-1 text-muted">
          {publishErrors.length > 0 && `${publishErrors.length} syarat wajib terbit`}
          {publishErrors.length > 0 && auditSuggestions.length > 0 && " · "}
          {auditSuggestions.length > 0 && `${auditSuggestions.length} saran kelengkapan audit`}
        </p>
      </div>

      {renderGroup(
        "Syarat wajib terbit",
        "Harus dipenuhi sebelum SOP diajukan atau diterbitkan sebagai dokumen terkendali.",
        publishErrors,
        "error"
      )}

      {renderGroup(
        "Saran kelengkapan audit",
        "Rekomendasi penguatan bukti keterlacakan dan kesiapan audit ISO 9001 (tidak memblokir cetak draf).",
        auditSuggestions,
        "warning"
      )}

      {confirming && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Lanjutkan mencetak?">
          <button className="btn btn-primary" onClick={onPrintAnyway}>Cetak tetap</button>
          <button className="btn" onClick={onDismiss}>Perbaiki dulu</button>
        </div>
      )}
    </section>
  );
}
