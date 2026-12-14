'use strict'
const { By } = require('selenium-webdriver')
const config = require('../config/config')
const { suite, tc, tcIf, expect } = require('../utilities/testBase')
const { BasePage } = require('../pages/BasePage')
const { SignInPage } = require('../pages/SignInPage')
const { ExplorePage } = require('../pages/ExplorePage')
const { LandingPage } = require('../pages/LandingPage')

suite('UI behaviour', (ctx) => {
  let n = 0
  const id = () => `UI-${String(++n).padStart(3, '0')}`

  tc(id(), 'Landing page has one main heading', async () => {
    const landing = new LandingPage(ctx.driver)
    await landing.load()
    expect(await landing.count(landing.heading)).to.equal(1)
  })

  tc(id(), 'The page declares its language', async () => {
    const page = new BasePage(ctx.driver)
    await page.open('/')
    expect(await page.run('return document.documentElement.lang')).to.match(/^en/)
  })

  tc(id(), 'Every image on the landing page has an alt attribute', async () => {
    const landing = new LandingPage(ctx.driver)
    await landing.load()
    const missing = await landing.run('return [...document.images].filter(i => !i.hasAttribute("alt")).length')
    expect(missing).to.equal(0)
  })

  tc(id(), 'Explore has a main landmark for screen readers', async () => {
    const page = new BasePage(ctx.driver)
    await page.open('/explore')
    expect(await page.exists(By.css('main, [role="main"]'))).to.equal(true)
  })

  tc(id(), 'The primary call to action is visible and enabled', async () => {
    const landing = new LandingPage(ctx.driver)
    await landing.load()
    const cta = await landing.waitClickable(By.css('a[href="/sign-up"]'))
    expect(await cta.isEnabled()).to.equal(true)
  })

  tc(id(), 'Inputs accept typing and can be cleared', async () => {
    const page = new SignInPage(ctx.driver)
    await page.load()
    await page.type(page.email, 'typed@example.com', 'email')
    expect(await page.attribute(page.email, 'value')).to.equal('typed@example.com')
    await page.type(page.email, '', 'email')
    expect(await page.attribute(page.email, 'value')).to.equal('')
  })

  tc(id(), 'Pressing Enter in the password field submits the form', async () => {
    const page = new SignInPage(ctx.driver)
    await page.load()
    await page.type(page.email, 'bad', 'email')
    await page.press(page.password, page.Key.ENTER)
    await ctx.driver.wait(async () => (await page.errorTexts()).length > 0, 5000)
  })

  tc(id(), 'A validation message is announced to assistive technology (role=alert)', async () => {
    const page = new SignInPage(ctx.driver)
    await page.load()
    await page.click(page.submit, 'Sign in')
    await ctx.driver.wait(async () => (await page.errorTexts()).length > 0, 5000)
    expect(await page.count(By.css('[role="alert"]'))).to.be.greaterThan(0)
  })

  tc(id(), 'An invalid input is marked aria-invalid', async () => {
    const page = new SignInPage(ctx.driver)
    await page.load()
    await page.click(page.submit, 'Sign in')
    await ctx.driver.wait(async () => (await page.attribute(page.email, 'aria-invalid')) === 'true', 5000)
  })

  tc(id(), 'Tab moves focus from email to password', async () => {
    const page = new SignInPage(ctx.driver)
    await page.load()
    await page.press(page.email, page.Key.TAB)
    expect(await page.run('return document.activeElement.id')).to.equal('password')
  })

  tc(id(), 'A toast notification appears for a failed sign-in', async () => {
    const page = new SignInPage(ctx.driver)
    await page.load()
    await page.attempt('e2e.nobody@example.com', 'WrongPassword!123')
    const shown = (await page.isVisible(page.toast)) || (await page.waitVisible(page.toast, 15000))
    expect(Boolean(shown)).to.equal(true)
  })

  tc(id(), 'Explore has a search box that accepts text', async () => {
    const explore = new ExplorePage(ctx.driver)
    await explore.loadSearch()
    await explore.type(explore.search, 'hack', 'search')
    expect(await explore.attribute(explore.search, 'value')).to.equal('hack')
  })

  tc(id(), 'Explore lists event cards from the database', async () => {
    const explore = new ExplorePage(ctx.driver)
    await explore.load()
    await explore.waitFor(explore.eventLinks, 15000)
    expect(await explore.count(explore.eventLinks)).to.be.greaterThan(0)
  })

  tc(id(), 'Searching for nonsense shows an empty state instead of events', async () => {
    const explore = new ExplorePage(ctx.driver)
    await explore.loadSearch()
    await explore.waitFor(explore.eventLinks, 15000)
    await explore.type(explore.search, 'zzzzqqqq-no-such-event', 'search')
    await ctx.driver.wait(async () => (await explore.count(explore.eventLinks)) === 0, 10000)
  })

  tc(id(), 'Dropdown filters on Explore have several options', async () => {
    const explore = new ExplorePage(ctx.driver)
    await explore.loadSearch()
    await explore.waitFor(explore.selects, 15000)
    const options = await (await ctx.driver.findElements(explore.selects))[0].findElements(By.css('option'))
    expect(options.length).to.be.greaterThan(1)
  })

  tc(id(), 'Explore filter checkboxes can be ticked and unticked', async () => {
    const explore = new ExplorePage(ctx.driver)
    await explore.loadSearch()
    await explore.waitFor(explore.filterBoxes, 15000)
    const box = (await ctx.driver.findElements(explore.filterBoxes))[0]
    await explore.run('arguments[0].click()', box)
    expect(await box.isSelected()).to.equal(true)
    await explore.run('arguments[0].click()', box)
    expect(await box.isSelected()).to.equal(false)
  })

  tc(id(), 'Ticking a filter shows a removable chip', async () => {
    const explore = new ExplorePage(ctx.driver)
    await explore.loadSearch()
    await explore.waitFor(explore.filterBoxes, 15000)
    await explore.run('arguments[0].click()', (await ctx.driver.findElements(explore.filterBoxes))[0])
    await explore.waitFor(explore.chips, 8000)
    await explore.click(explore.chips, 'Remove filter')
    await explore.waitGone(explore.chips)
  })

  tc(id(), 'Date filter: the end date cannot be before the start date', async () => {
    const explore = new ExplorePage(ctx.driver)
    await explore.loadSearch()
    await explore.waitFor(explore.from, 15000)
    await explore.run("const el = arguments[0]; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, '2027-03-10'); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }))", await explore.waitFor(explore.from))
    await ctx.driver.wait(async () => (await explore.attribute(explore.to, 'min')) === '2027-03-10', 8000)
  })

  tc(id(), 'Date filter fields use a date input type', async () => {
    const explore = new ExplorePage(ctx.driver)
    await explore.loadSearch()
    await explore.waitFor(explore.from, 15000)
    expect(await explore.attribute(explore.from, 'type')).to.equal('date')
    expect(await explore.attribute(explore.to, 'type')).to.equal('date')
  })

  tcIf(false, 'the public pages have no data table', 'UI-TBL', 'Tables render headers and rows', async () => {})
  tcIf(false, 'the public pages have no pagination control', 'UI-PAG', 'Pagination moves between pages', async () => {})
  tcIf(false, 'tooltips exist only inside signed-in screens', 'UI-TIP', 'Tooltips appear on hover', async () => {})
  tcIf(false, 'modals exist only inside signed-in screens', 'UI-MOD', 'Modals open and close', async () => {})

  tc(id(), 'Desktop width shows the main navigation', async () => {
    const landing = new LandingPage(ctx.driver)
    await landing.resize(1366, 900)
    await landing.load()
    expect(await landing.isVisible(landing.mainNav)).to.equal(true)
  })

  tc(id(), 'Phone width has no horizontal scrolling on the landing page', async () => {
    const landing = new LandingPage(ctx.driver)
    await landing.resize(390, 800)
    await landing.load()
    const overflow = await landing.run('return document.documentElement.scrollWidth - document.documentElement.clientWidth')
    await landing.resize(config.window.width, config.window.height)
    expect(overflow).to.be.at.most(1)
  })

  tc(id(), 'Phone width has no horizontal scrolling on the sign-in page', async () => {
    const page = new SignInPage(ctx.driver)
    await page.resize(390, 800)
    await page.load()
    const overflow = await page.run('return document.documentElement.scrollWidth - document.documentElement.clientWidth')
    await page.resize(config.window.width, config.window.height)
    expect(overflow).to.be.at.most(1)
  })

  tc(id(), 'Tablet width has no horizontal scrolling on Explore', async () => {
    const page = new ExplorePage(ctx.driver)
    await page.resize(820, 1100)
    await page.load()
    const overflow = await page.run('return document.documentElement.scrollWidth - document.documentElement.clientWidth')
    await page.resize(config.window.width, config.window.height)
    expect(overflow).to.be.at.most(1)
  })

  tc(id(), 'The page opens in the light theme', async () => {
    const page = new BasePage(ctx.driver)
    await page.open('/')
    await page.clearStorage()
    await page.refresh()
    expect(await page.run('return document.documentElement.dataset.theme')).to.equal('light')
  })

  tc(id(), 'A saved dark theme choice is applied on load', async () => {
    const page = new BasePage(ctx.driver)
    await page.open('/sign-in')
    await page.run("localStorage.setItem('orin_theme', 'dark')")
    await page.refresh()
    expect(await page.run('return document.documentElement.dataset.theme')).to.equal('dark')
    await page.clearStorage()
  })

  tc(id(), 'Scrolling down and back up works on a long page', async () => {
    const page = new BasePage(ctx.driver)
    await page.open('/terms')
    await page.scrollToBottom()
    expect(await page.scrollY()).to.be.greaterThan(0)
    await page.scrollToTop()
    expect(await page.scrollY()).to.equal(0)
  })

  tc(id(), 'The landing page loads without severe console errors', async () => {
    const landing = new LandingPage(ctx.driver)
    await landing.load()
    const errors = (await landing.consoleErrors()).filter((m) => !/favicon|net::ERR|Failed to load resource/i.test(m))
    expect(errors, errors.join('\n')).to.have.length(0)
  })
})
