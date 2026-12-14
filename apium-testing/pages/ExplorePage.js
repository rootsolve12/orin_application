'use strict'
const { BasePage, By } = require('./BasePage')

class ExplorePage extends BasePage {
  search = By.css('input[aria-label="Search events"]')
  selects = By.css('select')
  filterBoxes = By.css('aside[aria-label="Filters"] input[type="checkbox"]')
  from = By.css('#from')
  to = By.css('#to')
  chips = By.css('button[aria-label^="Remove filter"]')
  eventLinks = By.css('main a[href^="/events/"]')
  heading = By.css('h1')

  /** The filters, search box and date range live on /explore/search; /explore is the picked-for-you view. */
  async loadSearch() {
    await this.open('/explore/search')
    await this.waitVisible(this.search)
  }

  async load() {
    await this.open('/explore')
    await this.waitVisible(this.heading)
  }
}

module.exports = { ExplorePage }
