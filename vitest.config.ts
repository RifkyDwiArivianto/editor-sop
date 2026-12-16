import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  // tsconfig memakai jsx "preserve" (untuk Next.js); untuk tes, JSX harus ditransformasi
  oxc: { jsx: { runtime: "automatic" } },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
} as never);
