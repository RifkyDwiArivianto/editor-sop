/**
 * Satu-satunya definisi skema database. Dipakai aplikasi (src/server/db.ts) dan skrip
 * (scripts/bootstrap-admin.mjs, scripts/seed-demo.mjs), supaya tidak ada salinan yang tertinggal.
 *
 * Aman dijalankan berulang kali: tabel baru dibuat lengkap, database lama hanya ditambah kolom yang belum ada.
 * Menambah kolom di masa depan: tulis di CREATE TABLE (instalasi baru) DAN di COLUMNS (database lama).
 * Tes `database/schema.test.mjs`-setara di `src/server/schema.test.ts` menjaga keduanya tetap sama.
 */

const ENGINE = "ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";

/** Urutan penting: user_preferences merujuk users. */
export const TABLES = [
  {
    name: "users",
    sql: `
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
        signature MEDIUMTEXT NULL,
        session_version INT NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ${ENGINE}`,
  },
  {
    name: "workspace_state",
    sql: `
      CREATE TABLE IF NOT EXISTS workspace_state (
        singleton_id TINYINT PRIMARY KEY,
        workspace_json LONGTEXT NOT NULL,
        revision INT NOT NULL DEFAULT 1,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ${ENGINE}`,
  },
  {
    name: "user_preferences",
    sql: `
      CREATE TABLE IF NOT EXISTS user_preferences (
        user_id VARCHAR(64) PRIMARY KEY,
        preferences_json LONGTEXT NOT NULL,
        last_sop_id VARCHAR(100) NULL,
        CONSTRAINT fk_user_preferences_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ${ENGINE}`,
  },
];

/** Kolom yang ditambahkan setelah tabelnya pertama kali dirilis: untuk database lama yang belum punya. */
export const COLUMNS = [
  { table: "workspace_state", column: "revision", ddl: "INT NOT NULL DEFAULT 1" },
  { table: "users", column: "signature", ddl: "MEDIUMTEXT NULL" },
  { table: "users", column: "session_version", ddl: "INT NOT NULL DEFAULT 0" },
];

/**
 * @param {{ query: (sql: string, values?: unknown[]) => Promise<any> }} db pool atau koneksi mysql2/promise
 */
export async function applySchema(db) {
  for (const table of TABLES) await db.query(table.sql);
  for (const { table, column, ddl } of COLUMNS) {
    const [found] = await db.query(`SHOW COLUMNS FROM \`${table}\` LIKE ?`, [column]);
    if (found.length === 0) await db.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${ddl}`);
  }
}
