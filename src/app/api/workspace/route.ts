import { NextRequest, NextResponse } from "next/server";
import { accountFromRequest } from "@/server/auth";
import { guard } from "@/server/http";
import { readRevision, readWorkspace, writeWorkspace } from "@/server/workspace";
import { applyWorkspaceUpdate, filterWorkspaceForAccount } from "@/server/workspaceAccess";

export const runtime = "nodejs";
const unauthorized = () => NextResponse.json({ error: "Sesi berakhir. Silakan masuk lagi." }, { status: 401 });

export const GET = (request: NextRequest) =>
  guard(async () => {
    const account = await accountFromRequest(request);
    if (!account) return unauthorized();
    /* penarikan berkala dari editor: bila revisi sama, cukup baca nomor revisi, tanpa memuat dan mem-parse seluruh workspace */
    const since = request.nextUrl.searchParams.get("since");
    if (since !== null) {
      const current = await readRevision();
      if (since === String(current) && current > 0) return NextResponse.json({ unchanged: true, revision: current });
    }
    const { workspace, revision } = await readWorkspace();
    return NextResponse.json({ workspace: filterWorkspaceForAccount(workspace, account), revision });
  });

export const PUT = (request: NextRequest) =>
  guard(async () => {
    const account = await accountFromRequest(request);
    if (!account) return unauthorized();
    const body = (await request.json().catch(() => null)) as { workspace?: { docs?: unknown; folders?: unknown }; baseRevision?: unknown } | null;
    const ws = body?.workspace;
    const base = body?.baseRevision;
    if (!ws || typeof ws.docs !== "object" || !ws.docs || !Array.isArray(ws.folders) || typeof base !== "number" || !Number.isInteger(base) || base < 0) {
      return NextResponse.json({ error: "Data workspace tidak valid." }, { status: 400 });
    }
    const current = await readWorkspace();
    if (current.revision !== base) {
      return NextResponse.json({ workspace: filterWorkspaceForAccount(current.workspace, account), revision: current.revision }, { status: 409 });
    }
    const updated = applyWorkspaceUpdate(current.workspace, ws, account);
    if (!updated.ok) return NextResponse.json({ error: updated.error }, { status: updated.status });
    if (await writeWorkspace(JSON.stringify(updated.workspace), base)) return NextResponse.json({ revision: base + 1, ...(updated.adjusted ? { adjusted: true } : {}) });
    const latest = await readWorkspace();
    return NextResponse.json({ workspace: filterWorkspaceForAccount(latest.workspace, account), revision: latest.revision }, { status: 409 });
  });
