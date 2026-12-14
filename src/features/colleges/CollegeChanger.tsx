import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '@/auth/useAuth'
import { Button } from '@/components/ui/button'
import { ClearableSearch } from '@/components/motion/ClearableSearch'
import { Label, Select } from '@/components/ui/input'
import { useColleges } from '@/features/events/api'
import { useChangeCollege } from '@/features/profile/api'
import { filterColleges } from './search'

/** Shows the member's college and, for students, lets them search the list and switch. */
export function CollegeChanger() {
  const { profile } = useAuth()
  const colleges = useColleges()
  const change = useChangeCollege()
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState('')
  const [open, setOpen] = useState(false)
  const current = profile?.college_id ? colleges.data?.get(profile.college_id) : undefined
  const list = [...(colleges.data?.values() ?? [])].map((c) => ({ id: c.id, name: c.name, city: c.city }))
  const options = filterColleges(list, query, picked || undefined)
  const canChange = profile?.role === 'student'

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs text-text-2">College</div>
          <div className="text-sm font-medium">{current ? [current.name, current.city].filter(Boolean).join(', ') : 'Not set'}</div>
        </div>
        {canChange && !open && (
          <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)}>
            {current ? 'Change college' : 'Choose college'}
          </Button>
        )}
      </div>
      {!canChange && <p className="text-xs text-text-2">Organizers and college admins keep their college. <Link to="/support" className="font-medium text-primary-text hover:underline">Ask support</Link> to change it.</p>}
      {canChange && open && (
        <div className="grid gap-2 rounded-xl border border-border bg-sunken p-3">
          <Label htmlFor="college-search">Search colleges</Label>
          <ClearableSearch id="college-search" value={query} onValueChange={setQuery} placeholder="Type to search, for example Saveetha, SRM or IIT Madras" />
          <Select aria-label="College" value={picked} onChange={(e) => setPicked(e.target.value)}>
            <option value="">{options.length ? 'Select your college' : 'No match. Try fewer words.'}</option>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.city ? ` · ${c.city}` : ''}
              </option>
            ))}
          </Select>
          <p className="text-xs text-text-2">
            Your department resets when you change college.{' '}
            <Link to="/support" className="font-medium text-primary-text hover:underline">My college isn’t listed</Link>
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              disabled={!picked || picked === profile?.college_id || change.isPending}
              onClick={() => change.mutate(picked, { onSuccess: () => { setOpen(false); setPicked(''); setQuery('') } })}
            >
              {change.isPending ? 'Saving…' : 'Save college'}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
