import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useAuth } from '@/auth/useAuth'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { PortfolioView } from '@/features/profile/PortfolioView'
import { usePublicPortfolio, useSavePortfolioSettings } from '@/features/profile/api'
import { THEMES, VISIBILITY_LABEL, suggestUsername, usernameProblem } from '@/features/profile/portfolio'
import { Input, Label } from '@/components/ui/input'
import { usePageCrumb } from '@/layouts/crumbs'
import type { PortfolioTheme, PortfolioVisibility, PublicPortfolio } from '@/lib/database.types'
import { cn } from '@/lib/utils'

type Draft = {
  theme: PortfolioTheme
  visibility: PortfolioVisibility
  show_events: boolean
  show_skills: boolean
  show_certificates: boolean
  username: string
}

const fromPortfolio = (p: PublicPortfolio): Draft => ({
  username: p.settings.username ?? '',
  theme: p.settings.theme,
  visibility: p.settings.visibility,
  show_events: p.settings.show_events,
  show_skills: p.settings.show_skills,
  show_certificates: p.settings.show_certificates,
})

const SECTIONS = [
  { key: 'show_events', label: 'Featured work and event history' },
  { key: 'show_skills', label: 'Skills' },
  { key: 'show_certificates', label: 'Certificates' },
] as const

/** Portfolio look and sections, with a live preview. Name, headline, about and skills are edited in Edit profile. */
export function PortfolioEditor() {
  usePageCrumb('Customize')
  const { session, profile } = useAuth()
  const portfolio = usePublicPortfolio(session?.user.id)
  if (portfolio.isPending || !profile) return <Skeleton className="h-[640px] w-full" />
  if (!portfolio.data) return null
  return <Editor initial={fromPortfolio(portfolio.data)} data={portfolio.data} />
}

function Editor({ initial, data }: { initial: Draft; data: PublicPortfolio }) {
  const navigate = useNavigate()
  const { hash } = useLocation()
  // Offer a readable link from the name until the member picks one.
  const [draft, setDraft] = useState(() => ({ ...initial, username: initial.username || suggestUsername(data.full_name) }))
  const usernameError = draft.username ? usernameProblem(draft.username) : null
  useEffect(() => {
    if (hash === '#username') document.getElementById('pf-username')?.focus()
  }, [hash])
  const [device, setDevice] = useState<'desktop' | 'phone'>('desktop')
  const saveSettings = useSavePortfolioSettings()
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial) && !usernameError
  const saving = saveSettings.isPending
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }))

  const save = async () => {
    // A taken username shows a toast from the mutation; stay on the form so it can be changed.
    try {
      await saveSettings.mutateAsync({
      theme: draft.theme,
      visibility: draft.visibility,
      show_events: draft.show_events,
      show_skills: draft.show_skills,
      show_certificates: draft.show_certificates,
      username: draft.username || null,
      })
    } catch {
      return
    }
    navigate('/portfolio')
  }

  const preview: PublicPortfolio = {
    ...data,
    settings: { ...data.settings, ...draft, username: draft.username || null },
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[420px_1fr]">
      <form
        className="grid content-start gap-6 rounded-[var(--radius-card)] border border-border bg-surface p-6"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold">Customize portfolio</h1>
          <span className="text-[13px] text-text-2">{dirty ? 'Unsaved changes' : 'Saved'}</span>
        </div>

        <p className="rounded-lg bg-sunken px-3.5 py-3 text-sm text-text-2">
          Name, headline, about and skills live in <Link to="/profile/edit" className="font-medium text-primary-text hover:underline">Edit profile</Link>.
        </p>

        <div className="grid gap-1.5">
          <Label htmlFor="pf-username">Portfolio link</Label>
          <div className="flex items-center rounded-lg border border-border bg-surface focus-within:border-primary">
            <span className="pl-3 text-sm text-text-2">{window.location.host}/p/</span>
            <Input
              id="pf-username"
              value={draft.username}
              maxLength={30}
              aria-invalid={Boolean(usernameError)}
              aria-describedby="pf-username-help"
              className="border-0 pl-0.5 shadow-none focus-visible:shadow-none"
              onChange={(e) => set('username', e.target.value.toLowerCase().replace(/\s+/g, '-'))}
            />
          </div>
          <p id="pf-username-help" className={cn('text-xs', usernameError ? 'text-danger' : 'text-text-2')}>
            {usernameError ?? 'Old links with your member id keep working and open this one.'}
          </p>
        </div>

        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">Sections</legend>
          {SECTIONS.map((s) => (
            <label key={s.key} className="flex items-center justify-between rounded-lg border border-border px-3.5 py-3 text-sm">
              {s.label}
              <Switch checked={draft[s.key]} onCheckedChange={(c) => set(s.key, c)} />
            </label>
          ))}
        </fieldset>

        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">Theme</legend>
          <div className="flex gap-3">
            {(Object.keys(THEMES) as PortfolioTheme[]).map((t) => (
              <button
                key={t}
                type="button"
                aria-label={THEMES[t].label}
                aria-pressed={draft.theme === t}
                onClick={() => set('theme', t)}
                className={cn('size-9 rounded-full ring-offset-2 ring-offset-surface outline-none focus-visible:ring-2 focus-visible:ring-ring', draft.theme === t && 'ring-2 ring-primary')}
                style={{ background: THEMES[t].swatch }}
              />
            ))}
          </div>
        </fieldset>

        <div className="grid gap-2">
          <span className="text-sm font-medium">Visibility</span>
          <Segmented
            label="Visibility"
            value={draft.visibility}
            onChange={(v) => set('visibility', v)}
            options={(Object.keys(VISIBILITY_LABEL) as PortfolioVisibility[]).map((v) => ({ value: v, label: VISIBILITY_LABEL[v].label }))}
          />
          <p className="text-xs text-text-2">{VISIBILITY_LABEL[draft.visibility].help}</p>
        </div>

        <div className="flex gap-2">
          <Button type="submit" disabled={!dirty || saving || Boolean(usernameError)}>
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
          <Button type="button" variant="ghost" onClick={() => navigate('/portfolio')}>
            Cancel
          </Button>
        </div>
      </form>

      <div className="grid content-start gap-4 rounded-[var(--radius-card)] bg-surface-3 p-5 lg:sticky lg:top-20">
        <div className="flex items-center justify-between">
          <span className="text-sm text-text-2">Live preview</span>
          <Segmented
            label="Preview size"
            value={device}
            onChange={setDevice}
            options={[
              { value: 'desktop', label: 'Desktop' },
              { value: 'phone', label: 'Phone' },
            ]}
          />
        </div>
        <div className={cn('pointer-events-none mx-auto w-full', device === 'phone' && 'max-w-[390px]')} aria-hidden>
          <PortfolioView data={preview} compact />
        </div>
      </div>
    </div>
  )
}
