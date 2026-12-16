import { NextRequest, NextResponse } from "next/server";
import { getSignature, listAccounts } from "@/server/accounts";
import { APPROVAL_ACTIONS, runApprovalAction, visibleTo, type ApprovalAction } from "@/server/approval";
import { accountFromRequest } from "@/server/auth";
import { guard } from "@/server/http";
import { readWorkspace, writeWorkspace } from "@/server/workspace";

export const runtime = "nodejs";
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export const POST = (request: NextRequest) =>
  guard(async () => {
    const account = await accountFromRequest(request);
    if (!account) return fail(401, "Sesi berakhir. Silakan masuk lagi.");
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const action = body?.action as ApprovalAction;
    if (typeof body?.docId !== "string" || !APPROVAL_ACTIONS.includes(action)) return fail(400, "Permintaan persetujuan tidak valid.");
    const input = {
      docId: body.docId,
      action,
      reason: typeof body.reason === "string" ? body.reason.slice(0, 2000) : "",
      seenSubmittedAt: typeof body.seenSubmittedAt === "string" ? body.seenSubmittedAt : null,
      signature: await getSignature(account.id),
    };
    const accounts = await listAccounts();
    for (let attempt = 0; attempt < 3; attempt++) {
      const current = await readWorkspace();
      const outcome = runApprovalAction(current.workspace, account, accounts, input);
      if (!outcome.ok) return fail(outcome.status, outcome.error);
      if (await writeWorkspace(JSON.stringify(outcome.workspace), current.revision)) {
        return NextResponse.json({ workspace: visibleTo(outcome.workspace, account), revision: current.revision + 1, notice: outcome.notice });
      }
    }
    return fail(503, "Database sedang sibuk. Coba lagi.");
  });
