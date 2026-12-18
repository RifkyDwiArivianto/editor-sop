import { NextRequest, NextResponse } from "next/server";
import { DEPARTMENTS } from "@/domain/accounts";
import { accountFromRequest } from "@/server/auth";
import { createAccount, isAccountRole, listAccounts } from "@/server/accounts";
import { guard } from "@/server/http";
import { reconcileAfterAccountChange } from "@/server/reconcile";

export const runtime = "nodejs";

export const GET = (request: NextRequest) => guard(() => list(request));
export const POST = (request: NextRequest) => guard(() => create(request));

async function list(request: NextRequest) {
  const current = await accountFromRequest(request);
  if (!current) return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  const accounts = await listAccounts();
  return NextResponse.json({
    accounts: current.isAdmin
      ? accounts
      : accounts.map(({ id, name, title, role, departmentId, isAdmin }) => ({ id, name, title, role, departmentId, isAdmin })),
  });
}

async function create(request: NextRequest) {
  const current = await accountFromRequest(request);
  if (!current) return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!current.isAdmin) return NextResponse.json({ error: "Hanya admin yang dapat membuat akun." }, { status: 403 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Data akun tidak valid." }, { status: 400 });
  }
  if (typeof body !== "object" || body === null) return NextResponse.json({ error: "Data akun tidak valid." }, { status: 400 });

  const input = body as Record<string, unknown>;
  const { name, email, title, role, departmentId, password } = input;
  if (
    typeof name !== "string" || name.trim().length < 2 || name.trim().length > 120 ||
    typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    typeof title !== "string" || !title.trim() || title.trim().length > 120 ||
    !isAccountRole(role) ||
    typeof password !== "string" || password.length < 12 ||
    !(departmentId === null || (typeof departmentId === "string" && DEPARTMENTS.some((department) => department.id === departmentId)))
  ) {
    return NextResponse.json({ error: "Periksa nama, email, jabatan, unit, peran, dan kata sandi (minimal 12 karakter)." }, { status: 400 });
  }

  try {
    const account = await createAccount({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      title: title.trim(),
      role,
      departmentId,
      password,
    });
    /* akun baru bisa menjadi pengganti Manager/Direktur nonaktif pada SOP yang sedang menunggu */
    const reconciled = role === "staf" ? null : await reconcileAfterAccountChange(current);
    return NextResponse.json({ account, ...(reconciled ? { deciderReplaced: reconciled.deciderReplaced } : {}) }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ER_DUP_ENTRY") {
      return NextResponse.json({ error: "Email tersebut sudah digunakan." }, { status: 409 });
    }
    throw error;
  }
}
