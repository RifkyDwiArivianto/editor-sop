import { NextRequest, NextResponse } from "next/server";
import { createSession, SESSION_COOKIE } from "@/server/auth";
import { findAccountByEmail, verifyPassword } from "@/server/accounts";
import { lockedSeconds, recordFailure, recordSuccess } from "@/server/loginThrottle";

import { guard } from "@/server/http";

export const runtime = "nodejs";

export const POST = (request: NextRequest) => guard(() => handle(request));

async function handle(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Permintaan masuk tidak valid." }, { status: 400 });
  }
  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ error: "Permintaan masuk tidak valid." }, { status: 400 });
  }
  const { email, password } = body as Record<string, unknown>;
  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    return NextResponse.json({ error: "Masukkan email dan kata sandi." }, { status: 400 });
  }

  const wait = lockedSeconds(email);
  if (wait > 0) {
    const response = NextResponse.json({ error: `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(wait / 60)} menit.` }, { status: 429 });
    response.headers.set("Retry-After", String(wait));
    return response;
  }
  const record = await findAccountByEmail(email);
  /* verifikasi selalu dijalankan (hash pembanding bila email tidak terdaftar) agar waktu jawab tidak membocorkan email yang ada */
  const valid = await verifyPassword(password, record?.passwordHash ?? null);
  if (!record || !valid) {
    recordFailure(email);
    return NextResponse.json({ error: "Email atau kata sandi tidak cocok." }, { status: 401 });
  }
  recordSuccess(email);
  const session = createSession(record.account.id, { passwordHash: record.passwordHash, sessionVersion: record.sessionVersion });
  const response = NextResponse.json({ account: record.account });
  response.cookies.set(SESSION_COOKIE, session.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: session.maxAge,
  });
  return response;
}
