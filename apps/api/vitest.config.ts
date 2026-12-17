import { defineConfig } from "vitest/config";

// Unit tests only: no database, no network. Integration tests have their own config (vitest.int.config.ts).
export default defineConfig({ test: { include: ["src/**/*.test.ts"] } });
