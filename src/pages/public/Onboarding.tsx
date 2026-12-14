import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { useAuth } from '@/auth/useAuth'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label, Select } from '@/components/ui/input'
import { ClearableSearch } from '@/components/motion/ClearableSearch'
import { filterColleges } from '@/features/colleges/search'
import { DetailsFields } from '@/features/profile/DetailsFields'
import { EMPTY_DETAILS, hasAnyDetail, validateDetails, type DetailsForm } from '@/features/profile/details'
import { saveMyDetails, useDepartments } from '@/features/profile/api'
import { YEAR_OPTIONS } from '@/features/profile/years'
import type { YearOfStudy } from '@/lib/database.types'
import { homePathFor } from '@/lib/roles'
import { supabase } from '@/lib/supabase'
import { AuthLayout } from './AuthLayout'

const NOT_LISTED = 'not-listed'

const schema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(120),
  collegeId: z.string().min(1, 'Choose your college, or pick “My college isn’t listed”'),
  consent: z.boolean().refine((v) => v, 'Accept the Terms and Privacy policy, and confirm you are 16 or older'),
})
type Values = z.infer<typeof schema>

export function Onboarding() {
  const { session, profile, refreshProfile, signOut } = useAuth()
  const navigate = useNavigate()

  const colleges = useQuery({
    queryKey: ['colleges', 'active'],
    queryFn: async () => {
      const { data, error } = await supabase.from('colleges').select('id, name, city').order('name')
      if (error) throw error
      return data
    },
  })

  const [collegeQuery, setCollegeQuery] = useState('')
  const [details, setDetails] = useState<DetailsForm>(EMPTY_DETAILS)
  const [departmentId, setDepartmentId] = useState('')
  const [year, setYear] = useState('')
  const [showDetailErrors, setShowDetailErrors] = useState(false)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    values: {
      fullName: profile?.full_name ?? '',
      collegeId: profile?.college_id ?? '',
      consent: Boolean(profile?.terms_accepted_at && profile?.age_confirmed_at),
    },
  })

  const pickedCollege = useWatch({ control, name: 'collegeId' })
  const departments = useDepartments(pickedCollege && pickedCollege !== NOT_LISTED ? pickedCollege : undefined)

  const onSubmit = async ({ fullName, collegeId }: Values) => {
    if (Object.keys(validateDetails(details)).length > 0) {
      setShowDetailErrors(true)
      toast.error('Check the highlighted details, or clear them to skip.')
      return
    }
    const consented = await supabase.rpc('accept_terms')
    if (consented.error) {
      toast.error(consented.error.message)
      return
    }
    const { data, error } = await supabase
      .from('profiles')
      .update({
        full_name: fullName,
        college_id: collegeId === NOT_LISTED ? null : collegeId,
        department_id: collegeId === NOT_LISTED ? null : departmentId || null,
        year_of_study: (year || null) as YearOfStudy | null,
        onboarded_at: new Date().toISOString(),
      })
      .eq('id', session!.user.id)
      .select('*')
      .single()
    if (error) {
      toast.error(error.message)
      return
    }
    if (hasAnyDetail(details)) {
      try {
        await saveMyDetails(session!.user.id, details)
      } catch {
        toast.error('Your profile was saved, but the extra details were not. Add them again from Account settings.')
      }
    }
    await refreshProfile()
    toast.success('Welcome to Orin!')
    navigate(homePathFor(data), { replace: true })
  }

  return (
    <AuthLayout title="Set up your profile" subtitle="Tell us who you are and where you study.">
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="fullName">Full name</Label>
          <Input id="fullName" autoComplete="name" aria-invalid={!!errors.fullName} {...register('fullName')} />
          <FieldError message={errors.fullName?.message} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="collegeId">College</Label>
          <ClearableSearch
            aria-label="Search colleges"
            placeholder="Type to search, for example Saveetha, SRM or IIT Madras"
            autoComplete="off"
            value={collegeQuery}
            onValueChange={setCollegeQuery}
          />
          <Select
            id="collegeId"
            aria-invalid={!!errors.collegeId}
            disabled={colleges.isPending}
            {...register('collegeId')}
          >
            <option value="">{colleges.isPending ? 'Loading colleges…' : 'Choose your college'}</option>
            {filterColleges(colleges.data ?? [], collegeQuery, pickedCollege).map((c) => (
              <option key={c.id} value={c.id}>
                {c.city ? `${c.name}, ${c.city}` : c.name}
              </option>
            ))}
            <option value={NOT_LISTED}>My college isn’t listed yet</option>
          </Select>
          <FieldError message={errors.collegeId?.message} />
          <p className="text-xs text-muted-foreground">
            You can only set this once. If your college isn’t on Orin yet, you can ask to represent it later.
          </p>
        </div>
        <div className="flex flex-col gap-4 border-t border-border pt-4">
          <div>
            <p className="text-sm font-semibold">About your studies</p>
            <p className="text-xs text-muted-foreground">
              Optional. Shown on your own profile page. Only you and your college admins can see your phone, roll number and course.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {departments.data && departments.data.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="department">Department</Label>
                <Select id="department" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                  <option value="">Not set</option>
                  {departments.data.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="year">Year of study</Label>
              <Select id="year" value={year} onChange={(e) => setYear(e.target.value)}>
                <option value="">Not set</option>
                {YEAR_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <DetailsFields value={details} onChange={setDetails} showErrors={showDetailErrors} />
        </div>
        {!(profile?.terms_accepted_at && profile?.age_confirmed_at) && (
          <div className="flex flex-col gap-1.5 text-sm">
            <label className="flex items-start gap-2">
              <input type="checkbox" className="mt-0.5 size-4 accent-[var(--primary)]" aria-invalid={!!errors.consent} {...register('consent')} />
              <span>
                I accept the{' '}
                <Link to="/terms" className="underline">
                  Terms
                </Link>{' '}
                and{' '}
                <Link to="/privacy" className="underline">
                  Privacy policy
                </Link>
                , and I am 16 or older.
              </span>
            </label>
            <FieldError message={errors.consent?.message} />
          </div>
        )}
        <Button type="submit" disabled={isSubmitting} className="mt-2 w-full">
          {isSubmitting ? 'Saving…' : 'Continue'}
        </Button>
        <Button type="button" variant="link" className="self-center" onClick={() => void signOut()}>
          Sign out
        </Button>
      </form>
    </AuthLayout>
  )
}
