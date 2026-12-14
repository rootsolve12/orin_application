'use strict'
const { Builder, Browser, logging } = require('selenium-webdriver')
const chrome = require('selenium-webdriver/chrome')
const edge = require('selenium-webdriver/edge')
const firefox = require('selenium-webdriver/firefox')
const config = require('../config/config')

function chromiumArgs() {
  const args = [`--window-size=${config.window.width},${config.window.height}`, '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage', '--lang=en-US']
  if (config.headless) args.push('--headless=new')
  return args
}

/** Builds a browser from config. Selenium Manager downloads the matching driver, so nothing else needs installing. */
/** Starts the browser, trying a few times: a browser that exits on its first start is a known flake, not a test failure. */
async function createDriver() {
  let last
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await startDriver()
    } catch (e) {
      last = e
      await new Promise((r) => setTimeout(r, 1500 * attempt))
    }
  }
  throw last
}

async function startDriver() {
  const prefs = new logging.Preferences()
  prefs.setLevel(logging.Type.BROWSER, logging.Level.ALL)
  let builder = new Builder()
  switch (config.browser) {
    case 'edge':
      builder = builder.forBrowser(Browser.EDGE).setEdgeOptions(new edge.Options().addArguments(...chromiumArgs()).setLoggingPrefs(prefs))
      break
    case 'firefox': {
      const options = new firefox.Options()
      if (config.headless) options.addArguments('-headless')
      options.windowSize(config.window)
      builder = builder.forBrowser(Browser.FIREFOX).setFirefoxOptions(options)
      break
    }
    default:
      builder = builder.forBrowser(Browser.CHROME).setChromeOptions(new chrome.Options().addArguments(...chromiumArgs()).setLoggingPrefs(prefs))
  }
  const driver = await builder.build()
  await driver.manage().setTimeouts({ implicit: config.timeouts.implicitMs, pageLoad: config.timeouts.pageLoadMs, script: 30_000 })
  return driver
}

module.exports = { createDriver }
