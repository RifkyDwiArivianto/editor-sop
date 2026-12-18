/* Departemen dan akun contoh untuk login simulasi (A12). Data ini hanya contoh dan
   akan diganti login sungguhan; jangan menganggapnya aman. */

import { DEFAULT_CONFIG, type Department } from "./config";

export type { Department };

/** Daftar departemen bawaan; sumber tunggalnya ada di domain/config.ts. */
export const DEPARTMENTS: Department[] = DEFAULT_CONFIG.departments;

/* Id peran lama sengaja dipertahankan agar database tidak perlu dimigrasi:
   "staf" = SPV, "kepala-bagian" = Manager, "kepala-divisi" = Direktur. */
export type AccountRole = "staf" | "kepala-bagian" | "kepala-divisi";

export const ROLE_LABEL: Record<AccountRole, string> = {
  staf: "Penyusun",
  "kepala-bagian": "Penyusun atau pemeriksa",
  "kepala-divisi": "Pengesah",
};

export interface Account {
  id: string;
  name: string;
  email?: string;
  title: string;
  role: AccountRole;
  isAdmin?: boolean;
  /** true bila akun sudah punya tanda tangan; gambarnya sendiri tidak ikut daftar akun */
  hasSignature?: boolean;
  /** null = lintas departemen (Direktur) */
  departmentId: string | null;
}

/** Dua departemen (Kesekretariatan, Keuangan): satu SPV dan satu Manager tiap departemen, ditambah satu Direktur. */
export const SAMPLE_ACCOUNTS: Account[] = [
  { id: "u-rina", name: "Rina Maharani", title: "SPV Kesekretariatan", role: "staf", departmentId: "sek" },
  { id: "u-hendra", name: "Hendra Wijaya", title: "Manager Kesekretariatan", role: "kepala-bagian", departmentId: "sek" },
  { id: "u-dewi", name: "Dewi Lestari", title: "SPV Keuangan", role: "staf", departmentId: "keu" },
  { id: "u-agus", name: "Agus Santoso", title: "Manager Keuangan", role: "kepala-bagian", departmentId: "keu" },
  { id: "u-bambang", name: "Bambang Prasetyo", title: "Direktur", role: "kepala-divisi", departmentId: null },
];

let accountDirectory: Account[] | null = null;

export function setAccountDirectory(accounts: Account[]): void {
  accountDirectory = accounts.map((account) => ({ ...account }));
}

export function allAccounts(): Account[] {
  return accountDirectory ?? SAMPLE_ACCOUNTS;
}

/** true bila direktori akun aktif sudah dimuat dan akun ini tidak ada di dalamnya (nonaktif atau sudah dihapus). Bila direktori belum dimuat: false (tidak tahu). */
export function isInactiveAccount(id: string): boolean {
  return accountDirectory !== null && !accountDirectory.some((account) => account.id === id);
}

export const SHARED_DIVISION_NAME = "Divisi Administrasi";

export const accountById = (id: string | null | undefined): Account | undefined =>
  id ? allAccounts().find((a) => a.id === id) : undefined;

export const departmentById = (id: string | null | undefined): Department | undefined =>
  id ? DEPARTMENTS.find((d) => d.id === id) : undefined;

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

export const departmentByName = (name: string): Department | undefined => {
  const n = norm(name);
  return n ? DEPARTMENTS.find((d) => norm(d.name) === n || d.code.toLowerCase() === n) : undefined;
};

/** Nama unit yang ditampilkan untuk akun: departemennya, atau divisi untuk akun lintas departemen. */
export const accountUnitName = (a: Account): string =>
  a.isAdmin ? "Administrator" : (departmentById(a.departmentId)?.name ?? SHARED_DIVISION_NAME);

export interface Person {
  accountId: string;
  name: string;
  title: string;
}
export const toPerson = (a: Account): Person => ({ accountId: a.id, name: a.name, title: a.title });

/** Hanya SPV dan Manager yang menyusun SOP. Direktur mengesahkan, admin mengelola. */
export const canCreateSop = (a: Pick<Account, "role" | "isAdmin">): boolean => !a.isAdmin && a.role !== "kepala-divisi";

/** SOP buatan Manager langsung ke Direktur; selain itu harus diperiksa Manager dulu. */
export const needsReviewer = (ownerId: string | null | undefined): boolean => accountById(ownerId)?.role !== "kepala-bagian";

/** Pemeriksa yang boleh dipilih untuk SOP milik `owner`: Manager departemen yang sama (kosong bila penyusunnya Manager). */
export function reviewerCandidates(owner: Account | undefined, all: Account[] = allAccounts()): Account[] {
  if (!owner || !owner.departmentId || owner.role === "kepala-bagian") return [];
  return all.filter((a) => !a.isAdmin && a.role === "kepala-bagian" && a.id !== owner.id && a.departmentId === owner.departmentId);
}

/** Pengesah yang boleh dipilih: kepala divisi, bukan pemiliknya. */
export function approverCandidates(owner: Account | undefined, all: Account[] = allAccounts()): Account[] {
  return all.filter((a) => !a.isAdmin && a.role === "kepala-divisi" && a.id !== owner?.id);
}
