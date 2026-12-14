import { expect, test } from '@playwright/test'

test('landing page loads with a way in', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: /sign in|get started|create account/i }).first()).toBeVisible()
})

test('opens in light until the person chooses otherwise', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('a saved dark choice is applied on load', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('orin_theme', 'dark'))
  await page.goto('/sign-in')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})

test('legal and trust pages are public', async ({ page }) => {
  for (const path of ['/terms', '/privacy', '/refunds', '/trust']) {
    const res = await page.goto(path)
    expect(res?.status()).toBeLessThan(400)
    await expect(page.locator('h1').first()).toBeVisible()
  }
})

test('an unknown address shows the not-found page', async ({ page }) => {
  await page.goto('/this-page-does-not-exist')
  await expect(page.getByText(/not found|404|can.t find/i).first()).toBeVisible()
})
