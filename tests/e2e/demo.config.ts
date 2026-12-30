import { defineConfig } from '@playwright/test'
import base from './playwright.config'

if (process.env.CELLULOID_PREVIEW_DEMO !== '1' || process.env.SPRING_PROFILES_ACTIVE) {
  throw new Error('Run bash scripts/demo.sh check with the normal and demo APIs isolated.')
}

export default defineConfig({
  ...base,
  testMatch:['**/*.demo.ts','**/accounts.spec.ts'],
  use:{...base.use,trace:'off'},
})
