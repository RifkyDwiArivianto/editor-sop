import { NextRequest, NextResponse } from "next/server";
import { isValidSignatureDataUrl } from "@/domain/signature";
import { getSignature, setSignature } from "@/server/accounts";
import { accountFromRequest } from "@/server/auth";
import { guard } from "@/server/http";

export const runtime = "nodejs";

const unauthorized = () => NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });

/** Tanda tangan milik akun yang sedang masuk. Akun lain tidak bisa membacanya; dokumen hanya memuat salinan saat cap diberikan. */
export const GET = (request: NextRequest) =>
  guard(async () => {
    const account = await accountFromRequest(request);
    if (!account) return unauthorized();
    return NextResponse.json({ signature: await getSignature(account.id) });
  });

export const PUT = (request: NextRequest) =>
  guard(async () => {
    const account = await accountFromRequest(request);
    if (!account) return unauthorized();
    const body = (await request.json().catch(() => null)) as { signature?: unknown } | null;
    if (!isValidSignatureDataUrl(body?.signature)) {
      return NextResponse.json({ error: "Tanda tangan tidak valid atau terlalu besar. Gambar ulang dengan goresan lebih sederhana." }, { status: 400 });
    }
    await setSignature(account.id, body.signature);
    return NextResponse.json({ ok: true });
  });

export const DELETE = (request: NextRequest) =>
  guard(async () => {
    const account = await accountFromRequest(request);
    if (!account) return unauthorized();
    await setSignature(account.id, null);
    return NextResponse.json({ ok: true });
  });
