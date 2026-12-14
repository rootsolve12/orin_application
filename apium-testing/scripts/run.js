'use strict'
const fs = require('fs')
const path = require('path')
const { spawnSync } = require('child_process')
const config = require('../config/config')

const root = path.resolve(__dirname, '..')
const reports = path.join(root, config.paths.reports)

// A fresh run starts from clean result files; failure folders and old Excel files are kept until overwritten.
for (const f of ['results.jsonl', 'steps.jsonl', 'run-meta.json']) fs.rmSync(path.join(reports, f), { force: true })
fs.rmSync(path.join(reports, 'failures'), { recursive: true, force: true })
fs.mkdirSync(path.join(reports, 'failures'), { recursive: true })

const started = Date.now()
const mocha = spawnSync(process.execPath, [require.resolve('mocha/bin/mocha.js'), ...process.argv.slice(2)], { cwd: root, stdio: 'inherit', env: process.env })
fs.writeFileSync(path.join(reports, 'run-meta.json'), JSON.stringify({ startedAt: new Date(started).toISOString(), durationMs: Date.now() - started, exitCode: mocha.status }))

const excel = spawnSync(process.execPath, [path.join(__dirname, 'generate-excel.js')], { cwd: root, stdio: 'inherit' })
process.exit(mocha.status || excel.status || 0)
