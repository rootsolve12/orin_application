# Orin end-to-end tests (Selenium)

Selenium WebDriver, Mocha, Chai, ExcelJS, Mochawesome and Winston, written with the Page Object pattern. The tests drive a real browser against the running Orin web app and write an Excel report and an HTML report after every run.

The folder is called `apium-testing`. It uses **Selenium**, not Appium: Appium is for native mobile apps, and this suite tests the web app.

## What it covers

| Area | File | How it is built |
| --- | --- | --- |
| Routes | `tests/routes.spec.js` | Reads every path from `src/router.tsx`. Public pages must render and have a title. Pages behind a role guard must redirect a signed-out visitor. New pages are picked up with no edit. |
| Forms | `tests/forms.spec.js` | Reads the zod rules (min, max, email, must-be-ticked) from the sign-in, sign-up and forgot-password source, then generates the cases and the exact messages from them, plus boundary values, bad emails and special characters. |
| Authentication | `tests/auth.spec.js` | Empty fields, bad email, invalid credentials, protected pages, session storage. Valid sign-in, refresh persistence and logout run only when a test account is set. |
| Navigation | `tests/navigation.spec.js` | Navbar and footer links, logo, back, forward, refresh, deep links, a new tab, event page and back. |
| UI | `tests/ui.spec.js` | Buttons, inputs, keyboard, toast, search, filters, checkboxes, date range, themes, scrolling, responsive widths, accessibility basics. |

Tables, pagination, tooltips and modals exist only on signed-in screens. They appear in the report as **Skipped** with the reason, so the gap is visible instead of hidden. Phone-number rules do not apply: the public forms have no phone field.

## Run it

```bash
# 1. In the repo root: build and serve the app
npm ci && npm run build
npx vite preview --host 127.0.0.1 --port 4173 --strictPort

# 2. In another terminal
cd apium-testing
npm install
npm test                 # Chrome, headless
npm run test:edge        # also: test:firefox
npm run test:headed      # watch the browser
npm run test:parallel    # one browser per spec file, JOBS=3 by default
```

Selenium Manager downloads the matching browser driver on first run.

### Settings (environment variables)

| Variable | Default | Meaning |
| --- | --- | --- |
| `TEST_ENV` | `local` | `local` or `production` |
| `BASE_URL` | per environment | Overrides the address under test |
| `BROWSER` | `chrome` | `chrome`, `edge` or `firefox` |
| `HEADLESS` | `true` | `false` shows the window |
| `RETRIES` | `1` | Retries for a failing test |
| `PARALLEL`, `JOBS` | off, 3 | Parallel execution |
| `E2E_USER_EMAIL`, `E2E_USER_PASSWORD` | empty | Enable the real-account tests. Never commit them. In GitHub add them as repository secrets. |

The invalid-credentials tests send a few real sign-in attempts to the Supabase project the app is configured for. Use a throwaway address; nothing is created.

## Reports

After each run:

* `excel/E2E_Report_<browser>.xlsx` has **Summary**, **By Module**, **Test Cases**, **Failed Tests** and **Execution Logs** sheets.
* `reports/html/mochawesome.html` is the HTML report.
* `reports/failures/<test>-<browser>/` holds, for each failed test, `screenshot.png`, `console.log`, and `failure.json` (URL, reason, stack).
* `logs/e2e.log` is the Winston log.

## Layout

```
config/      environment, browsers, reporters
pages/       BasePage and one class per screen
utilities/   driver factory, test base, retry, logger, step log, route and rule discovery
tests/       *.spec.js
data/        invalid and valid emails, special characters
scripts/     run.js (runs Mocha, then builds the Excel file), generate-excel.js
```

## CI

`.github/workflows/selenium-e2e.yml` runs on every push and pull request. It builds the app, serves it, runs the suite on Chrome, Edge and Firefox, and uploads the Excel, HTML, screenshots and logs as artifacts.

## Adding a test

```js
const { suite, tc, expect } = require('../utilities/testBase')
suite('My module', (ctx) => {
  tc('MY-001', 'Something works', async () => {
    const page = new BasePage(ctx.driver)
    await page.open('/terms')
    expect(await page.title()).to.not.equal('')
  })
})
```
