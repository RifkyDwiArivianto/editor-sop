import { NextRequest, NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { accountFromRequest } from "@/server/auth";
import { ensureSchema, getPool } from "@/server/db";
import { guard } from "@/server/http";

export const runtime = "nodejs";
interface Row extends RowDataPacket { preferences_json: string; last_sop_id: string | null }
const unauthorized = () => NextResponse.json({ error: "Sesi berakhir. Silakan masuk lagi." }, { status: 401 });

export const GET = (request: NextRequest) =>
  guard(async () => {
    const user = await accountFromRequest(request);
    if (!user) return unauthorized();
    await ensureSchema();
    const [rows] = await getPool().execute<Row[]>("SELECT preferences_json, last_sop_id FROM user_preferences WHERE user_id = ?", [user.id]);
    return NextResponse.json({ preferences: rows[0] ? JSON.parse(rows[0].preferences_json) : {}, lastSopId: rows[0]?.last_sop_id ?? null });
  });

/** Hanya bidang yang dikirim yang diubah. */
export const PUT = (request: NextRequest) =>
  guard(async () => {
    const user = await accountFromRequest(request);
    if (!user) return unauthorized();
    const body = (await request.json().catch(() => null)) as { preferences?: unknown; lastSopId?: unknown } | null;
    const prefs = typeof body?.preferences === "object" && body.preferences ? JSON.stringify(body.preferences) : null;
    const last = typeof body?.lastSopId === "string" && body.lastSopId.length <= 100 ? body.lastSopId : null;
    if ((!prefs && !last) || (prefs?.length ?? 0) > 10_000) return NextResponse.json({ error: "Preferensi tidak valid." }, { status: 400 });
    await ensureSchema();
    await getPool().execute(
      "INSERT INTO user_preferences (user_id, preferences_json, last_sop_id) VALUES (?, COALESCE(?, '{}'), ?) ON DUPLICATE KEY UPDATE preferences_json = COALESCE(?, preferences_json), last_sop_id = COALESCE(?, last_sop_id)",
      [user.id, prefs, last, prefs, last],
    );
    return NextResponse.json({ ok: true });
  });
