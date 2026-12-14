import type { ProfileDetails } from '@/lib/database.types'
import { parseSkills } from './years'

/** The form's working copy: every field is text so an empty box means "not given". */
export type DetailsForm = {
  phone: string
  rollNumber: string
  course: string
  graduationYear: string
  city: string
  githubUrl: string
  linkedinUrl: string
  interests: string
}

export const EMPTY_DETAILS: DetailsForm = {
  phone: '',
  rollNumber: '',
  course: '',
  graduationYear: '',
  city: '',
  githubUrl: '',
  linkedinUrl: '',
  interests: '',
}

export function formFromDetails(d: ProfileDetails | null | undefined): DetailsForm {
  if (!d) return EMPTY_DETAILS
  return {
    phone: d.phone ?? '',
    rollNumber: d.roll_number ?? '',
    course: d.course ?? '',
    graduationYear: d.graduation_year ? String(d.graduation_year) : '',
    city: d.city ?? '',
    githubUrl: d.github_url ?? '',
    linkedinUrl: d.linkedin_url ?? '',
    interests: d.interests.join(', '),
  }
}

const PHONE = /^[0-9+() -]{7,20}$/

/** Error text per field, empty when the form can be saved. Every field is optional. */
export function validateDetails(f: DetailsForm, now = new Date()): Partial<Record<keyof DetailsForm, string>> {
  const e: Partial<Record<keyof DetailsForm, string>> = {}
  if (f.phone.trim() && !PHONE.test(f.phone.trim())) e.phone = 'Use digits, spaces, + or - (7 to 20 characters)'
  if (f.course.trim() && (f.course.trim().length < 2 || f.course.trim().length > 80)) e.course = 'Use 2 to 80 characters'
  if (f.city.trim() && (f.city.trim().length < 2 || f.city.trim().length > 80)) e.city = 'Use 2 to 80 characters'
  if (f.rollNumber.trim().length > 40) e.rollNumber = 'Use at most 40 characters'
  if (f.graduationYear.trim()) {
    const y = Number(f.graduationYear)
    if (!Number.isInteger(y) || y < now.getFullYear() - 10 || y > now.getFullYear() + 10) e.graduationYear = 'Enter a year such as 2027'
  }
  for (const key of ['githubUrl', 'linkedinUrl'] as const) {
    const v = f[key].trim()
    if (v && (!/^https:\/\//.test(v) || v.length > 200)) e[key] = 'Paste the full link, starting with https://'
  }
  return e
}

/** Row to save: blank fields become null, interests are trimmed and capped at 10. */
export function detailsPayload(f: DetailsForm) {
  const text = (v: string) => v.trim() || null
  return {
    phone: text(f.phone),
    roll_number: text(f.rollNumber),
    course: text(f.course),
    graduation_year: f.graduationYear.trim() ? Number(f.graduationYear) : null,
    city: text(f.city),
    github_url: text(f.githubUrl),
    linkedin_url: text(f.linkedinUrl),
    interests: parseSkills(f.interests).slice(0, 10),
  }
}

export const hasAnyDetail = (f: DetailsForm) => Object.values(f).some((v) => v.trim())
