import { NextRequest, NextResponse } from "next/server";
import { accountFromRequest } from "@/server/auth";
import { checkConflicts } from "@/server/conflicts";
import { guard } from "@/server/http";
import { readWorkspace } from "@/server/workspace";
import { accessOf, publishedSopOf } from "@/store/access";
import { migrateWorkspace } from "@/store/workspaceLogic";

export const runtime = "nodejs";
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/** Pemeriksaan tumpang tindih: hanya Manager, Direktur, dan admin yang boleh melihat SOP lintas departemen. */
export const GET = (request: NextRequest) =>
  guard(async () => {
    const account = await accountFromRequest(request);
    if (!account) return fail(401, "Sesi berakhir. Silakan masuk lagi.");
    if (!account.isAdmin && account.role === "staf") return fail(403, "Pemeriksaan ini hanya untuk Manager, Direktur, dan admin.");
    const docId = request.nextUrl.searchParams.get("docId") ?? "";
    const ws = migrateWorkspace((await readWorkspace()).workspace);
    const doc = ws.docs[docId];
    if (!doc || !accessOf(doc, account)) return fail(404, "SOP tidak ditemukan.");
    const target = doc.drafts.find((d) => d.id === doc.activeDraftId)?.sop ?? publishedSopOf(doc);
    if (!target) return fail(404, "SOP belum memiliki isi yang bisa dibandingkan.");
    return NextResponse.json(checkConflicts(ws, docId, target));
  });
