import { NextRequest, NextResponse } from "next/server";
import { canCreateSop } from "@/domain/accounts";
import { listAccounts } from "@/server/accounts";
import { accountFromRequest } from "@/server/auth";
import { guard } from "@/server/http";
import { findOrphans, transferOrphans } from "@/server/transfer";
import { readWorkspace, writeWorkspace } from "@/server/workspace";
import { migrateWorkspace } from "@/store/workspaceLogic";

export const runtime = "nodejs";
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/** SOP tanpa pemilik aktif, dikelompokkan per pemilik lama. Hanya admin. */
export const GET = (request: NextRequest) =>
  guard(async () => {
    const admin = await accountFromRequest(request);
    if (!admin) return fail(401, "Sesi berakhir. Silakan masuk lagi.");
    if (!admin.isAdmin) return fail(403, "Hanya admin yang dapat melihat SOP tanpa pemilik.");
    const [{ workspace }, accounts] = await Promise.all([readWorkspace(), listAccounts()]);
    if (!workspace) return NextResponse.json({ groups: [] });
    return NextResponse.json({ groups: findOrphans(migrateWorkspace(workspace), new Set(accounts.map((a) => a.id))) });
  });

/** Mengalihkan semua SOP milik akun nonaktif `fromId` ke akun aktif `toId`. Hanya admin. */
export const POST = (request: NextRequest) =>
  guard(async () => {
    const admin = await accountFromRequest(request);
    if (!admin) return fail(401, "Sesi berakhir. Silakan masuk lagi.");
    if (!admin.isAdmin) return fail(403, "Hanya admin yang dapat mengalihkan SOP.");
    const body = (await request.json().catch(() => null)) as { fromId?: unknown; toId?: unknown } | null;
    if (typeof body?.fromId !== "string" || typeof body?.toId !== "string") return fail(400, "Pemilik lama dan pemilik baru wajib dipilih.");
    const accounts = await listAccounts();
    const target = accounts.find((a) => a.id === body.toId);
    if (!target || target.isAdmin || !canCreateSop(target)) return fail(422, "Pemilik baru harus akun aktif yang boleh menyusun SOP.");
    const activeIds = new Set(accounts.map((a) => a.id));
    for (let attempt = 0; attempt < 3; attempt++) {
      const current = await readWorkspace();
      if (!current.workspace) return fail(404, "Belum ada data SOP.");
      const outcome = transferOrphans(migrateWorkspace(current.workspace), body.fromId, target, admin, activeIds);
      if (!outcome.ok) return fail(422, outcome.error);
      if (outcome.moved.length === 0) return NextResponse.json({ moved: [], skipped: outcome.skipped });
      if (await writeWorkspace(JSON.stringify(outcome.workspace), current.revision)) {
        return NextResponse.json({ moved: outcome.moved, skipped: outcome.skipped });
      }
    }
    return fail(503, "Database sedang sibuk. Coba lagi.");
  });
