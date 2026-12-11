import React, { useEffect, useState } from 'react';
import { Bell, Check, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { subscribeToNotifications, markNotificationRead, deleteNotification } from '../firebase/firestore';

const ICON = { registration_approved: '✅', registration_rejected: '❌', registration_waitlisted: '⏳', round_opened: '🚀', deadline_24h: '⏰', results_published: '🏆', certificate_issued: '🎓' };

export default function NotificationBell() {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  useEffect(() => (currentUser ? subscribeToNotifications(currentUser.uid, setItems) : undefined), [currentUser]);
  const unread = items.filter((n) => !n.read).length;
  const openItem = async (n) => {
    await markNotificationRead(currentUser.uid, n.id);
    setOpen(false);
    if (n.eventId) navigate(n.type === 'certificate_issued' ? '/certificates' : `/event/${n.eventId}`);
  };
  return (
    <div style={{ position: 'relative' }}>
      <button aria-label="Notifications" onClick={() => setOpen(!open)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-light)', padding: 8, position: 'relative' }}>
        <Bell size={20} />
        {unread > 0 && <span style={{ position: 'absolute', top: 2, right: 2, background: '#DC2626', color: '#fff', borderRadius: 999, fontSize: 10, fontWeight: 800, padding: '1px 5px' }}>{unread}</span>}
      </button>
      {open && (
        <div role="dialog" aria-label="Notifications" style={{ position: 'absolute', right: 0, top: 44, width: 340, maxWidth: '90vw', maxHeight: 420, overflowY: 'auto', background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 16, boxShadow: '0 16px 48px rgba(0,0,0,.2)', zIndex: 300 }}>
          <div style={{ padding: 14, fontWeight: 800, borderBottom: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between' }}>Notifications
            {unread > 0 && <button style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', fontWeight: 700, fontSize: 12 }} onClick={() => items.filter((n) => !n.read).forEach((n) => markNotificationRead(currentUser.uid, n.id))}><Check size={12} /> Mark all read</button>}</div>
          {items.length === 0 ? <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted-light)', fontSize: 13 }}>You're all caught up.</div> :
            items.map((n) => (
              <div key={n.id} onClick={() => openItem(n)} style={{ padding: 14, display: 'flex', gap: 10, cursor: 'pointer', background: n.read ? 'transparent' : 'rgba(139,92,246,.08)', borderBottom: '1px solid var(--border-light)' }}>
                <span>{ICON[n.type] || '🔔'}</span>
                <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 700, fontSize: 13 }}>{n.title}</div><div style={{ fontSize: 12, color: 'var(--muted-light)' }}>{n.message}</div></div>
                <button aria-label="Delete notification" onClick={(e) => { e.stopPropagation(); deleteNotification(currentUser.uid, n.id); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted-light)' }}><Trash2 size={14} /></button>
              </div>))}
        </div>)}
    </div>
  );
}
