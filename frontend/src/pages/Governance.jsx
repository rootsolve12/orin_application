import { useEffect, useState } from 'react';
import { governanceAction, getGovernanceOverview } from '../firebase/firestore';

export default function Governance() {
  const [data, setData] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    getGovernanceOverview().then(overview => {
      if (current) setData(overview);
    }).catch(error => {
      if (current) setMessage(error.message);
    });
    return () => { current = false; };
  }, []);

  async function run(path, label, body = {}) {
    if (!window.confirm(label)) return;
    setBusy(true);
    setMessage('');
    try {
      await governanceAction(path, body);
      setData(await getGovernanceOverview());
      setMessage('Action recorded.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ maxWidth: 980, padding: 24, margin: '24px auto' }}>
      <h1>{data?.institution || 'Institution and platform oversight'}</h1>
      {message && <p role="status">{message}</p>}
      {!data && !message && <p role="status">Loading workspace…</p>}
      {data && (
        <>
          <section style={{ marginTop: 24 }}>
            <h2>Organizer applications</h2>
            {data.applicants.length === 0 && <p>No verified applications are awaiting review.</p>}
            <ul>
              {data.applicants.map(person => (
                <li key={person.id}>
                  {person.name || person.email}
                  {person.name && <> · {person.email}</>}
                  {' '}<button disabled={busy} onClick={() => run(
                    `/organizers/${encodeURIComponent(person.id)}/approve`, `Approve organizer access for ${person.email}?`,
                  )}>Approve</button>
                </li>
              ))}
            </ul>
          </section>
          <section style={{ marginTop: 24 }}>
            <h2>Events</h2>
            {data.events.length === 0 && <p>No events are in this workspace.</p>}
            <ul>
              {data.events.map(event => (
                <li key={event.id}>
                  {event.title} · {event.status}
                  {!data.institution && ['Published', 'Active'].includes(event.status) && (
                    <> <button disabled={busy} onClick={() => run(
                      `/events/${encodeURIComponent(event.id)}/pause`, `Pause registration for ${event.title}?`,
                    )}>Pause event</button></>
                  )}
                </li>
              ))}
            </ul>
          </section>
          {!data.institution && (
            <>
              <section style={{ marginTop: 24 }}>
                <h2>Accounts</h2>
                <ul>
                  {data.accounts.map(account => (
                    <li key={account.id}>
                      {account.email || account.id} · {account.role}{account.disabled ? ' · suspended' : ''}
                      {account.canSuspend && (
                        <> <button disabled={busy} onClick={() => run(
                          `/accounts/${encodeURIComponent(account.id)}/suspension`,
                          `${account.disabled ? 'Restore' : 'Suspend'} ${account.email || account.id}?`,
                          { disabled: !account.disabled },
                        )}>{account.disabled ? 'Restore' : 'Suspend'}</button></>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
              <section style={{ marginTop: 24 }}>
                <h2>Support tickets</h2>
                {data.tickets.length === 0 && <p>No support tickets.</p>}
                {data.tickets.map(ticket => (
                  <article key={ticket.id}>
                    <h3>{ticket.subject}</h3><p>{ticket.description}</p>
                    {ticket.status !== 'Closed' && <button disabled={busy} onClick={() => run(
                      `/tickets/${encodeURIComponent(ticket.id)}/close`, 'Close this support ticket?',
                    )}>Close ticket</button>}
                  </article>
                ))}
              </section>
              <section style={{ marginTop: 24 }}>
                <h2>Account deletion requests</h2>
                {data.privacyRequests.length === 0 && <p>No account deletion requests.</p>}
                <ul>{data.privacyRequests.map(request => (
                  <li key={request.id}>{request.email || request.id} · {request.status}</li>
                ))}</ul>
              </section>
              <section style={{ marginTop: 24 }}>
                <h2>Recent decisions</h2>
                <ul>
                  {data.audit.map(entry => (
                    <li key={entry.id}>{entry.action.replaceAll('-', ' ')} · {entry.targetId} · {entry.recordedAt ? new Date(entry.recordedAt).toLocaleString() : ''}</li>
                  ))}
                </ul>
              </section>
            </>
          )}
        </>
      )}
    </main>
  );
}
