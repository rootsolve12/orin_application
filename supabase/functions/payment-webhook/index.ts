// Receives Razorpay's payment notifications. Deploy with JWT verification OFF: Razorpay does not sign in
// to Supabase. Instead this checks Razorpay's own signature on every request.
// Needs the secret RAZORPAY_WEBHOOK_SECRET (the same value you type into Razorpay's webhook settings).
// In Razorpay, send the events "payment.captured" and "order.paid" to this function's address.
import { createClient } from 'npm:@supabase/supabase-js@2'

async function hmacHex(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body))
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const secret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET')
  if (!secret) return new Response('Not configured', { status: 503 })

  const raw = await req.text()
  const given = req.headers.get('x-razorpay-signature') ?? ''
  if (!safeEqual(await hmacHex(secret, raw), given)) return new Response('Bad signature', { status: 401 })

  let event: { event?: string; payload?: { payment?: { entity?: { id: string; order_id: string; amount: number; status: string } } } }
  try {
    event = JSON.parse(raw)
  } catch {
    return new Response('Bad request', { status: 400 })
  }
  if (event.event !== 'payment.captured' && event.event !== 'order.paid') return new Response('Ignored', { status: 200 })

  const p = event.payload?.payment?.entity
  if (!p || !p.order_id || !p.id || p.status !== 'captured') return new Response('Ignored', { status: 200 })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { error } = await admin.rpc('payment_confirm', { p_order_id: p.order_id, p_payment_id: p.id, p_amount: p.amount / 100 })
  if (error) {
    console.error('confirm failed', error.message)
    // A 500 makes Razorpay retry later.
    return new Response('Could not record payment', { status: 500 })
  }
  return new Response('ok', { status: 200 })
})
