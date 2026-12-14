'use strict'
const { BasePage, By } = require('./BasePage')

class SignUpPage extends BasePage {
  fullName = By.css('#fullName')
  email = By.css('#email')
  password = By.css('#password')
  terms = By.css('form input[type="checkbox"]:nth-of-type(1)')
  checkboxes = By.css('form input[type="checkbox"]')
  submit = By.css('form button[type="submit"]')
  errors = By.css('form [role="alert"]')

  async load() {
    await this.open('/sign-up')
    await this.waitVisible(this.fullName)
  }

  async checkAt(index, wanted) {
    const boxes = await this.driver.findElements(this.checkboxes)
    if ((await boxes[index].isSelected()) !== wanted) await this.driver.executeScript('arguments[0].click()', boxes[index])
  }

  async errorTexts() {
    return this.texts(this.errors)
  }
}

module.exports = { SignUpPage }
