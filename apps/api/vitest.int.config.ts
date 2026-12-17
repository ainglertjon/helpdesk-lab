import { defineConfig } from "vitest/config";

// Route tests against a real Postgres database (helpdesk_test, recreated each run). Needs `npm run db:up`.
export default defineConfig({
  test: {
    include: ["test-int/**/*.test.ts"],
    globalSetup: ["test-int/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
});
