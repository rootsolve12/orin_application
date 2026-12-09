'use strict';

const path = require('node:path');
const { remote } = require('webdriverio');
const { expect } = require('chai');

describe('Native Android sign-in', function () {
  let driver;

  before(async function () {
    driver = await remote({
      protocol: 'http',
      hostname: '127.0.0.1',
      port: 4723,
      path: '/',
      capabilities: {
        platformName: 'Android',
        'appium:automationName': 'UiAutomator2',
        'appium:deviceName': process.env.ANDROID_DEVICE_NAME || 'Android Emulator',
        'appium:app': path.resolve(__dirname, '../../android/app/build/outputs/apk/debug/app-debug.apk'),
        'appium:noReset': false,
      },
    });
  });

  after(async function () { if (driver) await driver.deleteSession(); });

  it('launches the native package into a sign-in screen', async function () {
    expect(await driver.getCurrentPackage()).to.equal('com.orin.mobile');
    const signIn = await driver.$('android=new UiSelector().text("Sign in")');
    await signIn.waitForDisplayed();
    expect(await driver.$('android=new UiSelector().text("Reset password")').isDisplayed()).to.equal(true);
  });

  it('prevents submitting an empty native sign-in form', async function () {
    const signIn = await driver.$('android=new UiSelector().text("Sign in")');
    expect(await signIn.isEnabled()).to.equal(false);
  });
});
