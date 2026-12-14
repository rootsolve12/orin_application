import { useState, type FormEvent } from 'react'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useCollege, useUpdateCollege } from '@/features/college/api'
import type { College } from '@/lib/database.types'

function Form({ college }: { college: College }) {
  const save = useUpdateCollege()
  const [name, setName] = useState(college.name)
  const [city, setCity] = useState(college.city ?? '')
  const [logo, setLogo] = useState(college.logo_url ?? '')
  function submit(e: FormEvent) {
    e.preventDefault()
    save.mutate({ name, city, logo_url: logo })
  }
  return (
    <form onSubmit={submit} className="grid max-w-xl gap-4 rounded-lg border bg-card p-5">
      <div className="grid gap-1.5">
        <Label htmlFor="cn">Institution name</Label>
        <Input id="cn" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={160} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="cc">City</Label>
        <Input id="cc" value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="cl">Logo URL</Label>
        <Input id="cl" type="url" value={logo} onChange={(e) => setLogo(e.target.value)} placeholder="https://" />
      </div>
      <p className="text-[12px] text-muted-foreground">Status ({college.status}) and the public address are managed by the platform team.</p>
      <Button type="submit" className="self-start" disabled={save.isPending}>Save changes</Button>
    </form>
  )
}

/** Institution profile and settings (atlas INS-02W, INS-17W). */
export function CollegeSettings() {
  const college = useCollege()
  return (
    <div className="grid gap-5">
      <PageHeader overline="Institution" title="Institution profile" description="How your college appears across Orin." />
      {college.data ? <Form college={college.data} /> : <Skeleton className="h-48 max-w-xl" />}
    </div>
  )
}
