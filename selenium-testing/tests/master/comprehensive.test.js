'use strict';

const { By, until } = require('selenium-webdriver');
const { expect } = require('chai');
const config = require('../../config/framework.config');
const DriverFactory = require('../../utils/driverFactory');

describe('Public and protected navigation', function () {
  let driver;
  async function open(path) {
    await driver.get(new URL(path, config.baseUrl).href);
  }

  before(async function () { driver = await DriverFactory.create(); });
  after(async function () { if (driver) await driver.quit(); });
  afterEach(function () {
    const { title, state, duration, err } = this.currentTest;
    (global.__e2eResults ??= []).push({ suite: 'Public and protected navigation', title, status: state, duration, err });
  });

  it('shows the landing page and opens sign-in', async function () {
    await open('/');
    const heading = await driver.wait(until.elementLocated(By.css('main h1')), 10000);
    expect(await heading.getText()).to.include('academic challenge');
    await driver.findElement(By.linkText('Sign in')).click();
    await driver.wait(until.urlContains('/login'), 10000);
    const password = await driver.wait(until.elementLocated(By.css('input[type="password"]')), 10000);
    expect(await password.isDisplayed()).to.equal(true);
  });

  it('routes signed-out organizer requests and workspace visits through sign-in', async function () {
    await open('/');
    await driver.wait(until.elementLocated(By.linkText('Become an organizer')), 10000);
    await driver.findElement(By.linkText('Become an organizer')).click();
    await driver.wait(until.urlContains('/login'), 10000);
    await open('/organizer/create');
    await driver.wait(until.urlContains('/login'), 10000);
  });

  it('keeps the landing page within a phone viewport', async function () {
    await driver.manage().window().setRect({ width: 420, height: 820 });
    await open('/');
    await driver.wait(until.elementLocated(By.css('main h1')), 10000);
    const fits = await driver.executeScript('return document.documentElement.scrollWidth <= window.innerWidth');
    expect(fits).to.equal(true);
  });
});
