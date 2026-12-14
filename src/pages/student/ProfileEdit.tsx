import imageCompression from 'browser-image-compression'
import { Camera, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { CollegeChanger } from '@/features/colleges/CollegeChanger'
import { Avatar } from '@/features/profile/Avatar'
import { uploadAvatar, useDepartments, useUpdateProfile } from '@/features/profile/api'
import { YEAR_OPTIONS } from '@/features/profile/years'
import { usePageCrumb } from '@/layouts/crumbs'
import type { YearOfStudy } from '@/lib/database.types'

/** Edit profile: who you are, what you do and where you study. The portfolio look is edited separately. */
/** Profile completion links land here as /profile/edit#<field>; each maps to the control to focus. */
const FIELD_TARGET: Record<string, string> = {
  photo: 'pe-photo',
  headline: 'pe-headline',
  bio: 'pe-bio',
  skills: 'pe-skill',
  college: 'pe-college',
  department: 'pe-dept',
  year: 'pe-year',
}

export function ProfileEdit() {
  usePageCrumb('Edit')
  const { profile } = useAuth()
  if (!profile) return <Skeleton className="h-96 w-full" />
  return <Form key={profile.id} />
}

function Form() {
  const { profile, session } = useAuth()
  const navigate = useNavigate()
  const update = useUpdateProfile()
  const departments = useDepartments(profile?.college_id)
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [name, setName] = useState(profile?.full_name ?? '')
  const [headline, setHeadline] = useState(profile?.headline ?? '')
  const [bio, setBio] = useState(profile?.bio ?? '')
  const [skills, setSkills] = useState<string[]>(profile?.skills ?? [])
  const [skill, setSkill] = useState('')
  const [department, setDepartment] = useState(profile?.department_id ?? '')
  const [year, setYear] = useState<string>(profile?.year_of_study ?? '')
  const nameError = name.trim().length < 2 ? 'Enter your name' : undefined
  const { hash } = useLocation()
  const target = FIELD_TARGET[hash.slice(1)]
  const deptReady = departments.isSuccess
  // Focus the linked field once; the department list loads late, so wait for it, but never pull focus back later.
  const focused = useRef<string | null>(null)
  useEffect(() => {
    const el = target && focused.current !== target ? document.getElementById(target) : null
    if (!el) return
    focused.current = target
    el.scrollIntoView({ block: 'center' })
    el.focus({ preventScroll: true })
  }, [target, deptReady])

  const addSkill = () => {
    const s = skill.trim()
    if (s && !skills.some((x) => x.toLowerCase() === s.toLowerCase()) && skills.length < 20) setSkills([...skills, s])
    setSkill('')
  }

  async function onAvatar(file: File | undefined) {
    if (!file || !session) return
    setUploading(true)
    try {
      const small = await imageCompression(file, { maxSizeMB: 0.4, maxWidthOrHeight: 512, useWebWorker: true })
      update.mutate({ avatar_url: await uploadAvatar(session.user.id, small) })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="grid max-w-3xl gap-6">
      <PageHeader overline="You" title="Edit profile" description="This is what appears on your profile and portfolio." />
      <form
        className="grid gap-6"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          if (nameError) return
          update.mutate(
            {
              full_name: name.trim(),
              headline: headline.trim() || null,
              bio: bio.trim() || null,
              skills,
              department_id: department || null,
              year_of_study: (year || null) as YearOfStudy | null,
            },
            { onSuccess: () => navigate('/profile') },
          )
        }}
      >
        <Card className="grid gap-5 p-6">
          <div className="flex items-center gap-4">
            <Avatar name={name} url={profile?.avatar_url} className="size-20 text-2xl" />
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void onAvatar(e.target.files?.[0])} />
            <Button id="pe-photo" type="button" variant="secondary" size="sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
              <Camera /> {uploading ? 'Uploading…' : 'Change photo'}
            </Button>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="pe-name">Name</Label>
            <Input id="pe-name" maxLength={120} value={name} aria-invalid={Boolean(nameError)} onChange={(e) => setName(e.target.value)} />
            {nameError && <p className="text-xs text-danger">{nameError}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="pe-headline">Headline</Label>
            <Input id="pe-headline" maxLength={160} value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="e.g. Final-year CSE student building campus tools" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="pe-bio">About</Label>
            <Textarea id="pe-bio" rows={5} maxLength={2000} value={bio} onChange={(e) => setBio(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="pe-skill">Skills</Label>
            {skills.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {skills.map((s) => (
                  <span key={s} className="flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary-text">
                    {s}
                    <button type="button" aria-label={`Remove ${s}`} onClick={() => setSkills(skills.filter((x) => x !== s))}>
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <Input
                id="pe-skill"
                value={skill}
                placeholder="Add a skill and press Enter"
                onChange={(e) => setSkill(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addSkill()
                  }
                }}
              />
              <Button type="button" variant="secondary" onClick={addSkill}>
                Add
              </Button>
            </div>
            <p className="text-xs text-text-2">Skills turn verified on your profile when you earn certificates from events that exercise them.</p>
          </div>
        </Card>

        <Card className="grid gap-5 p-6">
          <h2 className="text-base font-semibold">Where you study</h2>
          <div id="pe-college" tabIndex={-1} className="rounded-lg outline-none focus-visible:shadow-[0_0_0_3px_var(--ring)]">
            <CollegeChanger />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {departments.data && departments.data.length > 0 && (
              <div className="grid gap-1.5">
                <Label htmlFor="pe-dept">Department</Label>
                <Select id="pe-dept" value={department} onChange={(e) => setDepartment(e.target.value)}>
                  <option value="">Not set</option>
                  {departments.data.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            <div className="grid gap-1.5">
              <Label htmlFor="pe-year">Year of study</Label>
              <Select id="pe-year" value={year} onChange={(e) => setYear(e.target.value)}>
                <option value="">Not set</option>
                {YEAR_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <p className="text-xs text-text-2">
            Phone, roll number and course are private details; edit them in <Link to="/settings/account" className="font-medium text-primary-text hover:underline">account settings</Link>.
          </p>
        </Card>

        <div className="flex gap-2">
          <Button type="submit" disabled={Boolean(nameError) || update.isPending}>
            {update.isPending ? 'Saving…' : 'Save profile'}
          </Button>
          <Button type="button" variant="ghost" onClick={() => navigate('/profile')}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  )
}
