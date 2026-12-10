import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Heart, Share2 } from 'lucide-react';
import Markdown from 'react-markdown';
import RegistrationModal from '../components/RegistrationModal';
import { getEvent, getEventRounds, getEventRegistration, recordEventView, toggleSaveEvent } from '../firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import './event-workspace.css';

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function safeImage(url) {
  return typeof url === 'string' && (/^https:\/\//i.test(url) || /^data:image\/jpeg;base64,/i.test(url)) ? url : undefined;
}

function copy(text) {
  return <div className="event-copy"><Markdown skipHtml>{typeof text === 'string' ? text : ''}</Markdown></div>;
}

export default function EventDetails() {
  const { id } = useParams();
  const { currentUser } = useAuth();
  return <EventWorkspace key={`${id}:${currentUser?.uid ?? ''}`} id={id} />;
}

function EventWorkspace({ id }) {
  const { currentUser, userProfile, refreshProfile } = useAuth();
  const [state, setState] = useState({ loading: true });
  const [revision, setRevision] = useState(0);
  const [activeTab, setActiveTab] = useState('Overview');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [showRegistration, setShowRegistration] = useState(false);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    let stopped = false;
    getEvent(id).then(async event => {
      if (!event) return { event: null };
      const [rounds, registration] = await Promise.all([
        getEventRounds(event),
        currentUser ? getEventRegistration(id, currentUser.uid) : null,
      ]);
      if (currentUser) {
        try {
          const key = `orin:recent-events:${currentUser.uid}`;
          const saved = JSON.parse(localStorage.getItem(key) || '[]');
          localStorage.setItem(key, JSON.stringify([{ eventId: id, viewedAt: Date.now() },
            ...saved.filter(item => item.eventId !== id)].slice(0, 10)));
        } catch { /* Viewing the event still works when device storage is unavailable. */ }
      }
      return { event, rounds, registration };
    }).then(value => {
      if (stopped) return;
      setState(value);
      if (currentUser && ['Active', 'Published'].includes(value.event?.status)) {
        recordEventView(id).then(viewCount => {
          if (!stopped) setState(previous => previous.event?.id === id
            ? { ...previous, event: { ...previous.event, viewCount } } : previous);
        }).catch(() => {});
      }
    })
      .catch(() => { if (!stopped) setState({ error: true }); });
    return () => { stopped = true; };
  }, [id, currentUser, revision]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (state.loading) return <main className="event-workspace" aria-busy="true"><div className="event-panel">Loading event…</div></main>;
  if (state.error || !state.event) return <main className="event-workspace"><div className="event-panel">
    <h1>{state.error ? 'Could not load this event' : 'Event not found'}</h1>
    {state.error && <button onClick={() => { setState({ loading: true }); setRevision(value => value + 1); }}>Try again</button>}
    <Link to="/explore">Browse events</Link>
  </div></main>;

  const { event, registration, rounds } = state;
  const saved = userProfile?.savedEvents?.includes(id) ?? false;
  const raw = event.registrationDeadline;
  const deadline = typeof raw?.toMillis === 'function' ? raw.toMillis() : Date.parse(raw) +
    (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? 86_400_000 : 0);
  const available = ['Active', 'Published'].includes(event.status) && deadline > now && !event.registrationsClosedAt && event.moderationStatus !== 'Paused';
  const minutes = Math.max(0, Math.ceil((deadline - now) / 60_000));
  const countdown = minutes >= 1440 ? `${Math.floor(minutes / 1440)}d ${Math.floor(minutes / 60) % 24}h` :
    minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
  const media = (Array.isArray(event.gallery) ? event.gallery : []).filter(item => safeImage(item?.url ?? item));
  const tracks = (Array.isArray(event.tracks) ? event.tracks : []).filter(track => track?.name);
  const contacts = (Array.isArray(event.contacts) ? event.contacts : []).filter(person => person?.name);
  const rewards = (Array.isArray(event.rewards) ? event.rewards : []).filter(reward => reward?.prize);
  const faqs = (Array.isArray(event.faqs) ? event.faqs : []).filter(faq => faq?.q && faq?.a);
  const details = [event.rules, event.assessmentGuidelines, event.submissionGuidelines].filter(text => typeof text === 'string' && text.trim());
  const tabs = [
    ['Overview', <>{copy(event.description)}{event.location && <p>Venue or location · {event.location}</p>}</>],
    ['Rounds', rounds.length > 0 && <ol className="event-round-list">{rounds.map(round => <li key={round.id}>
      <h3>{round.name}</h3>
      {round.startsAt && round.endsAt && <p><time>{dateTime.format(new Date(round.startsAt))} – {dateTime.format(new Date(round.endsAt))}</time></p>}
      {round.instructions && copy(round.instructions)}
    </li>)}</ol>],
    ['Theme & Tracks', (event.theme || tracks.length > 0) && <>{copy(event.theme)}<div className="event-gallery">{tracks.map((track, index) => <article key={index}>
      {safeImage(track.imageUrl) && <img src={safeImage(track.imageUrl)} alt="" loading="lazy" />}
      <h3>{track.name}</h3>{copy(track.description)}
    </article>)}</div></>],
    ['Details', (details.length > 0 || faqs.length > 0) && <>
      {details.map((text, index) => <section key={index}>{copy(text)}</section>)}
      {faqs.length > 0 && <section><h3>Frequently asked questions</h3>
        {faqs.map((faq, index) => <details key={index}><summary>{faq.q}</summary>{copy(faq.a)}</details>)}
      </section>}
    </>],
    ['Gallery', media.length > 0 && <div className="event-gallery">{media.map((item, index) => <img key={index} src={safeImage(item?.url ?? item)} alt={item?.alt || `Event gallery image ${index + 1}`} loading="lazy" />)}</div>],
    ['Contacts', contacts.length > 0 && <div className="event-fields">{contacts.map((person, index) => <article key={index}>
      <h3>{person.name}</h3><p>{person.role}</p><p>{person.email}</p><p>{person.phone}</p>
    </article>)}</div>],
    ['Rewards', rewards.length > 0 && <ul>{rewards.map((reward, index) => <li key={index}>{reward.position} {reward.prize}</li>)}</ul>],
    ['About Host', (event.host?.name || event.host?.description || event.hostingCollege) && <article>
      {safeImage(event.host?.logoUrl) && <img width="72" height="72" src={safeImage(event.host.logoUrl)} alt="" />}
      <h3>{event.host?.name || event.hostingCollege}</h3>{copy(event.host?.description)}
    </article>],
  ].filter(([, content]) => Boolean(content));
  const selected = tabs.find(([label]) => label === activeTab) ?? tabs[0];

  async function save() {
    setSaving(true);
    try {
      await toggleSaveEvent(currentUser.uid, id);
      await refreshProfile();
      setMessage(saved ? 'Removed from watchlist.' : 'Added to watchlist.');
    } catch { setMessage('Could not update your watchlist.'); }
    finally { setSaving(false); }
  }

  async function share() {
    try { await navigator.clipboard.writeText(window.location.href); setMessage('Link copied.'); }
    catch { setMessage('Copy the page address to share this event.'); }
  }

  return <main className="event-workspace">
    <div className="event-actions">
      <Link to="/explore"><ArrowLeft size={16} /> Explore</Link>
      <button aria-pressed={saved} disabled={saving || !currentUser} onClick={save}><Heart size={16} fill={saved ? 'currentColor' : 'none'} /> {saved ? 'Saved' : 'Save'}</button>
      <button onClick={share}><Share2 size={16} /> Share</button>
      <span role="status">{message}</span>
    </div>
    <header className="event-hero">
      {safeImage(event.bannerUrl || event.image) && <img className="event-banner" src={safeImage(event.bannerUrl || event.image)} alt="" />}
      <div className="event-meta">{[event.category, event.mode, event.eligibility, event.isTeamEvent ? `Team · ${event.minTeamSize}–${event.maxTeamSize}` : 'Solo'].filter(Boolean).map((tag, index) => <span key={index}>{tag}</span>)}</div>
      <h1>{event.title}</h1>
      {(event.organizerName || event.hostingCollege) && <p>Hosted by {event.organizerName || event.hostingCollege}</p>}
    </header>
    <div className="event-layout">
      <div>
        <div role="tablist" aria-label="Event information" className="event-tabs">
          {tabs.map(([label], index) => <button key={label} id={`event-tab-${index}`} role="tab" aria-controls="event-content"
            aria-selected={label === selected[0]} tabIndex={label === selected[0] ? 0 : -1} onClick={() => setActiveTab(label)}
            onKeyDown={event => {
              const offsets = { ArrowLeft: -1, ArrowRight: 1 };
              if (!Object.hasOwn(offsets, event.key)) return;
              event.preventDefault();
              const next = (index + offsets[event.key] + tabs.length) % tabs.length;
              setActiveTab(tabs[next][0]);
              document.getElementById(`event-tab-${next}`)?.focus();
            }}>{label}</button>)}
        </div>
        <section className="event-panel" id="event-content" role="tabpanel" aria-labelledby={`event-tab-${tabs.indexOf(selected)}`} tabIndex={0}>{selected[1]}</section>
      </div>
      <aside className="event-panel event-registration">
        <h2>{available ? 'Registration open' : 'Registration closed'}</h2>
        <p><strong>{event.registeredCount ?? 0}</strong> registered{Number.isFinite(event.viewCount) && ` · ${event.viewCount} views`}</p>
        {available && <p>Closes in <strong>{countdown}</strong></p>}
        {registration && registration.status !== 'Cancelled' ?
          <Link className="btn-primary" to={`/event/${id}/timeline`}>Open competition journey · {registration.status}</Link> :
          available && <button className="btn-primary" onClick={() => setShowRegistration(true)}>Register {event.isTeamEvent ? 'for team participation' : 'as an individual'}</button>}
      </aside>
    </div>
    {showRegistration && <RegistrationModal event={event} onClose={() => setShowRegistration(false)} onSuccess={() => {
      setShowRegistration(false);
      setRevision(value => value + 1);
    }} />}
  </main>;
}
