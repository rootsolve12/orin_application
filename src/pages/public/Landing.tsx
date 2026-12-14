import { ArrowRight, ClipboardText, Certificate, ListChecks, Plus, QrCode, Scales } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { BENEFITS, FAQ, NAV_LINKS, PROBLEM, PROOF, ROLES, STEPS, type Benefit } from '@/features/landing/content'
import { StaffLink } from '@/components/StaffLink'
import { Reveal } from '@/features/landing/motion'
import '@/features/landing/landing.css'

const YEAR = new Date().getFullYear()
const WRAP = 'mx-auto w-full max-w-6xl px-4 md:px-6'

const ICONS: Record<Benefit['icon'], typeof QrCode> = {
  register: ClipboardText,
  rounds: ListChecks,
  judging: Scales,
  checkin: QrCode,
  certificates: Certificate,
}

function Mark() {
  return (
    <svg viewBox="0 0 32 32" width="24" height="24" aria-hidden>
      <circle cx="16" cy="16" r="11" fill="none" stroke="var(--text)" strokeWidth="4.2" />
      <circle cx="25.2" cy="7.2" r="4.4" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />
    </svg>
  )
}

function CreateAccount({ size = 'lg' }: { size?: 'lg' | 'md' | 'sm' }) {
  return (
    <Link to="/sign-up" className={`btn btn-primary button-${size}`}>
      Create your account <ArrowRight weight="bold" aria-hidden className="m-arrow" />
    </Link>
  )
}

function Nav() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const links = [...NAV_LINKS.map((l) => ({ ...l, to: false })), { href: '/sign-in', label: 'Sign in', to: true }]
  return (
    <>
      <header className={`nav ${open ? 'menu-open' : ''}`}>
        <Link to="/" aria-current="page" aria-label="Orin home" className="flex items-center gap-2 px-2 py-1">
          <Mark />
          <span className="heading-6">orin</span>
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-6 md:flex">
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={l.href} className="link body-5">
              {l.label}
            </a>
          ))}
          <Link to="/sign-in" className="link body-5">
            Sign in
          </Link>
        </nav>
        <span className="hidden md:inline-flex">
          <CreateAccount size="sm" />
        </span>
        <span className="md:hidden">
          <button
            type="button"
            className="btn btn-ghost"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((v) => !v)}
          >
            <span className="menu-bars" aria-hidden>
              <span />
              <span />
            </span>
          </button>
        </span>
      </header>
      <div id="mobile-menu" className={`mobile-panel md:hidden ${open ? 'open' : ''}`} aria-hidden={!open}>
        <nav aria-label="Mobile" className="flex h-full flex-col justify-center gap-6 px-6">
          {links.map((l, i) => {
            const style = { transitionDelay: open ? `${Math.min(i * 60, 400)}ms` : '0ms' }
            return l.to ? (
              <Link key={l.href} to={l.href} className="mobile-link heading-4" style={style} tabIndex={open ? 0 : -1}>
                {l.label}
              </Link>
            ) : (
              <a key={l.href} href={l.href} className="mobile-link heading-4" style={style} tabIndex={open ? 0 : -1} onClick={() => setOpen(false)}>
                {l.label}
              </a>
            )
          })}
          <div className="mobile-link" style={{ transitionDelay: open ? `${Math.min(links.length * 60, 400)}ms` : '0ms' }}>
            <CreateAccount size="lg" />
          </div>
        </nav>
      </div>
    </>
  )
}

/** A drawn example of an event's rounds. Sample data, labelled as such. */
function EventPreview() {
  const rounds = [
    { name: 'Idea submission', state: 'Closed', tone: 'var(--muted)' },
    { name: 'Working prototype', state: 'Open', tone: 'var(--accent)' },
    { name: 'Final pitch', state: 'Not started', tone: 'var(--muted)' },
  ]
  return (
    <figure className="mx-auto mt-16 w-full max-w-4xl">
      <div className="card p-2" role="img" aria-label="Example of an event page with three rounds, drawn with sample data">
        <div className="rounded-lg p-6" style={{ background: 'var(--surface-2)' }}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="caption-4 muted">Example event</p>
              <p className="heading-5">Campus Build Week</p>
            </div>
            <span className="caption-4 rounded-lg px-3 py-1" style={{ background: 'var(--surface-3)', border: '1px solid var(--line)' }}>
              Registration open
            </span>
          </div>
          <ul className="mt-6 flex flex-col gap-3">
            {rounds.map((r, i) => (
              <li key={r.name} className="flex items-center justify-between gap-4 p-4" style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8 }}>
                <span className="flex items-center gap-3">
                  <span className="caption-1 flex size-8 items-center justify-center rounded-lg" style={{ background: 'var(--surface-3)' }}>
                    {i + 1}
                  </span>
                  <span className="title-3">{r.name}</span>
                </span>
                <span className="caption-1" style={{ color: r.tone }}>
                  {r.state}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-6 grid grid-cols-3 gap-3 text-center">
            {[
              ['Registered', '128'],
              ['Entries in', '47'],
              ['Judges', '6'],
            ].map(([k, v]) => (
              <div key={k} className="p-3" style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8 }}>
                <p className="heading-5">{v}</p>
                <p className="caption-4 muted">{k}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
      <figcaption className="caption-5 muted mt-3 text-center">Illustration with sample data.</figcaption>
    </figure>
  )
}

export function Landing() {
  return (
    <div className="landing">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 btn btn-primary button-sm">
        Skip to content
      </a>
      <Nav />

      <main id="main">
        {/* Hero */}
        <section className={`${WRAP} pt-24 pb-24`}>
          <div className="mt-12 text-center">
            <h1 className="heading-1 hero-title hero-measure">
              <span className="block">College events,</span>
              <span className="block">from sign-up to certificate</span>
            </h1>
            <p className="body-3 muted hero-measure mt-6" style={{ fontSize: '1.125rem', lineHeight: '1.75rem' }}>
              A college posts an event on Orin, students register, each round runs on its own deadline, judges score entries without seeing names, and certificates can be verified online.
            </p>
            <div className="mt-8 flex justify-center">
              <CreateAccount size="lg" />
            </div>
            
          </div>
          <EventPreview />
        </section>

        {/* Who uses it */}
        <section className={`${WRAP} py-16`} aria-label="Who Orin is for">
          <Reveal>
            <h2 className="heading-3 max-w-2xl">Three roles, one event</h2>
          </Reveal>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {ROLES.map((r) => (
              <Reveal key={r.title}>
                <div className="card h-full p-6">
                  <h3 className="heading-6">{r.title}</h3>
                  <p className="body-6 muted mt-2">{r.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Problem to solution */}
        <section className={`${WRAP} py-16`}>
          <Reveal className="mx-auto max-w-3xl">
            <h2 className="heading-3">{PROBLEM.heading}</h2>
            <div className="mt-8 grid gap-6 md:grid-cols-2">
              <div className="card p-6">
                <p className="caption-1 muted">Today</p>
                <p className="body-3 mt-2">{PROBLEM.before}</p>
              </div>
              <div className="card p-6">
                <p className="caption-1" style={{ color: 'var(--accent)' }}>
                  With Orin
                </p>
                <p className="body-3 mt-2">{PROBLEM.after}</p>
              </div>
            </div>
          </Reveal>
        </section>

        {/* Benefits */}
        <section id="benefits" className={`${WRAP} py-16`}>
          <Reveal>
            <h2 className="heading-3 max-w-2xl">What Orin handles</h2>
          </Reveal>
          <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-6">
            {BENEFITS.map((b, i) => {
              const Icon = ICONS[b.icon]
              return (
                <Reveal key={b.title} className={`${i < 2 ? 'lg:col-span-3' : 'lg:col-span-2'}`}>
                  <article className="card card-hover h-full p-6">
                    <span className="flex size-10 items-center justify-center rounded-lg" style={{ background: 'var(--surface-3)' }}>
                      <Icon size={24} aria-hidden />
                    </span>
                    <h3 className="heading-6 mt-6">{b.title}</h3>
                    <p className="body-6 muted mt-2">{b.body}</p>
                    <p className="caption-4 mt-4" style={{ color: 'var(--accent)' }}>
                      {b.detail}
                    </p>
                  </article>
                </Reveal>
              )
            })}
          </div>
        </section>

        {/* How it works */}
        <section id="how" className={`${WRAP} py-16`}>
          <Reveal>
            <h2 className="heading-3">How it works</h2>
          </Reveal>
          <ol className="mt-12 grid gap-6 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <Reveal as="li" key={s.title}>
                <div className="card h-full p-6">
                  <span className="caption-1 flex size-8 items-center justify-center rounded-lg" style={{ background: 'var(--surface-3)' }}>
                    {i + 1}
                  </span>
                  <h3 className="heading-6 mt-4">{s.title}</h3>
                  <p className="body-6 muted mt-2">{s.body}</p>
                </div>
              </Reveal>
            ))}
          </ol>
        </section>

        {/* Proof */}
        <section className={`${WRAP} py-16`}>
          <Reveal>
            <h2 className="heading-3 max-w-2xl">How it treats your data</h2>
          </Reveal>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {PROOF.map((p) => (
              <Reveal key={p.title}>
                <div className="card h-full p-6">
                  <h3 className="title-2">{p.title}</h3>
                  <p className="body-6 muted mt-2">{p.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className={`${WRAP} py-16`}>
          <Reveal className="mx-auto max-w-3xl">
            <h2 className="heading-3">Questions</h2>
            <div className="mt-8 flex flex-col gap-3">
              {FAQ.map((f) => (
                <details key={f.q} className="card p-4">
                  <summary className="flex items-center justify-between gap-4">
                    <span className="title-3">{f.q}</span>
                    <Plus className="faq-icon shrink-0" size={20} aria-hidden />
                  </summary>
                  <p className="body-6 muted mt-3">{f.a}</p>
                </details>
              ))}
            </div>
          </Reveal>
        </section>

        {/* Final CTA with risk reversal */}
        <section className={`${WRAP} py-24`}>
          <Reveal className="card p-8 text-center md:p-12">
            <h2 className="heading-3 hero-measure">Set up your first event</h2>
            <p className="body-3 muted hero-measure mt-4">No payment details are asked for. You can delete your account at any time from Settings.</p>
            <div className="mt-8 flex justify-center">
              <CreateAccount size="lg" />
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="py-12" style={{ borderTop: '1px solid var(--line)' }}>
        <div className={`${WRAP} flex flex-col gap-6 md:flex-row md:items-center md:justify-between`}>
          <span className="flex items-center gap-2">
            <Mark />
            <span className="heading-6">orin</span>
          </span>
          <nav aria-label="Legal" className="flex flex-wrap gap-x-6 gap-y-2">
            {[
              ['/terms', 'Terms'],
              ['/privacy', 'Privacy'],
              ['/cookies', 'Cookies'],
              ['/refunds', 'Refunds'],
              ['/trust', 'Trust and status'],
              ['/contact', 'Contact'],
              ['/sign-in', 'Sign in'],
            ].map(([to, label]) => (
              <Link key={to} to={to} className="link body-5">
                {label}
              </Link>
            ))}
            <StaffLink className="link body-5" />
          </nav>
          <p className="caption-2 muted">Chennai, India · © {YEAR} Orin</p>
        </div>
      </footer>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
          }),
        }}
      />
    </div>
  )
}
