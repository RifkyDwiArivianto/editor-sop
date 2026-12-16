import { randomBytes, scryptSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import mysql from "mysql2/promise";

function loadLocalEnv() {
  try {
    const lines = readFileSync(".env.local", "utf8").split(/\r?\n/);
    for (const line of lines) {
      const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!match || process.env[match[1]] !== undefined) continue;
      const value = match[2].replace(/^(['"])(.*)\1$/, "$2").replace(/\s+#.*$/, "");
      process.env[match[1]] = value;
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

async function askHidden(prompt) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
    throw new Error("Jalankan perintah ini langsung di terminal interaktif untuk memasukkan kata sandi.");
  }
  stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();
  return new Promise((resolve, reject) => {
    let value = "";
    const onData = (chunk) => {
      /* teks yang ditempel datang sekaligus, jadi proses per karakter */
      for (const key of chunk.toString("utf8")) {
        if (key === "\u0003") {
          cleanup();
          return reject(new Error("Pembuatan admin dibatalkan."));
        }
        if (key === "\r" || key === "\n") {
          cleanup();
          stdout.write("\n");
          return resolve(value);
        }
        if (key === "\u007f" || key === "\b") value = value.slice(0, -1);
        else if (key >= " ") value += key;
      }
    };
    const cleanup = () => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
    };
    stdin.on("data", onData);
  });
}

async function main() {
  loadLocalEnv();
  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD } = process.env;
  if (!DB_HOST || !DB_NAME || !DB_USER || !DB_PASSWORD) {
    throw new Error("Atur DB_HOST, DB_NAME, DB_USER, dan DB_PASSWORD di .env.local terlebih dahulu.");
  }

  const prompts = createInterface({ input: stdin, output: stdout });
  const email = (await prompts.question("Email admin: ")).trim().toLowerCase();
  const name = (await prompts.question("Nama admin: ")).trim();
  const title = (await prompts.question("Jabatan admin [Administrator]: ")).trim() || "Administrator";
  prompts.close();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || name.length < 2 || name.length > 120 || title.length > 120) {
    throw new Error("Email, nama, atau jabatan tidak valid.");
  }

  const password = await askHidden("Kata sandi admin (minimal 16 karakter): ");
  if (password.length < 16) throw new Error("Kata sandi admin harus terdiri dari minimal 16 karakter.");
  const salt = randomBytes(16).toString("hex");
  const passwordHash = `scrypt$${salt}$${scryptSync(password, salt, 64).toString("hex")}`;
  const connection = await mysql.createConnection({
    host: DB_HOST,
    port: Number(DB_PORT ?? "3306"),
    database: DB_NAME,
    user: DB_USER,
    password: DB_PASSWORD,
    charset: "utf8mb4",
  });
  try {
    await connection.query(`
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
    await connection.execute(
      "INSERT INTO users (id, name, email, title, role, department_id, password_hash, is_admin) VALUES (?, ?, ?, ?, 'kepala-divisi', NULL, ?, TRUE)",
      [`u_${randomBytes(12).toString("hex")}`, name, email, title, passwordHash],
    );
    console.log("Akun admin berhasil dibuat. Kata sandi tidak disimpan dalam teks biasa.");
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Bootstrap admin gagal.");
  process.exitCode = 1;
});
