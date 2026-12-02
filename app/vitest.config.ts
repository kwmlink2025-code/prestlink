import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  resolve: { alias: { "server-only": path.resolve("tests/empty.ts"), "@": path.resolve("src") } },
  test: { include: ["tests/**/*.test.ts"] },
});
