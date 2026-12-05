import { defineConfig, devices } from '@playwright/test';

const baseURL = `http://127.0.0.1:${process.env.CVP_DEV_WEB_PORT ?? '5173'}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' } },
  ],
  webServer: {
    command: 'pnpm dev',
    env: { NODE_ENV: 'test', CVP_DEV_GMAIL_LOGIN: 'true' },
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
