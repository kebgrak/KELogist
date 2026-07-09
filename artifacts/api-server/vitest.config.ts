import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    setupFiles: ["./src/test/setup.ts"],
    testTimeout: 30_000,
    // Run test files sequentially — they share the same database.
    fileParallelism: false,
    reporters: ["verbose"],
  },
});
