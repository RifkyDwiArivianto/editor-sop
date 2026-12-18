import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import type { Account, AccountRole } from "@/domain/accounts";
import { ensureSchema, getPool } from "./db";

const scryptAsync = promisify(scrypt) as (password: string, salt: string, keylen: number) => Promise<Buffer>;

interface AccountRow extends RowDataPacket {
  id: string;
  name: string;
  email: string;
  title: string;
  role: AccountRole;
  department_id: string | null;
  password_hash: string;
  is_admin: number | boolean;
  is_active: number | boolean;
  session_version: number;
  has_signature: number | boolean;
}

export type PublicAccount = Account & { email: string; isAdmin: boolean };

function publicAccount(row: AccountRow): PublicAccount {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    title: row.title,
    role: row.role,
    departmentId: row.department_id,
    isAdmin: Boolean(row.is_admin),
    hasSignature: Boolean(row.has_signature),
  };
}

export async function findAccountByEmail(email: string): Promise<{ account: PublicAccount; passwordHash: string; sessionVersion: number } | null> {
  await ensureSchema();
  const [rows] = await getPool().execute<AccountRow[]>(
    "SELECT id, name, email, title, role, department_id, password_hash, is_admin, is_active, session_version, (signature IS NOT NULL) AS has_signature FROM users WHERE email = ? AND is_active = TRUE LIMIT 1",
    [email.trim().toLowerCase()],
  );
  const row = rows[0];
  return row ? { account: publicAccount(row), passwordHash: row.password_hash, sessionVersion: row.session_version } : null;
}

/** Untuk memeriksa sesi: akun aktif beserta hash kata sandinya (tanda sesi berubah bila kata sandi diganti). */
export async function findAuthById(id: string): Promise<{ account: PublicAccount; passwordHash: string; sessionVersion: number } | null> {
  await ensureSchema();
  const [rows] = await getPool().execute<AccountRow[]>(
    "SELECT id, name, email, title, role, department_id, password_hash, is_admin, is_active, session_version, (signature IS NOT NULL) AS has_signature FROM users WHERE id = ? AND is_active = TRUE LIMIT 1",
    [id],
  );
  return rows[0] ? { account: publicAccount(rows[0]), passwordHash: rows[0].password_hash, sessionVersion: rows[0].session_version } : null;
}

export async function findAccountById(id: string): Promise<PublicAccount | null> {
  await ensureSchema();
  const [rows] = await getPool().execute<AccountRow[]>(
    "SELECT id, name, email, title, role, department_id, password_hash, is_admin, is_active, session_version, (signature IS NOT NULL) AS has_signature FROM users WHERE id = ? AND is_active = TRUE LIMIT 1",
    [id],
  );
  return rows[0] ? publicAccount(rows[0]) : null;
}

export async function listAccounts(): Promise<PublicAccount[]> {
  await ensureSchema();
  const [rows] = await getPool().execute<AccountRow[]>(
    "SELECT id, name, email, title, role, department_id, password_hash, is_admin, is_active, (signature IS NOT NULL) AS has_signature FROM users WHERE is_active = TRUE ORDER BY name",
  );
  return rows.map(publicAccount);
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  return `scrypt$${salt}$${(await scryptAsync(password, salt, 64)).toString("hex")}`;
}

export async function createAccount(input: {
  name: string;
  email: string;
  title: string;
  role: AccountRole;
  departmentId: string | null;
  password: string;
}): Promise<PublicAccount> {
  await ensureSchema();
  const id = `u_${randomBytes(12).toString("hex")}`;
  const passwordHash = await hashPassword(input.password);
  await getPool().execute(
    "INSERT INTO users (id, name, email, title, role, department_id, password_hash) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [id, input.name.trim(), input.email.trim().toLowerCase(), input.title.trim(), input.role, input.departmentId, passwordHash],
  );
  const account = await findAccountById(id);
  if (!account) throw new Error("Akun baru gagal dibaca setelah dibuat.");
  return account;
}

/** Nama bisa diubah pemiliknya sendiri. Jabatan tidak: lihat `setTitle`. */
export async function updateName(id: string, name: string): Promise<PublicAccount | null> {
  await ensureSchema();
  await getPool().execute("UPDATE users SET name = ? WHERE id = ? AND is_active = TRUE", [name.trim(), id]);
  return findAccountById(id);
}

/** Jabatan tampil di lembar pengesahan, jadi hanya admin yang mengubahnya (lewat PATCH /api/accounts/[id]). */
export async function setTitle(id: string, title: string): Promise<PublicAccount | null> {
  await ensureSchema();
  await getPool().execute("UPDATE users SET title = ? WHERE id = ? AND is_active = TRUE", [title.trim(), id]);
  return findAccountById(id);
}

/** Keluar: semua sesi lama akun ini (di perangkat mana pun) tidak berlaku lagi. */
export async function revokeSessions(id: string): Promise<void> {
  await ensureSchema();
  await getPool().execute("UPDATE users SET session_version = session_version + 1 WHERE id = ?", [id]);
}

/** Admin menetapkan kata sandi sementara. Sesi lama akun itu tidak berlaku lagi (tanda sesi memuat hash kata sandi). */
export async function resetPassword(id: string, password: string): Promise<boolean> {
  await ensureSchema();
  const [result] = await getPool().execute<ResultSetHeader>("UPDATE users SET password_hash = ? WHERE id = ? AND is_active = TRUE", [await hashPassword(password), id]);
  return result.affectedRows === 1;
}

/** Menonaktifkan akun: tidak bisa masuk dan sesi berjalannya langsung ditolak. Data dan dokumen tetap ada. */
export async function deactivateAccount(id: string): Promise<boolean> {
  await ensureSchema();
  const [result] = await getPool().execute<ResultSetHeader>("UPDATE users SET is_active = FALSE WHERE id = ? AND is_active = TRUE", [id]);
  return result.affectedRows === 1;
}

/** Gambar tanda tangan akun, atau null bila belum dibuat. Hanya dibaca server untuk pemilik akun dan saat memberi cap. */
export async function getSignature(id: string): Promise<string | null> {
  await ensureSchema();
  const [rows] = await getPool().execute<(RowDataPacket & { signature: string | null })[]>("SELECT signature FROM users WHERE id = ? AND is_active = TRUE LIMIT 1", [id]);
  return rows[0]?.signature ?? null;
}

export async function setSignature(id: string, signature: string | null): Promise<void> {
  await ensureSchema();
  await getPool().execute("UPDATE users SET signature = ? WHERE id = ? AND is_active = TRUE", [signature, id]);
}

/** Hash pembanding agar login dengan email yang tidak terdaftar memakan waktu yang sama dengan email terdaftar. */
const DUMMY_HASH = `scrypt$${"0".repeat(32)}$${"0".repeat(128)}`;

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const [algorithm, salt, expected] = (stored ?? DUMMY_HASH).split("$");
  if (algorithm !== "scrypt" || !salt || !expected || !/^[\da-f]{128}$/i.test(expected)) return false;
  const actual = await scryptAsync(password, salt, 64);
  const expectedBuffer = Buffer.from(expected, "hex");
  return stored !== null && expectedBuffer.length === actual.length && timingSafeEqual(actual, expectedBuffer);
}

export function isAccountRole(value: unknown): value is AccountRole {
  return value === "staf" || value === "kepala-bagian" || value === "kepala-divisi";
}
