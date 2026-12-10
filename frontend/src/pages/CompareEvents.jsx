import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getAllEvents } from '../firebase/firestore';

function formatDate(value) {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = value.toDate?.() ?? new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString();
}

const rows = [
  ['Category', event => event.category],
  ['Format', event => event.mode ?? event.format],
  ['Location', event => event.location],
  ['Start', event => [formatDate(event.date), event.startTime].filter(Boolean).join(' ')],
  ['End', event => [formatDate(event.endDate), event.endTime].filter(Boolean).join(' ')],
  ['Registration closes', event => formatDate(event.registrationDeadline)],
  ['Eligibility', event => event.eligibility],
  ['Fee', event => event.registrationFeeType === 'Free' ? 'Free' : event.registrationFeeAmount || event.registrationFeeType],
  ['Teams', event => event.isTeamEvent ? [event.minTeamSize, event.maxTeamSize].filter(Boolean).join('–') : 'Individual'],
  ['Skills', event => Array.isArray(event.tags) ? event.tags.join(', ') : event.tags],
  ['Prizes', event => typeof event.prizes === 'string' ? event.prizes : ''],
];

export default function CompareEvents() {
  const [events, setEvents] = useState(null);
  const [choices, setChoices] = useState(['', '']);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    getAllEvents().then(result => {
      if (active) setEvents(result);
    }).catch(() => {
      if (active) setError('Published events could not be loaded.');
    });
    return () => { active = false; };
  }, []);
  const selected = choices.map(id => events?.find(event => event.id === id));

  return (
    <section style={{ maxWidth: 1050, margin: '32px auto', padding: '0 24px' }}>
      <Link to="/explore">Back to opportunities</Link>
      <h1 style={{ marginBlock: 16 }}>Compare opportunities</h1>
      {error && <p role="alert">{error}</p>}
      {!events && !error && <p role="status">Loading published events…</p>}
      {events && events.length < 2 && <p>At least two published events are needed for comparison.</p>}
      {events?.length >= 2 && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 16 }}>
            {choices.map((id, index) => (
              <label key={index}>
                Event {index + 1}
                <select className="form-input" value={id} onChange={event => {
                  const value = event.target.value;
                  setChoices(previous => previous.map((current, position) => position === index ? value : current));
                }}>
                  <option value="">Choose an event</option>
                  {events.filter(event => event.id === id || !choices.includes(event.id)).map(event => (
                    <option key={event.id} value={event.id}>{event.title}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {selected.every(Boolean) && (
            <div style={{ overflowX: 'auto', marginTop: 24 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 480 }}>
                <caption style={{ textAlign: 'left', paddingBlock: 12 }}>Published event details</caption>
                <thead><tr>
                  <th scope="col" style={{ textAlign: 'left', padding: 12 }}>Details</th>
                  {selected.map(event => <th key={event.id} scope="col" style={{ textAlign: 'left', padding: 12 }}><Link to={`/event/${event.id}`}>{event.title}</Link></th>)}
                </tr></thead>
                <tbody>{rows.map(([label, value]) => (
                  <tr key={label} style={{ borderTop: '1px solid var(--border-light)' }}>
                    <th scope="row" style={{ textAlign: 'left', padding: 12 }}>{label}</th>
                    {selected.map(event => <td key={event.id} style={{ padding: 12 }}>{value(event) || 'Not listed'}</td>)}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
