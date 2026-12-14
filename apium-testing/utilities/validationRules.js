'use strict'
const fs = require('fs')
const path = require('path')

const PAGES = path.resolve(__dirname, '../../src/pages/public')

/**
 * Pulls the form rules out of the zod schemas in the React source, so the generated tests always match
 * what the app actually enforces. Handles min length, max length, email and "must be ticked" rules.
 */
function readRules(file, schemaName) {
  const src = fs.readFileSync(path.join(PAGES, file), 'utf8')
  const start = src.indexOf(`const ${schemaName} = z.object({`)
  if (start < 0) return []
  const body = src.slice(start, src.indexOf('})', start)).replace(/^.*z\.object\(\{/, '')
  const rules = []
  for (const line of body.split('\n')) {
    const field = line.match(/^\s*(\w+):\s*z\./)
    if (!field) continue
    const name = field[1]
    const min = line.match(/\.min\((\d+),\s*'([^']*)'\)/)
    const max = line.match(/\.max\((\d+)/)
    const email = line.match(/z\.email\('([^']*)'\)/)
    const must = line.match(/z\.boolean\(\)\.refine\([^,]+,\s*'([^']*)'\)/)
    rules.push({
      field: name,
      min: min ? { length: Number(min[1]), message: min[2] } : null,
      max: max ? { length: Number(max[1]) } : null,
      email: email ? { message: email[1] } : null,
      mustBeTrue: must ? { message: must[1] } : null,
    })
  }
  return rules
}

module.exports = {
  signIn: () => readRules('SignIn.tsx', 'schema'),
  signUp: () => readRules('SignUp.tsx', 'schema'),
  forgot: () => readRules('ForgotPassword.tsx', 'emailSchema'),
}
