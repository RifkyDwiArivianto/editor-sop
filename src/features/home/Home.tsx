"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { layout } from "@/domain/layout";
import { readSopFile } from "@/lib/files";
import { createBlankSopId, lastSopId, saveSop } from "@/store/persistence";
import FlowchartSvg from "../flowchart/FlowchartSvg";
import { TEMPLATES } from "@/templates";
import { heroSop } from "./heroSop";
import SiteHeader from "./SiteHeader";

const heroLayout = layout(heroSop, { laneWidth: 190 });
/* cuplikan lajur untuk kartu template: bagian atas alur sudah cukup menunjukkan bentuk swimlane */
const thumbLayouts = TEMPLATES.map((t) => layout(t.sop, { laneWidth: 120, compact: true, headerHeight: 30, nodeWidth: 84 }));

export default function Home() {
  const router = useRouter();
  const [lastId, setLastId] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    lastSopId().then(setLastId).catch(() => undefined);
  }, []);

  const importFile = async (file: File) => {
    const res = await readSopFile(file);
    if (!res.ok) return setError(res.error);
    try {
      await saveSop(res.sop);
      router.push(`/editor/${encodeURIComponent(res.sop.id)}`);
    } catch {
      setError("Penyimpanan browser tidak bisa dibuka, jadi berkas belum bisa dimuat.");
    }
  };

  return (
    <main className="mx-auto max-w-[1180px] px-5 py-8 sm:px-8">
      <SiteHeader />

      <div className="grid gap-10 pt-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-14">
        <div>
          <h1 className="serif text-3xl font-semibold">Isi prosesnya sekali. Flowchart dan dokumen SOP-nya jadi sekaligus.</h1>
          <p className="mt-4 max-w-prose text-lg text-muted">
            Susun SOP langkah demi langkah dalam tabel. Flowchart per pelaksana tersusun sendiri, lalu dokumen A4 dengan kolom pelaksana, mutu baku, dan keterangan siap dicetak sebagai PDF. Tanpa login, dan tanpa menggambar ulang di Word.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <button className="btn btn-primary min-h-11 px-5 text-lg" onClick={async () => {
              try {
                router.push(`/editor/${encodeURIComponent(await createBlankSopId())}`);
              } catch {
                setError("Penyimpanan browser tidak bisa dibuka, jadi SOP baru belum bisa dibuat.");
              }
            }}>Buat SOP baru</button>
            {lastId && <button className="btn min-h-11" onClick={() => router.push(`/editor/${encodeURIComponent(lastId)}`)}>Lanjutkan SOP terakhir</button>}
            <button className="btn btn-quiet" onClick={() => fileRef.current?.click()}>Impor berkas JSON</button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label="Pilih berkas JSON SOP" onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ""; }} />
          </div>
          {error && <p role="alert" className="mt-4 max-w-prose text-danger">{error}</p>}

          <section aria-labelledby="mulai-contoh" className="mt-10 border-t border-line-strong pt-4">
            <h2 id="mulai-contoh" className="serif text-xl font-semibold">Mulai dari contoh</h2>
            <p className="mt-1 text-muted">Pilih yang paling dekat dengan pekerjaan Anda, lalu ubah langkahnya.</p>
            <ul className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              {TEMPLATES.map((t, i) => (
                <li key={t.slug} className="flex">
                  <Link href={`/template/${t.slug}`} className="template-card w-full grid-rows-[auto_1fr]">
                    <div aria-hidden className="template-thumb">
                      <FlowchartSvg layout={thumbLayouts[i]} steps={t.sop.steps} mode="number" fit="slice" ariaLabel="" />
                    </div>
                    <div className="p-3">
                      <p className="serif text-lg font-semibold leading-snug">{t.title}</p>
                      <p className="mt-1 text-xs text-muted">{t.sector}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <dl className="mt-10 grid gap-4 border-t border-line-strong pt-4">
            <div>
              <dt className="font-semibold">Tabel dan flowchart selalu sinkron</dt>
              <dd className="text-muted">Revisi satu langkah di tabel, panah dan kotak menyesuaikan. Tidak ada yang digeser manual.</dd>
            </div>
            <div>
              <dt className="font-semibold">Dokumen siap cetak</dt>
              <dd className="text-muted">Kop, tabel informasi, flowchart dengan mutu baku, dan blok tanda tangan. Flowchart panjang dipecah antarhalaman tanpa memotong simbol.</dd>
            </div>
            <div>
              <dt className="font-semibold">Data tetap di perangkat Anda</dt>
              <dd className="text-muted">SOP disimpan di database. Cadangkan lewat ekspor JSON.</dd>
            </div>
          </dl>
        </div>

        <figure className="min-w-0">
          <div className="overflow-x-auto rounded-lg border border-line-strong bg-surface shadow-[0_10px_30px_rgb(20_33_58/0.10)]" role="region" tabIndex={0} aria-label="Contoh flowchart, dapat digulir">
            <FlowchartSvg layout={heroLayout} steps={heroSop.steps} mode="text" ariaLabel="Contoh flowchart permohonan surat keterangan dengan tiga pelaksana" />
          </div>
          <figcaption className="mt-2 text-xs text-muted">Contoh hasil: permohonan surat keterangan dengan tiga pelaksana dan satu pemeriksaan yang bisa mengulang.</figcaption>
        </figure>
      </div>
    </main>
  );
}
