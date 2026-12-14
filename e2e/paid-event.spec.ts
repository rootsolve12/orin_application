import { expect, test } from '@playwright/test'

// The paid-event path needs a real student account and a paid event on the target Supabase project.
// Set E2E_STUDENT_EMAIL, E2E_STUDENT_PASSWORD and E2E_PAID_EVENT_ID (a paid test-mode event) to run it.
const { E2E_STUDENT_EMAIL: email, E2E_STUDENT_PASSWORD: password, E2E_PAID_EVENT_ID: eventId } = process.env

test.describe('paid event', () => {
  test.skip(!email || !password || !eventId, 'needs E2E_STUDENT_EMAIL, E2E_STUDENT_PASSWORD, E2E_PAID_EVENT_ID')

  test('a student registers and is offered payment', async ({ page }) => {
    await page.goto('/sign-in')
    await page.getByLabel('Email').fill(email!)
    await page.getByLabel('Password').fill(password!)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await page.goto(`/events/${eventId}`)
    await expect(page.getByText(/₹/).first()).toBeVisible()
    await page.getByRole('button', { name: /register|pay/i }).first().click()
    await expect(page.getByText(/pay|payment/i).first()).toBeVisible()
  })
})
