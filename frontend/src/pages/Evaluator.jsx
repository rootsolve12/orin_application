import { useEffect, useState } from 'react';
import { Award, CheckCircle2, AlertTriangle, ExternalLink, Download, Star } from 'lucide-react';
import { downloadSubmissionFile, getEvaluationQueue, submitAssignedEvaluation } from '../firebase/firestore';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';

const CRITERIA = {
  innovation: 'Innovation',
  technicalDepth: 'Technical depth',
  problemSolving: 'Problem solving',
  feasibility: 'Feasibility',
  impact: 'Impact',
  presentation: 'Presentation',
};

const emptyScores = Object.fromEntries(Object.keys(CRITERIA).map((key) => [key, 7]));

export default function Evaluator() {
  const [queue, setQueue] = useState(null);
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState('');
  const [scores, setScores] = useState(emptyScores);
  const [feedback, setFeedback] = useState('');
  const [isShortlisted, setIsShortlisted] = useState(false);
  const [busy, setBusy] = useState(false);

  const assignment = queue?.find((item) => item.id === selected);

  useEffect(() => {
    let active = true;
    getEvaluationQueue()
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data) ? data : [];
        setQueue(list);
        const firstPending = list.find((item) => item.status === 'Assigned');
        if (firstPending) setSelected(firstPending.id);
      })
      .catch((error) => {
        if (active) setMessage(error.message);
      });
    return () => { active = false; };
  }, []);

  const totalScore = Object.values(scores).reduce((sum, v) => sum + Number(v || 0), 0);
  const assignedCount = queue?.filter((q) => q.status === 'Assigned').length || 0;
  const completedCount = queue?.filter((q) => ['Evaluated', 'Shortlisted'].includes(q.status)).length || 0;

  async function save(conflict) {
    if (!assignment) return;
    setBusy(true);
    setMessage('');
    try {
      await submitAssignedEvaluation(
        assignment.eventId,
        assignment.submissionUid,
        conflict ? { action: 'conflict' } : { rubricScores: scores, feedback, isShortlisted },
      );
      const updated = await getEvaluationQueue();
      setQueue(updated);
      setMessage(conflict ? 'Conflict of interest reported.' : 'Evaluation saved and recorded.');
      const nextPending = updated.find((item) => item.status === 'Assigned');
      if (nextPending) {
        setSelected(nextPending.id);
        setScores(emptyScores);
        setFeedback('');
        setIsShortlisted(false);
      }
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section style={{ maxWidth: 980, margin: '0 auto', padding: '28px 24px 72px', color: 'var(--text-light)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16, marginBottom: 24 }}>
        <div>
          <h1 className="heading-1" style={{ margin: '0 0 6px', fontSize: 30 }}>Evaluator Studio</h1>
          <p className="text-muted" style={{ margin: 0 }}>Score assigned project deliverables across the 60-point rubric or flag conflicts.</p>
        </div>
        {queue && (
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ padding: '8px 14px', borderRadius: 12, background: 'var(--surface)', border: '1px solid var(--border-light)', fontSize: 12, fontWeight: 700 }}>
              Pending: <strong style={{ color: 'var(--primary)' }}>{assignedCount}</strong>
            </div>
            <div style={{ padding: '8px 14px', borderRadius: 12, background: 'var(--surface)', border: '1px solid var(--border-light)', fontSize: 12, fontWeight: 700 }}>
              Completed: <strong style={{ color: '#10B981' }}>{completedCount}</strong>
            </div>
          </div>
        )}
      </div>

      {message && (
        <div role="status" style={{ padding: '12px 16px', borderRadius: 12, marginBottom: 18, background: 'var(--surface)', border: '1px solid var(--primary)', fontWeight: 700, fontSize: 13 }}>
          {message}
        </div>
      )}

      {!queue && !message && <p role="status" className="text-muted">Loading assignments…</p>}
      {queue?.length === 0 && (
        <EmptyState
          icon={Award}
          title="No evaluation assignments"
          description="Organizers will assign finalized project submissions to your review queue once evaluation opens."
        />
      )}

      {queue?.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20, alignItems: 'start' }}>
          {/* Queue List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label style={{ fontSize: 12, fontWeight: 800, color: 'var(--muted-light)', textTransform: 'uppercase' }}>
              Assigned Queue ({queue.length})
            </label>
            <select
              aria-label="Project assignment"
              className="form-input"
              value={selected}
              onChange={(event) => {
                setSelected(event.target.value);
                setScores(emptyScores);
                setFeedback('');
                setIsShortlisted(false);
              }}
            >
              <option value="">Select an assignment</option>
              {queue.map((item, index) => (
                <option key={item.id} value={item.id}>
                  {item.eventTitle} · {item.projectName || `Project ${index + 1}`} · {item.status}
                </option>
              ))}
            </select>

            {queue.map((item, index) => {
              const active = item.id === selected;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelected(item.id);
                    setScores(item.rubricScores || emptyScores);
                    setFeedback(item.feedback || '');
                    setIsShortlisted(item.status === 'Shortlisted');
                  }}
                  style={{
                    textAlign: 'left',
                    padding: 16,
                    borderRadius: 16,
                    background: 'var(--surface)',
                    border: `2px solid ${active ? 'var(--primary)' : 'var(--border-light)'}`,
                    cursor: 'pointer',
                    color: 'var(--text-light)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)' }}>{item.eventTitle}</span>
                    <StatusBadge status={item.status} />
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 15 }}>{item.projectName || `Project ${index + 1}`}</div>
                  {typeof item.totalScore === 'number' && (
                    <div style={{ fontSize: 12, color: 'var(--muted-light)', marginTop: 4 }}>
                      Score: {item.totalScore} / 60
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Rubric Card */}
          <div>
            {assignment ? (
              <article style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 20, padding: 24 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)' }}>{assignment.eventTitle}</div>
                    <h2 style={{ margin: '4px 0 0', fontSize: 20 }}>{assignment.projectName || 'Assigned Deliverable'}</h2>
                  </div>
                  <StatusBadge status={assignment.status} />
                </div>

                {(assignment.links.length > 0 || assignment.files.length > 0) && (
                  <div style={{ padding: 14, borderRadius: 12, background: 'var(--bg-light)', border: '1px solid var(--border-light)', marginBottom: 18 }}>
                    <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 8, color: 'var(--muted-light)', textTransform: 'uppercase' }}>Deliverables</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {assignment.links.filter((link) => typeof link.url === 'string' && link.url.startsWith('https://')).map((link, index) => (
                        <a
                          key={index}
                          href={link.url}
                          target="_blank"
                          rel="noreferrer"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border-light)', color: 'var(--primary)', fontWeight: 700, fontSize: 12, textDecoration: 'none' }}
                        >
                          <ExternalLink size={13} /> {link.type || 'Project link'}
                        </a>
                      ))}
                      {assignment.files.map((file, index) => (
                        <button
                          key={index}
                          type="button"
                          onClick={() => downloadSubmissionFile(file).catch(() => setMessage('File unavailable offline / in demo mode.'))}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border-light)', color: 'var(--text-light)', fontWeight: 600, fontSize: 12, cursor: 'pointer' }}
                        >
                          <Download size={13} /> {file.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {assignment.status === 'Assigned' ? (
                  <form onSubmit={(event) => { event.preventDefault(); void save(false); }} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderRadius: 12, background: 'var(--primary-light)' }}>
                      <span style={{ fontWeight: 700, fontSize: 13 }}>Total Rubric Score</span>
                      <span style={{ fontWeight: 900, fontSize: 18, color: 'var(--primary)' }}>{totalScore} / 60</span>
                    </div>

                    {Object.entries(CRITERIA).map(([key, label]) => (
                      <div key={key}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, marginBottom: 4 }}>
                          <label htmlFor={`rubric-${key}`}>{label}</label>
                          <span style={{ color: 'var(--primary)' }}>{scores[key]} / 10</span>
                        </div>
                        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                          <input
                            id={`rubric-${key}`}
                            type="range"
                            min="0"
                            max="10"
                            step="1"
                            value={scores[key]}
                            onChange={(event) => setScores((prev) => ({ ...prev, [key]: Number(event.target.value) }))}
                            style={{ flex: 1, accentColor: 'var(--primary)' }}
                          />
                          <input
                            className="form-input"
                            type="number"
                            min="0"
                            max="10"
                            step="1"
                            required
                            aria-label={`${label} numeric score`}
                            value={scores[key]}
                            onChange={(event) => setScores((prev) => ({ ...prev, [key]: Number.isNaN(event.target.valueAsNumber) ? 0 : Math.min(10, Math.max(0, event.target.valueAsNumber)) }))}
                            style={{ width: 64, padding: '6px 8px', textAlign: 'center' }}
                          />
                        </div>
                      </div>
                    ))}

                    <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontWeight: 700, fontSize: 13 }}>
                      <input type="checkbox" checked={isShortlisted} onChange={(e) => setIsShortlisted(e.target.checked)} style={{ width: 18, height: 18, accentColor: 'var(--primary)' }} />
                      <Star size={15} color="#F59E0B" /> Recommend for Shortlist / Finals
                    </label>

                    <div>
                      <label className="form-label">Constructive Feedback</label>
                      <textarea
                        className="form-input"
                        rows={3}
                        maxLength={4000}
                        placeholder="Highlight technical strengths, scalability, and next improvements..."
                        value={feedback}
                        onChange={(event) => setFeedback(event.target.value)}
                      />
                    </div>

                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      <button type="submit" className="btn-primary" disabled={busy} style={{ flex: 2, padding: '12px 18px', borderRadius: 12, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                        <CheckCircle2 size={16} /> Submit Evaluation
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => { if (window.confirm('Report a conflict of interest for this assignment?')) void save(true); }}
                        style={{ flex: 1, padding: '12px 14px', borderRadius: 12, border: '1px solid #FCA5A5', background: 'rgba(239,68,68,0.08)', color: '#EF4444', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                      >
                        <AlertTriangle size={15} /> Report Conflict
                      </button>
                    </div>
                  </form>
                ) : (
                  <div style={{ padding: 14, borderRadius: 12, background: 'var(--bg-light)', border: '1px solid var(--border-light)' }}>
                    <div style={{ fontWeight: 800, marginBottom: 4 }}>Evaluation Recorded ({assignment.status})</div>
                    {assignment.feedback && <p style={{ margin: 0, fontSize: 13, color: 'var(--muted-light)' }}>{assignment.feedback}</p>}
                  </div>
                )}
              </article>
            ) : (
              <div style={{ padding: 32, borderRadius: 20, border: '1px dashed var(--border-light)', textAlign: 'center', color: 'var(--muted-light)' }}>
                Select an assigned submission from the queue to open the grading rubric.
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
