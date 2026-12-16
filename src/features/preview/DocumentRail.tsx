"use client";

import { DENSITY, FONTS, MAX_PT, MIN_PT, type DocFont, type DocInfo, type Density, type Orientation } from "@/domain/docView";
import type { SopView } from "@/domain/sop";
import { REQUIRED_META, type Issue } from "@/domain/validate";
import { cx } from "@/lib/files";
import { IconAlert, IconCheck } from "../editor/icons";

export type RailTab = "kelengkapan" | "tampilan";

interface Props {
  info: DocInfo;
  actorCount: number;
  issues: Issue[];
  tab: RailTab;
  onTab: (t: RailTab) => void;
  onGo: (issue: Issue) => void;
  /** true saat pengguna menekan Cetak tetapi masih ada masalah */
  confirming: boolean;
  onPrintAnyway: () => void;
  onDismiss: () => void;
  onView: (patch: SopView) => void;
  onReset: () => void;
  readOnly?: boolean;
  className?: string;
}

const WHERE: Partial<Record<string, string>> = {
  organization: "Tampil di kop dokumen",
  unit: "Tampil di kop dan tabel identitas",
  title: "Tampil sebagai judul dokumen",
  number: "Tampil di tabel identitas",
  createdAt: "Tampil di tabel identitas",
};

const ORIENT_LABEL: Record<"portrait" | "landscape", string> = { portrait: "potret", landscape: "lanskap" };

function Seg<T extends string>({ label, value, options, onChange, disabled = false }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div className="dv-seg" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} disabled={disabled} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}

function Switch({ label, hint, checked, disabled, sub, readOnly, onChange }: { label: string; hint?: string; checked: boolean; disabled?: boolean; sub?: boolean; readOnly?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={cx("dv-switch", sub && "sub")}>
      <span>
        <b>{label}</b>
        {hint && <small>{hint}</small>}
      </span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} readOnly={readOnly} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function Kelengkapan({ issues, confirming, onGo, onPrintAnyway, onDismiss }: Pick<Props, "issues" | "confirming" | "onGo" | "onPrintAnyway" | "onDismiss">) {
  const errors = issues.filter((i) => i.severity === "error").length;
  const warnings = issues.length - errors;
  return (
    <section aria-label="Pemeriksaan kelengkapan" className="dv-pane">
      <div className="dv-head">
        <h2>Pemeriksaan kelengkapan</h2>
        {issues.length === 0 ? (
          <p className="mt-2 flex items-center gap-2 text-ok">
            <IconCheck />
            Tidak ada masalah. Dokumen siap dicetak.
          </p>
        ) : (
          <p>
            {errors > 0 && `${errors} kesalahan`}
            {errors > 0 && warnings > 0 && " dan "}
            {warnings > 0 && `${warnings} peringatan`}
            . Dokumen tetap bisa dicetak, tetapi hasilnya mungkin tidak lengkap.
          </p>
        )}
      </div>

      {issues.length > 0 && (
        <ul className="mt-2">
          {issues.map((i, k) => {
            const isError = i.severity === "error";
            const metaLabel = i.field ? REQUIRED_META.find((r) => r.key === i.field)?.label : undefined;
            const title = i.field && !i.stepId ? (metaLabel ?? i.message) : i.message;
            const where = i.field && !i.stepId ? WHERE[i.field] : undefined;
            return (
              <li key={k} className="dv-item">
                <span aria-hidden className={cx("dv-ico", isError ? "bg-danger-soft text-danger" : "bg-decision-soft text-decision")}>
                  <IconAlert />
                </span>
                <div className="t">
                  <b>{title}</b>
                  <small>{isError ? "Kesalahan" : "Peringatan"}{where ? `. ${where}` : ""}</small>
                </div>
                {(i.stepId || i.field || i.section) && <button className="dv-go" onClick={() => onGo(i)}>{i.stepId ? "Buka langkah" : "Isi"}</button>}
              </li>
            );
          })}
        </ul>
      )}

      {issues.length > 0 && !confirming && <p className="dv-note px-4">Peringatan tidak memblokir cetak. Cetak akan meminta konfirmasi.</p>}
      {confirming && (
        <div className="mx-4 mt-3 grid gap-2 rounded-lg bg-head p-3" role="group" aria-label="Lanjutkan mencetak?">
          <p className="font-medium">Masih ada temuan. Cetak sekarang?</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={onPrintAnyway}>Cetak tetap</button>
            <button className="btn" onClick={onDismiss}>Perbaiki dulu</button>
          </div>
        </div>
      )}
    </section>
  );
}

function Tampilan({ info, actorCount, onView, onReset, readOnly }: Pick<Props, "info" | "actorCount" | "onView" | "onReset" | "readOnly">) {
  const { view, orient, pt, maxPt } = info;
  const { show } = view;
  const setShow = (patch: NonNullable<SopView["show"]>) => onView({ show: patch });

  let orientNote: string;
  if (view.orientation === "auto") {
    orientNote = `Otomatis: potret untuk 1 sampai 2 pelaksana, lanskap untuk 3 atau lebih. SOP ini punya ${actorCount} pelaksana, jadi memakai ${ORIENT_LABEL[orient]}.`;
  } else if (info.narrow) {
    orientNote = `Dengan ${actorCount} pelaksana, ${ORIENT_LABEL[orient]} terlalu sempit sehingga lajur dan teks bisa terpotong. Pertimbangkan lanskap atau matikan kolom Mutu baku.`;
  } else {
    orientNote = `Orientasi dikunci ke ${ORIENT_LABEL[orient]}. Pilih Otomatis untuk mengikuti jumlah pelaksana.`;
  }

  return (
    <div className="dv-pane">
      <fieldset className="dv-set">
        <legend>Orientasi kertas</legend>
        <Seg<Orientation> label="Orientasi kertas" value={view.orientation} disabled={readOnly} onChange={(v) => onView({ orientation: v })} options={[["auto", "Otomatis"], ["portrait", "Potret"], ["landscape", "Lanskap"]]} />
        <p className="dv-note" role="status">{orientNote}</p>
      </fieldset>

      <fieldset className="dv-set">
        <legend>Jenis huruf</legend>
        <div className="dv-fonts">
          {(Object.keys(FONTS) as DocFont[]).map((f) => (
            <label key={f} className="dv-font">
              <input type="radio" name="doc-font" value={f} checked={view.font === f} disabled={readOnly} onChange={() => onView({ font: f })} />
              <span className="aa" style={{ fontFamily: FONTS[f].heading }} aria-hidden>Aa</span>
              <b>{FONTS[f].label}</b>
              <small>{FONTS[f].hint}</small>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="dv-set">
        <legend>Ukuran huruf isi tabel</legend>
        <div className="dv-step">
          <button type="button" aria-label="Kecilkan huruf" disabled={readOnly || pt <= MIN_PT} onClick={() => onView({ fontPt: pt - 1 })}>−</button>
          <output aria-live="polite">{pt} pt</output>
          <button type="button" aria-label="Besarkan huruf" disabled={readOnly || pt >= maxPt} onClick={() => onView({ fontPt: pt + 1 })}>+</button>
        </div>
        <p className="dv-note">
          Judul dan kop menyesuaikan secara proporsional.
          {maxPt < MAX_PT && ` Potret dengan kolom Mutu baku dibatasi sampai ${maxPt} pt.`}
        </p>
      </fieldset>

      <fieldset className="dv-set">
        <legend>Kerapatan baris</legend>
        <Seg<Density> label="Kerapatan baris" value={view.density} disabled={readOnly} onChange={(v) => onView({ density: v })} options={(Object.keys(DENSITY) as Density[]).map((d) => [d, DENSITY[d].label])} />
      </fieldset>

      <fieldset className="dv-set">
        <legend>Elemen dokumen</legend>
        <Switch label="Kop instansi" hint="Wajib untuk identitas dokumen" checked={show.kop} disabled readOnly={readOnly} onChange={(v) => setShow({ kop: v })} />
        <Switch label="Tabel identitas" hint="Bidang wajib audit" checked={show.identity} disabled readOnly={readOnly} onChange={(v) => setShow({ identity: v })} />
        <Switch sub label="Sembunyikan baris opsional yang kosong" hint="Baris wajib tetap tampil" checked={show.hideEmptyRows} disabled={readOnly || !show.identity} onChange={(v) => setShow({ hideEmptyRows: v })} />
        <Switch label="Kolom Mutu baku" hint="Wajib: waktu proses dan keputusan" checked={show.quality} disabled readOnly={readOnly} onChange={(v) => setShow({ quality: v })} />
        <Switch label="Kolom Keterangan" checked={show.note} disabled={readOnly} onChange={(v) => setShow({ note: v })} />
        <Switch label="Kepala halaman" hint="Wajib: nomor, versi, judul, dan halaman" checked={show.header} disabled readOnly={readOnly} onChange={(v) => setShow({ header: v })} />
        <Switch label="Ruang tanda tangan basah" hint="Cap persetujuan digital tetap dicetak" checked={show.signature} disabled={readOnly} onChange={(v) => setShow({ signature: v })} />
        <p className="dv-note">Mematikan kolom melebarkan kolom lain, sehingga teks tidak terpotong.</p>
      </fieldset>

      <fieldset className="dv-set">
        <legend className="sr-only">Pengaturan awal</legend>
        <button type="button" className="btn w-full" disabled={readOnly} onClick={onReset}>Kembalikan ke standar</button>
      </fieldset>
    </div>
  );
}

export default function DocumentRail(props: Props) {
  const { tab, onTab, issues, className } = props;
  const TABS: [RailTab, string][] = [["kelengkapan", issues.length > 0 ? `Kelengkapan (${issues.length})` : "Kelengkapan"], ["tampilan", "Tampilan"]];
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const next = e.key === "ArrowRight" ? (i + 1) % 2 : e.key === "ArrowLeft" ? (i + 1) % 2 : e.key === "Home" ? 0 : e.key === "End" ? 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    onTab(TABS[next][0]);
    document.getElementById(`rail-tab-${TABS[next][0]}`)?.focus();
  };
  return (
    <aside aria-label="Panel dokumen" className={cx("dv-rail no-print", className)}>
      <div role="tablist" aria-label="Isi panel dokumen" className="dv-tabs">
        {TABS.map(([id, label], i) => (
          <button key={id} role="tab" id={`rail-tab-${id}`} aria-selected={tab === id} aria-controls={`rail-panel-${id}`} tabIndex={tab === id ? 0 : -1} onClick={() => onTab(id)} onKeyDown={(e) => onKey(e, i)}>{label}</button>
        ))}
      </div>
      <div id={`rail-panel-${tab}`} role="tabpanel" aria-labelledby={`rail-tab-${tab}`}>
        {tab === "kelengkapan" ? <Kelengkapan {...props} /> : <Tampilan {...props} />}
      </div>
    </aside>
  );
}
