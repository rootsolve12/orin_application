import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/input'
import { authMessage } from '@/auth/errors'
import { supabase } from '@/lib/supabase'

export type OtpKind = 'signup' | 'email' | 'recovery'

const RESEND_SECONDS = 30

/** Asks for the one-time code that was emailed, verifies it, and lets the person ask for another. */
export function OtpForm({
  email,
  kind,
  onBack,
  onVerified,
}: {
  email: string
  kind: OtpKind
  onBack: () => void
  /** Called after the code is accepted. Without it the auth listener signs the person in and redirects. */
  onVerified?: () => void
}) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [wait, setWait] = useState(RESEND_SECONDS)

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  const verify = async (e: React.FormEvent) => {
    e.preventDefault()
    const token = code.replace(/\s/g, '')
    if (!/^\d{6,8}$/.test(token)) {
      setError('Enter the 6 to 8 digit code from your email')
      return
    }
    setBusy(true)
    setError(undefined)
    const { error: err } = await supabase.auth.verifyOtp({ email, token, type: kind })
    setBusy(false)
    if (err) setError(authMessage(err))
    else onVerified?.()
    // On success the auth listener signs the person in and redirects.
  }

  const resend = async () => {
    const { error: err } =
      kind === 'signup'
        ? await supabase.auth.resend({ type: 'signup', email })
        : kind === 'recovery'
          ? await supabase.auth.resetPasswordForEmail(email)
          : await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
    if (err) toast.error(authMessage(err))
    else {
      toast.success('A new code is on its way')
      setWait(RESEND_SECONDS)
    }
  }

  return (
    <form onSubmit={verify} className="flex flex-col gap-4" noValidate>
      <p className="text-sm text-muted-foreground">
        We emailed a code to <strong className="text-foreground">{email}</strong>. It expires after a short time.
      </p>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="otp">Code</Label>
        <Input
          id="otp"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={8}
          aria-invalid={!!error}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="text-center font-mono text-lg tracking-[0.3em]"
        />
        <FieldError message={error} />
      </div>
      <Button type="submit" disabled={busy} className="w-full">
        {busy ? 'Checking…' : 'Verify'}
      </Button>
      <div className="flex items-center justify-between text-sm">
        <Button type="button" variant="link" className="px-0" onClick={onBack}>
          Use a different email
        </Button>
        <Button type="button" variant="link" className="px-0" disabled={wait > 0} onClick={() => void resend()}>
          {wait > 0 ? `Send again in ${wait}s` : 'Send a new code'}
        </Button>
      </div>
    </form>
  )
}
