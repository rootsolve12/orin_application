'use strict'
const { suite, tc, expect } = require('../utilities/testBase')
const { BasePage } = require('../pages/BasePage')
const { discoverRoutes } = require('../utilities/routeDiscovery')

const routes = discoverRoutes()
const SIGNED_OUT_LANDING = ['/sign-in', '/staff', '/']
const CRASH_TEXT = /something went wrong|unexpected application error|cannot read prop/i

suite('Routes (discovered from src/router.tsx)', (ctx) => {
  let n = 0
  const id = (prefix) => `${prefix}-${String(++n).padStart(3, '0')}`

  routes.public.fixed.forEach((route) => {
    tc(id('ROUTE'), `Public page ${route} renders without crashing`, async () => {
      const page = new BasePage(ctx.driver)
      await page.open(route)
      const text = await page.run('return document.body.innerText')
      expect(text.length, 'page has visible content').to.be.greaterThan(20)
      expect(text).to.not.match(CRASH_TEXT)
    })

    tc(id('ROUTE'), `Public page ${route} has a document title`, async () => {
      const page = new BasePage(ctx.driver)
      await page.open(route)
      expect((await page.title()).trim().length).to.be.greaterThan(0)
    })
  })

  routes.protected.fixed.forEach((route) => {
    tc(id('GUARD'), `Signed-out visit to ${route} is redirected`, async () => {
      const page = new BasePage(ctx.driver)
      await page.open('/terms')
      await page.clearStorage()
      await page.open(route)
      await ctx.driver.wait(async () => (await page.currentPath()) !== route, 8000, `${route} stayed open without a sign-in`)
      expect(SIGNED_OUT_LANDING).to.include(await page.currentPath())
    })
  })

  tc(id('ROUTE'), 'An unknown address shows a not-found page', async () => {
    const page = new BasePage(ctx.driver)
    await page.open('/this-page-does-not-exist-e2e')
    const text = await page.run('return document.body.innerText')
    expect(text).to.match(/not found|404|can.t find/i)
  })

  tc(id('ROUTE'), `Discovery found routes to test (${routes.public.fixed.length} public, ${routes.protected.fixed.length} protected)`, async () => {
    expect(routes.public.fixed.length).to.be.greaterThan(5)
    expect(routes.protected.fixed.length).to.be.greaterThan(5)
  })
})
