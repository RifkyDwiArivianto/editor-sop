import { createPool, type Pool } from "mysql2/promise";
import { applySchema } from "../../database/schema.mjs";

declare global {
  var flowforgeMysqlPool: Pool | undefined;
  var flowforgeSchemaReady: Promise<void> | undefined;
}

export function getPool(): Pool {
  if (globalThis.flowforgeMysqlPool) return globalThis.flowforgeMysqlPool;

  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD } = process.env;
  if (!DB_HOST || !DB_NAME || !DB_USER || !DB_PASSWORD) {
    throw new Error("Konfigurasi MySQL belum lengkap. Atur DB_HOST, DB_NAME, DB_USER, dan DB_PASSWORD di .env.local.");
  }
  const port = Number(DB_PORT ?? "3306");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("DB_PORT tidak valid.");

  globalThis.flowforgeMysqlPool = createPool({
    host: DB_HOST,
    port,
    database: DB_NAME,
    user: DB_USER,
    password: DB_PASSWORD,
    waitForConnections: true,
    connectionLimit: 10,
    charset: "utf8mb4",
    timezone: "Z",
  });
  return globalThis.flowforgeMysqlPool;
}

export async function ensureSchema(): Promise<void> {
  if (!globalThis.flowforgeSchemaReady) {
    globalThis.flowforgeSchemaReady = (async () => {
      await applySchema(getPool());
    })().catch((error: unknown) => {
      globalThis.flowforgeSchemaReady = undefined;
      throw error;
    });
  }
  await globalThis.flowforgeSchemaReady;
}
