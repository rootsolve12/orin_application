import { useState } from 'react';
import { Link } from 'react-router-dom';
import { sendEmailVerification } from 'firebase/auth';
import { Briefcase, CheckCircle2, AlertCircle, Building2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { updateUserProfile } from '../firebase/firestore';

export default function OrganizerApplication() {
  const { currentUser, userProfile, refreshProfile, isDemoMode, isOrganizer, startDemo } = useAuth();
  const [institution, setInstitution] = useState(userProfile?.institution || '');
  const [clubOrDepartment, setClubOrDepartment] = useState(userProfile?.department || '');
  const [organizerRole, setOrganizerRole] = useState('Student Club Lead');
  const [eventScope, setEventScope] = useState('Hackathons & Coding Contests');
  const [justification, setJustification] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage('');
    setError('');
    if (!institution.trim() || !clubOrDepartment.trim() || !justification.trim()) {
      setError('Please fill in your institution, club/department, and organizer justification.');
      return;
    }

    setPending(true);
    try {
      if (!isDemoMode && typeof currentUser?.reload === 'function') {
        await currentUser.reload();
        if (!currentUser.emailVerified) {
          await sendEmailVerification(currentUser);
          setMessage('Verification email sent. Verify your email address, then submit your organizer request again.');
          return;
        }
      }

      await updateUserProfile(currentUser.uid, {
        organizerInterest: true,
        institution: institution.trim(),
        department: clubOrDepartment.trim(),
        organizerApplication: {
          institution: institution.trim(),
          clubOrDepartment: clubOrDepartment.trim(),
          organizerRole,
          eventScope,
          justification: justification.trim(),
          submittedAt: new Date().toISOString(),
        },
      });
      await refreshProfile();
      setMessage('Organizer access request submitted for College Admin review.');
    } catch (err) {
      console.error(err);
      setError(err.message || 'Could not submit your organizer request. Please try again.');
    } finally {
      setPending(false);
    }
  }

  if (isOrganizer) {
    return (
      <section className="card" style={{ maxWidth: 600, margin: '32px auto', padding: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <ShieldCheck size={24} color="#10B981" />
          <h1 style={{ margin: 0 }}>Organizer Access Active</h1>
        </div>
        <p className="text-muted">Your account is approved to create and manage academic events on ORIN.</p>
        <Link to="/organizer" className="btn btn-primary" style={{ display: 'inline-block', textDecoration: 'none', marginTop: 8 }}>
          Open Organizer Hub
        </Link>
      </section>
    );
  }

  return (
    <section className="card" style={{ maxWidth: 640, margin: '32px auto', padding: 28 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
        <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Briefcase size={22} />
        </div>
        <div>
          <h1 style={{ margin: 0, fontSize: 24 }}>Organizer Access Request</h1>
          <p className="text-muted" style={{ margin: 0, fontSize: 13 }}>
            Approved organizers can publish events, review applicants, and issue verified certificates.
          </p>
        </div>
      </div>

      {userProfile?.organizerInterest ? (
        <div style={{ marginTop: 20, padding: 18, borderRadius: 14, background: 'var(--bg-light)', border: '1px solid var(--border-light)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, color: '#10B981', marginBottom: 8 }}>
            <CheckCircle2 size={18} /> Request Under Review
          </div>
          <p style={{ margin: '0 0 12px', fontSize: 14, color: 'var(--text-light)' }}>
            Your organizer request{userProfile?.organizerApplication?.institution ? ` for ${userProfile.organizerApplication.institution}` : ''} is awaiting review by your College Admin. Sign out and sign back in via{' '}
            <Link to="/organizer/login" style={{ color: 'var(--primary)', fontWeight: 700 }}>/organizer/login</Link> once approved.
          </p>
          {isDemoMode && (
            <button
              type="button"
              onClick={() => startDemo('institution')}
              className="btn-primary"
              style={{ padding: '9px 14px', borderRadius: 10, fontSize: 13 }}
            >
              Demo Tip: Switch to College Admin to Approve Yourself
            </button>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 20 }}>
          {error && (
            <div role="alert" style={{ padding: 12, borderRadius: 10, background: 'rgba(239,68,68,0.1)', color: '#EF4444', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertCircle size={16} /> {error}
            </div>
          )}
          {message && (
            <div role="status" style={{ padding: 12, borderRadius: 10, background: 'rgba(16,185,129,0.1)', color: '#10B981', fontSize: 13, fontWeight: 600 }}>
              {message}
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>College / Institution *</label>
            <input
              className="form-input"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder="e.g. IIT Madras"
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Club / Department *</label>
              <input
                className="form-input"
                value={clubOrDepartment}
                onChange={(e) => setClubOrDepartment(e.target.value)}
                placeholder="e.g. WebOps & Blockchain Club"
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Role on Campus</label>
              <select className="form-input" value={organizerRole} onChange={(e) => setOrganizerRole(e.target.value)}>
                <option>Student Club Lead</option>
                <option>Technical Society Secretary</option>
                <option>Faculty Advisor</option>
                <option>Department Coordinator</option>
              </select>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Primary Event Types</label>
            <select className="form-input" value={eventScope} onChange={(e) => setEventScope(e.target.value)}>
              <option>Hackathons & Coding Contests</option>
              <option>Technical Workshops & Bootcamps</option>
              <option>Design & Case Competitions</option>
              <option>Campus Symposiums & Seminars</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Why do you need Organizer access? *</label>
            <textarea
              className="form-input"
              rows={3}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Briefly describe upcoming events you plan to host..."
              required
            />
          </div>

          <button className="btn btn-primary" type="submit" disabled={pending}>
            {pending ? 'Submitting Request…' : 'Request Organizer Access'}
          </button>

          <p className="text-muted" style={{ fontSize: 12, margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Building2 size={14} /> Already approved?{' '}
            <Link to="/organizer/login" style={{ color: 'var(--primary)', fontWeight: 700 }}>Sign in at Organizer Portal</Link>
          </p>
        </form>
      )}
    </section>
  );
}
