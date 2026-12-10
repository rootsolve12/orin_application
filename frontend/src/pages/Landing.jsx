import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { apiOrigin } from '../firebase/config';
import campusImage from '../assets/campus-innovation.webp';
import './Landing.css';

export default function Landing() {
  const [opportunities, setOpportunities] = useState(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const endpoint = apiOrigin;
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

  return (
    <div className="orin-landing">
      <header className="orin-landing-header">
        <Link className="orin-wordmark" to="/"><img src="/master_icon.png" alt="" width="34" height="34" />ORIN</Link>
        <nav aria-label="Primary">
          <a href="#opportunities">Opportunities</a>
          <Link className="orin-header-signin" to="/login">Sign in <ArrowUpRight size={15}/></Link>
        </nav>
      </header>
      <main>
        <section className="orin-hero">
          <div>
            <p className="orin-eyebrow">Academic events and competitions</p>
            <h1>Take your next idea <em>further.</em></h1>
            <p>Find campus competitions, build with a team, and turn the work you do into credentials you can share.</p>
            <div className="orin-hero-actions">
              <Link className="orin-cta" to="/signup">Get started <ArrowUpRight size={20} /></Link>
              <Link to="/organizer/apply">Become an organizer</Link>
            </div>
          </div>
          <div className="orin-hero-visual">
            <img src={campusImage} alt="University students collaborating on a prototype in a campus lab" fetchPriority="high" />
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
            <p role="status">{unavailable || !apiOrigin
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
