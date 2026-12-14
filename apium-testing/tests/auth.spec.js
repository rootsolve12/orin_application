'use strict'
const { By } = require('selenium-webdriver')
const config = require('../config/config')
const { suite, tc, tcIf, expect } = require('../utilities/testBase')
const { SignInPage } = require('../pages/SignInPage')
const { BasePage } = require('../pages/BasePage')

const hasAccount = Boolean(config.credentials.email && config.credentials.password)
const NO_ACCOUNT = 'set E2E_USER_EMAIL and E2E_USER_PASSWORD to run sign-in tests with a real account'

suite('Authentication', (ctx) => {
  let page
  beforeEach(async function () {
    page = new SignInPage(ctx.driver)
    await page.open('/')
    await page.clearStorage()
    await page.load()
  })

  tc('AUTH-001', 'Sign-in form shows email, password and a submit button', async () => {
    expect(await page.isVisible(page.email)).to.equal(true)
    expect(await page.isVisible(page.password)).to.equal(true)
    expect(await page.isVisible(page.submit)).to.equal(true)
  })

  tc('AUTH-002', 'Empty email and empty password show both errors', async () => {
    await page.click(page.submit, 'Sign in')
    await ctx.driver.wait(async () => (await page.errorTexts()).length >= 2, 5000)
    const errors = await page.errorTexts()
    expect(errors).to.include('Enter a valid email')
    expect(errors).to.include('Enter your password')
  })

  tc('AUTH-003', 'Email filled and password empty asks for the password', async () => {
    await page.type(page.email, 'student@example.com', 'email')
    await page.click(page.submit, 'Sign in')
    await ctx.driver.wait(async () => (await page.errorTexts()).includes('Enter your password'), 5000)
    expect(await page.errorTexts()).to.not.include('Enter a valid email')
  })

  tc('AUTH-004', 'Password filled and email empty asks for a valid email', async () => {
    await page.type(page.password, 'SomePassword1', 'password')
    await page.click(page.submit, 'Sign in')
    await ctx.driver.wait(async () => (await page.errorTexts()).includes('Enter a valid email'), 5000)
  })

  tc('AUTH-005', 'A malformed email is rejected before any request is made', async () => {
    await page.attempt('not-an-email', 'SomePassword1')
    await ctx.driver.wait(async () => (await page.errorTexts()).includes('Enter a valid email'), 5000)
    expect(await page.currentPath()).to.equal('/sign-in')
  })

  tc('AUTH-006', 'Invalid credentials show an error message and stay on sign-in', async () => {
    await page.attempt('e2e.nobody@example.com', 'WrongPassword!123')
    const toast = await page.waitVisible(page.toast, 15000)
    expect((await toast.getText()).length).to.be.greaterThan(5)
    expect(await page.currentPath()).to.equal('/sign-in')
  })

  tc('AUTH-007', 'The password field is masked', async () => {
    expect(await page.attribute(page.password, 'type')).to.equal('password')
  })

  tc('AUTH-008', 'The email field uses an email keyboard type and autocomplete', async () => {
    expect(await page.attribute(page.email, 'type')).to.equal('email')
    expect(await page.attribute(page.email, 'autocomplete')).to.equal('email')
  })

  tc('AUTH-009', 'Forgot password link opens the reset page', async () => {
    await page.click(page.forgotLink, 'Forgot password')
    await page.waitUrlIncludes('/forgot-password')
  })

  tc('AUTH-010', 'Create account link opens sign-up', async () => {
    await page.click(page.signUpLink, 'Create account')
    await page.waitUrlIncludes('/sign-up')
  })

  tc('AUTH-011', 'A Google sign-in button is offered', async () => {
    expect(await page.exists(By.xpath('//button[contains(normalize-space(), "Google")]'))).to.equal(true)
  })

  tc('AUTH-012', 'No session is stored for a signed-out visitor, and a refresh keeps it that way', async () => {
    await page.refresh()
    const keys = await page.run("return Object.keys(localStorage).filter(k => k.startsWith('sb-') && k.endsWith('-auth-token'))")
    expect(keys).to.have.length(0)
    expect(await page.currentPath()).to.equal('/sign-in')
  })

  tc('AUTH-013', 'A protected page is not reachable while signed out', async () => {
    await page.open('/home')
    await ctx.driver.wait(async () => (await page.currentPath()) !== '/home', 8000)
    expect(await page.currentPath()).to.not.equal('/home')
  })

  tcIf(hasAccount, NO_ACCOUNT, 'AUTH-014', 'Valid credentials sign in and leave the sign-in page', async () => {
    await page.attempt(config.credentials.email, config.credentials.password)
    await ctx.driver.wait(async () => (await page.currentPath()) !== '/sign-in', 20000)
    expect(await page.currentPath()).to.not.equal('/sign-in')
  })

  tcIf(hasAccount, NO_ACCOUNT, 'AUTH-015', 'The session survives a page refresh', async () => {
    await page.attempt(config.credentials.email, config.credentials.password)
    await ctx.driver.wait(async () => (await page.currentPath()) !== '/sign-in', 20000)
    const landed = await page.currentPath()
    await page.refresh()
    expect(await page.currentPath()).to.equal(landed)
  })

  tcIf(hasAccount, NO_ACCOUNT, 'AUTH-016', 'Logout returns to a signed-out state', async () => {
    await page.attempt(config.credentials.email, config.credentials.password)
    await ctx.driver.wait(async () => (await page.currentPath()) !== '/sign-in', 20000)
    const base = new BasePage(ctx.driver)
    await base.click(By.xpath('//aside//button[@aria-haspopup="menu"]'), 'Account menu')
    await base.click(By.xpath('//*[@role="menuitem"][contains(normalize-space(), "Sign out")]'), 'Sign out')
    await ctx.driver.wait(async () => ['/', '/sign-in'].includes(await base.currentPath()), 15000)
  })

  tcIf(hasAccount, NO_ACCOUNT, 'AUTH-017', 'After logout a protected page redirects to sign-in', async () => {
    await page.attempt(config.credentials.email, config.credentials.password)
    await ctx.driver.wait(async () => (await page.currentPath()) !== '/sign-in', 20000)
    const base = new BasePage(ctx.driver)
    await base.click(By.xpath('//aside//button[@aria-haspopup="menu"]'), 'Account menu')
    await base.click(By.xpath('//*[@role="menuitem"][contains(normalize-space(), "Sign out")]'), 'Sign out')
    await ctx.driver.wait(async () => ['/', '/sign-in'].includes(await base.currentPath()), 15000)
    await base.open('/inbox')
    await ctx.driver.wait(async () => (await base.currentPath()) !== '/inbox', 8000)
  })
})
