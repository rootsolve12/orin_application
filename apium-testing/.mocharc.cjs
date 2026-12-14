'use strict'
const config = require('./config/config')

module.exports = {
  spec: ['tests/**/*.spec.js'],
  timeout: config.timeouts.testMs,
  retries: config.retries,
  parallel: config.parallel,
  jobs: config.jobs,
  reporter: 'mocha-multi-reporters',
  'reporter-option': ['configFile=config/reporters.json'],
  color: true,
}
