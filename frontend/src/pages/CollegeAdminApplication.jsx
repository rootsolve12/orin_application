import { useEffect, useState } from 'react';
import { Building2, CheckCircle2, Clock } from 'lucide-react';
import { sendEmailVerification } from 'firebase/auth';
import { useAuth } from '../contexts/AuthContext';
import { applyForCollegeAdmin, getMyCollegeAdminRequest } from '../firebase/firestore';
import StatusBadge from '../components/ui/StatusBadge';

export default function CollegeAdminApplication() {
  const { currentUser, userProfile, isGovernance } = useAuth();
  const [collegeName, setCollegeName] = useState(userProfile?.institution || '');
  const [designation, setDesignation] = useState('');
  const [note, setNote] = useState('');
  const [existing, setExisting] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!currentUser?.uid) return;
    getMyCollegeAdminRequest(currentUser.uid)
      .then((req) => setExisting(req))
      .catch(() => null)
      .finally(() => setLoading(false));
  }, [currentUser?.uid]);

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage('');
    setBusy(true);
    try {
      await currentUser.reload();
      if (!currentUser.emailVerified) {
        await sendEmailVerification(currentUser);
        setMessage('Verification email sent. Verify your email first, then submit again.');
        return;
      }
      const res = await applyForCollegeAdmin({ collegeName, designation, note });
      setExisting({ status: res.status || 'Pending', collegeName: res.collegeName || collegeName });
      setMessage('Your college representative request has been submitted for Super Admin review.');
    } catch (err) {
      setMessage(err.message || 'Unable to submit request.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ maxWidth: 620, margin: '32px auto', padding: '0 20px' }}>
      <section style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 20, padding: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Building2 size={22} />
          </div>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>Represent Your College</h1>
            <p style={{ fontSize: 13, color: 'var(--muted-light)', margin: '4px 0 0' }}>
              Request College Admin access to review organizers and oversee events at your institution.
            </p>
          </div>
        </div>

        {isGovernance ? (
          <div style={{ padding: 16, borderRadius: 12, background: 'var(--bg-light)', display: 'flex', alignItems: 'center', gap: 10 }}>
            <CheckCircle2 size={18} color="#10B981" />
            <span>Your account already has administrative access.</span>
          </div>
        ) : loading ? (
          <p style={{ color: 'var(--muted-light)', fontSize: 14 }}>Checking request status...</p>
        ) : existing?.status === 'Pending' ? (
          <div style={{ padding: 18, borderRadius: 14, background: 'var(--bg-light)', border: '1px solid var(--border-light)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Clock size={16} color="var(--primary)" /> Application Under Review
              </strong>
              <StatusBadge status="Pending" />
            </div>
            <p style={{ fontSize: 13, color: 'var(--muted-light)', margin: 0 }}>
              Institution: <strong>{existing.collegeName}</strong>. Once approved by a Super Admin, sign out and sign back in to open the College Admin console.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 16 }}>
            {existing?.status === 'Rejected' && (
              <div style={{ padding: 12, borderRadius: 10, background: 'rgba(239, 68, 68, 0.08)', color: '#B91C1C', fontSize: 13 }}>
                Previous request was declined{existing.reviewNote ? `: ${existing.reviewNote}` : '.'} You may submit updated details below.
              </div>
            )}
            <div>
              <label className="form-label">College / Institution Name *</label>
              <input
                type="text"
                required
                className="form-input"
                value={collegeName}
                onChange={(e) => setCollegeName(e.target.value)}
                placeholder="e.g. IIT Madras"
              />
            </div>
            <div>
              <label className="form-label">Role / Designation *</label>
              <input
                type="text"
                required
                className="form-input"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="e.g. Student Affairs Coordinator / Faculty Advisor"
              />
            </div>
            <div>
              <label className="form-label">Verification Details</label>
              <textarea
                className="form-input"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Official department, club, or verification context..."
              />
            </div>
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? 'Submitting...' : 'Submit College Admin Request'}
            </button>
          </form>
        )}
        {message && <p role="status" style={{ marginTop: 14, fontSize: 13, fontWeight: 600 }}>{message}</p>}
      </section>
    </div>
  );
}
