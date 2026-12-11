import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Award, Target, Bookmark, Eye, Clock } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getEventsByIds, getMyRounds } from '../firebase/firestore';
import { EmptyState, Skeleton } from './ui';

const timeLeft = (d) => {
  const ms = new Date(d) - Date.now();
  if (ms <= 0) return 'Due now';
  const h = Math.floor(ms / 36e5);
  return h < 48 ? `${h}h left` : `${Math.floor(h / 24)}d left`;
};

function Row({ title, sub, image, onClick, right }) {
  return (
    <div onClick={onClick} style={{ minWidth: 280, background: 'var(--surface)', borderRadius: 16, border: '1px solid var(--border-light)', padding: 16, display: 'flex', alignItems: 'center', gap: 16, cursor: 'pointer' }}>
      <div style={{ width: 52, height: 52, borderRadius: 12, background: 'var(--bg-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
        {image ? <img src={image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Award size={22} color="var(--muted-light)" />}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <h4 style={{ fontSize: 15, fontWeight: 800, margin: '0 0 4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</h4>
        <p style={{ fontSize: 12, color: 'var(--muted-light)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub}</p>
      </div>
      {right}
    </div>
  );
}

export default function ActivityPanel({ tab, registrations }) {
  const { currentUser, userProfile } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState(null);

  useEffect(() => {
    let alive = true;
    setItems(null);
    (async () => {
      try {
        let out = [];
        if (tab === 'Registrations') out = registrations.map((r) => ({ key: r.id, id: r.eventId || r.id, title: r.title, sub: r.category || 'Event', image: r.image }));
        else if (tab === 'Watchlist') out = (await getEventsByIds(userProfile?.savedEvents || [])).map((e) => ({ key: e.id, id: e.id, title: e.title, sub: e.category || 'Event', image: e.image || e.banner }));
        else if (tab === 'Recently Viewed') out = (await getEventsByIds(userProfile?.recentlyViewed || [])).map((e) => ({ key: e.id, id: e.id, title: e.title, sub: e.category || 'Event', image: e.image || e.banner }));
        else if (tab === 'My Rounds') out = (await getMyRounds(currentUser.uid)).map((r) => ({ key: `${r.eventId}-${r.id}`, id: r.eventId, title: r.name, sub: r.eventTitle, right: <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--primary)', whiteSpace: 'nowrap' }}><Clock size={12} /> {timeLeft(r.deadline)}</span> }));
        if (alive) setItems(out);
      } catch (e) { console.error(e); if (alive) setItems([]); }
    })();
    return () => { alive = false; };
  }, [tab, registrations, currentUser, userProfile?.savedEvents, userProfile?.recentlyViewed]);

  const empty = {
    'Registrations': [<Target />, 'No registrations yet', 'Explore competitions and apply to get started.'],
    'Watchlist': [<Bookmark />, 'Your watchlist is empty', 'Tap the heart on any event to save it here.'],
    'Recently Viewed': [<Eye />, 'Nothing viewed yet', 'Events you open will appear here.'],
    'My Rounds': [<Clock />, 'No upcoming rounds', 'Deadlines from events you joined show up here.'],
  }[tab];

  if (items === null) return <Skeleton height={76} count={2} />;
  if (!items.length) return <EmptyState icon={empty[0]} title={empty[1]} hint={empty[2]} action={tab !== 'My Rounds' && <button className="btn-primary" style={{ padding: '8px 20px', borderRadius: 20 }} onClick={() => navigate('/explore')}>Explore events</button>} />;
  return (
    <div style={{ display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 16 }}>
      {items.map((i) => <Row key={i.key} {...i} onClick={() => navigate(`/event/${i.id}`)} />)}
    </div>
  );
}
