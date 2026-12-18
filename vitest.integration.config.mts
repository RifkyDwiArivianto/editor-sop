import { defineConfig } from "vitest/config";
import path from "node:path";

/** Uji integrasi: butuh MySQL/MariaDB berisi data seed-demo + satu akun admin uji dan server `next start`. Lihat integration/README.md. */
export default defineConfig({
  test: { environment: "node", include: ["integration/**/*.itest.ts"], testTimeout: 30000, fileParallelism: false },
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
} as never);
