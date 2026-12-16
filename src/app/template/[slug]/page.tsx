import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { layout } from "@/domain/layout";
import FlowchartSvg from "@/features/flowchart/FlowchartSvg";
import UseTemplateButton from "@/features/home/UseTemplateButton";
import SiteHeader from "@/features/home/SiteHeader";
import { TEMPLATES, getTemplate } from "@/templates";

export const dynamicParams = false;
export const generateStaticParams = () => TEMPLATES.map((t) => ({ slug: t.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const t = getTemplate((await params).slug);
  if (!t) return {};
  return {
    title: `Contoh SOP ${t.title} | Editor SOP Visual`,
    description: `${t.description} Pakai sebagai titik awal, ubah langkahnya, lalu cetak sebagai PDF.`,
  };
}

export default async function TemplatePage({ params }: { params: Promise<{ slug: string }> }) {
  const t = getTemplate((await params).slug);
  if (!t) notFound();
  const L = layout(t.sop, { laneWidth: 200 });
  const others = TEMPLATES.filter((o) => o.slug !== t.slug);

  return (
    <main className="mx-auto max-w-[1180px] px-5 py-8 sm:px-8">
      <SiteHeader asLink />
      <div className="grid gap-10 pt-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-14">
        <div>
          <p className="text-muted">{t.sector}</p>
          <h1 className="serif mt-1 text-2xl font-semibold">Contoh SOP: {t.title}</h1>
          <p className="mt-4 max-w-prose text-lg text-muted">{t.description}</p>
          <div className="mt-6"><UseTemplateButton slug={t.slug} /></div>
          <p className="mt-6 max-w-prose border-t border-line-strong pt-4 text-muted">
            Ini contoh generik sebagai titik awal, bukan format resmi instansi tertentu. Dasar hukum dikosongkan dan angka waktu hanyalah contoh; sesuaikan dengan aturan dan praktik di tempat Anda.
          </p>
          <h2 className="serif mt-8 text-xl font-semibold">Contoh lain</h2>
          <ul className="mt-2 border-t border-line">
            {others.map((o) => (
              <li key={o.slug} className="border-b border-line py-2">
                <Link href={`/template/${o.slug}`} className="font-semibold text-action underline underline-offset-2">{o.title}</Link>
                <span className="text-muted"> · {o.sector}</span>
              </li>
            ))}
          </ul>
        </div>
        <figure className="min-w-0">
          <div className="overflow-x-auto rounded-lg border border-line-strong bg-surface shadow-[0_10px_30px_rgb(20_33_58/0.10)]" role="region" tabIndex={0} aria-label="Pratinjau flowchart, dapat digulir">
            <FlowchartSvg layout={L} steps={t.sop.steps} mode="text" ariaLabel={`Flowchart ${t.title} dengan ${t.sop.steps.length} langkah dan ${t.sop.actors.length} pelaksana`} />
          </div>
          <figcaption className="mt-2 text-xs text-muted">{t.sop.steps.length} langkah, {t.sop.actors.length} pelaksana. Semuanya bisa diubah setelah template dipakai.</figcaption>
        </figure>
      </div>
    </main>
  );
}
