import { useEffect, useState } from 'react';
import { getEventMetrics } from '../firebase/firestore';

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
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let current = true;
    getEventMetrics(eventId).then(data => {
      if (current) setResult(data);
    }).catch(cause => {
      if (current) setError(cause.message);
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
          <dl style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', marginBlock: 16 }}>
            {Object.entries(metrics).map(([key, label]) => (
              <div key={key}><dt>{label}</dt><dd style={{ margin: 0, fontWeight: 700 }}>{result[key]}</dd></div>
            ))}
          </dl>
          <button type="button" className="btn-secondary" onClick={exportReport}>Download CSV</button>
          {' '}
        </>
      )}
      <button type="button" className="btn-secondary" onClick={() => {
        setError('');
        setResult(null);
        setRevision(value => value + 1);
      }}>Refresh report</button>
    </section>
  );
}
