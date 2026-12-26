import { defineConfig } from 'vitest/config';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
export default defineConfig({
  resolve: { alias: { '@vitest/coverage-v8': require.resolve('@vitest/coverage-v8') } },
  test: { include: ['src/**/*.test.ts'], coverage: { provider: 'v8', include: ['src/**/*.{ts,tsx}'], exclude: ['**/*.test.ts','**/*.test.tsx'], reporter: ['json-summary','text'], reportsDirectory: process.env.DEVSCOPE_COVERAGE_DIR } }
});
