import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: process.env.CI ? 'github' : 'list',
  expect: { timeout: 12_000 },
  use: {
    baseURL: 'http://127.0.0.1:4173',
    browserName: 'chromium',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'node catalogue-fixture.mjs',
      url: 'http://127.0.0.1:4197/health',
      reuseExistingServer: false,
    },
    {
      command: 'docker compose exec -T db psql -U postgres -d postgres < ../tests/e2e/prepare.sql && exec java -jar target/celluloid-api-*.jar --spring.profiles.active=e2e',
      env: { CODESPACES: 'false', CELLULOID_CATALOGUE_TEST_PORT: '4197', TMDB_READ_TOKEN: '' }, // Browser checks use loopback HTTP, even in Codespaces.
      cwd: '../../backend',
      url: 'http://127.0.0.1:8080/actuator/health/readiness',
      timeout: 90_000,
      reuseExistingServer: false,
    },
    {
      command: 'npm run preview',
      cwd: '../../frontend',
      url: 'http://127.0.0.1:4173',
      timeout: 45_000,
      reuseExistingServer: false,
    },
  ],
})
