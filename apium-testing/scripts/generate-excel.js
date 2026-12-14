'use strict'
const fs = require('fs')
const path = require('path')
const ExcelJS = require('exceljs')
const config = require('../config/config')

const root = path.resolve(__dirname, '..')
const readLines = (file) => {
  const p = path.join(root, config.paths.reports, file)
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
}

const FILL = { Passed: 'FFC6EFCE', Failed: 'FFFFC7CE', Skipped: 'FFFFEB9C' }
const FONT = { Passed: 'FF006100', Failed: 'FF9C0006', Skipped: 'FF9C5700' }

function header(sheet, columns) {
  sheet.columns = columns
  const row = sheet.getRow(1)
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4C3AB5' } }
  row.alignment = { vertical: 'middle' }
  sheet.views = [{ state: 'frozen', ySplit: 1 }]
}

function colourStatus(cell) {
  const v = cell.value
  if (FILL[v]) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FILL[v] } }
    cell.font = { bold: true, color: { argb: FONT[v] } }
  }
}

async function main() {
  // A retried test is recorded once per attempt; the last attempt is the result.
  const byKey = new Map()
  for (const r of readLines('results.jsonl')) byKey.set(`${r.id}|${r.title}|${r.browser}`, r)
  const results = [...byKey.values()].sort((a, b) => a.start.localeCompare(b.start))
  const steps = readLines('steps.jsonl')
  const meta = fs.existsSync(path.join(root, config.paths.reports, 'run-meta.json')) ? JSON.parse(fs.readFileSync(path.join(root, config.paths.reports, 'run-meta.json'), 'utf8')) : {}

  const count = (s) => results.filter((r) => r.status === s).length
  const total = results.length
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Orin E2E'

  const summary = wb.addWorksheet('Summary')
  header(summary, [{ header: 'Item', key: 'k', width: 26 }, { header: 'Value', key: 'v', width: 42 }])
  const seconds = (meta.durationMs ?? results.reduce((a, r) => a + r.durationMs, 0)) / 1000
  ;[
    ['Execution Date', (meta.startedAt || new Date().toISOString()).replace('T', ' ').slice(0, 19)],
    ['Environment', `${config.envName} (${config.baseUrl})`],
    ['Browser', `${config.browser}${config.headless ? ' (headless)' : ''}`],
    ['Total Tests', total],
    ['Passed', count('Passed')],
    ['Failed', count('Failed')],
    ['Skipped', count('Skipped')],
    ['Pass Percentage', total ? `${((count('Passed') / total) * 100).toFixed(1)}%` : 'n/a'],
    ['Execution Duration', `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s`],
  ].forEach(([k, v]) => summary.addRow({ k, v }))
  summary.getColumn('k').font = { bold: true }

  const byModule = wb.addWorksheet('By Module')
  header(byModule, [{ header: 'Module', key: 'm', width: 58 }, { header: 'Total', key: 't', width: 9 }, { header: 'Passed', key: 'p', width: 9 }, { header: 'Failed', key: 'f', width: 9 }, { header: 'Skipped', key: 's', width: 9 }])
  for (const m of [...new Set(results.map((r) => r.module))]) {
    const rows = results.filter((r) => r.module === m)
    byModule.addRow({ m, t: rows.length, p: rows.filter((r) => r.status === 'Passed').length, f: rows.filter((r) => r.status === 'Failed').length, s: rows.filter((r) => r.status === 'Skipped').length })
  }

  const cases = wb.addWorksheet('Test Cases')
  header(cases, [
    { header: 'Test ID', key: 'id', width: 12 }, { header: 'Module', key: 'module', width: 40 }, { header: 'Scenario Name', key: 'title', width: 80 },
    { header: 'Browser', key: 'browser', width: 10 }, { header: 'Status', key: 'status', width: 10 }, { header: 'Attempts', key: 'attempt', width: 9 },
    { header: 'Start Time', key: 'start', width: 22 }, { header: 'End Time', key: 'end', width: 22 }, { header: 'Duration (s)', key: 'dur', width: 12 },
  ])
  results.forEach((r) => {
    const row = cases.addRow({ id: r.id, module: r.module, title: r.title.replace(/^\S+\s/, ''), browser: r.browser, status: r.status, attempt: r.attempt, start: r.start.replace('T', ' ').slice(0, 19), end: r.end.replace('T', ' ').slice(0, 19), dur: Number((r.durationMs / 1000).toFixed(2)) })
    colourStatus(row.getCell('status'))
  })
  cases.autoFilter = { from: 'A1', to: 'I1' }

  const failed = wb.addWorksheet('Failed Tests')
  header(failed, [{ header: 'Test Name', key: 'name', width: 70 }, { header: 'Failure Reason', key: 'reason', width: 70 }, { header: 'Screenshot Path', key: 'shot', width: 52 }, { header: 'Browser', key: 'browser', width: 10 }, { header: 'URL', key: 'url', width: 50 }])
  results.filter((r) => r.status === 'Failed').forEach((r) => {
    const row = failed.addRow({ name: r.title, reason: r.reason, shot: r.screenshot, browser: r.browser, url: r.url })
    row.alignment = { wrapText: true, vertical: 'top' }
  })

  const logs = wb.addWorksheet('Execution Logs')
  header(logs, [{ header: 'Timestamp', key: 't', width: 24 }, { header: 'Test Name', key: 'test', width: 70 }, { header: 'Step Description', key: 'step', width: 50 }, { header: 'Result', key: 'res', width: 10 }, { header: 'Remarks', key: 'rem', width: 60 }])
  steps.forEach((s) => logs.addRow({ t: s.timestamp.replace('T', ' ').slice(0, 23), test: s.test, step: s.step, res: s.result, rem: s.remarks }))

  fs.mkdirSync(path.join(root, config.paths.excel), { recursive: true })
  const stamped = path.join(root, config.paths.excel, `E2E_Report_${config.browser}.xlsx`)
  await wb.xlsx.writeFile(stamped)
  await wb.xlsx.writeFile(path.join(root, config.paths.reports, 'E2E_Report.xlsx'))
  console.log(`\nExcel report: ${stamped}`)
  console.log(`Total ${total}  Passed ${count('Passed')}  Failed ${count('Failed')}  Skipped ${count('Skipped')}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
