import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { governanceAction } from '../firebase/firestore';
import './event-workspace.css';

export default function CollegeApplication() {
  const [application, setApplication] = useState(null);
  const [college, setCollege] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  useEffect(() => {
    let current = true;
    governanceAction('/college-request', {}).then(response => response.json())
      .then(data => { if (current) setApplication(data); })
      .catch(cause => { if (current) setError(cause.message); });
    return () => { current = false; };
  }, []);

  async function submit(event) {
    event.preventDefault();
    setSending(true);
    setError('');
    try {
      await governanceAction('/college-request/submit', { college, reason });
      setApplication({ college, status: 'Pending' });
    } catch (cause) { setError(cause.message); }
    finally { setSending(false); }
  }

  return <main className="event-workspace">
    <header className="event-hero"><Link to="/">Student home</Link><h1>Represent your college</h1></header>
    <section className="event-panel">
      <p>Apply for the College Admin workspace. A Super Admin reviews your affiliation before granting access.</p>
      {error && <p role="alert">{error}</p>}
      {!application && !error && <p aria-busy="true">Loading your application…</p>}
      {application?.status ? <p role="status">{application.college} · {application.status}</p> : application &&
        <form className="round-editor" onSubmit={submit}>
          <label>Official college name<input required minLength={3} maxLength={160} value={college} onChange={event => setCollege(event.target.value)} /></label>
          <label>Your affiliation<textarea required minLength={10} maxLength={1500} rows={5} value={reason} onChange={event => setReason(event.target.value)} /></label>
          <button disabled={sending}>{sending ? 'Submitting…' : 'Send application'}</button>
        </form>}
    </section>
  </main>;
}
