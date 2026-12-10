'use strict';

const path = require('node:path');
const { randomUUID } = require('node:crypto');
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

  it('exposes separate native email and password fields', async function () {
    const fields = await driver.$$('android=new UiSelector().className("android.widget.EditText")');
    expect(fields.length).to.equal(2);
    expect(await fields[1].getAttribute('password')).to.equal('true');
  });

  it('signs into the student workspace using the Auth emulator', async function () {
    const email = `${randomUUID()}@example.test`;
    const password = `Test-${randomUUID()}`;
    const base = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
    if (!/^(localhost|127\.0\.0\.1):\d+$/.test(base)) throw new Error('Appium fixtures require a local Auth emulator.');
    const response = await fetch(`http://${base}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=emulator`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    expect(response.status).to.equal(200);
    await driver.$('android=new UiSelector().className("android.widget.EditText").instance(0)').setValue(email);
    await driver.$('android=new UiSelector().className("android.widget.EditText").instance(1)').setValue(password);
    await driver.hideKeyboard().catch(() => {});
    await driver.$('android=new UiSelector().text("Sign in")').click();
    await driver.$('android=new UiSelector().text("Discover opportunities")').waitForDisplayed({ timeout: 20000 });
    expect(await driver.$('android=new UiSelector().text("My journey")').isDisplayed()).to.equal(true);
  });

});
