'use strict'
const { By } = require('selenium-webdriver')
const { suite, tc, expect } = require('../utilities/testBase')
const rules = require('../utilities/validationRules')
const { SignInPage } = require('../pages/SignInPage')
const { SignUpPage } = require('../pages/SignUpPage')
const { ForgotPasswordPage } = require('../pages/ForgotPasswordPage')
const invalidEmails = require('../data/invalid-emails.json')
const validEmails = require('../data/valid-emails.json')
const specials = require('../data/special-characters.json')

const VALID_NAME = 'Test Student'
const VALID_PASSWORD = 'LongEnough123'

/** Waits for a message, or for validation to have run when none is expected. */
async function messages(page, ctx, expected) {
  if (expected) await ctx.driver.wait(async () => (await page.errorTexts()).includes(expected), 5000, `message not shown: ${expected}`)
  else await new Promise((r) => setTimeout(r, 500))
  return page.errorTexts()
}

suite('Forms (generated from the zod rules in the React source)', (ctx) => {
  let n = 0
  const id = () => `FORM-${String(++n).padStart(3, '0')}`

  // ---- Sign in ----
  const signIn = rules.signIn()
  const signInEmail = signIn.find((r) => r.email)
  const signInPassword = signIn.find((r) => r.field === 'password')

  tc(id(), `Sign in: rules were read from the source (${signIn.map((r) => r.field).join(', ')})`, async () => {
    expect(signIn.length).to.be.greaterThan(1)
  })

  invalidEmails.forEach((value) => {
    tc(id(), `Sign in: email "${value}" is rejected`, async () => {
      const page = new SignInPage(ctx.driver)
      await page.load()
      await page.attempt(value, VALID_PASSWORD)
      await messages(page, ctx, signInEmail.email.message)
      expect(await page.currentPath()).to.equal('/sign-in')
    })
  })

  validEmails.forEach((value) => {
    tc(id(), `Sign in: email "${value}" passes the email rule`, async () => {
      const page = new SignInPage(ctx.driver)
      await page.load()
      await page.type(page.email, value, 'email')
      await page.click(page.submit, 'Sign in')
      expect(await messages(page, ctx, signInPassword.min.message)).to.not.include(signInEmail.email.message)
    })
  })

  tc(id(), 'Sign in: every special-character value is kept as typed and does not run as script', async () => {
    const page = new SignInPage(ctx.driver)
    await page.load()
    for (const value of specials) {
      await page.type(page.email, value, 'email')
      expect(await page.attribute(page.email, 'value')).to.equal(value)
    }
    expect(await page.acceptAlertIfPresent()).to.equal(null)
  })

  // ---- Sign up ----
  const signUp = rules.signUp()
  const name = signUp.find((r) => r.field === 'fullName')
  const email = signUp.find((r) => r.email)
  const password = signUp.find((r) => r.field === 'password')
  const terms = signUp.find((r) => r.field === 'terms')
  const age = signUp.find((r) => r.field === 'age')

  /** Fills the sign-up form with valid values except the ones overridden, so only one rule is under test. */
  async function fill(page, over = {}) {
    const v = { fullName: VALID_NAME, email: 'valid.student@example.com', password: VALID_PASSWORD, terms: true, age: true, ...over }
    await page.type(page.fullName, v.fullName, 'full name')
    await page.type(page.email, v.email, 'email')
    await page.type(page.password, v.password, 'password')
    await page.checkAt(0, v.terms)
    await page.checkAt(1, v.age)
  }

  tc(id(), `Sign up: rules were read from the source (${signUp.map((r) => r.field).join(', ')})`, async () => {
    expect(signUp.length).to.equal(5)
  })

  tc(id(), 'Sign up: an empty form shows every required message', async () => {
    const page = new SignUpPage(ctx.driver)
    await page.load()
    await page.click(page.submit, 'Create account')
    await ctx.driver.wait(async () => (await page.errorTexts()).length >= 5, 5000)
    const shown = await page.errorTexts()
    ;[name.min.message, email.email.message, password.min.message, terms.mustBeTrue.message, age.mustBeTrue.message].forEach((m) => expect(shown).to.include(m))
  })

  ;[['', 'empty'], ['A', `${name.min.length - 1} character`], [' ', 'spaces only']].forEach(([value, label]) => {
    tc(id(), `Sign up: full name that is ${label} is rejected`, async () => {
      const page = new SignUpPage(ctx.driver)
      await page.load()
      await fill(page, { fullName: value })
      await page.click(page.submit, 'Create account')
      await messages(page, ctx, name.min.message)
    })
  })

  tc(id(), `Sign up: a full name of exactly ${name.min.length} characters passes the minimum`, async () => {
    const page = new SignUpPage(ctx.driver)
    await page.load()
    await fill(page, { fullName: 'Al', email: 'not-valid' })
    await page.click(page.submit, 'Create account')
    expect(await messages(page, ctx, email.email.message)).to.not.include(name.min.message)
  })

  tc(id(), `Sign up: a full name over ${name.max.length} characters is rejected`, async () => {
    const page = new SignUpPage(ctx.driver)
    await page.load()
    await fill(page, { fullName: 'x'.repeat(name.max.length + 1) })
    await page.click(page.submit, 'Create account')
    await ctx.driver.wait(async () => (await page.errorTexts()).length >= 1, 5000)
  })

  specials.forEach((value) => {
    tc(id(), `Sign up: special-character name "${value.slice(0, 20)}" is kept and does not run as script`, async () => {
      const page = new SignUpPage(ctx.driver)
      await page.load()
      await page.type(page.fullName, value, 'full name')
      expect(await page.attribute(page.fullName, 'value')).to.equal(value)
      expect(await page.acceptAlertIfPresent()).to.equal(null)
    })
  })

  invalidEmails.forEach((value) => {
    tc(id(), `Sign up: email "${value}" is rejected`, async () => {
      const page = new SignUpPage(ctx.driver)
      await page.load()
      await fill(page, { email: value })
      await page.click(page.submit, 'Create account')
      await messages(page, ctx, email.email.message)
    })
  })

  ;[['short', password.min.length - 3], ['1234567', password.min.length - 1], ['', 0]].forEach(([value, len]) => {
    tc(id(), `Sign up: a ${len}-character password is shorter than the minimum of ${password.min.length}`, async () => {
      const page = new SignUpPage(ctx.driver)
      await page.load()
      await fill(page, { password: value })
      await page.click(page.submit, 'Create account')
      await messages(page, ctx, password.min.message)
    })
  })

  tc(id(), `Sign up: a password of exactly ${password.min.length} characters passes the minimum`, async () => {
    const page = new SignUpPage(ctx.driver)
    await page.load()
    await fill(page, { password: 'a'.repeat(password.min.length), email: 'bad' })
    await page.click(page.submit, 'Create account')
    expect(await messages(page, ctx, email.email.message)).to.not.include(password.min.message)
  })

  tc(id(), 'Sign up: leaving the terms box unticked is rejected', async () => {
    const page = new SignUpPage(ctx.driver)
    await page.load()
    await fill(page, { terms: false })
    await page.click(page.submit, 'Create account')
    await messages(page, ctx, terms.mustBeTrue.message)
  })

  tc(id(), 'Sign up: leaving the age box unticked is rejected', async () => {
    const page = new SignUpPage(ctx.driver)
    await page.load()
    await fill(page, { age: false })
    await page.click(page.submit, 'Create account')
    await messages(page, ctx, age.mustBeTrue.message)
  })

  tc(id(), 'Sign up: both checkboxes start unticked', async () => {
    const page = new SignUpPage(ctx.driver)
    await page.load()
    const boxes = await ctx.driver.findElements(page.checkboxes)
    expect(boxes.length).to.equal(2)
    for (const b of boxes) expect(await b.isSelected()).to.equal(false)
  })

  tc(id(), 'Sign up: ticking a checkbox clears its message', async () => {
    const page = new SignUpPage(ctx.driver)
    await page.load()
    await page.click(page.submit, 'Create account')
    await messages(page, ctx, terms.mustBeTrue.message)
    await page.checkAt(0, true)
    await ctx.driver.wait(async () => !(await page.errorTexts()).includes(terms.mustBeTrue.message), 5000)
  })

  tc(id(), 'Sign up: the terms and privacy links in the checkbox label point to the right pages', async () => {
    const page = new SignUpPage(ctx.driver)
    await page.load()
    const hrefs = await Promise.all((await ctx.driver.findElements(By.css('form label a'))).map((a) => a.getAttribute('href')))
    expect(hrefs.some((h) => h.endsWith('/terms'))).to.equal(true)
    expect(hrefs.some((h) => h.endsWith('/privacy'))).to.equal(true)
  })

  // ---- Forgot password ----
  const forgot = rules.forgot()
  const forgotEmail = forgot.find((r) => r.email)

  tc(id(), 'Forgot password: an empty email is rejected', async () => {
    const page = new ForgotPasswordPage(ctx.driver)
    await page.load()
    await page.click(page.submit, 'Send')
    await messages(page, ctx, forgotEmail.email.message)
  })

  invalidEmails.forEach((value) => {
    tc(id(), `Forgot password: email "${value}" is rejected`, async () => {
      const page = new ForgotPasswordPage(ctx.driver)
      await page.load()
      await page.type(page.email, value, 'email')
      await page.click(page.submit, 'Send')
      await messages(page, ctx, forgotEmail.email.message)
    })
  })
})
