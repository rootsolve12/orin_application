import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Logo } from '@/components/Logo'
import { MIN_AGE, OPERATOR } from '@/lib/legal'

function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div data-shell="student" className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 py-5">
        <Link to="/">
          <Logo />
        </Link>
        <Link to="/sign-in" className="text-sm font-medium text-primary hover:underline">
          Sign in
        </Link>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-16">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p
          role="note"
          className="mt-3 rounded-[var(--radius-card)] border border-border bg-warning-soft px-3 py-2 text-sm"
        >
          Draft text. It has not been reviewed by a lawyer and must be replaced before launch.
        </p>
        <div className="mt-6 space-y-6 text-sm leading-relaxed text-muted-foreground">{children}</div>
      </main>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-1 text-base font-semibold text-foreground">{title}</h2>
      <div className="space-y-2">{children}</div>
    </section>
  )
}

export function Terms() {
  return (
    <LegalPage title="Terms of use">
      <Section title="Using Orin">
        <p>
          Orin lets colleges and universities host events and lets students take part in them. You must be at least{' '}
          {MIN_AGE} years old, give accurate details and keep your sign-in private.
        </p>
      </Section>
      <Section title="Your work">
        <p>
          You keep ownership of what you submit. You allow the organizers and judges of an event to view it so they can
          run and score that event.
        </p>
      </Section>
      <Section title="Conduct">
        <p>
          Do not cheat, copy others’ work, or harass anyone. Organizers and college administrators may remove content
          or accounts that break these rules, and platform administrators may suspend an account.
        </p>
      </Section>
      <Section title="Certificates">
        <p>
          Certificates can be verified with their code. A certificate may be revoked if it was issued in error or
          obtained unfairly. A revoked certificate stays visible as revoked on its verification page.
        </p>
      </Section>
      <Section title="Cost">
        <p>
          Joining Orin is free. Some events charge an entry fee, which is shown on the event page before you register.
          Events are run by organizers who set their own rules; read the event page before registering. See the <Link to="/refunds" className="underline">refund policy</Link>.
        </p>
      </Section>
      <Section title="Ending your account">
        <p>
          You can delete your account at any time from Settings, Privacy &amp; data. See the{' '}
          <Link to="/privacy" className="underline">privacy policy</Link> for what is removed.
        </p>
      </Section>
      <Section title="Contact">
        <p>
          Questions about these terms: see the <Link to="/contact" className="underline">contact page</Link>.
        </p>
      </Section>
    </LegalPage>
  )
}

export function Privacy() {
  return (
    <LegalPage title="Privacy policy">
      <Section title="What we collect">
        <p>
          Your name, email, college and department, your profile and portfolio details, what you submit to events,
          scores and feedback you receive, your registrations, teams, certificates, achievements, messages you post
          in teams and circles, and support tickets. We collect only what the features you use need.
        </p>
      </Section>
      <Section title="Who sees it">
        <p>
          Your college administrators, the organizers of events you join, and judges assigned to those events. Judges
          see entries without your name. Your public portfolio and certificate pages show only what you choose to
          share. Other signed-in members can find you by name, college or skill in People search and see your
          name, photo, headline, college and skills; set your portfolio to private to be left out.
        </p>
      </Section>
      <Section title="Services we use">
        <p>
          Orin stores data and handles sign-in with Supabase. Sign-in with Google is optional and handled by Google. Entry fees for paid events are collected by Razorpay; Orin never sees or stores your card, UPI or bank details, only whether a payment was received and its reference.
          Orin does not use advertising or analytics trackers, and does not sell personal data.
        </p>
      </Section>
      <Section title="How long we keep it">
        <p>
          Until you delete your account. Notifications and event views are kept only as long as they are useful to
          you and the organizers.
        </p>
      </Section>
      <Section title="Your choices">
        <p>
          In Settings, Privacy &amp; data you can download everything Orin holds about you, and delete your account.
          Deleting removes your registrations, certificates, achievements, notifications, saved items and portfolio.
          Posts and messages other people rely on stay, shown as “Deleted user”, with every personal detail removed.
          You can also edit your profile and portfolio visibility at any time, and ask for help from Help &amp;
          support.
        </p>
      </Section>
      <Section title="Children">
        <p>Orin is for people aged {MIN_AGE} and over. You confirm your age when you sign up.</p>
      </Section>
      <Section title="Contact">
        <p>
          See the <Link to="/contact" className="underline">contact page</Link>.
        </p>
      </Section>
    </LegalPage>
  )
}

export function Cookies() {
  return (
    <LegalPage title="Cookie policy">
      <Section title="What Orin stores in your browser">
        <p>
          Orin stores one thing in your browser: your sign-in session, so you stay signed in. It is needed for the
          service to work, so it does not need a consent choice. Orin sets no advertising, analytics or tracking
          cookies.
        </p>
      </Section>
      <Section title="Clearing it">
        <p>Sign out, or clear this site’s data in your browser, to remove it.</p>
      </Section>
    </LegalPage>
  )
}

export function Refunds() {
  return (
    <LegalPage title="Refund policy">
      <Section title="Payments">
        <p>
          Entry fees for paid events go through Razorpay for the event organizer. Whether a fee can be refunded is the
          organizer’s decision, so check the event page and ask the organizer before paying. If an organizer agrees to
          a refund, they record it in Orin and arrange the money with you directly.
        </p>
      </Section>
    </LegalPage>
  )
}

export function Contact() {
  return (
    <LegalPage title="Contact and business details">
      <Section title="Who runs this site">
        {OPERATOR.name ? (
          <p>
            {OPERATOR.name}
            {OPERATOR.address ? `, ${OPERATOR.address}` : ''}
          </p>
        ) : (
          <p>The operator’s legal name and address have not been set for this site yet.</p>
        )}
      </Section>
      <Section title="Reach us">
        {OPERATOR.email ? (
          <p>
            <a href={`mailto:${OPERATOR.email}`} className="underline">
              {OPERATOR.email}
            </a>
          </p>
        ) : (
          <p>
            Signed-in users can use <Link to="/support" className="underline">Help &amp; support</Link>.
          </p>
        )}
      </Section>
    </LegalPage>
  )
}
