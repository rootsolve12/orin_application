import { BriefcaseBusiness, Download, Link2, Printer, SearchX } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useParams } from 'react-router'
import { confetti } from '@/components/motion/confetti'
import { toast } from 'sonner'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { CertificateDocument } from '@/features/profile/CertificateDocument'
import { openCertificateFile, useCertificateStyle, useMyCertificates, useVerifyCertificate } from '@/features/profile/api'
import { usePageCrumb } from '@/layouts/crumbs'
import { formatDate } from '@/lib/dates'
import type { CertificateDetails } from '@/lib/database.types'

/** LinkedIn's public "Add license or certification" link, pre-filled. */
function linkedInUrl(c: CertificateDetails, verifyUrl: string) {
  const issued = new Date(c.issued_at)
  const q = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: `${c.title} · ${c.event_title}`,
    organizationName: c.college,
    issueYear: String(issued.getFullYear()),
    issueMonth: String(issued.getMonth() + 1),
    certUrl: verifyUrl,
    certId: c.verification_code,
  })
  return `https://www.linkedin.com/profile/add?${q}`
}

export function CertificateDetail() {
  const { code } = useParams()
  const cert = useVerifyCertificate(code)
  const style = useCertificateStyle(cert.data?.event_id)
  const mine = useMyCertificates()
  const c = cert.data
  usePageCrumb(c ? `${c.event_title} · ${c.title}` : 'Certificate')
  const code2 = c?.verification_code
  const kind = c?.kind
  useEffect(() => {
    // A winner or merit certificate earns one burst per browser session.
    if (!code2 || (kind !== 'winner' && kind !== 'merit') || sessionStorage.getItem(`confetti:${code2}`)) return
    sessionStorage.setItem(`confetti:${code2}`, '1')
    confetti()
  }, [code2, kind])

  if (cert.isPending) return <Skeleton className="h-[560px] w-full" />
  if (!c)
    return (
      <EmptyState
        icon={SearchX}
        title="We couldn’t find that certificate"
        action={
          <Button asChild variant="secondary">
            <Link to="/certificates">Back to certificates</Link>
          </Button>
        }
      />
    )

  const verifyUrl = `${window.location.origin}/verify/${c.verification_code}`
  const file = mine.data?.find((m) => m.verification_code === c.verification_code)?.file_path

  const copy = async () => {
    await navigator.clipboard.writeText(verifyUrl)
    toast.success('Verification link copied')
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="rounded-2xl bg-sunken p-4 sm:p-8">
        <CertificateDocument cert={c} verifyUrl={verifyUrl} style={style.data} />
      </div>
      <div className="grid gap-3">
        <div className="rounded-[var(--radius-card)] border border-border bg-surface p-5">
          <div className="flex items-center gap-2 text-[13px]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2 py-0.5 font-medium text-success">
              <span className="size-1.5 rounded-full bg-success" /> Valid
            </span>
            <span className="text-text-2">Issued {formatDate(c.issued_at)}</span>
          </div>
          <h1 className="mt-3 text-lg font-semibold">
            {c.event_title} · {c.title}
          </h1>
          <dl className="mt-3 grid gap-2.5 text-[13.5px]">
            {[
              ['Issuer', c.issuer ?? 'Event organizers'],
              ['Endorsed by', c.college],
              ['Credential ID', c.verification_code],
              ...(c.event_category ? [['Category', c.event_category]] : []),
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-text-2">{k}</dt>
                <dd className={k === 'Credential ID' ? 'font-mono' : 'text-right'}>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        {file ? (
          <Button onClick={() => void openCertificateFile(file)}>
            <Download /> Download PDF
          </Button>
        ) : (
          <Button onClick={() => window.print()}>
            <Printer /> Save as PDF
          </Button>
        )}
        <Button asChild variant="secondary">
          <a href={linkedInUrl(c, verifyUrl)} target="_blank" rel="noopener noreferrer">
            <BriefcaseBusiness /> Add to LinkedIn
          </a>
        </Button>
        <Button variant="secondary" onClick={() => void copy()}>
          <Link2 /> Copy verification link
        </Button>
        <Link to={`/events/${c.event_id}`} className="text-center text-[13px] text-text-2 hover:text-foreground">
          Open the event
        </Link>
      </div>
    </div>
  )
}
