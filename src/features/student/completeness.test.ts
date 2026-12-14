import { describe, expect, it } from 'vitest'
import { getProfileCompletion, hasUploadedPhoto } from './completeness'

const base = { avatar_url: null, headline: null, bio: null, skills: [], college_id: null, department_id: null, year_of_study: null }

describe('getProfileCompletion', () => {
  it('is zero for no profile', () => {
    expect(getProfileCompletion(null).percent).toBe(0)
  })
  it('counts only filled fields and lists the missing ones with a link to each field', () => {
    const r = getProfileCompletion({ ...base, headline: 'Builder', bio: '  ', skills: ['React'], college_id: 'c1' })
    expect(r.completed).toBe(3)
    expect(r.total).toBe(6)
    expect(r.missing.map((m) => m.id)).toEqual(['photo', 'bio', 'year'])
    expect(r.missing[1].to).toBe('/profile/edit#bio')
  })
  it('asks for a department only when the college has some', () => {
    expect(getProfileCompletion(base, { hasDepartments: true }).total).toBe(7)
  })
})

describe('hasUploadedPhoto', () => {
  it('counts our uploads, not provider defaults', () => {
    const base = 'https://x.supabase.co'
    expect(hasUploadedPhoto('https://x.supabase.co/storage/v1/object/public/avatars/u/avatar-1.jpg', base)).toBe(true)
    expect(hasUploadedPhoto('https://evil.example/x.supabase.co/storage/v1/object/public/avatars/u.jpg', base)).toBe(false)
    expect(hasUploadedPhoto('https://lh3.googleusercontent.com/a/abc=s96-c', base)).toBe(false)
    expect(hasUploadedPhoto(null, base)).toBe(false)
  })
})
