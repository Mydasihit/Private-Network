import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/db/**/*.test.ts", "src/**/*.test.ts"],
    // Database tests share one local database.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 40_000,
  },
});
