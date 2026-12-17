import { defineConfig } from '@playwright/test';

const useStub = process.env.QA_STUB === '1';
const stubPort = process.env.QA_STUB_PORT || '4870';
const baseURL = useStub ? `http://127.0.0.1:${stubPort}` : process.env.QA_BASE_URL || 'http://127.0.0.1:4780';

export default defineConfig({
  testDir: './tests',
  outputDir: './artifacts/playwright',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [
    ['list'],
    ['json', { outputFile: './artifacts/report.json' }],
  ],
  use: {
    baseURL,
    browserName: 'chromium',
    channel: 'chrome',
    headless: process.env.QA_HEADED !== '1',
    viewport: { width: 1440, height: 900 },
    colorScheme: 'dark',
    reducedMotion: 'no-preference',
    permissions: ['camera'],
    launchOptions: {
      args: [
        '--mute-audio',
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
        '--autoplay-policy=no-user-gesture-required',
      ],
    },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: useStub
    ? {
        command: `QA_STUB_PORT=${stubPort} node support/stub-suite.mjs`,
        url: `${baseURL}/api/status`,
        reuseExistingServer: false,
        timeout: 15_000,
      }
    : undefined,
});
