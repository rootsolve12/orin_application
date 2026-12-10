import { useEffect, useState } from 'react';
import { governanceAction } from '../firebase/firestore';

export default function CollegeDirectory({ onMonitor }) {
  const [data, setData] = useState(null);
  const [cursor, setCursor] = useState(null);
  const [history, setHistory] = useState([]);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    governanceAction('/colleges', { after: cursor }).then(response => response.json())
      .then(result => { if (current) setData(result); })
      .catch(cause => { if (current) setError(cause.message); });
    return () => { current = false; };
  }, [cursor, revision]);

  async function changeStatus(college) {
    const suspended = college.status !== 'Suspended';
    if (!window.confirm(`${suspended ? 'Suspend organizer and administrator operations for' : 'Restore operations for'} ${college.name}?`)) return;
    setBusy(true);
    setError('');
    try {
      await governanceAction(`/colleges/${college.id}/suspension`, { suspended });
      setRevision(value => value + 1);
    } catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  }

  function move(next, stack) {
    setData(null);
    setError('');
    setCursor(next);
    setHistory(stack);
  }

  return <section className="event-panel">
    <h2>Verified colleges</h2>
    <p>Suspension pauses privileged college operations. Students keep access to their existing registrations and credentials.</p>
    {error && <p role="alert">{error}</p>}
    {!data && !error && <p aria-busy="true">Loading verified colleges…</p>}
    {data?.colleges.length === 0 && <p>No verified colleges on this page.</p>}
    {data?.colleges.length > 0 && <ul className="event-round-list">{data.colleges.map(college => <li key={college.id}>
      <h3>{college.name}</h3><p>{college.status}{college.administrator && ` · ${college.administrator}`}</p>
      <p>{college.events} events · {college.registrations ?? 0} reserved registrations · {college.approvedOrganizers} organizers approved through the console</p>
      <div className="event-actions">
        <button disabled={busy} onClick={() => onMonitor(college.name)}>Monitor events</button>
        <button disabled={busy} onClick={() => changeStatus(college)}>{college.status === 'Suspended' ? 'Restore operations' : 'Suspend operations'}</button>
      </div>
    </li>)}</ul>}
    {data && <div className="event-actions">
      <button disabled={!history.length || busy} onClick={() => move(history.at(-1), history.slice(0, -1))}>Previous page</button>
      <button disabled={!data.next || busy} onClick={() => move(data.next, [...history, cursor])}>Next page</button>
    </div>}
  </section>;
}
