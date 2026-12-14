'use strict'
const { BasePage, By } = require('./BasePage')

class ForgotPasswordPage extends BasePage {
  email = By.css('#email')
  submit = By.css('form button[type="submit"]')
  errors = By.css('form [role="alert"]')

  async load() {
    await this.open('/forgot-password')
    await this.waitVisible(this.email)
  }

  async errorTexts() {
    return this.texts(this.errors)
  }
}

module.exports = { ForgotPasswordPage }
