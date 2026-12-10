import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, GraduationCap, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import './Landing.css';

const PLATFORM_SLIDES = [
  {
    eyebrow: '01 · Student Discovery',
    title: 'Find competitions aligned with your skills',
    description: 'Search hackathons, workshops, and coding sprints with instant side-by-side comparisons and personalized skill-match insights.',
    highlights: ['Skill-matched recommendations', 'Side-by-side Compare matrix', 'One-tap saved shortlist'],
    role: 'participant',
    cta: 'Preview Student Demo',
  },
  {
    eyebrow: '02 · Multi-Round Teams & Submissions',
    title: 'Collaborate inside structured live rounds',
    description: 'Create invite-code teams, chat with teammates, upload project deliverables with versioned drafts, and present QR attendance passes.',
    highlights: ['Invite-code team workspaces', 'Locked submission snapshots', 'QR pass check-in readiness'],
    role: 'participant',
    cta: 'Open Team & Rounds Demo',
  },
  {
    eyebrow: '03 · Organizer Command Center',
    title: 'Run events from draft setup through results',
    description: 'Screen registrants, manage capacity & waitlists, assign judges, publish pinned announcements, and bulk-issue verified credentials.',
    highlights: ['Automated capacity & waitlists', 'Live applicant screening CSV', 'Bulk PDF credential issuance'],
    role: 'organizer',
    cta: 'Preview Organizer Demo',
  },
  {
    eyebrow: '04 · Evaluator Studio',
    title: 'Score teams fairly with blind 6-axis rubrics',
    description: 'Review assigned prototypes across Innovation, Technical Depth, Problem Solving, Feasibility, Impact, and Presentation with conflict guards.',
    highlights: ['60-point weighted evaluation', 'Shortlist curation flags', 'Conflict-of-interest reporting'],
    role: 'evaluator',
    cta: 'Preview Evaluator Demo',
  },
  {
    eyebrow: '05 · Campus & Root Governance',
    title: 'Verified institution trust at platform scale',
    description: 'College Admins approve campus organizers while Super Admins moderate flagged events, review support tickets, and audit role changes.',
    highlights: ['Institutional organizer verification', 'Flagged event triage', 'Immutable governance audit logs'],
    role: 'institution',
    cta: 'Preview Governance Demo',
  },
];

export default function Landing() {
  const { startDemo } = useAuth();
  const [opportunities, setOpportunities] = useState(null);
  const [unavailable, setUnavailable] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const activeSlide = PLATFORM_SLIDES[slideIndex];

  useEffect(() => {
    const endpoint = import.meta.env.VITE_ORIN_API_URL;
    if (!endpoint) return;
    const controller = new AbortController();
    fetch(new URL('/api/public-events', endpoint), { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Published opportunities unavailable');
        return response.json();
      })
      .then(({ events }) => setOpportunities(events))
      .catch(error => { if (error.name !== 'AbortError') setUnavailable(true); });
    return () => controller.abort();
  }, []);

  function tilt(event) {
    if (event.pointerType !== 'mouse') return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    event.currentTarget.style.setProperty('--tilt-x', `${-y * 18}deg`);
    event.currentTarget.style.setProperty('--tilt-y', `${x * 18}deg`);
  }

  return (
    <div className="orin-landing">
      <header className="orin-landing-header">
        <Link className="orin-wordmark" to="/">ORIN</Link>
        <nav aria-label="Primary">
          <a href="#opportunities">Opportunities</a>
          <Link to="/authority/login">Authority Portal</Link>
          <Link to="/login">Sign in</Link>
        </nav>
      </header>
      <main>
        <section className="orin-hero">
          <div>
            <p className="orin-eyebrow">Academic events and competitions</p>
            <h1>Find your next<br />academic challenge.</h1>
            <p>Discover campus events, build with a team, and carry your achievements forward. Organizers can manage the event from registration through results.</p>
            <div className="orin-hero-actions">
              <Link className="orin-cta" to="/signup">Get started <ArrowUpRight size={20} /></Link>
              <Link to="/organizer/apply">Become an organizer</Link>
              <button
                type="button"
                onClick={() => startDemo('participant')}
                style={{
                  background: 'rgba(109, 40, 217, 0.12)',
                  color: 'var(--primary)',
                  border: '1px solid var(--primary)',
                  borderRadius: '999px',
                  padding: '10px 18px',
                  fontWeight: 700,
                  fontSize: '14px',
                  cursor: 'pointer',
                }}
              >
                Try interactive demo
              </button>
            </div>
          </div>
          <div className="orin-hero-visual" aria-hidden="true" onPointerMove={tilt}
            onPointerLeave={event => {
              event.currentTarget.style.removeProperty('--tilt-x');
              event.currentTarget.style.removeProperty('--tilt-y');
            }}>
            <div className="orin-orbit">
              <div className="orin-orbit-plane orin-orbit-back"><CalendarDays /></div>
              <div className="orin-orbit-plane orin-orbit-center"><GraduationCap /></div>
              <div className="orin-orbit-plane orin-orbit-front"><Users /></div>
            </div>
          </div>
        </section>
        <section className="orin-landing-section orin-showcase" aria-label="Platform tour slides">
          <div className="orin-showcase-header">
            <div>
              <p className="orin-eyebrow" style={{ marginBottom: 6 }}>Interactive role walkthrough</p>
              <h2 style={{ marginBottom: 0 }}>Inside ORIN across every role</h2>
            </div>
            <div className="orin-showcase-controls">
              <button
                type="button"
                className="orin-slide-btn"
                aria-label="Previous slide"
                onClick={() => setSlideIndex((i) => (i + PLATFORM_SLIDES.length - 1) % PLATFORM_SLIDES.length)}
              >
                <ArrowLeft size={16} />
              </button>
              <span className="orin-slide-count">{slideIndex + 1} / {PLATFORM_SLIDES.length}</span>
              <button
                type="button"
                className="orin-slide-btn"
                aria-label="Next slide"
                onClick={() => setSlideIndex((i) => (i + 1) % PLATFORM_SLIDES.length)}
              >
                <ArrowRight size={16} />
              </button>
            </div>
          </div>

          <div className="orin-slide-deck">
            <div className="orin-slide-card">
              <span className="orin-slide-pill">{activeSlide.eyebrow}</span>
              <h3>{activeSlide.title}</h3>
              <p>{activeSlide.description}</p>
              <ul className="orin-slide-list">
                {activeSlide.highlights.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <div className="orin-slide-footer">
                <button type="button" className="orin-cta" onClick={() => startDemo(activeSlide.role)}>
                  {activeSlide.cta} <ArrowUpRight size={18} />
                </button>
                <div className="orin-slide-dots" role="tablist" aria-label="Select walkthrough slide">
                  {PLATFORM_SLIDES.map((s, idx) => (
                    <button
                      key={s.eyebrow}
                      type="button"
                      role="tab"
                      aria-selected={idx === slideIndex}
                      aria-label={s.eyebrow}
                      className={idx === slideIndex ? 'orin-slide-dot active' : 'orin-slide-dot'}
                      onClick={() => setSlideIndex(idx)}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="orin-slide-rails">
              {PLATFORM_SLIDES.map((s, idx) => (
                <button
                  key={s.eyebrow}
                  type="button"
                  onClick={() => setSlideIndex(idx)}
                  className={idx === slideIndex ? 'orin-slide-tab active' : 'orin-slide-tab'}
                >
                  <span>{s.eyebrow}</span>
                  <strong>{s.title}</strong>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section id="opportunities" className="orin-landing-section">
          <h2>Published opportunities</h2>
          {opportunities?.length ? (
            <ul className="orin-opportunities">
              {opportunities.map(event => (
                <li key={event.id}>
                  <p>{[event.category, event.mode].filter(Boolean).join(' · ')}</p>
                  <Link to={`/event/${event.id}`}>{event.title} <ArrowUpRight size={18} /></Link>
                </li>
              ))}
            </ul>
          ) : (
            <p role="status">{unavailable || !import.meta.env.VITE_ORIN_API_URL
              ? 'Sign in to browse opportunities.'
              : opportunities ? 'There are no public events to show yet.' : 'Loading opportunities…'}</p>
          )}
        </section>
        <section className="orin-landing-section orin-institutions">
          <h2>Run events for your academic community</h2>
          <p>Organizers can set up an event, review registrations, coordinate submissions, and publish results from a web workspace.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'center' }}>
            <Link to="/organizer/apply">Request organizer access <ArrowUpRight size={18} /></Link>
            <Link to="/organizer/login">Organizer portal <ArrowUpRight size={18} /></Link>
            <Link to="/college-admin/login">College admin portal <ArrowUpRight size={18} /></Link>
            <Link to="/admin/login">Platform admin portal <ArrowUpRight size={18} /></Link>
          </div>
        </section>
      </main>
      <footer>
        <Link to="/authority/login">Authority Portals</Link>
        <Link to="/privacy-policy">Privacy</Link>
        <Link to="/terms-of-service">Terms</Link>
      </footer>
    </div>
  );
}
