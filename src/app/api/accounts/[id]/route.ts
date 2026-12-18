import { NextRequest, NextResponse } from "next/server";
import { deactivateAccount, listAccounts, resetPassword, setTitle } from "@/server/accounts";
import { accountFromRequest } from "@/server/auth";
import { guard } from "@/server/http";
import { revokeSharesOf } from "@/server/transfer";
import { readWorkspace, writeWorkspace } from "@/server/workspace";
import { migrateWorkspace } from "@/store/workspaceLogic";
import type { PublicAccount } from "@/server/accounts";

export const runtime = "nodejs";

export const PATCH = (request: NextRequest, context: { params: Promise<{ id: string }> }) => guard(async () => handle(request, (await context.params).id));

/**
 * Admin mengelola akun lain. Satu permintaan = satu perubahan:
 * { title } ubah jabatan (hanya tampilan; hak akses ditentukan `role`, tetapi jabatan tampil di lembar pengesahan),
 * { password } kata sandi sementara baru (sesi lama akun itu batal), { active: false } nonaktifkan.
 * Akun admin tidak bisa dinonaktifkan dari aplikasi.
 */
async function handle(request: NextRequest, id: string) {
  const current = await accountFromRequest(request);
  if (!current) return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!current.isAdmin) return NextResponse.json({ error: "Hanya admin yang dapat mengelola akun." }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { title?: unknown; password?: unknown; active?: unknown } | null;
  const fail = (status: number, error: string) => NextResponse.json({ error }, { status });
  const target = (await listAccounts()).find((account) => account.id === id);
  if (!target) return fail(404, "Akun tidak ditemukan.");

  if (body?.active === false) {
    if (target.isAdmin) return fail(422, "Akun admin tidak bisa dinonaktifkan dari aplikasi.");
    await deactivateAccount(id);
    return NextResponse.json({ ok: true, ...(await cleanUpShares(id, current)) });
  }
  if (typeof body?.password === "string") {
    if (body.password.length < 12) return fail(400, "Kata sandi minimal 12 karakter.");
    await resetPassword(id, body.password);
    return NextResponse.json({ ok: true });
  }
  const title = body?.title;
  if (typeof title !== "string" || !title.trim() || title.trim().length > 120) return fail(400, "Jabatan wajib diisi (maksimal 120 karakter).");
  return NextResponse.json({ account: await setTitle(id, title) });
}

/** Mencabut izin tim akun yang baru dinonaktifkan di SOP orang lain. Gagal di sini tidak membatalkan penonaktifan: sisanya ditandai "nonaktif" di Tim & Akses. */
async function cleanUpShares(accountId: string, admin: PublicAccount): Promise<{ sharesRemovedFrom: number; sharesKept: number }> {
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const current = await readWorkspace();
      if (!current.workspace) break;
      const result = revokeSharesOf(migrateWorkspace(current.workspace), accountId, admin);
      if (result.removed.length === 0) return { sharesRemovedFrom: 0, sharesKept: result.kept.length };
      if (await writeWorkspace(JSON.stringify(result.workspace), current.revision)) {
        return { sharesRemovedFrom: result.removed.length, sharesKept: result.kept.length };
      }
    }
  } catch {
    /* penonaktifan sudah berhasil; pembersihan bisa dilihat dari penanda "nonaktif" */
  }
  return { sharesRemovedFrom: 0, sharesKept: 0 };
}
