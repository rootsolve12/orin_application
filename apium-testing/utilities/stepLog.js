'use strict'
const fs = require('fs')
const path = require('path')
const config = require('../config/config')
const logger = require('./logger')

const FILE = path.resolve(__dirname, '..', config.paths.reports, 'steps.jsonl')
let currentTest = ''

/** The Excel "Execution Logs" sheet is built from these lines. Workers append to one file, so parallel runs still merge. */
function setCurrentTest(name) {
  currentTest = name
}

function step(description, result = 'OK', remarks = '') {
  const line = { timestamp: new Date().toISOString(), test: currentTest, step: description, result, remarks, browser: config.browser }
  logger.info(`${currentTest} | ${description} | ${result}${remarks ? ` | ${remarks}` : ''}`)
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true })
    fs.appendFileSync(FILE, `${JSON.stringify(line)}\n`)
  } catch {
    // A logging problem must never fail a test.
  }
}

module.exports = { step, setCurrentTest }
