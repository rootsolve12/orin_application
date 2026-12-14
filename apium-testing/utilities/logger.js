'use strict'
const fs = require('fs')
const path = require('path')
const winston = require('winston')
const config = require('../config/config')

fs.mkdirSync(path.resolve(__dirname, '..', config.paths.logs), { recursive: true })

/** Console plus a log file. Every line carries a timestamp so a run can be replayed from the log. */
module.exports = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.printf(({ timestamp, level, message }) => `${timestamp} ${level.toUpperCase()} ${message}`),
  ),
  transports: [
    new winston.transports.File({ filename: path.resolve(__dirname, '..', config.paths.logs, 'e2e.log') }),
    ...(process.env.LOG_CONSOLE === 'true' ? [new winston.transports.Console()] : []),
  ],
})
