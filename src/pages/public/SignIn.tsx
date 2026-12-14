import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/input'
import { authMessage } from '@/auth/errors'
import { supabase } from '@/lib/supabase'
import { signInWithGoogle } from '@/auth/oauth'
import { SESSION_EXPIRED } from '@/auth/AuthProvider'
import { AuthLayout, GoogleIcon } from './AuthLayout'
import { OtpForm } from './OtpForm'

const schema = z.object({
  email: z.email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
})
type Values = z.infer<typeof schema>

export function SignIn() {
  const [expired] = useState(() => {
    const was = sessionStorage.getItem(SESSION_EXPIRED) === '1'
    sessionStorage.removeItem(SESSION_EXPIRED)
    return was
  })
  const [otpEmail, setOtpEmail] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    getValues,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) })

  const emailMeCode = async () => {
    if (!(await trigger('email'))) return
    const email = getValues('email')
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
    if (error) toast.error(authMessage(error))
    else setOtpEmail(email)
  }

  const onSubmit = async (values: Values) => {
    const { error } = await supabase.auth.signInWithPassword(values)
    if (error) toast.error(authMessage(error))
    // On success the auth listener redirects to the right home page.
  }

  if (otpEmail) {
    return (
      <AuthLayout title="Check your email" subtitle="Enter the code we sent to sign in.">
        <OtpForm email={otpEmail} kind="email" onBack={() => setOtpEmail(null)} />
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to see your events and rounds.">
      {expired && (
        <p role="status" className="mb-4 rounded-lg bg-warning-soft p-3 text-sm text-warning">
          Your session ended, so we signed you out to keep your account safe. Sign in again to pick up where you left off.
        </p>
      )}
      <Button variant="secondary" className="w-full" onClick={() => void signInWithGoogle()}>
        <GoogleIcon /> Continue with Google
      </Button>
      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
      </div>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...register('email')} />
          <FieldError message={errors.email?.message} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            aria-invalid={!!errors.password}
            {...register('password')}
          />
          <FieldError message={errors.password?.message} />
          <Link to="/forgot-password" className="self-end text-sm text-primary hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
        <Button type="button" variant="secondary" className="w-full" onClick={() => void emailMeCode()}>
          Email me a code instead
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to Orin?{' '}
        <Link to="/sign-up" className="font-medium text-primary hover:underline">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  )
}
