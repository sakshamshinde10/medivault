import { defineConfig } from '@playwright/test'

const baseURL = 'http://localhost:' + (process.env.MEDIIPASS_QA_PORT ?? '4177')
const outputDir = process.env.MEDIIPASS_QA_PORT
  ? 'test-results/' + process.env.MEDIIPASS_QA_PORT
  : 'test-results'

export default defineConfig({
  testDir: './specs',
  workers: 1,
  timeout: 45_000,
  outputDir,
  reporter: [['list'], ['json', { outputFile: outputDir + '/results.json' }]],
  use: {
    baseURL,
    channel: 'chrome',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node server.mjs',
    url: baseURL,
    timeout: 90_000,
  },
})
