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
  const [filter, setFilter] = useState('All');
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

  async function save(action) {
    if (action !== 'conflict' && !Object.values(scores).every(score => Number.isInteger(score) && score >= 0 && score <= 10)) {
      setMessage('Enter a whole-number score from 0 to 10 for each criterion.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await submitAssignedEvaluation(assignment.eventId, assignment.submissionUid, action === 'conflict'
        ? { action }
        : { action, rubricScores: scores, feedback, isShortlisted: false });
      setQueue(await getEvaluationQueue());
      setMessage({ conflict: 'Conflict of interest reported.', draft: 'Draft saved.', submit: 'Evaluation submitted.' }[action]);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  const visible = queue?.filter(item => filter === 'All' || item.status === filter);
  return (
    <section style={{ maxWidth: 860, margin: '32px auto', padding: 24 }}>
      <h1>Evaluation assignments</h1>
      {message && <p role="status">{message}</p>}
      {!queue && !message && <p role="status">Loading assignments…</p>}
      {queue?.length === 0 && <p>You have no evaluation assignments.</p>}
      {queue?.length > 0 && <>
        <p>{queue.filter(item => item.status === 'Completed').length} completed · {queue.filter(item => item.status === 'Assigned').length} awaiting review</p>
        <label>Status <select value={filter} disabled={busy} onChange={event => {
          setFilter(event.target.value);
          setSelected('');
        }}>
          {['All', 'Assigned', 'Completed', 'Conflict reported'].map(status => <option key={status}>{status}</option>)}
        </select></label>
        {visible.length > 0 ? <label>
          Project assignment
          <select className="form-input" value={selected} disabled={busy} onChange={event => {
            const next = queue.find(item => item.id === event.target.value);
            setSelected(event.target.value);
            setScores(next?.draft?.rubricScores ?? emptyScores);
            setFeedback(next?.draft?.feedback ?? '');
          }}>
            <option value="">Select an assignment</option>
            {visible.map((item, index) => <option key={item.id} value={item.id}>{item.eventTitle}{item.roundName && ` · ${item.roundName}`} · Project {index + 1} · {item.status}</option>)}
          </select>
        </label> : <p>No assignments match this status.</p>}
      </>}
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
          {assignment.evaluation && <section>
            <h3>Your submitted evaluation</h3>
            <p>Score {assignment.evaluation.totalScore}/60</p>
            <p>{assignment.evaluation.feedback}</p>
          </section>}
          {assignment.status === 'Assigned' && (
            <form onSubmit={event => { event.preventDefault(); void save('submit'); }}>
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
              <button type="button" disabled={busy} onClick={() => { void save('draft'); }}>Save draft</button>
              <button type="submit" className="btn-primary" disabled={busy}>Submit evaluation</button>
              <button type="button" disabled={busy} onClick={() => { if (window.confirm('Report a conflict for this assignment?')) void save('conflict'); }}>
                Report a conflict
              </button>
            </form>
          )}
        </article>
      )}
    </section>
  );
}
