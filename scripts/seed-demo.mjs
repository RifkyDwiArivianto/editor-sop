import { randomBytes, scryptSync } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import { buildReimburseSop, buildSuratLayananSop, overlapAudit, overlapDocRecord } from "./demo-overlap.mjs";

function loadLocalEnv() {
  try {
    const lines = readFileSync(".env.local", "utf8").split(/\r?\n/);
    for (const line of lines) {
      const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!match || process.env[match[1]] !== undefined) continue;
      const value = match[2].replace(/^(['"])(.*)\1$/, "$2").replace(/\s+#.*$/, "");
      process.env[match[1]] = value;
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString("hex")}`;
}

function initialsOf(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "NP";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function loadTemplate(filename) {
  const raw = readFileSync(path.join("src", "templates", filename), "utf8");
  return JSON.parse(raw);
}

const DEMO_PASSWORD = "DemoSop2026!#1234";

const DEMO_USERS = [
  {
    id: "u_demo_rina",
    name: "Rina Maharani",
    email: "rina@nusantaramitra.example",
    title: "SPV Kesekretariatan",
    role: "staf",
    departmentId: "sek",
  },
  {
    id: "u_demo_hendra",
    name: "Hendra Wijaya",
    email: "hendra@nusantaramitra.example",
    title: "Manager Kesekretariatan",
    role: "kepala-bagian",
    departmentId: "sek",
  },
  {
    id: "u_demo_dewi",
    name: "Dewi Lestari",
    email: "dewi@nusantaramitra.example",
    title: "SPV Keuangan",
    role: "staf",
    departmentId: "keu",
  },
  {
    id: "u_demo_agus",
    name: "Agus Santoso",
    email: "agus@nusantaramitra.example",
    title: "Manager Keuangan",
    role: "kepala-bagian",
    departmentId: "keu",
  },
  {
    id: "u_demo_siti",
    name: "Siti Aminah",
    email: "siti@nusantaramitra.example",
    title: "SPV Pelayanan Publik",
    role: "staf",
    departmentId: "pel",
  },
  {
    id: "u_demo_rizal",
    name: "Rizal Pratama",
    email: "rizal@nusantaramitra.example",
    title: "Manager Pelayanan Publik",
    role: "kepala-bagian",
    departmentId: "pel",
  },
  {
    id: "u_demo_nadia",
    name: "Nadia Kusuma",
    email: "nadia@nusantaramitra.example",
    title: "SPV SDM",
    role: "staf",
    departmentId: "sdm",
  },
  {
    id: "u_demo_ahmad",
    name: "Ahmad Fauzi",
    email: "ahmad@nusantaramitra.example",
    title: "Manager SDM",
    role: "kepala-bagian",
    departmentId: "sdm",
  },
];

function person(u) {
  return { accountId: u.id, name: u.name, title: u.title };
}

function buildUangMukaSop(owner, reviewer, approver) {
  return {
    schemaVersion: 3,
    id: "sop_demo_uang_muka",
    meta: {
      logo: "",
      organization: "PT Nusantara Mitra Sejahtera",
      address: "Jl. Contoh Raya No. 12, Jakarta Selatan 12000 · Telp. (021) 5550 0100 · keuangan@nusantaramitra.example",
      unit: "Divisi Administrasi · Bagian Keuangan",
      title: "Pengajuan dan Pertanggungjawaban Uang Muka Kerja",
      purpose:
        "Menjamin pengajuan, persetujuan, pencairan, dan pertanggungjawaban uang muka kerja berjalan akuntabel, sesuai pagu anggaran, serta diselesaikan tepat waktu.",
      scope:
        "Berlaku untuk seluruh pegawai dan unit kerja yang mengajukan uang muka kegiatan operasional maupun perjalanan dinas di lingkungan PT Nusantara Mitra Sejahtera.",
      number: "SOP/KEU/001/2026",
      classification: "Terbatas",
      version: "2.0",
      createdAt: "2026-01-15",
      revisedAt: "2026-11-20",
      effectiveAt: "2026-11-25",
      reviewAt: "2027-11-25",
      legalBasis:
        "Peraturan Perusahaan tentang Pedoman Pengelolaan Keuangan Nomor PED/KEU/002/2025.\nKebijakan Otorisasi Anggaran dan Pembayaran Nomor KEP/DIR/014/2025.",
      qualifications:
        "Pemohon Unit\n- Pegawai aktif dengan surat tugas atau rencana kegiatan yang disetujui atasan.\nSPV Keuangan\n- Pendidikan minimal D3 Akuntansi/Keuangan.\n- Memahami verifikasi bukti transaksi dan perpajakan dasar.",
      relations: "SOP/KEU/002/2026 Penggantian Biaya Operasional (Reimbursement).\nSOP/SDM/003/2026 Perjalanan Dinas Pegawai.",
      equipment: "Aplikasi keuangan internal, formulir pengajuan uang muka, rekening bank perusahaan, dan map arsip bukti kas.",
      warning:
        "Uang muka baru tidak dapat diajukan apabila pemohon masih memiliki uang muka sebelumnya yang belum dipertanggungjawabkan.\nBatas waktu pertanggungjawaban adalah maksimal 7 hari kerja setelah kegiatan selesai.",
      recording: "",
      recordingRecords: [
        { id: "rec_keu_1", name: "Formulir pengajuan uang muka", responsible: "SPV Keuangan", location: "Aplikasi keuangan", retention: "5 tahun" },
        { id: "rec_keu_2", name: "Bukti transfer pencairan", responsible: "SPV Keuangan", location: "Arsip kas & bank", retention: "10 tahun" },
        { id: "rec_keu_3", name: "Laporan pertanggungjawaban & kwitansi asli", responsible: "SPV Keuangan", location: "Lemari arsip keuangan", retention: "10 tahun" },
      ],
      preparedByTitle: owner.title,
      preparedByName: owner.name,
      approvedByTitle: approver.title,
      approvedByName: approver.name,
    },
    status: "published",
    approval: {
      owner: person(owner),
      reviewer: person(reviewer),
      approver: person(approver),
      submittedAt: "2026-11-21T08:30:00.000Z",
      reviewedStamp: { ...person(reviewer), at: "2026-11-22T10:15:00.000Z" },
      approvedStamp: { ...person(approver), at: "2026-11-24T14:00:00.000Z" },
      changeDescription: "Penyesuaian batas persetujuan Direktur untuk pengajuan di atas Rp 10.000.000 dan penambahan validasi tunggakan uang muka.",
    },
    revisions: [
      {
        version: "1.0",
        date: "2026-01-15",
        description: "Penerbitan awal prosedur uang muka kerja.",
        sections: "Seluruh dokumen",
        createdBy: owner.name,
        approvedBy: approver.name,
      },
      {
        version: "2.0",
        date: "2026-11-24",
        description: "Pembaruan ambang batas otorisasi > Rp 10 juta dan batas waktu LPJ 7 hari kerja.",
        sections: "Bagian 6, Bagian 9, dan Langkah 3-5",
        createdBy: owner.name,
        approvedBy: approver.name,
      },
    ],
    distribution: [
      { unit: "Direktur Administrasi", form: "elektronik" },
      { unit: "Bagian Keuangan", form: "cetak" },
      { unit: "Seluruh Manager", form: "elektronik" },
    ],
    definitions: [
      { term: "Uang Muka Kerja", meaning: "Dana sementara yang diberikan kepada pegawai untuk membiayai kegiatan operasional sebelum bukti pengeluaran final tersedia." },
      { term: "LPJ", meaning: "Laporan Pertanggungjawaban penggunaan dana beserta bukti transaksi asli dan pengembalian sisa dana (jika ada)." },
    ],
    relatedDocs: [
      { id: "rd_keu_1", name: "Formulir Pengajuan Uang Muka", code: "FRM/KEU/01" },
      { id: "rd_keu_2", name: "Laporan Pertanggungjawaban Uang Muka", code: "FRM/KEU/02" },
    ],
    actors: [
      { id: "a_pemohon", name: "Pemohon Unit" },
      { id: "a_staf_keu", name: "SPV Keuangan" },
      { id: "a_kabag_keu", name: "Manager Keuangan" },
      { id: "a_kadiv", name: "Direktur" },
    ],
    steps: [
      { id: "s1", type: "start", text: "Mulai", actorId: "a_pemohon", next: [{ to: "s2" }] },
      {
        id: "s2",
        type: "document",
        text: "Mengisi formulir pengajuan uang muka beserta rincian estimasi biaya dan jadwal kegiatan",
        label: "Isi formulir pengajuan",
        actorId: "a_pemohon",
        completeness: "Formulir & rincian anggaran",
        duration: "30 menit",
        output: "Formulir FRM/KEU/01",
        relatedDocIds: ["rd_keu_1"],
        next: [{ to: "s3" }],
      },
      {
        id: "s3",
        type: "decision",
        text: "Memeriksa kelengkapan berkas dan tunggakan LPJ sebelumnya. Apakah berkas lengkap dan pemohon tidak memiliki tunggakan?",
        label: "Berkas lengkap & tanpa tunggakan?",
        actorId: "a_staf_keu",
        completeness: "Formulir FRM/KEU/01 & rincian anggaran",
        duration: "1 hari kerja",
        output: "Keputusan kelengkapan berkas",
        controlPoint: true,
        next: [
          { to: "s4", label: "Ya" },
          { to: "s2", label: "Tidak" },
        ],
      },
      {
        id: "s4",
        type: "decision",
        text: "Apakah nominal pengajuan melebihi Rp 10.000.000?",
        label: "Nominal > Rp 10 jt?",
        actorId: "a_kabag_keu",
        completeness: "Berkas terverifikasi",
        duration: "1 hari kerja",
        output: "Keputusan jalur persetujuan",
        next: [
          { to: "s5", label: "Ya" },
          { to: "s6", label: "Tidak" },
        ],
      },
      {
        id: "s5",
        type: "process",
        text: "Meninjau dan memberikan persetujuan tingkat divisi untuk pengajuan di atas batas kewenangan bagian",
        label: "Persetujuan Direktur",
        actorId: "a_kadiv",
        duration: "1 hari kerja",
        controlPoint: true,
        next: [{ to: "s6" }],
      },
      {
        id: "s6",
        type: "process",
        text: "Melakukan transfer dana uang muka ke rekening pemohon dan mencatat pada buku kas",
        label: "Pencairan dana",
        actorId: "a_staf_keu",
        duration: "1 hari kerja",
        output: "Bukti transfer bank",
        next: [{ to: "s7" }],
      },
      {
        id: "s7",
        type: "document",
        text: "Menyerahkan Laporan Pertanggungjawaban beserta kwitansi asli dan mengembalikan sisa dana maksimal 7 hari kerja",
        label: "Serahkan LPJ & bukti",
        actorId: "a_pemohon",
        completeness: "LPJ & kwitansi asli",
        duration: "Maks. 7 hari kerja",
        output: "Dokumen FRM/KEU/02",
        relatedDocIds: ["rd_keu_2"],
        next: [{ to: "s8" }],
      },
      {
        id: "s8",
        type: "process",
        text: "Memverifikasi kesesuaian bukti pengeluaran, menutup saldo uang muka, dan mengarsipkan berkas",
        label: "Verifikasi & tutup saldo",
        actorId: "a_staf_keu",
        duration: "1 hari kerja",
        controlPoint: true,
        next: [{ to: "s9" }],
      },
      { id: "s9", type: "end", text: "Selesai", actorId: "a_staf_keu", next: [] },
    ],
  };
}

function buildRekrutmenSop(owner, reviewer, approver) {
  return {
    schemaVersion: 3,
    id: "sop_demo_rekrutmen",
    meta: {
      logo: "",
      organization: "PT Nusantara Mitra Sejahtera",
      address: "Jl. Contoh Raya No. 12, Jakarta Selatan 12000 · Telp. (021) 5550 0100 · sdm@nusantaramitra.example",
      unit: "Divisi Administrasi · Bagian SDM",
      title: "Rekrutmen dan Orientasi Pegawai Baru",
      purpose:
        "Memastikan proses pemenuhan kebutuhan tenaga kerja berjalan objektif, terstandar, dan pegawai baru siap menjalankan tugas melalui program orientasi.",
      scope:
        "Berlaku untuk seluruh proses rekrutmen pegawai tetap dan kontrak mulai dari pengajuan kebutuhan oleh unit kerja hingga masa orientasi 30 hari pertama.",
      number: "SOP/SDM/001/2026",
      classification: "Terbatas",
      version: "1.0",
      createdAt: "2026-12-08",
      revisedAt: "",
      effectiveAt: "",
      reviewAt: "",
      legalBasis:
        "Undang-Undang Nomor 13 Tahun 2003 tentang Ketenagakerjaan beserta perubahannya.\nPeraturan Perusahaan PT Nusantara Mitra Sejahtera Tahun 2025.",
      qualifications:
        "SPV SDM\n- Memahami teknik wawancara berbasis kompetensi dan administrasi kepegawaian.\nManager SDM & User\n- Memiliki kewenangan evaluasi teknis dan manajerial kandidat.",
      relations: "SOP/SDM/002/2026 Penilaian Kinerja Masa Percobaan.",
      equipment: "Portal rekrutmen, formulir permintaan tenaga kerja, panduan wawancara, dan materi orientasi pegawai baru.",
      warning: "Kandidat tidak diperkenankan mulai bekerja sebelum kontrak kerja ditandatangani dan data kepesertaan jaminan sosial didaftarkan.",
      recording: "",
      recordingRecords: [
        { id: "rec_sdm_1", name: "Formulir permintaan tenaga kerja", responsible: "SPV SDM", location: "Sistem HRIS", retention: "5 tahun" },
        { id: "rec_sdm_2", name: "Berita acara wawancara & hasil tes", responsible: "SPV SDM", location: "Arsip rekrutmen", retention: "3 tahun" },
      ],
      preparedByTitle: owner.title,
      preparedByName: owner.name,
      approvedByTitle: approver.title,
      approvedByName: approver.name,
    },
    status: "review",
    approval: {
      owner: person(owner),
      reviewer: person(reviewer),
      approver: person(approver),
      submittedAt: "2026-12-12T09:00:00.000Z",
    },
    revisions: [
      {
        version: "1.0",
        date: "2026-12-08",
        description: "Penyusunan awal prosedur rekrutmen dan orientasi pegawai baru.",
        createdBy: owner.name,
        approvedBy: "",
      },
    ],
    distribution: [
      { unit: "Bagian SDM", form: "elektronik" },
      { unit: "Seluruh Manager", form: "elektronik" },
    ],
    definitions: [
      { term: "FPTK", meaning: "Formulir Permintaan Tenaga Kerja yang diajukan oleh unit kerja yang membutuhkan pegawai." },
    ],
    relatedDocs: [
      { id: "rd_sdm_1", name: "Formulir Permintaan Tenaga Kerja (FPTK)", code: "FRM/SDM/01" },
      { id: "rd_sdm_2", name: "Lembar Evaluasi Wawancara", code: "FRM/SDM/02" },
    ],
    actors: [
      { id: "a_unit", name: "Unit Pemohon" },
      { id: "a_staf_sdm", name: "SPV SDM" },
      { id: "a_kabag_sdm", name: "Manager SDM" },
      { id: "a_kadiv", name: "Direktur" },
    ],
    steps: [
      { id: "s1", type: "start", text: "Mulai", actorId: "a_unit", next: [{ to: "s2" }] },
      {
        id: "s2",
        type: "document",
        text: "Mengajukan Formulir Permintaan Tenaga Kerja (FPTK) beserta uraian jabatan yang dibutuhkan",
        label: "Ajukan FPTK",
        actorId: "a_unit",
        relatedDocIds: ["rd_sdm_1"],
        duration: "1 hari kerja",
        next: [{ to: "s3" }],
      },
      {
        id: "s3",
        type: "process",
        text: "Memeriksa kesesuaian formasi anggaran tenaga kerja dan mempublikasikan lowongan",
        label: "Verifikasi formasi & publikasi",
        actorId: "a_staf_sdm",
        duration: "3 hari kerja",
        next: [{ to: "s4" }],
      },
      {
        id: "s4",
        type: "process",
        text: "Melakukan seleksi administrasi, tes kompetensi, dan wawancara bersama user",
        label: "Seleksi & wawancara",
        actorId: "a_staf_sdm",
        relatedDocIds: ["rd_sdm_2"],
        duration: "10 hari kerja",
        controlPoint: true,
        next: [{ to: "s5" }],
      },
      {
        id: "s5",
        type: "decision",
        text: "Apakah kandidat memenuhi standar kelulusan dan disetujui Manager SDM?",
        label: "Kandidat sesuai?",
        actorId: "a_kabag_sdm",
        duration: "2 hari kerja",
        next: [
          { to: "s6", label: "Ya" },
          { to: "s3", label: "Tidak (cari ulang)" },
        ],
      },
      {
        id: "s6",
        type: "process",
        text: "Menyetujui penawaran kerja (offering letter) dan penerbitan kontrak pegawai baru",
        label: "Setujui offering & kontrak",
        actorId: "a_kadiv",
        duration: "2 hari kerja",
        controlPoint: true,
        next: [{ to: "s7" }],
      },
      {
        id: "s7",
        type: "process",
        text: "Menyelenggarakan orientasi perusahaan, pengenalan SOP unit, dan serah terima fasilitas kerja",
        label: "Orientasi pegawai baru",
        actorId: "a_staf_sdm",
        duration: "3 hari kerja",
        next: [{ to: "s8" }],
      },
      { id: "s8", type: "end", text: "Selesai", actorId: "a_staf_sdm", next: [] },
    ],
  };
}

function buildArsip2025Sop(owner, reviewer, approver) {
  return {
    schemaVersion: 3,
    id: "sop_demo_arsip_2025",
    meta: {
      logo: "",
      organization: "PT Nusantara Mitra Sejahtera",
      address: "Jl. Contoh Raya No. 12, Jakarta Selatan 12000",
      unit: "Bagian Kesekretariatan",
      title: "Prosedur Pengarsipan Surat Manual (2025)",
      purpose: "Mengatur tata cara pencatatan dan penyimpanan surat fisik ke dalam buku agenda dan lemari arsip sebelum penerapan sistem persuratan digital.",
      scope: "Berlaku untuk seluruh surat fisik selama tahun anggaran 2025. Digantikan oleh SOP/SEK/001/2026.",
      number: "SOP/SEK/001/2025",
      version: "1.0",
      createdAt: "2025-02-10",
      revisedAt: "",
      effectiveAt: "2025-02-15",
      reviewAt: "2026-02-15",
      legalBasis: "Pedoman Tata Naskah Perusahaan Nomor PED/ADM/001/2024.",
      qualifications: "Petugas arsip memahami indeks klasifikasi surat.",
      relations: "Digantikan oleh SOP/SEK/001/2026 Penanganan Surat Masuk.",
      equipment: "Buku agenda fisik, map snelhecter, lemari arsip besi.",
      warning: "Dokumen ini sudah berstatus Tidak Berlaku dan disimpan hanya sebagai referensi historis.",
      recording: "",
      recordingRecords: [
        { id: "rec_arsip_1", name: "Buku agenda fisik 2025", responsible: "SPV Kesekretariatan", location: "Gudang arsip", retention: "5 tahun" },
      ],
      preparedByTitle: owner.title,
      preparedByName: owner.name,
      approvedByTitle: approver.title,
      approvedByName: approver.name,
    },
    status: "obsolete",
    approval: {
      owner: person(owner),
      reviewer: person(reviewer),
      approver: person(approver),
      submittedAt: "2025-02-11T09:00:00.000Z",
      reviewedStamp: { ...person(reviewer), at: "2025-02-12T11:00:00.000Z" },
      approvedStamp: { ...person(approver), at: "2025-02-14T15:00:00.000Z" },
    },
    revisions: [
      { version: "1.0", date: "2025-02-14", description: "Penetapan prosedur pengarsipan manual 2025.", createdBy: owner.name, approvedBy: approver.name },
    ],
    distribution: [{ unit: "Bagian Kesekretariatan", form: "cetak" }],
    definitions: [],
    relatedDocs: [],
    actors: [
      { id: "a1", name: "Petugas Arsip" },
      { id: "a2", name: "Manager Kesekretariatan" },
    ],
    steps: [
      { id: "s1", type: "start", text: "Mulai", actorId: "a1", next: [{ to: "s2" }] },
      { id: "s2", type: "process", text: "Mencatat surat masuk ke buku agenda fisik dan memberi nomor urut", actorId: "a1", duration: "15 menit", next: [{ to: "s3" }] },
      { id: "s3", type: "process", text: "Memeriksa kelengkapan indeks map arsip bulanan", actorId: "a2", duration: "1 hari", next: [{ to: "s4" }] },
      { id: "s4", type: "end", text: "Selesai", actorId: "a1", next: [] },
    ],
  };
}

async function main() {
  loadLocalEnv();
  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD } = process.env;
  if (!DB_HOST || !DB_NAME || !DB_USER || !DB_PASSWORD) {
    throw new Error("Konfigurasi MySQL di .env.local belum lengkap.");
  }

  const conn = await mysql.createConnection({
    host: DB_HOST,
    port: Number(DB_PORT ?? "3306"),
    database: DB_NAME,
    user: DB_USER,
    password: DB_PASSWORD,
    charset: "utf8mb4",
    timezone: "Z",
  });

  try {
    // Pastikan tabel tersedia
    await conn.query(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        email VARCHAR(254) NOT NULL UNIQUE,
        title VARCHAR(120) NOT NULL,
        role VARCHAR(32) NOT NULL,
        department_id VARCHAR(64) NULL,
        password_hash VARCHAR(255) NOT NULL,
        is_admin BOOLEAN NOT NULL DEFAULT FALSE,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await conn.query(`
      CREATE TABLE IF NOT EXISTS workspace_state (
        singleton_id TINYINT PRIMARY KEY,
        workspace_json LONGTEXT NOT NULL,
        revision INT NOT NULL DEFAULT 1,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await conn.query(`
      CREATE TABLE IF NOT EXISTS user_preferences (
        user_id VARCHAR(64) PRIMARY KEY,
        preferences_json LONGTEXT NOT NULL,
        last_sop_id VARCHAR(100) NULL,
        CONSTRAINT fk_user_preferences_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // Cari pengesah demo: utamakan akun Direktur (kepala-divisi non-admin); admin hanya cadangan bila tidak ada Direktur
    const [existingAdmins] = await conn.query(
      "SELECT id, name, email, title, role, department_id FROM users WHERE is_active = TRUE AND (is_admin = TRUE OR role = 'kepala-divisi') ORDER BY (role = 'kepala-divisi' AND is_admin = FALSE) DESC, created_at ASC LIMIT 1",
    );
    const primaryAdmin = existingAdmins[0]
      ? {
          id: existingAdmins[0].id,
          name: existingAdmins[0].name,
          email: existingAdmins[0].email,
          title: existingAdmins[0].title || "Administrator",
          role: existingAdmins[0].role,
          departmentId: existingAdmins[0].department_id,
        }
      : {
          id: "u_demo_bambang",
          name: "Bambang Prasetyo",
          email: "bambang@nusantaramitra.example",
          title: "Direktur",
          role: "kepala-divisi",
          departmentId: null,
        };

    if (!existingAdmins[0]) {
      await conn.execute(
        "INSERT IGNORE INTO users (id, name, email, title, role, department_id, password_hash, is_admin) VALUES (?, ?, ?, ?, ?, NULL, ?, TRUE)",
        [primaryAdmin.id, primaryAdmin.name, primaryAdmin.email, primaryAdmin.title, primaryAdmin.role, hashPassword(DEMO_PASSWORD)],
      );
    }

    // Buat akun demo lintas departemen (tidak menimpa akun yang sudah ada)
    const demoPasswordHash = hashPassword(DEMO_PASSWORD);
    for (const u of DEMO_USERS) {
      await conn.execute(
        "INSERT IGNORE INTO users (id, name, email, title, role, department_id, password_hash, is_admin) VALUES (?, ?, ?, ?, ?, ?, ?, FALSE)",
        [u.id, u.name, u.email, u.title, u.role, u.departmentId, demoPasswordHash],
      );
    }

    const byId = Object.fromEntries(DEMO_USERS.map((u) => [u.id, u]));
    const rina = byId.u_demo_rina;
    const hendra = byId.u_demo_hendra;
    const dewi = byId.u_demo_dewi;
    const agus = byId.u_demo_agus;
    const siti = byId.u_demo_siti;
    const rizal = byId.u_demo_rizal;
    const nadia = byId.u_demo_nadia;
    const ahmad = byId.u_demo_ahmad;

    // 1. Penanganan Surat Masuk (Published)
    const tplSuratMasuk = loadTemplate("penanganan-surat-masuk.json");
    const sopSuratMasuk = {
      ...tplSuratMasuk,
      id: "sop_demo_surat_masuk",
      meta: {
        ...tplSuratMasuk.meta,
        number: "SOP/SEK/001/2026",
        preparedByTitle: rina.title,
        preparedByName: rina.name,
        approvedByTitle: primaryAdmin.title,
        approvedByName: primaryAdmin.name,
      },
      status: "published",
      approval: {
        owner: person(rina),
        reviewer: person(hendra),
        approver: person(primaryAdmin),
        submittedAt: "2026-12-11T08:00:00.000Z",
        reviewedStamp: { ...person(hendra), at: "2026-12-12T10:20:00.000Z" },
        approvedStamp: { ...person(primaryAdmin), at: "2026-12-13T15:10:00.000Z" },
      },
    };

    // 2. Pengajuan Uang Muka Kerja (Published v2.0 + v1.0 Obsolete)
    const sopUangMukaV2 = buildUangMukaSop(dewi, agus, primaryAdmin);
    const sopUangMukaV1 = {
      ...structuredClone(sopUangMukaV2),
      meta: { ...sopUangMukaV2.meta, version: "1.0", effectiveAt: "2026-01-20", revisedAt: "" },
      status: "obsolete",
      revisions: [sopUangMukaV2.revisions[0]],
    };

    // 3. Pendaftaran Pasien Rawat Jalan (Published)
    const tplPasien = loadTemplate("pendaftaran-pasien.json");
    const sopPasien = {
      ...tplPasien,
      id: "sop_demo_pendaftaran_pasien",
      meta: {
        ...tplPasien.meta,
        organization: "PT Nusantara Mitra Sejahtera · Klinik Pratama",
        unit: "Bagian Pelayanan Publik",
        number: "SOP/PLY/001/2026",
        createdAt: "2026-11-05",
        effectiveAt: "2026-11-12",
        reviewAt: "2027-11-12",
        preparedByTitle: siti.title,
        preparedByName: siti.name,
        approvedByTitle: primaryAdmin.title,
        approvedByName: primaryAdmin.name,
      },
      status: "published",
      approval: {
        owner: person(siti),
        reviewer: person(rizal),
        approver: person(primaryAdmin),
        submittedAt: "2026-11-08T09:00:00.000Z",
        reviewedStamp: { ...person(rizal), at: "2026-11-09T11:30:00.000Z" },
        approvedStamp: { ...person(primaryAdmin), at: "2026-11-11T16:00:00.000Z" },
      },
    };

    // 4. Pelayanan Surat Keterangan Domisili (Approved - menunggu diterbitkan / disahkan final)
    const tplDomisili = loadTemplate("surat-desa.json");
    const sopDomisili = {
      ...tplDomisili,
      id: "sop_demo_surat_domisili",
      meta: {
        ...tplDomisili.meta,
        organization: "PT Nusantara Mitra Sejahtera · Unit Layanan Warga",
        unit: "Bagian Pelayanan Publik",
        number: "SOP/PLY/002/2026",
        createdAt: "2026-12-09",
        preparedByTitle: siti.title,
        preparedByName: siti.name,
        approvedByTitle: primaryAdmin.title,
        approvedByName: primaryAdmin.name,
      },
      status: "approved",
      approval: {
        owner: person(siti),
        reviewer: person(rizal),
        approver: person(primaryAdmin),
        submittedAt: "2026-12-10T08:45:00.000Z",
        reviewedStamp: { ...person(rizal), at: "2026-12-11T13:20:00.000Z" },
      },
    };

    // 5. Rekrutmen dan Orientasi Pegawai Baru (Review - menunggu peninjauan Manager SDM)
    const sopRekrutmen = buildRekrutmenSop(nadia, ahmad, primaryAdmin);

    // 6. Penanganan Ketidaksesuaian Produk dan CAPA (Draft milik admin agar bisa langsung disunting)
    const tplCapa = loadTemplate("penanganan-ketidaksesuaian-capa.json");
    const sopCapa = {
      ...tplCapa,
      id: "sop_demo_capa",
      meta: {
        ...tplCapa.meta,
        number: "SOP/SEK/002/2026",
        createdAt: "2026-12-12",
        preparedByTitle: primaryAdmin.title,
        preparedByName: primaryAdmin.name,
      },
      status: "draft",
      approval: {
        owner: person(primaryAdmin),
      },
    };

    // 7. Peminjaman Alat Laboratorium (Draft dibagikan edit ke admin)
    const tplLab = loadTemplate("peminjaman-alat-lab.json");
    const sopLab = {
      ...tplLab,
      id: "sop_demo_pinjam_lab",
      meta: {
        ...tplLab.meta,
        organization: "PT Nusantara Mitra Sejahtera · Unit Laboratorium",
        unit: "Divisi Administrasi",
        number: "SOP/UMUM/001/2026",
        createdAt: "2026-12-13",
        preparedByTitle: rina.title,
        preparedByName: rina.name,
        approvedByTitle: primaryAdmin.title,
        approvedByName: primaryAdmin.name,
      },
      status: "draft",
      approval: {
        owner: person(rina),
        reviewer: person(hendra),
        approver: person(primaryAdmin),
      },
    };

    // 8. Arsip 2025 (Obsolete)
    const sopArsip2025 = buildArsip2025Sop(rina, hendra, primaryAdmin);

    // 9-10. Dua SOP berstatus Ditinjau yang sengaja tumpang tindih dengan SOP terbit (lihat scripts/demo-overlap.mjs).
    //       Buka sebagai Rizal (SOP/PLY/003/2026) atau Agus (SOP/KEU/002/2026), panel Pengesahan → "Kemungkinan tumpang tindih".
    const sopSuratLayanan = buildSuratLayananSop(siti, rizal, primaryAdmin);
    const sopReimburse = buildReimburseSop(dewi, agus, primaryAdmin);

    const docs = {
      [sopSuratMasuk.id]: {
        id: sopSuratMasuk.id,
        title: sopSuratMasuk.meta.title,
        number: sopSuratMasuk.meta.number,
        folderId: "f-kesekretariatan",
        updatedAt: "2026-12-13T15:10:00.000Z",
        shared: true,
        activeDraftId: "dr_surat_masuk",
        drafts: [{ id: "dr_surat_masuk", name: "Draf 1.0", updatedAt: "2026-12-13T15:10:00.000Z", sop: sopSuratMasuk }],
        versions: [
          {
            id: "ver_surat_masuk_1",
            version: "1.0",
            label: "v1.0",
            note: "Terbit perdana sebagai pedoman resmi persuratan.",
            createdAt: "2026-12-13T15:10:00.000Z",
            sop: sopSuratMasuk,
          },
        ],
        history: [
          { id: "hx_sm_1", date: "11 Des", initials: initialsOf(rina.name), text: `${rina.name} membuat dan mengajukan SOP`, time: "08.00" },
          { id: "hx_sm_2", date: "12 Des", initials: initialsOf(hendra.name), text: `${hendra.name} menyelesaikan tinjauan`, time: "10.20" },
          { id: "hx_sm_3", date: "13 Des", initials: initialsOf(primaryAdmin.name), text: `${primaryAdmin.name} mengesahkan dan menerbitkan v1.0`, time: "15.10" },
        ],
        comments: [
          {
            id: "cm_sm_1",
            initials: initialsOf(hendra.name),
            author: hendra.name,
            target: "Langkah 3 · Klasifikasi surat",
            text: "Pastikan surat bertanda Rahasia langsung diteruskan dalam keadaan tersegel tanpa dibuka.",
            date: "12 Des",
            resolved: true,
            replies: [
              {
                id: "rp_sm_1",
                initials: initialsOf(rina.name),
                author: rina.name,
                text: "Sudah ditambahkan pada bagian Peringatan dan langkah pemilahan surat.",
                time: "10.05",
              },
            ],
          },
        ],
        shares: [
          { id: "sh_sm_1", initials: initialsOf(rina.name), name: rina.name, role: "Pemilik", accountId: rina.id },
          { id: "sh_sm_2", initials: initialsOf(hendra.name), name: hendra.name, role: "Dapat melihat", accountId: hendra.id },
          { id: "sh_sm_3", initials: initialsOf(primaryAdmin.name), name: primaryAdmin.name, role: "Dapat melihat", accountId: primaryAdmin.id },
        ],
        ownerId: rina.id,
        ownerName: rina.name,
        ownerDepartmentId: "sek",
      },

      [sopUangMukaV2.id]: {
        id: sopUangMukaV2.id,
        title: sopUangMukaV2.meta.title,
        number: sopUangMukaV2.meta.number,
        folderId: "f-keuangan",
        updatedAt: "2026-11-24T14:00:00.000Z",
        shared: true,
        activeDraftId: "dr_uang_muka",
        drafts: [{ id: "dr_uang_muka", name: "Draf 2.0", updatedAt: "2026-11-24T14:00:00.000Z", sop: sopUangMukaV2 }],
        versions: [
          {
            id: "ver_um_2",
            version: "2.0",
            label: "v2.0",
            note: "Penyesuaian batas persetujuan > Rp 10 juta.",
            createdAt: "2026-11-24T14:00:00.000Z",
            sop: sopUangMukaV2,
          },
          {
            id: "ver_um_1",
            version: "1.0",
            label: "v1.0",
            note: "Penerbitan awal.",
            createdAt: "2026-01-15T10:00:00.000Z",
            sop: sopUangMukaV1,
          },
        ],
        history: [
          { id: "hx_um_1", date: "15 Jan", initials: initialsOf(dewi.name), text: `${dewi.name} menerbitkan v1.0`, time: "10.00" },
          { id: "hx_um_2", date: "20 Nov", initials: initialsOf(dewi.name), text: `${dewi.name} menyusun revisi v2.0`, time: "13.45" },
          { id: "hx_um_3", date: "24 Nov", initials: initialsOf(primaryAdmin.name), text: `${primaryAdmin.name} mengesahkan dan menerbitkan v2.0`, time: "14.00" },
        ],
        comments: [
          {
            id: "cm_um_1",
            initials: initialsOf(agus.name),
            author: agus.name,
            target: "Langkah 7 · Penyerahan LPJ",
            text: "Batas waktu 7 hari kerja mohon disosialisasikan ke seluruh unit pada rapat koordinasi.",
            date: "22 Nov",
            resolved: false,
            replies: [],
          },
        ],
        shares: [
          { id: "sh_um_1", initials: initialsOf(dewi.name), name: dewi.name, role: "Pemilik", accountId: dewi.id },
          { id: "sh_um_2", initials: initialsOf(agus.name), name: agus.name, role: "Dapat melihat", accountId: agus.id },
          { id: "sh_um_3", initials: initialsOf(primaryAdmin.name), name: primaryAdmin.name, role: "Dapat melihat", accountId: primaryAdmin.id },
        ],
        ownerId: dewi.id,
        ownerName: dewi.name,
        ownerDepartmentId: "keu",
      },

      [sopPasien.id]: {
        id: sopPasien.id,
        title: sopPasien.meta.title,
        number: sopPasien.meta.number,
        folderId: "f-pelayanan",
        updatedAt: "2026-11-11T16:00:00.000Z",
        shared: true,
        activeDraftId: "dr_pasien",
        drafts: [{ id: "dr_pasien", name: "Draf 1.0", updatedAt: "2026-11-11T16:00:00.000Z", sop: sopPasien }],
        versions: [
          {
            id: "ver_pasien_1",
            version: "1.0",
            label: "v1.0",
            note: "Terbit perdana untuk unit pelayanan klinik.",
            createdAt: "2026-11-11T16:00:00.000Z",
            sop: sopPasien,
          },
        ],
        history: [
          { id: "hx_ps_1", date: "08 Nov", initials: initialsOf(siti.name), text: `${siti.name} mengajukan SOP`, time: "09.00" },
          { id: "hx_ps_2", date: "11 Nov", initials: initialsOf(primaryAdmin.name), text: `${primaryAdmin.name} menerbitkan v1.0`, time: "16.00" },
        ],
        comments: [],
        shares: [
          { id: "sh_ps_1", initials: initialsOf(siti.name), name: siti.name, role: "Pemilik", accountId: siti.id },
          { id: "sh_ps_2", initials: initialsOf(rizal.name), name: rizal.name, role: "Dapat melihat", accountId: rizal.id },
          { id: "sh_ps_3", initials: initialsOf(primaryAdmin.name), name: primaryAdmin.name, role: "Dapat melihat", accountId: primaryAdmin.id },
        ],
        ownerId: siti.id,
        ownerName: siti.name,
        ownerDepartmentId: "pel",
      },

      [sopDomisili.id]: {
        id: sopDomisili.id,
        title: sopDomisili.meta.title,
        number: sopDomisili.meta.number,
        folderId: "f-pelayanan",
        updatedAt: "2026-12-11T13:20:00.000Z",
        shared: true,
        activeDraftId: "dr_domisili",
        drafts: [{ id: "dr_domisili", name: "Draf 1.0", updatedAt: "2026-12-11T13:20:00.000Z", sop: sopDomisili }],
        versions: [],
        history: [
          { id: "hx_dm_1", date: "10 Des", initials: initialsOf(siti.name), text: `${siti.name} mengajukan SOP untuk ditinjau`, time: "08.45" },
          { id: "hx_dm_2", date: "11 Des", initials: initialsOf(rizal.name), text: `${rizal.name} menyetujui tahap pemeriksaan`, time: "13.20" },
        ],
        comments: [
          {
            id: "cm_dm_1",
            initials: initialsOf(rizal.name),
            author: rizal.name,
            target: "Pengesahan",
            text: "Pemeriksaan bagian selesai, diteruskan ke Direktur untuk pengesahan & penerbitan.",
            date: "11 Des",
            resolved: false,
            replies: [],
          },
        ],
        shares: [
          { id: "sh_dm_1", initials: initialsOf(siti.name), name: siti.name, role: "Pemilik", accountId: siti.id },
          { id: "sh_dm_2", initials: initialsOf(rizal.name), name: rizal.name, role: "Dapat melihat", accountId: rizal.id },
          { id: "sh_dm_3", initials: initialsOf(primaryAdmin.name), name: primaryAdmin.name, role: "Dapat melihat", accountId: primaryAdmin.id },
        ],
        ownerId: siti.id,
        ownerName: siti.name,
        ownerDepartmentId: "pel",
      },

      [sopRekrutmen.id]: {
        id: sopRekrutmen.id,
        title: sopRekrutmen.meta.title,
        number: sopRekrutmen.meta.number,
        folderId: "f-sdm",
        updatedAt: "2026-12-12T09:00:00.000Z",
        shared: true,
        activeDraftId: "dr_rekrutmen",
        drafts: [{ id: "dr_rekrutmen", name: "Draf 1.0", updatedAt: "2026-12-12T09:00:00.000Z", sop: sopRekrutmen }],
        versions: [],
        history: [
          { id: "hx_rk_1", date: "08 Des", initials: initialsOf(nadia.name), text: `${nadia.name} membuat SOP ini`, time: "10.00" },
          { id: "hx_rk_2", date: "12 Des", initials: initialsOf(nadia.name), text: `${nadia.name} mengajukan SOP untuk ditinjau`, time: "09.00" },
        ],
        comments: [],
        shares: [
          { id: "sh_rk_1", initials: initialsOf(nadia.name), name: nadia.name, role: "Pemilik", accountId: nadia.id },
          { id: "sh_rk_2", initials: initialsOf(ahmad.name), name: ahmad.name, role: "Dapat melihat", accountId: ahmad.id },
          { id: "sh_rk_3", initials: initialsOf(primaryAdmin.name), name: primaryAdmin.name, role: "Dapat melihat", accountId: primaryAdmin.id },
        ],
        ownerId: nadia.id,
        ownerName: nadia.name,
        ownerDepartmentId: "sdm",
      },

      [sopCapa.id]: {
        id: sopCapa.id,
        title: sopCapa.meta.title,
        number: sopCapa.meta.number,
        folderId: "f-kesekretariatan",
        updatedAt: "2026-12-13T11:30:00.000Z",
        shared: true,
        activeDraftId: "dr_capa",
        drafts: [{ id: "dr_capa", name: "Draf 1.0", updatedAt: "2026-12-13T11:30:00.000Z", sop: sopCapa }],
        versions: [],
        history: [
          { id: "hx_cp_1", date: "12 Des", initials: initialsOf(primaryAdmin.name), text: `${primaryAdmin.name} membuat draf awal dari template ISO 9001`, time: "14.15" },
          { id: "hx_cp_2", date: "13 Des", initials: initialsOf(primaryAdmin.name), text: `${primaryAdmin.name} membagikan draf ke Hendra Wijaya`, time: "11.30" },
        ],
        comments: [
          {
            id: "cm_cp_1",
            initials: initialsOf(hendra.name),
            author: hendra.name,
            target: "Langkah 4 · Analisis akar masalah",
            text: "Bagian ini sudah sangat jelas. Tinggal sesuaikan kode formulir NCR dengan penomoran internal kita.",
            date: "13 Des",
            resolved: false,
            replies: [],
          },
        ],
        shares: [
          { id: "sh_cp_1", initials: initialsOf(primaryAdmin.name), name: primaryAdmin.name, role: "Pemilik", accountId: primaryAdmin.id },
          { id: "sh_cp_2", initials: initialsOf(hendra.name), name: hendra.name, role: "Dapat menyunting", accountId: hendra.id },
          { id: "sh_cp_3", initials: initialsOf(rina.name), name: rina.name, role: "Dapat melihat", accountId: rina.id },
        ],
        ownerId: primaryAdmin.id,
        ownerName: primaryAdmin.name,
        ownerDepartmentId: primaryAdmin.departmentId,
      },

      [sopLab.id]: {
        id: sopLab.id,
        title: sopLab.meta.title,
        number: sopLab.meta.number,
        folderId: "f-kesekretariatan",
        updatedAt: "2026-12-13T09:15:00.000Z",
        shared: true,
        activeDraftId: "dr_lab",
        drafts: [{ id: "dr_lab", name: "Draf 1.0", updatedAt: "2026-12-13T09:15:00.000Z", sop: sopLab }],
        versions: [],
        history: [
          { id: "hx_lb_1", date: "13 Des", initials: initialsOf(rina.name), text: `${rina.name} membuat draf SOP ini`, time: "09.15" },
        ],
        comments: [],
        shares: [
          { id: "sh_lb_1", initials: initialsOf(rina.name), name: rina.name, role: "Pemilik", accountId: rina.id },
          { id: "sh_lb_2", initials: initialsOf(primaryAdmin.name), name: primaryAdmin.name, role: "Dapat menyunting", accountId: primaryAdmin.id },
        ],
        ownerId: rina.id,
        ownerName: rina.name,
        ownerDepartmentId: "sek",
      },

      [sopSuratLayanan.id]: overlapDocRecord({
        sop: sopSuratLayanan, folderId: "f-pelayanan", departmentId: "pel", owner: siti, reviewer: rizal, admin: primaryAdmin,
        draftId: "dr_surat_layanan", submittedAt: sopSuratLayanan.approval.submittedAt, shortId: "sl",
      }),

      [sopReimburse.id]: overlapDocRecord({
        sop: sopReimburse, folderId: "f-keuangan", departmentId: "keu", owner: dewi, reviewer: agus, admin: primaryAdmin,
        draftId: "dr_reimburse", submittedAt: sopReimburse.approval.submittedAt, shortId: "rb",
      }),

      [sopArsip2025.id]: {
        id: sopArsip2025.id,
        title: sopArsip2025.meta.title,
        number: sopArsip2025.meta.number,
        folderId: "f-arsip-2025",
        updatedAt: "2025-02-14T15:00:00.000Z",
        shared: true,
        activeDraftId: "dr_arsip_2025",
        drafts: [{ id: "dr_arsip_2025", name: "Draf 1.0", updatedAt: "2025-02-14T15:00:00.000Z", sop: sopArsip2025 }],
        versions: [
          {
            id: "ver_arsip_2025_1",
            version: "1.0",
            label: "v1.0 (Arsip)",
            note: "Digantikan oleh SOP/SEK/001/2026.",
            createdAt: "2025-02-14T15:00:00.000Z",
            sop: sopArsip2025,
          },
        ],
        history: [
          { id: "hx_ar_1", date: "14 Feb", initials: initialsOf(primaryAdmin.name), text: `${primaryAdmin.name} mengesahkan v1.0`, time: "15.00" },
          { id: "hx_ar_2", date: "13 Des", initials: initialsOf(hendra.name), text: `Ditandai tidak berlaku (diganti SOP/SEK/001/2026)`, time: "16.00" },
        ],
        comments: [],
        shares: [
          { id: "sh_ar_1", initials: initialsOf(rina.name), name: rina.name, role: "Pemilik", accountId: rina.id },
          { id: "sh_ar_2", initials: initialsOf(primaryAdmin.name), name: primaryAdmin.name, role: "Dapat melihat", accountId: primaryAdmin.id },
        ],
        ownerId: rina.id,
        ownerName: rina.name,
        ownerDepartmentId: "sek",
      },
    };

    const audit = [
      { id: "au_demo_1", at: "2025-02-14T15:00:00.000Z", actorId: primaryAdmin.id, actor: primaryAdmin.name, kind: "published", docId: sopArsip2025.id, number: sopArsip2025.meta.number, detail: "SOP v1.0 diterbitkan" },
      { id: "au_demo_2", at: "2026-01-15T10:00:00.000Z", actorId: primaryAdmin.id, actor: primaryAdmin.name, kind: "published", docId: sopUangMukaV2.id, number: sopUangMukaV2.meta.number, detail: "SOP v1.0 diterbitkan" },
      { id: "au_demo_3", at: "2026-11-11T16:00:00.000Z", actorId: primaryAdmin.id, actor: primaryAdmin.name, kind: "published", docId: sopPasien.id, number: sopPasien.meta.number, detail: "SOP v1.0 diterbitkan" },
      { id: "au_demo_4", at: "2026-11-24T14:00:00.000Z", actorId: primaryAdmin.id, actor: primaryAdmin.name, kind: "published", docId: sopUangMukaV2.id, number: sopUangMukaV2.meta.number, detail: "SOP v2.0 diterbitkan" },
      { id: "au_demo_5", at: "2026-12-10T08:45:00.000Z", actorId: siti.id, actor: siti.name, kind: "submitted", docId: sopDomisili.id, number: sopDomisili.meta.number, detail: "SOP diajukan untuk ditinjau" },
      { id: "au_demo_6", at: "2026-12-11T13:20:00.000Z", actorId: rizal.id, actor: rizal.name, kind: "approved", docId: sopDomisili.id, number: sopDomisili.meta.number, detail: "Tinjauan disetujui, menunggu pengesahan Direktur" },
      { id: "au_demo_7", at: "2026-12-12T09:00:00.000Z", actorId: nadia.id, actor: nadia.name, kind: "submitted", docId: sopRekrutmen.id, number: sopRekrutmen.meta.number, detail: "SOP diajukan untuk ditinjau" },
      { id: "au_demo_8", at: "2026-12-13T15:10:00.000Z", actorId: primaryAdmin.id, actor: primaryAdmin.name, kind: "published", docId: sopSuratMasuk.id, number: sopSuratMasuk.meta.number, detail: "SOP v1.0 diterbitkan" },
      { id: "au_demo_9", at: "2026-12-13T16:00:00.000Z", actorId: hendra.id, actor: hendra.name, kind: "obsolete", docId: sopArsip2025.id, number: sopArsip2025.meta.number, detail: "Ditandai tidak berlaku" },
      { id: "au_demo_10", at: "2026-12-13T11:30:00.000Z", actorId: primaryAdmin.id, actor: primaryAdmin.name, kind: "created", docId: sopCapa.id, number: sopCapa.meta.number, detail: `SOP dibuat dengan nomor ${sopCapa.meta.number}` },
      { id: "au_demo_11", at: "2026-12-13T09:15:00.000Z", actorId: rina.id, actor: rina.name, kind: "created", docId: sopLab.id, number: sopLab.meta.number, detail: `SOP dibuat dengan nomor ${sopLab.meta.number}` },
      overlapAudit(sopSuratLayanan, siti, sopSuratLayanan.approval.submittedAt, "au_demo_12"),
      overlapAudit(sopReimburse, dewi, sopReimburse.approval.submittedAt, "au_demo_13"),
    ];

    const workspace = {
      schemaVersion: 3,
      folders: [
        { id: "f-kesekretariatan", name: "Kesekretariatan", parentId: null },
        { id: "f-arsip-2025", name: "Arsip 2025", parentId: "f-kesekretariatan" },
        { id: "f-keuangan", name: "Keuangan", parentId: null },
        { id: "f-pelayanan", name: "Pelayanan Publik", parentId: null },
        { id: "f-sdm", name: "SDM", parentId: null },
      ],
      docs,
      config: {
        companyName: "PT Nusantara Mitra Sejahtera",
        numberPattern: "SOP/{unit}/{seq}/{year}",
        departments: [
          { id: "sek", name: "Kesekretariatan", code: "SEK", folderId: "f-kesekretariatan" },
          { id: "keu", name: "Keuangan", code: "KEU", folderId: "f-keuangan" },
          { id: "pel", name: "Pelayanan Publik", code: "PLY", folderId: "f-pelayanan" },
          { id: "sdm", name: "SDM", code: "SDM", folderId: "f-sdm" },
        ],
      },
      counters: {
        "SEK/2026": 2,
        "KEU/2026": 2,
        "PLY/2026": 3,
        "SDM/2026": 1,
        "UMUM/2026": 1,
        "SEK/2025": 1,
      },
      audit,
    };

    const json = JSON.stringify(workspace);
    await conn.execute(
      `INSERT INTO workspace_state (singleton_id, workspace_json, revision)
       VALUES (1, ?, 1)
       ON DUPLICATE KEY UPDATE workspace_json = VALUES(workspace_json), revision = revision + 1`,
      [json],
    );

    await conn.execute(
      `INSERT INTO user_preferences (user_id, preferences_json, last_sop_id)
       VALUES (?, '{"theme":"plain"}', ?)
       ON DUPLICATE KEY UPDATE last_sop_id = VALUES(last_sop_id)`,
      [primaryAdmin.id, sopSuratMasuk.id],
    );

    console.log("Demo workspace berhasil diisi!");
    console.log("Admin aktif:", primaryAdmin.email, `(${primaryAdmin.name})`);
    console.log("Jumlah dokumen SOP:", Object.keys(docs).length);
    console.log("Jumlah akun demo ditambahkan (jika belum ada):", DEMO_USERS.length);
  } finally {
    await conn.end();
  }
}

main().catch((error) => {
  console.error(error?.message ?? error);
  process.exit(1);
});
