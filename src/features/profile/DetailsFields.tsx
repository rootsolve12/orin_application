import { FieldError, Input, Label } from '@/components/ui/input'
import type { DetailsForm } from './details'
import { validateDetails } from './details'

type Props = { value: DetailsForm; onChange: (next: DetailsForm) => void; showErrors?: boolean }

/** Optional study and contact details. Used at sign-up and again on the account page. */
export function DetailsFields({ value, onChange, showErrors = false }: Props) {
  const errors = showErrors ? validateDetails(value) : {}
  const set = (key: keyof DetailsForm) => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...value, [key]: e.target.value })
  const field = (key: keyof DetailsForm, label: string, extra: React.ComponentProps<typeof Input> = {}) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`d-${key}`}>{label}</Label>
      <Input id={`d-${key}`} value={value[key]} onChange={set(key)} aria-invalid={Boolean(errors[key])} {...extra} />
      <FieldError message={errors[key]} />
    </div>
  )
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {field('course', 'Course or degree', { placeholder: 'B.Tech Computer Science', maxLength: 80 })}
      {field('graduationYear', 'Graduation year', { placeholder: '2027', inputMode: 'numeric', maxLength: 4 })}
      {field('rollNumber', 'Roll or registration number', { maxLength: 40 })}
      {field('phone', 'Phone', { placeholder: '+91 98765 43210', type: 'tel', autoComplete: 'tel', maxLength: 20 })}
      {field('city', 'City', { autoComplete: 'address-level2', maxLength: 80 })}
      {field('interests', 'Interests, separated by commas', { placeholder: 'web, robotics, design' })}
      {field('githubUrl', 'GitHub link', { placeholder: 'https://github.com/you', inputMode: 'url', maxLength: 200 })}
      {field('linkedinUrl', 'LinkedIn link', { placeholder: 'https://www.linkedin.com/in/you', inputMode: 'url', maxLength: 200 })}
    </div>
  )
}
