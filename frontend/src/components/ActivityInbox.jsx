import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, X } from 'lucide-react';
import { markNotificationRead, subscribeToNotifications } from '../firebase/firestore';
import './activity-inbox.css';

export default function ActivityInbox({ uid }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => subscribeToNotifications(uid, setItems, cause => setError(cause.message)), [uid]);
  const unread = items?.filter(item => !item.read).length ?? 0;

  function read(item) {
    if (!item.read) markNotificationRead(uid, item.id).catch(() => setError('Could not mark this notice as read.'));
  }

  return <div className="activity-inbox" onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>
    <button className="activity-toggle" type="button" aria-expanded={open} aria-controls="activity-panel"
      aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} onClick={() => setOpen(value => !value)}>
      <Bell size={20} /> {unread > 0 && <span>{unread}</span>}
    </button>
    {open && <section className="activity-panel" id="activity-panel" aria-label="Notifications">
      <header><h2>Notifications</h2><button type="button" aria-label="Close notifications" onClick={() => setOpen(false)}><X size={18}/></button></header>
      {error && <p role="alert">{error}</p>}
      {!items && !error && <p aria-busy="true">Loading notifications…</p>}
      {items?.length === 0 && <p>You have no notifications yet.</p>}
      {items?.length > 0 && <ul>{items.map(item => <li key={item.id} data-unread={!item.read}>
        <h3>{item.title || 'ORIN update'}</h3>
        {item.message && <p>{item.message}</p>}
        <div className="event-actions">
          {typeof item.eventId === 'string' && /^[\w-]{1,128}$/.test(item.eventId) &&
            <Link to={`/event/${item.eventId}/timeline`} onClick={() => { read(item); setOpen(false); }}>Open competition journey</Link>}
          {!item.read && <button type="button" onClick={() => read(item)}>Mark as read</button>}
        </div>
      </li>)}</ul>}
    </section>}
  </div>;
}
