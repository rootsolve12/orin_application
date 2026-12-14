'use strict'
const { BasePage, By } = require('./BasePage')

class SignInPage extends BasePage {
  email = By.css('#email')
  password = By.css('#password')
  submit = By.css('form button[type="submit"]')
  errors = By.css('form [role="alert"]')
  toast = By.css('[data-sonner-toast]')
  forgotLink = By.css('a[href="/forgot-password"]')
  signUpLink = By.css('a[href="/sign-up"]')

  async load() {
    await this.open('/sign-in')
    await this.waitVisible(this.email)
  }

  async attempt(email, password) {
    await this.type(this.email, email, 'email')
    await this.type(this.password, password, 'password')
    await this.click(this.submit, 'Sign in')
  }

  async errorTexts() {
    return this.texts(this.errors)
  }
}

module.exports = { SignInPage }
