import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { findAuthById, type PublicAccount } from "./accounts";

export const SESSION_COOKIE = "sop_session";
const SESSION_SECONDS = 60 * 60 * 12;

function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET harus diatur dengan nilai acak minimal 32 karakter.");
  return secret;
}

/**
 * Yang membuat sesi lama tidak berlaku: kata sandi diganti (hash berubah) atau pengguna Keluar (`sessionVersion` naik).
 * Keduanya masuk ke tanda tangan token, jadi tidak perlu tabel sesi.
 */
export interface SessionKey { passwordHash: string; sessionVersion: number }

const stampOf = ({ passwordHash, sessionVersion }: SessionKey) => createHash("sha256").update(`${passwordHash}|${sessionVersion}`).digest("hex").slice(0, 16);

function sign(payload: string, key: SessionKey): Buffer {
  return createHmac("sha256", sessionSecret()).update(`${payload}|${stampOf(key)}`).digest();
}

export function createSession(userId: string, key: SessionKey, now = Date.now()): { token: string; maxAge: number } {
  const payload = `${userId}.${Math.floor(now / 1000) + SESSION_SECONDS}`;
  return { token: `${Buffer.from(payload).toString("base64url")}.${sign(payload, key).toString("base64url")}`, maxAge: SESSION_SECONDS };
}

/** Isi token tanpa memeriksa tanda tangan; null bila bentuknya salah. */
export function parseSession(token: string): { userId: string; expiresAt: number; payload: string; signature: Buffer } | null {
  const [encoded, suppliedSignature, extra] = token.split(".");
  if (!encoded || !suppliedSignature || extra) return null;
  const payload = Buffer.from(encoded, "base64url").toString("utf8");
  const split = payload.lastIndexOf(".");
  if (split < 1) return null;
  const expiresAt = Number(payload.slice(split + 1));
  if (!Number.isInteger(expiresAt)) return null;
  return { userId: payload.slice(0, split), expiresAt, payload, signature: Buffer.from(suppliedSignature, "base64url") };
}

export function sessionValid(parsed: NonNullable<ReturnType<typeof parseSession>>, key: SessionKey, now = Date.now()): boolean {
  if (parsed.expiresAt <= Math.floor(now / 1000)) return false;
  const expected = sign(parsed.payload, key);
  return expected.length === parsed.signature.length && timingSafeEqual(expected, parsed.signature);
}

export async function accountFromRequest(request: NextRequest): Promise<PublicAccount | null> {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const parsed = parseSession(token);
  if (!parsed) return null;
  const found = await findAuthById(parsed.userId);
  return found && sessionValid(parsed, { passwordHash: found.passwordHash, sessionVersion: found.sessionVersion }) ? found.account : null;
}
