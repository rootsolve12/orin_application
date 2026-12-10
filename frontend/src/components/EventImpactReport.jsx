import { useEffect, useState } from 'react';
import { getEventMetrics, getEventTrends } from '../firebase/firestore';

const metrics = {
  requests: 'Registration records',
  approved: 'Approved participants',
  attended: 'Checked-in participants',
  projects: 'Final projects',
  evaluated: 'Evaluated projects',
  ranked: 'Published results',
};

export default function EventImpactReport({ eventId }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [trends, setTrends] = useState(null);
  const [trendError, setTrendError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let current = true;
    getEventMetrics(eventId).then(data => {
      if (current) setResult(data);
    }).catch(cause => {
      if (current) setError(cause.message);
    });
    getEventTrends(eventId).then(data => {
      if (current) setTrends(data);
    }).catch(() => {
      if (current) setTrendError(true);
    });
    return () => { current = false; };
  }, [eventId, revision]);

  function exportReport() {
    const csv = ['Metric,Count', ...Object.entries(metrics).map(([key, label]) => `${label},${result[key]}`)].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'orin-event-summary.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  return (
    <section style={{ padding: 20, border: '1px solid var(--border-light)', borderRadius: 12, marginBottom: 20 }}>
      <h3>Event impact report</h3>
      {error && <p role="alert">{error}</p>}
      {!result && !error && <p role="status">Loading event counts…</p>}
      {result && (
        <>
          <div aria-label="Participation and project counts" style={{ marginTop: 16 }}>
            {['requests', 'approved', 'attended', 'projects', 'evaluated', 'ranked'].map(key => <div key={key}
              style={{ display: 'grid', gridTemplateColumns: 'minmax(110px, 1fr) 2fr 3ch', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span>{metrics[key]}</span>
              <meter min={0} max={Math.max(1, ...Object.values(result).filter(Number.isFinite))} value={result[key]} style={{ width: '100%' }} aria-label={metrics[key]} />
              <strong>{result[key]}</strong>
            </div>)}
            <p>Attendance and project counts measure separate activities. Project totals can include team submissions.</p>
          </div>
          <button type="button" className="btn-secondary" onClick={exportReport}>Download CSV</button>
          {' '}
        </>
      )}
      <div style={{ marginBlock: 16 }}>
        <h4>Registrations by day</h4>
        {trendError && <p>Registration trends could not be loaded.</p>}
        {!trends && !trendError && <p aria-busy="true">Loading registration trends…</p>}
        {trends && <>
          <ul className="event-round-list" aria-label="Registration activity during the last seven UTC days">
            {trends.series.map(day => <li key={day.day} style={{ display: 'grid', gridTemplateColumns: '8rem 1fr 3ch', alignItems: 'center', gap: 8 }}>
              <time dateTime={day.day}>{day.day}</time>
              <meter min={0} max={Math.max(1, ...trends.series.map(item => item.entries))} value={day.entries} aria-label={`${day.day} registrations`} style={{ width: '100%' }} />
              <strong>{day.entries}</strong>
            </li>)}
          </ul>
          <h4 style={{ marginTop: 16 }}>Submission rounds</h4>
          {trends.byRound.length ? <ul className="event-round-list">
            {trends.byRound.map(round => <li key={round.id}><strong>{round.name}</strong><p>{round.submitted} final projects · {round.shortlisted} shortlisted</p></li>)}
          </ul> : <p>No organizer-defined submission rounds found.</p>}
        </>}
      </div>
      <button type="button" className="btn-secondary" onClick={() => {
        setError('');
        setTrendError(false);
        setTrends(null);
        setResult(null);
        setRevision(value => value + 1);
      }}>Refresh report</button>
    </section>
  );
}
