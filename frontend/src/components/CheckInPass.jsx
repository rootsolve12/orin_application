import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { StatusBadge } from './ui';

export const checkInPayload = (eventId, userId) => `piqo:checkin:${eventId}:${userId}`;

export default function CheckInPass({ event, registration, user }) {
  const approved = String(registration?.status).toLowerCase() === 'approved';
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 20, padding: 20, textAlign: 'center', maxWidth: 320 }}>
      <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase' }}>Digital check-in pass</div>
      <h3 style={{ margin: '8px 0 4px' }}>{event.title}</h3>
      <div style={{ color: 'var(--muted-light)', fontSize: 13, marginBottom: 12 }}>{user?.displayName || user?.email}</div>
      {approved ? <div style={{ background: '#fff', padding: 12, display: 'inline-block', borderRadius: 12 }}><QRCodeSVG value={checkInPayload(event.id, user.uid)} size={180} /></div>
        : <p style={{ color: 'var(--muted-light)', fontSize: 13 }}>Your pass unlocks once your registration is approved.</p>}
      <div style={{ marginTop: 12, display: 'flex', gap: 8, justifyContent: 'center' }}>
        <StatusBadge lifecycle={false} status={registration?.status || 'pending'} />
        {registration?.checkedIn && <StatusBadge lifecycle={false} status="approved" />}
      </div>
      {registration?.checkedIn && <div style={{ fontSize: 12, color: '#059669', marginTop: 6, fontWeight: 700 }}>Checked in ✓</div>}
    </div>
  );
}
