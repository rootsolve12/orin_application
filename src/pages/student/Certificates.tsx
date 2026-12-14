import { Award } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { OrinMark } from '@/components/Logo'
import { CardStack } from '@/components/motion/CardStack'
import { PageHeader } from '@/components/PageHeader'
import { Segmented } from '@/components/ui/segmented'
import { SkeletonCards } from '@/components/ui/skeleton'
import { useEventsByIds } from '@/features/events/api'
import { CERT_KIND_LABEL } from '@/features/profile/certificate'
import { useMyCertificates } from '@/features/profile/api'
import { formatDate } from '@/lib/dates'
import type { CertificateKind } from '@/lib/database.types'

type Filter = 'all' | CertificateKind
const BADGE: Partial<Record<CertificateKind, string>> = { winner: 'Winner', merit: 'Merit' }

export function Certificates() {
  const certs = useMyCertificates()
  const events = useEventsByIds(certs.data ? [...new Set(certs.data.map((c) => c.event_id))] : undefined)
  const [filter, setFilter] = useState<Filter>('all')
  const list = certs.data ?? []
  const count = (k: CertificateKind) => list.filter((c) => c.kind === k).length
  const shown = filter === 'all' ? list : list.filter((c) => c.kind === filter)
  const kinds = (['winner', 'merit', 'participation'] as const).filter((k) => count(k) > 0)

  return (
    <>
      <PageHeader overline="Profile" title="Certificates" description="Every certificate you’ve earned. Open one to download it, add it to LinkedIn or share its verification link." />
      {certs.data === undefined ? (
        <SkeletonCards count={3} />
      ) : list.length === 0 ? (
        <EmptyState icon={Award} title="No certificates yet" body="Certificates from events you take part in will appear here." />
      ) : (
        <>
          {kinds.length > 1 && (
            <Segmented
              label="Filter certificates"
              value={filter}
              onChange={setFilter}
              className="self-start"
              options={[
                { value: 'all', label: `All · ${list.length}` },
                ...kinds.map((k) => ({ value: k, label: `${k[0].toUpperCase()}${k.slice(1)} · ${count(k)}` })),
              ]}
            />
          )}
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((c) => (
              <li key={c.id}>
                <Link
                  to={`/certificates/${c.verification_code}`}
                  className="group block overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface transition-shadow hover:shadow-[var(--shadow-2)]"
                >
                  <div className="relative grid h-[150px] place-items-center bg-sunken">
                    <CardStack className="h-[104px] w-[62%]">
                      <div aria-hidden className="rounded-md bg-[#F1EAD3] shadow-[var(--shadow-1)]" />
                      <div aria-hidden className="rounded-md bg-[#F6F0DD] shadow-[var(--shadow-1)]" />
                      <div className="grid place-items-center rounded-md bg-[#FDFBF4] px-3 text-center shadow-[var(--shadow-1)]">
                        <div className="grid justify-items-center gap-1.5">
                          <OrinMark className="size-5" />
                          <span className="font-serif text-[15px] text-[#1B1830]">{CERT_KIND_LABEL[c.kind]}</span>
                          <span className="h-0.5 w-20 rounded bg-[#E9DFC2]" />
                        </div>
                      </div>
                    </CardStack>
                    {BADGE[c.kind] && (
                      <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-medium text-warning">
                        <Award className="size-3.5" aria-hidden /> {BADGE[c.kind]}
                      </span>
                    )}
                  </div>
                  <div className="p-4">
                    <h3 className="truncate font-semibold">{events.data?.get(c.event_id)?.title ?? 'Event'}</h3>
                    <p className="text-sm text-text-2">{c.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">Issued {formatDate(c.issued_at)}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
