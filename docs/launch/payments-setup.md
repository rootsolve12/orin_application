# Paid events: payment setup (Razorpay)

Razorpay has no setup or monthly fee. It keeps a small percentage of each payment. Test mode is free and moves no real money.

## How it works
1. An organizer sets an event to Paid and enters the fee. Students then see the fee before registering.
2. After registering, the student sees a "Pay" button. The `create-payment` function builds the order on the server, using the fee saved on the event (never an amount sent from the browser).
3. Razorpay tells the `payment-webhook` function when the money is captured. The function checks Razorpay's signature, then records the payment. The browser never decides a payment worked.
4. An organizer can only approve a paid registration after it is marked paid. Organizers can also mark a payment received outside the app, or refunded, from the Registrations tab.

## What you need to do (keys go only in the Supabase dashboard, never in chat or the repo)
1. Create a Razorpay account and finish KYC. Use **Test mode** first.
2. In Razorpay, create API keys. In Supabase, open Edge Functions, then Secrets, and add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
3. Deploy the two functions in `supabase/functions` (`create-payment` with JWT verification on, `payment-webhook` with JWT verification **off**).
4. In Razorpay, add a webhook pointing at the `payment-webhook` address. Choose the events `payment.captured` and `order.paid`, and type a secret. Add the same value to Supabase as `RAZORPAY_WEBHOOK_SECRET`.
5. Test with Razorpay's test cards or UPI, then switch to live keys.

## Open decisions
- Who receives the money. Today all payments go to one Razorpay account (yours). Paying each college directly needs Razorpay Route and each college's KYC.
- Whether Orin keeps a fee. None is added today.
- A lawyer or accountant should review the money flow, refunds and tax (GST) before live payments.

## Showcase run in test mode (no real money)
Use Razorpay **Test mode** keys. Razorpay's checkout shows a "Test Mode" label, so nobody mistakes it for a real charge.

1. Sign in as an organizer. Create an event, set **Entry** to Paid with a fee (for example ₹100), and publish it.
2. Sign in as a student (a different account). Open the event. The fee shows on the event page and the register page.
3. Register. The page shows "Pay ₹100 to complete your registration".
4. Press Pay. In Razorpay's test window, choose Card and use the test card `4111 1111 1111 1111`, any future expiry, any 3 digit CVV, and any one time code. For UPI, use the test address `success@razorpay`. To see a failure, use `failure@razorpay`.
5. After a few seconds the page shows "Paid". The organizer's Registrations tab shows the payment as Paid, and the organizer can now approve the registration.
6. As the organizer, also try "Mark paid" on a second student (cash case) and "Mark refunded".

If the payment window opens but the status never changes to Paid, the webhook is not reaching the server. Check the webhook address and that `RAZORPAY_WEBHOOK_SECRET` matches Razorpay's webhook secret.
