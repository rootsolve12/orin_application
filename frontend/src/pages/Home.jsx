import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, CalendarDays } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { governanceAction, getAllEvents, getEvent, getEventRegistration, getEventRounds, getUserRegistrations } from '../firebase/firestore';
import EventCard from '../components/EventCard';
import './event-workspace.css';

const activityTabs = ['Registrations', 'Watchlist', 'Recently Viewed', 'My Rounds'];
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function deadlineOf(value) {
  if (typeof value?.toMillis === 'function') return value.toMillis();
  return Date.parse(value) + (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? 86_400_000 : 0);
}

function recentIds(uid) {
  try {
    const items = JSON.parse(localStorage.getItem(`orin:recent-events:${uid}`) || '[]');
    return items.slice(0, 10).map(item => item.eventId).filter(id => typeof id === 'string');
  } catch { return []; }
}

export default function Home() {
  const { currentUser, userProfile, isParticipant } = useAuth();
  const [tab, setTab] = useState('Registrations');
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [showCollegeApplication, setShowCollegeApplication] = useState(false);
  const uid = currentUser?.uid;

  useEffect(() => {
    if (!uid) return;
    let stopped = false;
    async function load() {
      const [events, registered] = await Promise.all([getAllEvents(), getUserRegistrations(uid)]);
      const activity = await Promise.all(registered.map(async event => {
        const registration = await getEventRegistration(event.id, uid);
        const rounds = registration?.status === 'Approved' ? await getEventRounds(event) : [];
        return { event, status: registration?.status, rounds };
      }));
      const known = new Map([...events, ...registered].map(event => [event.id, event]));
      const viewed = await Promise.all(recentIds(uid).map(id => known.get(id) ?? getEvent(id).catch(() => null)));
      const now = Date.now();
      const rounds = activity.flatMap(({ event, rounds }) => rounds.map(round => ({
        ...round, event, deadline: deadlineOf(round.endsAt),
      }))).filter(round => round.deadline > now).sort((a, b) => a.deadline - b.deadline);
      const deadlines = [...rounds, ...activity.filter(entry => !['Cancelled', 'Rejected'].includes(entry.status)).map(({ event }) => ({
        event, id: 'registration', name: 'Registration closes', deadline: deadlineOf(event.registrationDeadline),
      })).filter(item => item.deadline > now)].sort((a, b) => a.deadline - b.deadline).slice(0, 3);
      if (!stopped) setData({ events, activity, viewed: viewed.filter(Boolean), rounds, deadlines });
    }
    load().catch(() => { if (!stopped) setError(true); });
    return () => { stopped = true; };
  }, [uid, revision]);

  const student = isParticipant;
  useEffect(() => {
    if (!uid || !student) return;
    let current = true;
    governanceAction('/college-request', {}).then(response => response.json()).then(application => {
      if (current) setShowCollegeApplication(application.status === null);
    }).catch(() => {});
    return () => { current = false; };
  }, [uid, student]);

  const registered = data?.activity ?? [];
  const events = data?.events ?? [];
  const watched = (userProfile?.savedEvents ?? []).map(id => events.find(event => event.id === id)).filter(Boolean);
  const displayed = {
    Registrations: registered,
    Watchlist: watched.map(event => ({ event })),
    'Recently Viewed': (data?.viewed ?? []).map(event => ({ event })),
    'My Rounds': data?.rounds ?? [],
  }[tab];

  return <main className="event-workspace">
    <header className="event-hero student-welcome">
      <div>
        <h1>Student home</h1>
        <p>Keep up with your competitions, deadlines, and teams.</p>
      </div>
      <div className="event-actions">
        <Link className="btn-primary" to="/explore">Explore opportunities</Link>
        {student && !userProfile?.organizerInterest && <Link to="/organizer/apply">Become an organizer</Link>}
        {student && showCollegeApplication && <Link to="/college/apply">Represent your college</Link>}
      </div>
    </header>
    {error && <section className="event-panel"><p role="alert">Could not load your activity.</p><button onClick={() => { setError(false); setRevision(value => value + 1); }}>Try again</button></section>}
    {!data && !error && <div className="event-panel" aria-busy="true">Loading your activity…</div>}
    {data && <>
      <div className="student-dashboard">
      <section className="event-panel student-deadlines">
        <div className="student-section-heading"><h2><CalendarDays size={18} /> Upcoming deadlines</h2><Link to="/my-events">Calendar</Link></div>
        {data.deadlines.length ? <ul className="event-round-list">{data.deadlines.map(item => <li key={`${item.event.id}:${item.id}`}>
          <Link to={`/event/${item.event.id}/timeline`}>{item.name} · {item.event.title}</Link>
          <time dateTime={new Date(item.deadline).toISOString()}>{dateTime.format(item.deadline)}</time>
        </li>)}</ul> : <p>No upcoming deadlines for your registrations.</p>}
      </section>
      <section className="event-panel student-activity">
        <h2>My activity</h2>
        <div className="event-tabs" aria-label="Filter activity">{activityTabs.map(label => <button key={label} aria-pressed={tab === label} onClick={() => setTab(label)}>{label}</button>)}</div>
        {displayed.length ? <ul className="event-round-list">{displayed.map(item => <li key={`${item.event.id}:${item.id || ''}`}>
          <Link to={`/event/${item.event.id}${['Registrations', 'My Rounds'].includes(tab) ? '/timeline' : ''}`}>
            {item.name ? `${item.name} · ` : ''}{item.event.title}
          </Link>
          {item.status && <p>{item.status}</p>}
          {item.deadline && <time dateTime={new Date(item.deadline).toISOString()}>{dateTime.format(item.deadline)}</time>}
        </li>)}</ul> : <p><Compass size={18} /> Nothing in {tab.toLowerCase()} yet. <Link to="/explore">Explore events</Link></p>}
        {tab === 'Registrations' && <Link to="/my-registrations">View all registrations</Link>}
      </section>
      </div>
      <section className="event-hero student-explore">
        <h2>Explore competitions</h2>
        <div className="event-fields">{events.some(event => !registered.some(item => item.event.id === event.id))
          ? events.filter(event => !registered.some(item => item.event.id === event.id)).slice(0, 6).map(event => <EventCard key={event.id} event={event} />)
          : <p>You’re caught up on current opportunities. <Link to="/explore">Browse all events</Link></p>}</div>
      </section>
    </>}
  </main>;
}
