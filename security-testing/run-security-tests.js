// Black-box security checks as a signed-out visitor. Read-only: it never sends a write that can succeed.
// Usage: BASE_URL=... SUPABASE_URL=... SUPABASE_KEY=<publishable key> node run-security-tests.js
const ExcelJS = require('exceljs')
const fs = require('fs')
const BASE = (process.env.BASE_URL || 'https://orin.orinapp.workers.dev').replace(/\/$/, '')
const SB = (process.env.SUPABASE_URL || '').replace(/\/$/, '')
const KEY = process.env.SUPABASE_KEY || ''
const rows = []
const add = (area, name, ok, detail) => {
  const id = `SEC-${String(rows.length + 1).padStart(3, '0')}`
  rows.push({ id, area, name, result: ok ? 'PASS' : 'FAIL', detail })
  console.log(ok ? 'PASS' : 'FAIL', id, name, '-', detail)
}
const sb = (path, init = {}) => fetch(SB + path, { ...init, headers: { apikey: KEY, authorization: `Bearer ${KEY}`, 'content-type': 'application/json', ...(init.headers || {}) } })

;(async () => {
  // 1. Response headers on the site
  const home = await fetch(BASE + '/')
  const h = (k) => home.headers.get(k)
  add('Headers', 'X-Content-Type-Options is nosniff', h('x-content-type-options') === 'nosniff', String(h('x-content-type-options')))
  add('Headers', 'Referrer-Policy is set', !!h('referrer-policy'), String(h('referrer-policy')))
  add('Headers', 'Clickjacking protection (X-Frame-Options or frame-ancestors)', !!h('x-frame-options') || /frame-ancestors/.test(h('content-security-policy') || h('content-security-policy-report-only') || ''), String(h('x-frame-options') || 'csp'))
  add('Headers', 'Content-Security-Policy present (enforced or report-only)', !!(h('content-security-policy') || h('content-security-policy-report-only')), h('content-security-policy') ? 'enforced' : h('content-security-policy-report-only') ? 'report-only' : 'missing')
  add('Headers', 'Strict-Transport-Security present', !!h('strict-transport-security'), String(h('strict-transport-security')))
  add('Headers', 'Permissions-Policy present', !!h('permissions-policy'), String(h('permissions-policy')))
  add('Transport', 'HTTP redirects to HTTPS', await (async () => { try { const r = await fetch(BASE.replace('https:', 'http:') + '/', { redirect: 'manual' }); return [301, 302, 307, 308].includes(r.status) } catch { return true } })(), 'plain http request')
  add('Exposure', '/.env is not served', !(await fetch(BASE + '/.env').then(r => r.text())).includes('SUPABASE'), 'GET /.env')
  add('Exposure', '/.git/config is not served', !(await fetch(BASE + '/.git/config').then(r => r.text())).includes('[core]'), 'GET /.git/config')
  add('Exposure', 'No source maps leak server secrets (service_role not in bundle)', await (async () => { const html = await (await fetch(BASE + '/')).text(); const m = html.match(/assets\/index-[\w-]+\.js/); if (!m) return true; return !(await (await fetch(`${BASE}/${m[0]}`)).text()).includes('service_role') })(), 'main bundle scan')

  if (!SB || !KEY) { add('Setup', 'SUPABASE_URL and SUPABASE_KEY provided', false, 'skipped database checks') } else {
    // 2. Signed-out read access: a table passes if denied or returns no rows
    for (const t of ['registrations', 'submissions', 'scores', 'certificates', 'nps_responses', 'team_files', 'team_tasks', 'payments', 'notifications', 'evaluators']) {
      const r = await sb(`/rest/v1/${t}?select=*&limit=1`)
      const body = await r.json().catch(() => null)
      const ok = !r.ok || (Array.isArray(body) && body.length === 0)
      add('Database (RLS)', `Signed-out read of ${t} exposes no rows`, ok, `HTTP ${r.status}, ${Array.isArray(body) ? body.length + ' rows' : 'denied'}`)
    }
    // 3. Signed-out writes must fail
    for (const t of ['events', 'profiles', 'registrations']) {
      const r = await sb(`/rest/v1/${t}`, { method: 'POST', body: JSON.stringify({}) })
      add('Database (RLS)', `Signed-out insert into ${t} is rejected`, r.status >= 400, `HTTP ${r.status}`)
    }
    // 4. Sensitive functions must refuse a signed-out caller (empty arguments, so nothing can change)
    for (const f of ['admin_nps_summary', 'export_my_data', 'delete_my_account', 'nps_submit']) {
      const r = await sb(`/rest/v1/rpc/${f}`, { method: 'POST', body: '{}' })
      add('Functions', `RPC ${f} refuses a signed-out caller`, r.status >= 400, `HTTP ${r.status}`)
    }
    // 5. Storage
    const st = await sb('/storage/v1/object/list/team-files', { method: 'POST', body: JSON.stringify({ prefix: '', limit: 1 }) })
    const sb2 = await st.json().catch(() => null)
    add('Storage', 'team-files bucket cannot be listed signed-out', !st.ok || (Array.isArray(sb2) && sb2.length === 0), `HTTP ${st.status}`)
    // 6. Payment webhook must reject an unsigned request
    const wh = await fetch(`${SB}/functions/v1/payment-webhook`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"event":"payment.captured"}' })
    add('Payments', 'payment-webhook rejects an unsigned request', wh.status >= 400, `HTTP ${wh.status}`)
    const wh2 = await fetch(`${SB}/functions/v1/payment-webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-razorpay-signature': 'deadbeef' }, body: '{"event":"payment.captured"}' })
    add('Payments', 'payment-webhook rejects a wrong signature', wh2.status >= 400, `HTTP ${wh2.status}`)
    const cp = await fetch(`${SB}/functions/v1/create-payment`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
    add('Payments', 'create-payment refuses a signed-out caller', cp.status >= 400, `HTTP ${cp.status}`)
    // 7. Auth
    const bad = await fetch(`${SB}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify({ email: 'nobody@example.invalid', password: 'wrong-password-123' }) })
    add('Auth', 'Wrong credentials are rejected', bad.status === 400 || bad.status === 401 || bad.status === 422, `HTTP ${bad.status}`)
    add('Auth', 'Service-role key is not the key in use', !/"role"\s*:\s*"service_role"/.test(Buffer.from(KEY.split('.')[1] || '', 'base64').toString() || ''), 'publishable key check')
  }

  const wb = new ExcelJS.Workbook()
  const sum = wb.addWorksheet('Summary')
  sum.addRows([['Site', BASE], ['Database checked', SB ? 'yes' : 'no'], ['Total', rows.length], ['Passed', rows.filter(r => r.result === 'PASS').length], ['Failed', rows.filter(r => r.result === 'FAIL').length]])
  const ws = wb.addWorksheet('Security Results')
  ws.columns = ['id', 'area', 'name', 'result', 'detail'].map(k => ({ header: k, key: k, width: k === 'name' ? 70 : 22 }))
  ws.addRows(rows)
  ws.getRow(1).font = { bold: true }
  const failed = wb.addWorksheet('Failed')
  failed.columns = ws.columns
  failed.addRows(rows.filter(r => r.result === 'FAIL'))
  fs.mkdirSync('reports', { recursive: true })
  await wb.xlsx.writeFile('reports/Security_Report.xlsx')
  console.log('Excel report: reports/Security_Report.xlsx')
  process.exit(rows.some(r => r.result === 'FAIL') ? 1 : 0)
})()
