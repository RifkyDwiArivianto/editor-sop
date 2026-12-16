import { parseSop } from "@/domain/migrate";
import { uid, type Sop } from "@/domain/sop";
import suratDesa from "./surat-desa.json";
import peminjamanAlatLab from "./peminjaman-alat-lab.json";
import pendaftaranPasien from "./pendaftaran-pasien.json";
import penangananSuratMasuk from "./penanganan-surat-masuk.json";
import penangananCapa from "./penanganan-ketidaksesuaian-capa.json";

export interface Template {
  slug: string;
  title: string;
  sector: string;
  description: string;
  sop: Sop;
}

function load(raw: unknown): Sop {
  const res = parseSop(raw);
  if (!res.ok) throw new Error(`Template tidak valid: ${res.error}`);
  return res.sop;
}

/** Contoh generik sebagai titik awal, bukan format resmi instansi mana pun. Dasar hukum sengaja dikosongkan. */
export const TEMPLATES: Template[] = [
  {
    slug: "surat-desa",
    title: "Pelayanan surat keterangan domisili",
    sector: "Kantor desa",
    description: "Permohonan surat dari warga sampai surat diserahkan: pemeriksaan berkas yang bisa mengulang, lalu pemeriksaan dan tanda tangan bertingkat.",
    sop: load(suratDesa),
  },
  {
    slug: "peminjaman-alat-lab",
    title: "Peminjaman alat laboratorium",
    sector: "Sekolah dan kampus",
    description: "Dari formulir peminjaman, pengecekan ketersediaan, persetujuan, sampai alat dikembalikan dan dicatat.",
    sop: load(peminjamanAlatLab),
  },
  {
    slug: "pendaftaran-pasien",
    title: "Pendaftaran pasien rawat jalan",
    sector: "Puskesmas dan klinik",
    description: "Alur pendaftaran pasien lama dan baru yang bertemu kembali di verifikasi data, hingga rekam medis diteruskan ke poli.",
    sop: load(pendaftaranPasien),
  },
  {
    slug: "penanganan-surat-masuk",
    title: "Penanganan surat masuk",
    sector: "Perusahaan",
    description: "Contoh SOP lengkap berbentuk dokumen resmi: kop berlogo, riwayat revisi, distribusi, pengesahan, bagian bernomor, dan flowchart lanskap dengan titik kontrol.",
    sop: load(penangananSuratMasuk),
  },
  {
    slug: "penanganan-ketidaksesuaian-capa",
    title: "Penanganan ketidaksesuaian produk dan CAPA",
    sector: "Manufaktur (ISO 9001)",
    description: "SOP berstandar audit ISO 9001: karantina produk, NCR, analisis akar masalah, disposisi, inspeksi ulang, hingga CAPA diverifikasi dan ditutup.",
    sop: load(penangananCapa),
  },
];

export const getTemplate = (slug: string) => TEMPLATES.find((t) => t.slug === slug);

/** Salinan template sebagai dokumen baru; ID baru, tanggal hari ini, selalu Draf tanpa persetujuan dan riwayat revisi bawaan contoh. */
export function instantiate(t: Template, today = new Date().toISOString().slice(0, 10)): Sop {
  return { ...structuredClone(t.sop), id: uid("sop"), status: "draft", approval: {}, revisions: [], meta: { ...structuredClone(t.sop.meta), createdAt: today } };
}
