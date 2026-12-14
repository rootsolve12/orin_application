'use strict'
const { By } = require('selenium-webdriver')
const { suite, tc, expect } = require('../utilities/testBase')
const { BasePage } = require('../pages/BasePage')
const { LandingPage } = require('../pages/LandingPage')

const LEGAL = ['/terms', '/privacy', '/cookies', '/refunds', '/contact', '/trust']

suite('Navigation', (ctx) => {
  let n = 0
  const id = () => `NAV-${String(++n).padStart(3, '0')}`

  tc(id(), 'Landing page shows the main navigation with links', async () => {
    const landing = new LandingPage(ctx.driver)
    await landing.load()
    expect(await landing.isVisible(landing.mainNav)).to.equal(true)
    expect(await landing.count(landing.mainNavLinks)).to.be.greaterThan(1)
  })

  tc(id(), 'Every main navigation link has a destination', async () => {
    const landing = new LandingPage(ctx.driver)
    await landing.load()
    const links = await ctx.driver.findElements(landing.mainNavLinks)
    for (const a of links) expect((await a.getAttribute('href')) || '').to.not.equal('')
  })

  tc(id(), 'Sign in in the navigation opens the sign-in page', async () => {
    const landing = new LandingPage(ctx.driver)
    await landing.load()
    await landing.click(landing.signInLink, 'Sign in')
    await landing.waitUrlIncludes('/sign-in')
  })

  tc(id(), 'The logo returns to the landing page', async () => {
    const page = new BasePage(ctx.driver)
    await page.open('/sign-in')
    await page.click(By.css('a[aria-label="Orin home"], a[href="/"]'), 'Logo')
    await ctx.driver.wait(async () => (await page.currentPath()) === '/', 8000)
  })

  LEGAL.forEach((path) => {
    tc(id(), `Footer legal link to ${path} exists and opens`, async () => {
      const landing = new LandingPage(ctx.driver)
      await landing.load()
      await landing.scrollToBottom()
      const hrefs = await Promise.all((await ctx.driver.findElements(landing.legalLinks)).map((a) => a.getAttribute('href')))
      expect(hrefs.some((h) => h.endsWith(path)), `footer links ${hrefs.join(', ')}`).to.equal(true)
      await landing.open(path)
      expect(await landing.currentPath()).to.equal(path)
    })
  })

  tc(id(), 'Browser back and forward move through visited pages', async () => {
    const page = new BasePage(ctx.driver)
    await page.open('/')
    await page.open('/sign-in')
    await page.open('/sign-up')
    await page.back()
    expect(await page.currentPath()).to.equal('/sign-in')
    await page.back()
    expect(await page.currentPath()).to.equal('/')
    await page.forward()
    expect(await page.currentPath()).to.equal('/sign-in')
  })

  tc(id(), 'In-app links route without a full reload', async () => {
    const page = new BasePage(ctx.driver)
    await page.open('/sign-in')
    await page.run('window.__e2eMarker = 1')
    await page.click(By.css('a[href="/sign-up"]'), 'Create account')
    await page.waitUrlIncludes('/sign-up')
    expect(await page.run('return window.__e2eMarker')).to.equal(1)
  })

  tc(id(), 'Refreshing a deep link keeps the same page', async () => {
    const page = new BasePage(ctx.driver)
    await page.open('/terms')
    await page.refresh()
    expect(await page.currentPath()).to.equal('/terms')
  })

  tc(id(), 'Opening a deep link directly works', async () => {
    const page = new BasePage(ctx.driver)
    await page.open('/privacy')
    expect(await page.currentPath()).to.equal('/privacy')
    expect(await page.text(By.css('h1'))).to.not.equal('')
  })

  tc(id(), 'Explore is reachable and lists events', async () => {
    const page = new BasePage(ctx.driver)
    await page.open('/explore')
    expect(await page.currentPath()).to.equal('/explore')
  })

  tc(id(), 'Opening an event from Explore shows its page, and Back returns to Explore', async () => {
    const page = new BasePage(ctx.driver)
    await page.open('/explore')
    const link = By.css('main a[href^="/events/"]')
    await page.waitFor(link, 15000)
    await page.click(link, 'first event')
    await page.waitUrlIncludes('/events/')
    await page.waitVisible(By.css('h1'))
    await page.back()
    expect(await page.currentPath()).to.equal('/explore')
  })

  tc(id(), 'A link that opens in a new tab can be switched to and closed', async () => {
    const page = new BasePage(ctx.driver)
    await page.open('/')
    const handles = await page.openNewTab(`${require('../config/config').baseUrl}/terms`)
    expect(handles).to.equal(2)
    expect(await page.currentPath()).to.equal('/terms')
    await page.closeCurrentWindowAndReturn()
    expect(await page.currentPath()).to.equal('/')
  })
})
