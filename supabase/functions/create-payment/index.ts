// Creates a Razorpay order for the signed-in student's own registration.
// Needs these secrets (set in the Supabase dashboard, never in the repo):
//   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const keyId = Deno.env.get('RAZORPAY_KEY_ID')
  const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET')
  if (!keyId || !keySecret) return json({ error: 'Payments are not set up yet.' }, 503)

  const auth = req.headers.get('Authorization') ?? ''
  const url = Deno.env.get('SUPABASE_URL')!
  // This client acts as the student, so row level security decides what they may see.
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
  const { data: userData, error: userError } = await asUser.auth.getUser()
  if (userError || !userData.user) return json({ error: 'Sign in to pay.' }, 401)

  let registrationId: string | undefined
  try {
    registrationId = (await req.json()).registration_id
  } catch {
    return json({ error: 'Bad request' }, 400)
  }
  if (!registrationId || typeof registrationId !== 'string') return json({ error: 'Bad request' }, 400)

  const { data: reg, error: regError } = await asUser
    .from('registrations')
    .select('id, user_id, status, payment_status, event_id, payment_order_id')
    .eq('id', registrationId)
    .maybeSingle()
  if (regError || !reg || reg.user_id !== userData.user.id) return json({ error: 'Registration not found.' }, 404)
  if (reg.status === 'withdrawn' || reg.status === 'rejected') return json({ error: 'This registration is not active.' }, 409)
  if (reg.payment_status !== 'awaiting') return json({ error: 'Nothing is due for this registration.' }, 409)

  const { data: event } = await asUser.from('events').select('title, fee_amount, fee_currency').eq('id', reg.event_id).maybeSingle()
  if (!event || !event.fee_amount || event.fee_amount <= 0) return json({ error: 'This event is free.' }, 409)

  // The amount always comes from the event record, never from the browser.
  const amountPaise = Math.round(Number(event.fee_amount) * 100)
  const rzpAuth = { Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}` }

  // A double tap, or a retry after a slow network, reuses the order that is still open instead of making a second one.
  if (reg.payment_order_id) {
    const existing = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(reg.payment_order_id)}`, { headers: rzpAuth })
    if (existing.ok) {
      const open = await existing.json()
      if (open.status === 'created' && open.amount === amountPaise) {
        return json({ key: keyId, order_id: open.id, amount: open.amount, currency: open.currency, name: 'Orin', description: event.title })
      }
    }
  }

  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount: amountPaise,
      currency: event.fee_currency ?? 'INR',
      receipt: reg.id.slice(0, 40),
      notes: { registration_id: reg.id },
    }),
  })
  if (!res.ok) {
    console.error('Razorpay order failed', res.status)
    return json({ error: 'Could not start the payment. Try again in a moment.' }, 502)
  }
  const order = await res.json()

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { error: attachError } = await admin.rpc('payment_attach_order', { p_registration: reg.id, p_order_id: order.id })
  if (attachError) {
    console.error('attach failed', attachError.message)
    return json({ error: 'Could not start the payment.' }, 500)
  }

  return json({
    key: keyId,
    order_id: order.id,
    amount: order.amount,
    currency: order.currency,
    name: 'Orin',
    description: event.title,
  })
})
