// Visual check: serves the built app, answers Supabase calls with sample rows, signs in as a role
// and screenshots pages. Usage: npm run build && node scripts/preview/shoot.mjs <role> <out-dir> <path>...
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { PEOPLE, RPC, TABLES, USER, profile } from './fixtures.mjs'

const [role = 'student', out = '/tmp/shots', ...paths] = process.argv.slice(2)
const dist = new URL('../../dist/', import.meta.url).pathname
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff' }

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  try {
    const body = await readFile(join(dist, path))
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body)
  } catch {
    res.writeHead(200, { 'content-type': 'text/html' }).end(await readFile(join(dist, 'index.html')))
  }
}).listen(4179)

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 1024 }, deviceScaleFactor: 1 })
page.on('pageerror', (e) => console.log('PAGEERROR', e.message))
page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 200)))
await page.route('http://localhost:54321/**', async (route) => {
  const url = new URL(route.request().url())
  const parts = url.pathname.split('/').filter(Boolean)
  const single = (route.request().headers()['accept'] ?? '').includes('vnd.pgrst.object')
  if (parts[0] === 'auth') return route.fulfill({ json: { id: USER } })
  if (parts[2] === 'rpc') return route.fulfill({ json: RPC[parts[3]] ?? [] })
  const table = parts[2]
  let rows = table === 'profiles' ? [profile(role), ...PEOPLE] : (TABLES[table] ?? [])
  // Apply simple PostgREST filters (col=eq.value, col=in.(a,b)) so single-row lookups work.
  for (const [col, expr] of url.searchParams) {
    if (expr.startsWith('eq.')) rows = rows.filter((r) => String(r[col]) === expr.slice(3))
    else if (expr.startsWith('in.(')) {
      const set = new Set(expr.slice(4, -1).split(',').map((v) => v.replace(/^"|"$/g, '')))
      rows = rows.filter((r) => set.has(String(r[col])))
    }
  }
  return route.fulfill({ json: single ? (rows[0] ?? null) : rows, headers: { 'content-range': `0-${rows.length}/${rows.length}` } })
})
await page.addInitScript((uid) => {
  const exp = Math.floor(Date.now() / 1000) + 3600 * 24
  localStorage.setItem('sb-localhost-auth-token', JSON.stringify({
    access_token: 'x.eyJzdWIiOiJ4In0.x', refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: exp,
    user: { id: uid, aud: 'authenticated', role: 'authenticated', email: 'meera@example.test', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
  }))
}, USER)

for (const p of paths) {
  await page.goto(`http://localhost:4179${p}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const file = `${out}/${role}${p.replaceAll('/', '_') || '_root'}.png`
  await page.screenshot({ path: file })
  console.log(file)
}
await browser.close()
server.close()
