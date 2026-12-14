// Load test for the public pages. Zero dependencies except exceljs (for the report).
// Usage: BASE_URL=https://orin.orinapp.workers.dev node run-load-test.js
const ExcelJS = require('exceljs')
const fs = require('fs')
const BASE = (process.env.BASE_URL || 'http://127.0.0.1:4173').replace(/\/$/, '')
const TOTAL = Number(process.env.REQUESTS || 200)
const LEVELS = (process.env.CONCURRENCY || '5,20').split(',').map(Number)
const PATHS = ['/', '/sign-in', '/sign-up', '/terms', '/privacy', '/explore/search']
const MAX_P95_MS = Number(process.env.MAX_P95_MS || 1500)

const pct = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : 0

async function round(path, concurrency) {
  const lat = []
  let errors = 0, next = 0
  const t0 = performance.now()
  async function worker() {
    while (next++ < TOTAL) {
      const s = performance.now()
      try {
        const r = await fetch(BASE + path)
        await r.arrayBuffer()
        if (r.status >= 400) errors++
      } catch { errors++ }
      lat.push(performance.now() - s)
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
  const secs = (performance.now() - t0) / 1000
  lat.sort((a, b) => a - b)
  const p95 = pct(lat, 0.95)
  return {
    path, concurrency, requests: lat.length, errors, rps: +(lat.length / secs).toFixed(1),
    p50: +pct(lat, 0.5).toFixed(0), p95: +p95.toFixed(0), p99: +pct(lat, 0.99).toFixed(0), max: +lat[lat.length - 1].toFixed(0),
    result: errors === 0 && p95 <= MAX_P95_MS ? 'PASS' : 'FAIL',
  }
}

;(async () => {
  const rows = []
  let n = 0
  for (const c of LEVELS) for (const p of PATHS) {
    const r = await round(p, c)
    rows.push({ ...r, id: `LOAD-${String(++n).padStart(3, "0")}` })
    console.log(r.result, rows[rows.length-1].id, p, `c=${c}`, `p95=${r.p95}ms`, `rps=${r.rps}`, `err=${r.errors}`)
  }
  const wb = new ExcelJS.Workbook()
  const sum = wb.addWorksheet('Summary')
  sum.addRows([['Target', BASE], ['Requests per test', TOTAL], ['Pass rule', `0 errors and p95 <= ${MAX_P95_MS} ms`],
    ['Total', rows.length], ['Passed', rows.filter(r => r.result === 'PASS').length], ['Failed', rows.filter(r => r.result === 'FAIL').length]])
  const ws = wb.addWorksheet('Load Results')
  ws.columns = ['id', 'path', 'concurrency', 'requests', 'errors', 'rps', 'p50', 'p95', 'p99', 'max', 'result'].map(k => ({ header: k, key: k, width: 14 }))
  ws.addRows(rows)
  ws.getRow(1).font = { bold: true }
  fs.mkdirSync('reports', { recursive: true })
  await wb.xlsx.writeFile('reports/Load_Report.xlsx')
  console.log('Excel report: reports/Load_Report.xlsx')
  process.exit(rows.some(r => r.result === 'FAIL') ? 1 : 0)
})()
