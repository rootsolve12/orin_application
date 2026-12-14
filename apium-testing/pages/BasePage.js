'use strict'
const { By, until, Key } = require('selenium-webdriver')
const config = require('../config/config')
const { step } = require('../utilities/stepLog')
const { retry } = require('../utilities/retry')

/** Shared browser actions. Page objects extend this and add only what is specific to their screen. */
class BasePage {
  constructor(driver) {
    this.driver = driver
  }

  // ---- Navigation ----
  async open(path = '/') {
    const url = path.startsWith('http') ? path : `${config.baseUrl}${path}`
    await this.driver.get(url)
    await this.waitForAppReady()
    step(`Open ${path}`)
  }

  /** The React root has rendered something and the document finished loading. */
  async waitForAppReady() {
    await this.driver.wait(async () => (await this.driver.executeScript('return document.readyState')) === 'complete', config.timeouts.pageLoadMs)
    await this.driver.wait(async () => Number(await this.driver.executeScript("return document.getElementById('root') ? document.getElementById('root').children.length : 0")) > 0, config.timeouts.explicitMs)
  }

  async currentPath() {
    return new URL(await this.driver.getCurrentUrl()).pathname
  }

  async currentUrl() {
    return this.driver.getCurrentUrl()
  }

  async title() {
    return this.driver.getTitle()
  }

  async back() {
    await this.driver.navigate().back()
    await this.waitForAppReady()
    step('Browser back')
  }

  async forward() {
    await this.driver.navigate().forward()
    await this.waitForAppReady()
    step('Browser forward')
  }

  async refresh() {
    await this.driver.navigate().refresh()
    await this.waitForAppReady()
    step('Refresh page')
  }

  // ---- Waits ----
  async waitFor(locator, timeout = config.timeouts.explicitMs) {
    return this.driver.wait(until.elementLocated(locator), timeout, `Element not found: ${locator}`)
  }

  async waitVisible(locator, timeout = config.timeouts.explicitMs) {
    const el = await this.waitFor(locator, timeout)
    await this.driver.wait(until.elementIsVisible(el), timeout, `Element not visible: ${locator}`)
    return el
  }

  async waitClickable(locator, timeout = config.timeouts.explicitMs) {
    const el = await this.waitVisible(locator, timeout)
    await this.driver.wait(until.elementIsEnabled(el), timeout, `Element not enabled: ${locator}`)
    return el
  }

  async waitUrlIncludes(fragment, timeout = config.timeouts.explicitMs) {
    await this.driver.wait(until.urlContains(fragment), timeout, `URL never contained ${fragment}`)
  }

  async waitGone(locator, timeout = config.timeouts.explicitMs) {
    await this.driver.wait(async () => (await this.driver.findElements(locator)).length === 0, timeout, `Element still present: ${locator}`)
  }

  // ---- Elements ----
  async exists(locator) {
    return (await this.driver.findElements(locator)).length > 0
  }

  async isVisible(locator) {
    const found = await this.driver.findElements(locator)
    return found.length > 0 && (await found[0].isDisplayed())
  }

  async count(locator) {
    return (await this.driver.findElements(locator)).length
  }

  async text(locator) {
    return (await this.waitVisible(locator)).getText()
  }

  async texts(locator) {
    const els = await this.driver.findElements(locator)
    return Promise.all(els.map((e) => e.getText()))
  }

  async attribute(locator, name) {
    return (await this.waitFor(locator)).getAttribute(name)
  }

  async click(locator, label = String(locator)) {
    // A click can land while React re-renders; retry before giving up.
    await retry(async () => {
      const el = await this.waitClickable(locator)
      await this.scrollIntoView(el)
      try {
        await el.click()
      } catch {
        await this.driver.executeScript('arguments[0].click()', el)
      }
    }, { label: `click ${label}` })
    step(`Click ${label}`)
  }

  async type(locator, value, label = String(locator)) {
    const el = await this.waitVisible(locator)
    await el.clear()
    if (value !== '') await el.sendKeys(value)
    step(`Type into ${label}`, 'OK', value.length > 40 ? `${value.length} characters` : value.includes('@') || /pass/i.test(label) ? '(value hidden)' : value)
  }

  /** Sets a React-controlled input that ignores sendKeys, such as a very long value. */
  async setValue(locator, value) {
    const el = await this.waitVisible(locator)
    await this.driver.executeScript(
      `const el = arguments[0]; const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; setter.call(el, arguments[1]); el.dispatchEvent(new Event('input', { bubbles: true }))`,
      el,
      value,
    )
  }

  async press(locator, key) {
    await (await this.waitVisible(locator)).sendKeys(key)
  }

  async selectOption(selectLocator, visibleText) {
    const select = await this.waitVisible(selectLocator)
    const option = await select.findElement(By.xpath(`.//option[normalize-space()="${visibleText}"]`))
    await option.click()
    step(`Select "${visibleText}"`)
  }

  async setChecked(locator, wanted) {
    const el = await this.waitVisible(locator)
    if ((await el.isSelected()) !== wanted) await this.click(locator, wanted ? 'check box' : 'uncheck box')
  }

  // ---- JavaScript and scrolling ----
  async run(script, ...args) {
    return this.driver.executeScript(script, ...args)
  }

  async scrollIntoView(el) {
    await this.driver.executeScript('arguments[0].scrollIntoView({ block: "center", inline: "nearest" })', el)
  }

  async scrollToBottom() {
    await this.driver.executeScript('window.scrollTo(0, document.body.scrollHeight)')
  }

  async scrollToTop() {
    await this.driver.executeScript('window.scrollTo(0, 0)')
  }

  async scrollY() {
    return Number(await this.driver.executeScript('return Math.round(window.scrollY)'))
  }

  // ---- Windows, alerts and storage ----
  async openNewTab(url) {
    await this.driver.switchTo().newWindow('tab')
    if (url) await this.driver.get(url)
    return (await this.driver.getAllWindowHandles()).length
  }

  async switchToWindow(index) {
    const handles = await this.driver.getAllWindowHandles()
    await this.driver.switchTo().window(handles[index])
  }

  async closeCurrentWindowAndReturn() {
    await this.driver.close()
    await this.switchToWindow(0)
  }

  async acceptAlertIfPresent() {
    try {
      await this.driver.wait(until.alertIsPresent(), 1000)
      const alert = await this.driver.switchTo().alert()
      const text = await alert.getText()
      await alert.accept()
      return text
    } catch {
      return null
    }
  }

  async resize(width, height) {
    await this.driver.manage().window().setRect({ width, height })
  }

  async clearStorage() {
    // Storage belongs to an origin, so the app must already be open (about:blank has none).
    if (!(await this.driver.getCurrentUrl()).startsWith('http')) await this.open('/terms')
    await this.driver.executeScript('window.localStorage.clear(); window.sessionStorage.clear()')
    await this.driver.manage().deleteAllCookies()
  }

  async hover(locator) {
    const el = await this.waitVisible(locator)
    await this.driver.actions({ async: true }).move({ origin: el }).perform()
  }

  /** Browser console entries at SEVERE level. Firefox does not expose them, so it returns an empty list there. */
  async consoleErrors() {
    try {
      const entries = await this.driver.manage().logs().get('browser')
      return entries.filter((e) => e.level.name === 'SEVERE').map((e) => e.message)
    } catch {
      return []
    }
  }

  get Key() {
    return Key
  }
}

module.exports = { BasePage, By }
