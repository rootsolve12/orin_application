'use strict'
const fs = require('fs')
const path = require('path')
const { expect } = require('chai')
const config = require('../config/config')
const { createDriver } = require('./driverFactory')
const { setCurrentTest, step } = require('./stepLog')
const logger = require('./logger')

const ROOT = path.resolve(__dirname, '..')
const RESULTS = path.join(ROOT, config.paths.reports, 'results.jsonl')

function safe(name) {
  return name.replace(/[^\w.-]+/g, '_').slice(0, 90)
}

/** Everything about a failure that helps someone fix it without re-running: screenshot, console, URL, reason and stack. */
async function captureFailure(driver, id, test) {
  const dir = path.join(ROOT, config.paths.failures, `${safe(id)}-${config.browser}`)
  fs.mkdirSync(dir, { recursive: true })
  const out = { url: '', screenshot: '' }
  try {
    out.url = await driver.getCurrentUrl()
  } catch {
    out.url = '(browser unavailable)'
  }
  try {
    const png = await driver.takeScreenshot()
    out.screenshot = path.join(config.paths.failures, path.basename(dir), 'screenshot.png').replace(/\\/g, '/')
    fs.writeFileSync(path.join(ROOT, out.screenshot), png, 'base64')
  } catch {
    out.screenshot = ''
  }
  let consoleLines = []
  try {
    consoleLines = (await driver.manage().logs().get('browser')).map((e) => `[${e.level.name}] ${e.message}`)
  } catch {
    consoleLines = ['(console logs are not available in this browser)']
  }
  fs.writeFileSync(path.join(dir, 'console.log'), consoleLines.join('\n'))
  fs.writeFileSync(
    path.join(dir, 'failure.json'),
    JSON.stringify({ test: test.title, url: out.url, reason: test.err && test.err.message, stack: test.err && test.err.stack }, null, 2),
  )
  return out
}

function record(entry) {
  fs.mkdirSync(path.dirname(RESULTS), { recursive: true })
  fs.appendFileSync(RESULTS, `${JSON.stringify(entry)}\n`)
}

/**
 * One browser per spec file. Each test is logged to the Excel report, and a failing test also leaves
 * a screenshot, the console output, the URL and the stack under reports/failures/.
 */
// MAX_PER_SUITE (for example 25) keeps only the first N tests of each suite, so a core run stays near 100 to 125 tests.
const MAX_PER_SUITE = Number(process.env.MAX_PER_SUITE || 0)
let registered = 0
const allowed = () => !MAX_PER_SUITE || ++registered <= MAX_PER_SUITE

function suite(moduleName, body) {
  registered = 0
  describe(moduleName, function () {
    const ctx = { driver: null, module: moduleName }
    let started = 0

    before(async function () {
      ctx.driver = await createDriver()
    })

    after(async function () {
      if (ctx.driver) await ctx.driver.quit()
    })

    beforeEach(function () {
      started = Date.now()
      setCurrentTest(this.currentTest.title)
      step('Start', 'RUN')
    })

    afterEach(async function () {
      const t = this.currentTest
      const ended = Date.now()
      const skipped = t.isPending()
      const failed = t.state === 'failed'
      let extra = { url: '', screenshot: '' }
      if (failed && ctx.driver) extra = await captureFailure(ctx.driver, t.title.split(' ')[0], t)
      else if (ctx.driver && !skipped) {
        try {
          extra.url = await ctx.driver.getCurrentUrl()
        } catch {
          extra.url = ''
        }
      }
      const status = skipped ? 'Skipped' : failed ? 'Failed' : 'Passed'
      step('Finish', status.toUpperCase(), failed ? t.err.message.split('\n')[0] : '')
      logger.info(`${t.title} => ${status}`)
      record({
        id: t.title.split(' ')[0],
        title: t.title,
        module: moduleName,
        browser: config.browser,
        status,
        start: new Date(started).toISOString(),
        end: new Date(ended).toISOString(),
        durationMs: ended - started,
        attempt: (t.currentRetry ? t.currentRetry() : 0) + 1,
        reason: failed ? t.err.message : '',
        stack: failed ? t.err.stack : '',
        url: extra.url,
        screenshot: extra.screenshot,
      })
    })

    body(ctx)
  })
}

/** A test with an ID that shows up in the report, e.g. tc('AUTH-001', 'Empty email shows an error', async () => {...}). */
function tc(id, title, fn) {
  if (!allowed()) return undefined
  return it(`${id} ${title}`, async function () {
    await fn.call(this)
  })
}

/** Same, but skipped with a clear reason when something it needs (such as a test account) is missing. */
function tcIf(condition, reason, id, title, fn) {
  if (!allowed()) return undefined
  return it(`${id} ${title}`, async function () {
    if (!condition) {
      step(`Skipped: ${reason}`, 'SKIP')
      this.skip()
    }
    await fn.call(this)
  })
}

module.exports = { suite, tc, tcIf, expect }
