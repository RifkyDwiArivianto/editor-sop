import { createPool, type Pool } from "mysql2/promise";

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
      const pool = getPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id VARCHAR(64) PRIMARY KEY,
          name VARCHAR(120) NOT NULL,
          email VARCHAR(254) NOT NULL UNIQUE,
          title VARCHAR(120) NOT NULL,
          role VARCHAR(32) NOT NULL,
          department_id VARCHAR(64) NULL,
          password_hash VARCHAR(255) NOT NULL,
          is_admin BOOLEAN NOT NULL DEFAULT FALSE,
          is_active BOOLEAN NOT NULL DEFAULT TRUE,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS workspace_state (
          singleton_id TINYINT PRIMARY KEY,
          workspace_json LONGTEXT NOT NULL,
          revision INT NOT NULL DEFAULT 1,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      /* tabel dari versi sebelumnya belum punya kolom revision */
      const [columns] = await pool.query("SHOW COLUMNS FROM workspace_state LIKE 'revision'");
      if ((columns as unknown[]).length === 0) await pool.query("ALTER TABLE workspace_state ADD COLUMN revision INT NOT NULL DEFAULT 1");
      /* tabel users dari versi sebelumnya belum punya kolom signature (gambar tanda tangan, data URL PNG) */
      const [signatureColumn] = await pool.query("SHOW COLUMNS FROM users LIKE 'signature'");
      if ((signatureColumn as unknown[]).length === 0) await pool.query("ALTER TABLE users ADD COLUMN signature MEDIUMTEXT NULL");
      await pool.query(`
        CREATE TABLE IF NOT EXISTS user_preferences (
          user_id VARCHAR(64) PRIMARY KEY,
          preferences_json LONGTEXT NOT NULL,
          last_sop_id VARCHAR(100) NULL,
          CONSTRAINT fk_user_preferences_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    })().catch((error: unknown) => {
      globalThis.flowforgeSchemaReady = undefined;
      throw error;
    });
  }
  await globalThis.flowforgeSchemaReady;
}
