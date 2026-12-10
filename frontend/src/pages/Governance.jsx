import { useEffect, useState } from 'react';
import './event-workspace.css';
import { governanceAction, getGovernanceOverview } from '../firebase/firestore';

export default function Governance() {
  const [data, setData] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState('Monitor');
  const [college, setCollege] = useState('');
  const [collegeOptions, setCollegeOptions] = useState([]);
  const [auditSearch, setAuditSearch] = useState('');

  useEffect(() => {
    let current = true;
    getGovernanceOverview(college).then(overview => {
      if (current) {
        setData(overview);
        if (!college) setCollegeOptions(overview.colleges);
      }
    }).catch(error => {
      if (current) setMessage(error.message);
    });
    return () => { current = false; };
  }, [college]);

  async function run(path, label, body = {}) {
    if (!window.confirm(label)) return;
    setBusy(true);
    setMessage('');
    try {
      await governanceAction(path, body);
      setData(await getGovernanceOverview(college));
      setMessage('Action recorded.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={`event-workspace governance ${data?.institution ? 'college-console' : 'platform-console'}`}>
      <header className="event-hero">
        <p>{data?.institution ? 'College administration' : 'Platform administration'}</p>
        <h1>{data?.institution || 'Super Admin'}</h1>
      </header>
      {data && <div className="event-tabs" aria-label="Governance sections">
        {(data.institution ? ['Monitor', 'Organizer requests'] : ['Monitor', 'Organizer requests', 'College requests', 'Accounts & support', 'Audit log']).map(tab =>
          <button key={tab} aria-pressed={section === tab} onClick={() => setSection(tab)}>{tab}</button>)}
      </div>}
      {message && <p role="status">{message}</p>}
      {!data && !message && <p role="status">Loading workspace…</p>}
      {data && (
        <>
          {section === 'Organizer requests' && <section className="event-panel">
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
          </section>}
          {section === 'Monitor' && <section className="event-panel">
            <h2>{data.scope ? `${data.scope} events` : 'Platform events'}</h2>
            {!data.institution && <label>College <select value={college} onChange={event => setCollege(event.target.value)}>
              <option value="">All colleges</option>
              {collegeOptions.map(option => <option key={option}>{option}</option>)}
            </select></label>}
            <dl className="event-fields">
              <div><dt>Events shown</dt><dd>{data.events.length}</dd></div>
              <div><dt>Registrations across shown events</dt><dd>{data.events.reduce((sum, event) => sum + event.registered, 0)}</dd></div>
              <div><dt>Published or active</dt><dd>{data.events.filter(event => ['Published', 'Active'].includes(event.status)).length}</dd></div>
            </dl>
            {data.events.length === 0 && <p>No events are in this workspace.</p>}
            <ul className="event-round-list">
              {data.events.map(event => (
                <li key={event.id}>
                  <strong>{event.title}</strong> · {event.status} · {event.registered} registrations
                  {event.round && <p>Current round · {event.round}</p>}
                  {event.issue && <p>Moderation · {event.issue}</p>}
                  {!data.institution && ['Published', 'Active'].includes(event.status) && (
                    <> <button disabled={busy} onClick={() => run(
                      `/events/${encodeURIComponent(event.id)}/pause`, `Pause registration for ${event.title}?`,
                    )}>Pause event</button></>
                  )}
                </li>
              ))}
            </ul>
          </section>}
          {!data.institution && section === 'College requests' && <section className="event-panel">
            <h2>College Admin applications</h2>
            {data.collegeRequests.length === 0 && <p>No college applications are awaiting review.</p>}
            <ul className="event-round-list">{data.collegeRequests.map(request => <li key={request.id}>
              <h3>{request.college}</h3>
              <p>{request.email} · {request.status}</p><p>{request.reason}</p>
              <div className="event-actions">
                <button disabled={busy} onClick={() => run(`/college-requests/${request.id}/approve`, `Verify and approve ${request.college}?`)}>Approve</button>
                {request.status === 'Pending' && <button disabled={busy} onClick={() => run(`/college-requests/${request.id}/reject`, `Reject the application for ${request.college}?`)}>Reject</button>}
              </div>
            </li>)}</ul>
          </section>}
          {!data.institution && section === 'Accounts & support' && (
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
            </>
          )}
          {!data.institution && section === 'Audit log' && <section className="event-panel">
            <h2>Recent decisions</h2>
            <label>Search audit entries <input value={auditSearch} onChange={event => setAuditSearch(event.target.value)} /></label>
            <ul className="event-round-list">
              {data.audit.filter(entry => [entry.action, entry.actorId, entry.targetId].join(' ').toLowerCase()
                .includes(auditSearch.toLowerCase().trim())).map(entry =>
                <li key={entry.id}><strong>{entry.action.replaceAll('-', ' ')}</strong>
                  <p>Actor {entry.actorId} · Target {entry.targetId}</p>
                  {entry.recordedAt && <time>{new Date(entry.recordedAt).toLocaleString()}</time>}
                </li>
              )}
            </ul>
          </section>}
        </>
      )}
    </main>
  );
}
