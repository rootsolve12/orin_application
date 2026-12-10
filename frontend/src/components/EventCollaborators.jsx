import { useEffect, useState } from 'react';
import { eventCollaboratorAction } from '../firebase/firestore';

export default function EventCollaborators({ event, onChange }) {
  const [members, setMembers] = useState(null);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const ownerView = Boolean(event);
  const path = ownerView ? `/${encodeURIComponent(event.id)}` : '';

  useEffect(() => {
    let current = true;
    eventCollaboratorAction(ownerView ? `${path}/members` : '/inbox')
      .then(data => { if (current) setMembers(data.members ?? data.invitations); })
      .catch(error => { if (current) setMessage(error.message); });
    return () => { current = false; };
  }, [path, ownerView]);

  async function apply(route, body) {
    setBusy(true);
    setMessage('');
    try {
      await eventCollaboratorAction(route, body);
      const data = await eventCollaboratorAction(ownerView ? `${path}/members` : '/inbox');
      setMembers(data.members ?? data.invitations);
      setEmail('');
      onChange?.();
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  return <section className="event-panel">
    <h3>{ownerView ? 'Co-organizers' : 'Event invitations'}</h3>
    {ownerView && <>
      <p>Invite a verified organizer from your college to help run this event. The event owner controls editing, publishing, and credentials.</p>
      <form className="event-actions" onSubmit={submit => {
        submit.preventDefault();
        void apply(`${path}/invite`, { email: email.trim() });
      }}>
        <label>Organizer email <input type="email" value={email} onChange={change => setEmail(change.target.value)} required maxLength={254} /></label>
        <button disabled={busy || !email.trim()}>Invite organizer</button>
      </form>
    </>}
    {message && <p role="alert">{message}</p>}
    {!members && !message && <p aria-busy="true">Loading {ownerView ? 'co-organizers' : 'invitations'}…</p>}
    {members?.length === 0 && <p>{ownerView ? 'No co-organizer invitations have been sent.' : 'No pending invitations.'}</p>}
    {members?.length > 0 && <ul className="event-round-list">{members.map(member => (
      <li key={ownerView ? member.uid : member.eventId} className="event-actions">
        {ownerView ? <>
          <strong>{member.email}</strong><span>{member.status}</span>
          <button disabled={busy} onClick={() => apply(`${path}/revoke`, { uid: member.uid })}>
            {member.status === 'Pending' ? 'Withdraw invitation' : 'Remove access'}
          </button>
        </> : <>
          <strong>{member.title}</strong>
          <button disabled={busy} onClick={() => apply(`/${encodeURIComponent(member.eventId)}/respond`, { accept: true })}>Accept</button>
          <button disabled={busy} onClick={() => apply(`/${encodeURIComponent(member.eventId)}/respond`, { accept: false })}>Decline</button>
        </>}
      </li>
    ))}</ul>}
  </section>;
}
