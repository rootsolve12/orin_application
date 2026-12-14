'use strict'
const fs = require('fs')
const path = require('path')

const ROUTER = path.resolve(__dirname, '../../src/router.tsx')

/**
 * Reads the React router so new pages are tested without editing this framework.
 * Everything before the first role guard is public; everything after it needs a signed-in role.
 * Paths with parameters (":eventId") are listed separately because they need real data.
 */
function discoverRoutes() {
  const src = fs.readFileSync(ROUTER, 'utf8')
  const guard = src.search(/<RequireRole/)
  const grab = (text) => [...text.matchAll(/path:\s*'(\/[^']*)'/g)].map((m) => m[1])
  const unique = (list) => [...new Set(list)]
  const publicPaths = unique(grab(src.slice(0, guard < 0 ? src.length : guard)))
  const protectedPaths = unique(grab(guard < 0 ? '' : src.slice(guard))).filter((p) => !publicPaths.includes(p))
  const split = (list) => ({ fixed: list.filter((p) => !p.includes(':') && p !== '*'), withParams: list.filter((p) => p.includes(':')) })
  return { public: split(publicPaths), protected: split(protectedPaths) }
}

module.exports = { discoverRoutes }
