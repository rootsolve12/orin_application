'use strict'
const { BasePage, By } = require('./BasePage')

class LandingPage extends BasePage {
  mainNav = By.css('header nav[aria-label="Main"]')
  mainNavLinks = By.css('header nav[aria-label="Main"] a')
  signInLink = By.css('header nav[aria-label="Main"] a[href="/sign-in"]')
  legalLinks = By.css('nav[aria-label="Legal"] a')
  heading = By.css('h1')

  async load() {
    await this.open('/')
    await this.waitVisible(this.heading)
  }
}

module.exports = { LandingPage }
