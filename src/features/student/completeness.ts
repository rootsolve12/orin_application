import type { Profile } from '@/lib/database.types'

export type ProfileField = 'photo' | 'headline' | 'bio' | 'skills' | 'college' | 'department' | 'year'
export type ProfileItem = { id: ProfileField; label: string; done: boolean; to: string }

type CompletionProfile = Pick<Profile, 'avatar_url' | 'headline' | 'bio' | 'skills' | 'college_id' | 'department_id' | 'year_of_study'>

/** A photo counts only when the member uploaded one to our avatars bucket, not a sign-in provider's default or initial. */
export function hasUploadedPhoto(url: string | null | undefined, base = import.meta.env.VITE_SUPABASE_URL as string | undefined) {
  if (!url || !base) return false
  return url.startsWith(`${base.replace(/\/$/, '')}/storage/v1/object/public/avatars/`)
}

/**
 * How complete a student profile is, from the profile's own fields. Nothing here is estimated or invented.
 * Department counts only when the member's college has departments to pick from.
 */
export function getProfileCompletion(p: CompletionProfile | null | undefined, opts: { hasDepartments?: boolean } = {}) {
  const fields: Omit<ProfileItem, 'to'>[] = [
    { id: 'photo', label: 'Add a profile photo', done: hasUploadedPhoto(p?.avatar_url) },
    { id: 'headline', label: 'Write a headline', done: Boolean(p?.headline?.trim()) },
    { id: 'bio', label: 'Tell people about yourself', done: Boolean(p?.bio?.trim()) },
    { id: 'skills', label: 'List your skills', done: Boolean(p?.skills?.length) },
    { id: 'college', label: 'Choose your college', done: Boolean(p?.college_id) },
    ...(opts.hasDepartments ? [{ id: 'department' as const, label: 'Pick your department', done: Boolean(p?.department_id) }] : []),
    { id: 'year', label: 'Add your year of study', done: Boolean(p?.year_of_study) },
  ]
  const items: ProfileItem[] = fields.map((i) => ({ ...i, to: `/profile/edit#${i.id}` }))
  const completed = items.filter((i) => i.done).length
  return {
    items,
    completed,
    total: items.length,
    missing: items.filter((i) => !i.done),
    percent: Math.round((completed / items.length) * 100),
  }
}
