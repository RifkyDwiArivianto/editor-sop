import { NextRequest, NextResponse } from "next/server";
import { accountFromRequest } from "@/server/auth";
import { updateName } from "@/server/accounts";
import { guard } from "@/server/http";

export const runtime = "nodejs";

export const PATCH = (request: NextRequest) => guard(() => handle(request));

/** Pengguna mengubah namanya sendiri. Jabatan hanya admin (PATCH /api/accounts/[id]); email, peran, departemen, dan hak admin tidak bisa diubah dari sini. */
async function handle(request: NextRequest) {
  const current = await accountFromRequest(request);
  if (!current) return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Data profil tidak valid." }, { status: 400 });
  }
  const { name, title } = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  if (title !== undefined && title !== current.title) return NextResponse.json({ error: "Jabatan hanya bisa diubah oleh admin." }, { status: 403 });
  if (
    typeof name !== "string" || name.trim().length < 2 || name.trim().length > 120
  ) {
    return NextResponse.json({ error: "Nama minimal 2 karakter dan maksimal 120 karakter." }, { status: 400 });
  }

  const account = await updateName(current.id, name);
  if (!account) return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
  return NextResponse.json({ account });
}
