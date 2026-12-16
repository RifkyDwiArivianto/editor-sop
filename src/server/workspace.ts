import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { ensureSchema, getPool } from "./db";

interface Row extends RowDataPacket { workspace_json: string; revision: number }
interface RevRow extends RowDataPacket { revision: number }

export async function readWorkspace(): Promise<{ workspace: unknown; revision: number }> {
  await ensureSchema();
  const [rows] = await getPool().execute<Row[]>("SELECT workspace_json, revision FROM workspace_state WHERE singleton_id = 1");
  return rows[0] ? { workspace: JSON.parse(rows[0].workspace_json), revision: rows[0].revision } : { workspace: null, revision: 0 };
}

/** Hanya nomor revisi (0 = belum ada). Dipakai penarikan berkala agar tidak membaca dan mem-parse seluruh workspace. */
export async function readRevision(): Promise<number> {
  await ensureSchema();
  const [rows] = await getPool().execute<RevRow[]>("SELECT revision FROM workspace_state WHERE singleton_id = 1");
  return rows[0]?.revision ?? 0;
}

/** false = revisi sudah berubah (ada penyimpanan lain lebih dulu). */
export async function writeWorkspace(json: string, baseRevision: number): Promise<boolean> {
  await ensureSchema();
  if (baseRevision === 0) {
    const [r] = await getPool().execute<ResultSetHeader>("INSERT IGNORE INTO workspace_state (singleton_id, workspace_json, revision) VALUES (1, ?, 1)", [json]);
    return r.affectedRows === 1;
  }
  const [r] = await getPool().execute<ResultSetHeader>(
    "UPDATE workspace_state SET workspace_json = ?, revision = revision + 1 WHERE singleton_id = 1 AND revision = ?",
    [json, baseRevision],
  );
  return r.affectedRows === 1;
}
