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
      command: 'java -jar target/celluloid-api-*.jar',
      env: { CODESPACES: 'false' }, // Browser checks use loopback HTTP, even in Codespaces.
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
