'use strict'

/** Runs `fn` until it stops throwing, for flaky steps such as a click that lands while a page is still re-rendering. */
async function retry(fn, { attempts = 3, delayMs = 400, label = 'step' } = {}) {
  let last
  for (let i = 1; i <= attempts; i += 1) {
    try {
      return await fn(i)
    } catch (e) {
      last = e
      if (i < attempts) await new Promise((r) => setTimeout(r, delayMs))
    }
  }
  throw new Error(`${label} failed after ${attempts} attempts: ${last && last.message}`)
}

module.exports = { retry }
