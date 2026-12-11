import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { createOrganizerRequest, getColleges } from '../backend/db';
import { PageTemplate, btn } from '../components/ui';

const input = { width: '100%', padding: 12, borderRadius: 12, border: '1px solid var(--border-light)', background: 'var(--surface)', color: 'var(--text-light)', fontSize: 14, boxSizing: 'border-box' };

/** Students ask to become an organizer (or a college admin). Approval happens in the admin screens. */
export default function BecomeOrganizer() {
  const { currentUser, userProfile } = useAuth();
  const navigate = useNavigate();
  const [colleges, setColleges] = useState([]);
  const [type, setType] = useState('organizer');
  const [collegeId, setCollegeId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { getColleges().then(setColleges).catch(() => {}); }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (!collegeId) return toast.error('Choose your college');
    setBusy(true);
    try {
      await createOrganizerRequest({ userId: currentUser.uid, name: userProfile?.displayName || currentUser.email, collegeId, type, reason });
      toast.success('Request sent. You will be notified once it is reviewed.');
      navigate('/');
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };

  return (
    <PageTemplate title="Request organizer access" subtitle="Tell us where you host events">
      <form onSubmit={submit} style={{ display: 'grid', gap: 16, maxWidth: 520 }}>
        <label>I want to be a
          <select value={type} onChange={(e) => setType(e.target.value)} style={{ ...input, marginTop: 6 }}>
            <option value="organizer">Event organizer</option>
            <option value="college_admin">College admin</option>
          </select></label>
        <label>College
          <select value={collegeId} onChange={(e) => setCollegeId(e.target.value)} style={{ ...input, marginTop: 6 }}>
            <option value="">Select your college</option>
            {colleges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
        {colleges.length === 0 && <p style={{ color: 'var(--muted-light)', fontSize: 13, margin: 0 }}>No colleges are listed yet. Ask the platform admin to add yours.</p>}
        <label>Why do you need access?
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} style={{ ...input, minHeight: 90, marginTop: 6 }} /></label>
        <button type="submit" disabled={busy} style={btn('primary')}>{busy ? 'Sending…' : 'Send request'}</button>
      </form>
    </PageTemplate>
  );
}
