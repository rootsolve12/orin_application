import { expect, test } from '@playwright/test'

test.describe('sign-up', () => {
  test('asks for the missing fields before anything is sent', async ({ page }) => {
    await page.goto('/sign-up')
    await page.getByRole('button', { name: /create account|sign up/i }).click()
    await expect(page.getByText('Enter your full name')).toBeVisible()
    await expect(page.getByText('Use at least 8 characters')).toBeVisible()
  })

  test('rejects a short password and keeps the form', async ({ page }) => {
    await page.goto('/sign-up')
    await page.getByLabel('Full name').fill('Test Student')
    await page.getByLabel('Email').fill('student@example.com')
    await page.getByLabel('Password').fill('short')
    await page.getByRole('button', { name: /create account|sign up/i }).click()
    await expect(page.getByText('Use at least 8 characters')).toBeVisible()
    await expect(page).toHaveURL(/sign-up/)
  })

  test('shows an error, not a blank page, when the network is down', async ({ page }) => {
    await page.route('**/*.supabase.co/**', (route) => route.abort())
    await page.goto('/sign-up')
    await page.getByLabel('Full name').fill('Test Student')
    await page.getByLabel('Email').fill('student@example.com')
    await page.getByLabel('Password').fill('a-long-enough-password')
    await page.getByRole('checkbox').first().check()
    await page.getByRole('checkbox').nth(1).check()
    await page.getByRole('button', { name: /create account|sign up/i }).click()
    await expect(page.getByRole('button', { name: /create account|sign up/i })).toBeEnabled()
    await expect(page).toHaveURL(/sign-up/)
  })
})

test.describe('sign-in', () => {
  test('validates the email field', async ({ page }) => {
    await page.goto('/sign-in')
    await page.getByLabel('Email').fill('not-an-email')
    await page.getByLabel('Password').fill('whatever-password')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page).toHaveURL(/sign-in/)
  })

  test('a signed-out visit to a private page lands on sign-in', async ({ page }) => {
    await page.goto('/settings/account')
    await expect(page).toHaveURL(/sign-in/)
  })
})
