import { useEffect } from "react";

const LANGKAH = [
  "Isi nama pelaksana di Prosedur. Setiap pelaksana menjadi satu lajur flowchart.",
  "Tambahkan langkah di tabel Prosedur. Flowchart akan mengikuti urutannya.",
  "Lengkapi Identitas, Dasar SOP, dan Pengesahan dan revisi, lalu buka Pratinjau dan cetak.",
];

const PINTASAN: [string, string][] = [
  ["Ctrl + Z", "Urungkan"],
  ["Ctrl + Shift + Z", "Ulangi"],
  ["Ctrl + P", "Cetak"],
];

export default function Panduan({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      <button type="button" className="pop-scrim no-print" aria-label="Tutup panduan" tabIndex={-1} onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="panduan-judul"
        className="pop-card no-print"
        style={{ left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: 520, padding: 22 }}
      >
        <h2 id="panduan-judul" className="serif text-xl font-semibold">Tiga langkah awal</h2>
        <ol className="mt-3 list-decimal pl-5">
          {LANGKAH.map((t) => <li key={t} className="py-0.5">{t}</li>)}
        </ol>
        <p className="mt-3 text-muted">Klik simbol di flowchart untuk melompat ke barisnya di tabel. Data tersimpan otomatis di database.</p>
        <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-muted">
          {PINTASAN.map(([k, v]) => (
            <div key={k} className="flex gap-2"><dt className="font-semibold text-ink">{k}</dt><dd>{v}</dd></div>
          ))}
        </dl>
        <div className="mt-5 flex justify-end">
          <button type="button" className="btn btn-primary" autoFocus onClick={onClose}>Mengerti</button>
        </div>
      </div>
    </>
  );
}
