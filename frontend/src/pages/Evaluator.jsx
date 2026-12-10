import { useEffect, useState } from 'react';
import { downloadSubmissionFile, getEvaluationQueue, submitAssignedEvaluation } from '../firebase/firestore';

const criteria = {
  innovation: 'Innovation',
  technicalDepth: 'Technical depth',
  problemSolving: 'Problem solving',
  feasibility: 'Feasibility',
  impact: 'Impact',
  presentation: 'Presentation',
};
const emptyScores = Object.fromEntries(Object.keys(criteria).map(key => [key, 0]));

export default function Evaluator() {
  const [queue, setQueue] = useState(null);
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState('');
  const [scores, setScores] = useState(emptyScores);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const assignment = queue?.find(item => item.id === selected);

  useEffect(() => {
    let active = true;
    getEvaluationQueue().then(data => {
      if (active) setQueue(data);
    }).catch(error => {
      if (active) setMessage(error.message);
    });
    return () => { active = false; };
  }, []);

  async function save(conflict) {
    setBusy(true);
    setMessage('');
    try {
      await submitAssignedEvaluation(assignment.eventId, assignment.submissionUid, conflict
        ? { action: 'conflict' }
        : { rubricScores: scores, feedback, isShortlisted: false });
      setQueue(await getEvaluationQueue());
      setMessage(conflict ? 'Conflict of interest reported.' : 'Evaluation submitted.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section style={{ maxWidth: 860, margin: '32px auto', padding: 24 }}>
      <h1>Evaluation assignments</h1>
      {message && <p role="status">{message}</p>}
      {!queue && !message && <p role="status">Loading assignments…</p>}
      {queue?.length === 0 && <p>You have no evaluation assignments.</p>}
      {queue?.length > 0 && (
        <label>
          Project assignment
          <select className="form-input" value={selected} onChange={event => {
            setSelected(event.target.value);
            setScores(emptyScores);
            setFeedback('');
          }}>
            <option value="">Select an assignment</option>
            {queue.map((item, index) => <option key={item.id} value={item.id}>{item.eventTitle}{item.roundName && ` · ${item.roundName}`} · Project {index + 1} · {item.status}</option>)}
          </select>
        </label>
      )}
      {assignment && (
        <article style={{ border: '1px solid var(--border-light)', padding: 20, marginTop: 20 }}>
          <h2>{assignment.eventTitle}</h2>
          {assignment.roundName && <p>{assignment.roundName}</p>}
          <ul>
            {assignment.links.filter(link => typeof link.url === 'string' && link.url.startsWith('https://')).map((link, index) => (
              <li key={index}><a href={link.url} target="_blank" rel="noreferrer">{link.type || 'Project link'}</a></li>
            ))}
            {assignment.files.map((file, index) => (
              <li key={index}><button type="button" onClick={() => downloadSubmissionFile(file).catch(() => setMessage('File unavailable.'))}>{file.name}</button></li>
            ))}
          </ul>
          {assignment.status === 'Assigned' && (
            <form onSubmit={event => { event.preventDefault(); void save(false); }}>
              {Object.entries(criteria).map(([key, label]) => (
                <label key={key} style={{ display: 'block', marginTop: 12 }}>
                  {label} out of 10
                  <input className="form-input" type="number" min="0" max="10" step="1" required
                    value={scores[key]} onChange={event => setScores(previous => ({ ...previous, [key]: event.target.valueAsNumber }))} />
                </label>
              ))}
              <label style={{ display: 'block', marginTop: 12 }}>
                Feedback
                <textarea className="form-input" maxLength={4000} value={feedback} onChange={event => setFeedback(event.target.value)} />
              </label>
              <button type="submit" className="btn-primary" disabled={busy}>Submit evaluation</button>
              <button type="button" disabled={busy} onClick={() => { if (window.confirm('Report a conflict for this assignment?')) void save(true); }}>
                Report a conflict
              </button>
            </form>
          )}
        </article>
      )}
    </section>
  );
}
