import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, GraduationCap, Users } from 'lucide-react';
import './Landing.css';

export default function Landing() {
  const [opportunities, setOpportunities] = useState(null);
  const [unavailable, setUnavailable] = useState(false);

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
          <Link to="/organizer/apply">Request organizer access <ArrowUpRight size={18} /></Link>
        </section>
      </main>
      <footer><Link to="/privacy-policy">Privacy</Link><Link to="/terms-of-service">Terms</Link></footer>
    </div>
  );
}
