import { defineConfig } from '@playwright/test';
import { PORT } from './e2e/settings';

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  workers: 4,
  fullyParallel: true, // 1-pages แค่เปิดดู ส่วน 2-shop-day เรียงลำดับกันเองในไฟล์
  timeout: 30_000,
  maxFailures: 4,
  use: { baseURL: `http://127.0.0.1:${PORT}`, channel: 'chrome', actionTimeout: 5_000, locale: 'th-TH', timezoneId: 'Asia/Bangkok', viewport: { width: 1180, height: 820 }, trace: 'retain-on-failure' },
  webServer: { command: 'npm run -s build && node --env-file-if-exists=.env e2e/server.ts', url: `http://127.0.0.1:${PORT}/healthz`, reuseExistingServer: false },
});
