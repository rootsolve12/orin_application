import imageCompression from 'browser-image-compression'
import { Camera } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FieldError, Input, Label, Select } from '@/components/ui/input'
import { CollegeChanger } from '@/features/colleges/CollegeChanger'
import { uploadAvatar, useDepartments, useMyDetails, useSaveMyDetails, useUpdateProfile } from '@/features/profile/api'
import { DetailsFields } from '@/features/profile/DetailsFields'
import { formFromDetails, validateDetails, type DetailsForm } from '@/features/profile/details'
import { Avatar } from '@/features/profile/Avatar'
import { YEAR_OPTIONS } from '@/features/profile/years'
import type { YearOfStudy } from '@/lib/database.types'
import { ROLE_LABEL } from '@/lib/roles'
import { SettingsNav } from './SettingsNav'

/** Account settings: name, photo, department and year. Headline, about and skills live in the profile editor. */
export function ProfilePage() {
  const { profile, session } = useAuth()
  const update = useUpdateProfile()
  const departments = useDepartments(profile?.college_id)
  const myDetails = useMyDetails()
  const saveDetails = useSaveMyDetails()
  const [draft, setDraft] = useState<DetailsForm | null>(null)
  const detailsForm = draft ?? formFromDetails(myDetails.data)
  const detailsInvalid = Object.keys(validateDetails(detailsForm)).length > 0
  const [name, setName] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const value = name ?? profile?.full_name ?? ''
  const error = value.trim().length < 2 ? 'Enter your name' : undefined

  async function onAvatar(file: File | undefined) {
    if (!file || !session) return
    setUploading(true)
    try {
      // Large phone photos are the usual reason uploads hang, so shrink first.
      const small = await imageCompression(file, { maxSizeMB: 0.4, maxWidthOrHeight: 512, useWebWorker: true })
      update.mutate({ avatar_url: await uploadAvatar(session.user.id, small) })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[216px_1fr]">
      <SettingsNav />
      <div className="grid max-w-2xl content-start gap-6">
        <PageHeader title="Account" description="Your name and photo appear on your teams, certificates and profile." />
        <Card className="grid gap-6 p-6">
          <div className="flex items-center gap-4">
            <Avatar name={value} url={profile?.avatar_url} className="size-16 text-xl" />
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void onAvatar(e.target.files?.[0])} />
            <Button type="button" variant="secondary" size="sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
              <Camera /> {uploading ? 'Uploading…' : 'Change photo'}
            </Button>
          </div>
          <form
            className="grid gap-1.5"
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              if (!error) update.mutate({ full_name: value.trim() })
            }}
          >
            <Label htmlFor="full_name">Name</Label>
            <div className="flex gap-2">
              <Input id="full_name" maxLength={120} aria-invalid={Boolean(name !== null && error)} value={value} onChange={(e) => setName(e.target.value)} />
              <Button type="submit" disabled={Boolean(error) || update.isPending || value === profile?.full_name}>
                Save
              </Button>
            </div>
            {name !== null && <FieldError message={error} />}
          </form>
          <dl className="grid gap-2 border-t border-border pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-text-2">Role</dt>
              <dd>{profile ? ROLE_LABEL[profile.role] : ''}</dd>
            </div>
            {departments.data && departments.data.length > 0 && (
              <div className="flex items-center justify-between gap-4">
                <dt className="text-text-2">
                  <label htmlFor="department">Department</label>
                </dt>
                <dd>
                  <Select
                    id="department"
                    value={profile?.department_id ?? ''}
                    disabled={update.isPending}
                    onChange={(e) => update.mutate({ department_id: e.target.value || null })}
                  >
                    <option value="">Not set</option>
                    {departments.data.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </Select>
                </dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-4">
              <dt className="text-text-2">
                <label htmlFor="year">Year of study</label>
              </dt>
              <dd>
                <Select
                  id="year"
                  value={profile?.year_of_study ?? ''}
                  disabled={update.isPending}
                  onChange={(e) => update.mutate({ year_of_study: (e.target.value || null) as YearOfStudy | null })}
                >
                  <option value="">Not set</option>
                  {YEAR_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-text-2">Email</dt>
              <dd>{session?.user.email}</dd>
            </div>
          </dl>
          <div className="border-t border-border pt-4">
            <CollegeChanger />
          </div>
        </Card>
        <Card className="grid gap-4 p-6">
          <div>
            <h2 className="text-base font-semibold">Study and contact details</h2>
            <p className="text-sm text-text-2">
              Shown on your profile page, to you. Your phone, roll number and course are visible only to you and your college admins.
            </p>
          </div>
          <DetailsFields value={detailsForm} onChange={setDraft} showErrors />
          <div>
            <Button
              type="button"
              disabled={draft === null || detailsInvalid || saveDetails.isPending}
              onClick={() => saveDetails.mutate(detailsForm, { onSuccess: () => setDraft(null) })}
            >
              {saveDetails.isPending ? 'Saving…' : 'Save details'}
            </Button>
          </div>
        </Card>
        <p className="text-sm text-text-2">
          Want to change your headline, about or skills? <Link to="/profile/edit" className="font-medium text-primary-text hover:underline">Edit your profile</Link>.
        </p>
      </div>
    </div>
  )
}
