'use strict'

/** Everything that changes between machines and environments lives here, driven by environment variables. */
const ENVIRONMENTS = {
  local: 'http://127.0.0.1:4173',
  production: 'https://orin.orinapp.workers.dev',
}

const envName = (process.env.TEST_ENV || 'local').toLowerCase()

module.exports = {
  envName,
  baseUrl: (process.env.BASE_URL || ENVIRONMENTS[envName] || ENVIRONMENTS.local).replace(/\/$/, ''),
  browser: (process.env.BROWSER || 'chrome').toLowerCase(), // chrome | edge | firefox
  headless: process.env.HEADLESS !== 'false',
  window: { width: 1366, height: 900 },
  timeouts: {
    implicitMs: 0, // explicit waits only; mixing the two makes waits unpredictable
    explicitMs: 10_000,
    pageLoadMs: 30_000,
    testMs: 90_000,
  },
  retries: Number(process.env.RETRIES ?? 1),
  parallel: process.env.PARALLEL === 'true',
  jobs: Number(process.env.JOBS || 3),
  // Optional real account for the sign-in, logout and session tests. Never commit these; set them in the environment or as CI secrets.
  credentials: {
    email: process.env.E2E_USER_EMAIL || '',
    password: process.env.E2E_USER_PASSWORD || '',
  },
  paths: {
    reports: 'reports',
    failures: 'reports/failures',
    screenshots: 'screenshots',
    logs: 'logs',
    excel: 'excel',
  },
}
