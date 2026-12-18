import { NextRequest, NextResponse } from "next/server";
import { revokeSessions } from "@/server/accounts";
import { accountFromRequest, SESSION_COOKIE } from "@/server/auth";

export const runtime = "nodejs";

/** Mencabut semua sesi akun (naikkan `session_version`) lalu menghapus cookie. Cookie tetap dihapus walau database tak terjangkau. */
export async function POST(request: NextRequest) {
  try {
    const account = await accountFromRequest(request);
    if (account) await revokeSessions(account.id);
  } catch {
    /* sesi di server tidak bisa dicabut sekarang; token lama tetap habis sendiri dalam 12 jam */
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
