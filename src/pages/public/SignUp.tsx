import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/input'
import { signInWithGoogle } from '@/auth/oauth'
import { authMessage } from '@/auth/errors'
import { supabase } from '@/lib/supabase'
import { AuthLayout, GoogleIcon } from './AuthLayout'
import { OtpForm } from './OtpForm'

const schema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(120),
  email: z.email('Enter a valid email'),
  password: z.string().min(8, 'Use at least 8 characters'),
  terms: z.boolean().refine((v) => v, 'Accept the Terms and Privacy policy to continue'),
  age: z.boolean().refine((v) => v, 'Confirm that you are 16 or older'),
})
type Values = z.infer<typeof schema>

export function SignUp() {
  const [sentTo, setSentTo] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) })

  const onSubmit = async ({ fullName, email, password }: Values) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, terms_accepted: 'true', age_confirmed: 'true' },
        emailRedirectTo: `${window.location.origin}/onboarding`,
      },
    })
    if (error) {
      toast.error(authMessage(error))
      return
    }
    // With email confirmation on, there is no session yet: ask them to check their inbox.
    if (!data.session) setSentTo(email)
  }

  if (sentTo) {
    return (
      <AuthLayout title="Check your email" subtitle="Enter the code we sent to finish creating your account.">
        <OtpForm email={sentTo} kind="signup" onBack={() => setSentTo(null)} />
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Create your account" subtitle="Find events, register, and follow each round.">
      <Button variant="secondary" className="w-full" onClick={() => void signInWithGoogle()}>
        <GoogleIcon /> Continue with Google
      </Button>
      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
      </div>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="fullName">Full name</Label>
          <Input id="fullName" autoComplete="name" aria-invalid={!!errors.fullName} {...register('fullName')} />
          <FieldError message={errors.fullName?.message} />
        </div>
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
            autoComplete="new-password"
            aria-invalid={!!errors.password}
            {...register('password')}
          />
          <FieldError message={errors.password?.message} />
        </div>
        <div className="flex flex-col gap-2 text-sm">
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-0.5 size-4 accent-[var(--primary)]" aria-invalid={!!errors.terms} {...register('terms')} />
            <span>
              I accept the{' '}
              <Link to="/terms" className="underline">
                Terms
              </Link>{' '}
              and the{' '}
              <Link to="/privacy" className="underline">
                Privacy policy
              </Link>
              .
            </span>
          </label>
          <FieldError message={errors.terms?.message} />
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-0.5 size-4 accent-[var(--primary)]" aria-invalid={!!errors.age} {...register('age')} />
            <span>I am 16 years old or older.</span>
          </label>
          <FieldError message={errors.age?.message} />
        </div>
        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already on Orin?{' '}
        <Link to="/sign-in" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  )
}
