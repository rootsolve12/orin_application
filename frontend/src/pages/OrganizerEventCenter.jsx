import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Download, Megaphone, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import {
  getEvent, getEventRegistrations, getEventSubmissions, updateRegistrationStatus, addNotification, postAnnouncement, getAnnouncements,
  computeFunnel, normalizeStatus, STATUS_TRANSITIONS, transitionEventStatus, duplicateEvent, inviteCoOrganizer, getCoOrganizers, removeCoOrganizer,
} from '../firebase/firestore';
import { PageTemplate, StatusBadge, ResponsiveTable, Skeleton, EmptyState, btn } from '../components/ui';
import QrScanner from '../components/QrScanner';
import RoundsBuilder from '../components/RoundsBuilder';

const TABS = ['Registrations', 'Rounds & Shortlisting', 'Check-in', 'Announcements', 'Analytics', 'Certificates', 'Settings'];
const input = { padding: 10, borderRadius: 10, border: '1px solid var(--border-light)', background: 'var(--bg-light)', color: 'var(--text-light)', fontSize: 14, width: '100%', boxSizing: 'border-box' };
const LABEL = { published: 'Publish', pending_approval: 'Submit for approval', draft: 'Move to draft', registration_closed: 'Close registration', in_progress: 'Start event', completed: 'Mark completed', archived: 'Archive' };

export default function OrganizerEventCenter() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [tab, setTab] = useState('Registrations');
  const [event, setEvent] = useState(null);
  const [regs, setRegs] = useState(null);
  const [subs, setSubs] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [anns, setAnns] = useState([]);
  const [annText, setAnnText] = useState('');
  const [coOrgs, setCoOrgs] = useState([]);
  const [coEmail, setCoEmail] = useState('');

  const load = useCallback(async () => {
    const [e, r, s, a, c] = await Promise.all([getEvent(id), getEventRegistrations(id), getEventSubmissions(id).catch(() => []), getAnnouncements(id).catch(() => []), getCoOrganizers(id).catch(() => [])]);
    setEvent(e); setRegs(r); setSubs(s); setAnns(a); setCoOrgs(c);
  }, [id]);
  useEffect(() => { load().catch((e) => { console.error(e); setRegs([]); }); }, [load]);

  const bulk = async (status) => {
    if (!selected.size) return toast.error('Select registrations first');
    await Promise.all([...selected].map(async (uid) => {
      await updateRegistrationStatus(id, uid, status);
      if (status !== 'Pending') await addNotification(uid, { type: `registration_${status.toLowerCase()}`, title: `Registration ${status.toLowerCase()}`, message: `Your registration for ${event.title} was ${status.toLowerCase()}.`, eventId: id });
    }));
    toast.success(`${selected.size} marked ${status}`);
    setSelected(new Set()); load();
  };

  const exportCsv = () => {
    const rows = [['userId', 'name', 'email', 'status'], ...regs.map((r) => [r.userId, r.formData?.name || r.formData?.fullName || '', r.formData?.email || '', r.status])];
    const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `${event.title}-registrations.csv`; a.click();
  };

  const postAnn = async () => { if (!annText.trim()) return; await postAnnouncement(id, currentUser.uid, annText.trim()); setAnnText(''); toast.success('Announcement posted'); load(); };
  const go = async (to) => { try { await transitionEventStatus(id, event.status, to, currentUser.uid); toast.success(`Event is now ${to.replace('_', ' ')}`); load(); } catch (e) { toast.error(e.message); } };

  if (!event || !regs) return <PageTemplate title="Loading…"><Skeleton count={4} /></PageTemplate>;
  const status = normalizeStatus(event.status);
  const funnel = computeFunnel(regs, subs);
  const toggle = (uid) => setSelected((s) => { const n = new Set(s); n.has(uid) ? n.delete(uid) : n.add(uid); return n; });

  return (
    <PageTemplate title={event.title} badges={<StatusBadge status={event.status} />} tabs={TABS} activeTab={tab} onTab={setTab}
      actions={<button style={btn()} onClick={() => navigate(`/event/${id}`)}>Public page</button>}
      stats={[{ label: 'Registered', value: regs.length }, { label: 'Pending', value: regs.filter((r) => String(r.status).toLowerCase() === 'pending').length }, { label: 'Submissions', value: subs.length }, { label: 'Views', value: event.viewCount || 0 }]}>

      {tab === 'Registrations' && (<>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
          <button style={btn('primary')} onClick={() => bulk('Approved')}>Approve</button>
          <button style={btn()} onClick={() => bulk('Waitlisted')}>Waitlist</button>
          <button style={btn('danger')} onClick={() => bulk('Rejected')}>Reject</button>
          <button style={btn()} onClick={exportCsv}><Download size={12} /> CSV</button>
          <span style={{ alignSelf: 'center', fontSize: 13, color: 'var(--muted-light)' }}>{selected.size} selected</span>
        </div>
        <ResponsiveTable rowKey="userId" rows={regs} empty={<EmptyState icon={<Users />} title="No registrations yet" hint="Share your event link to start collecting sign-ups." />}
          columns={[
            { key: 'sel', label: '', render: (r) => <input type="checkbox" aria-label="Select" checked={selected.has(r.userId)} onChange={() => toggle(r.userId)} /> },
            { key: 'name', label: 'Participant', render: (r) => r.formData?.name || r.formData?.fullName || r.userId },
            { key: 'email', label: 'Email', render: (r) => r.formData?.email || '—' },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge lifecycle={false} status={r.status} /> },
          ]} />
      </>)}

      {tab === 'Rounds & Shortlisting' && (<>
        <RoundsBuilder eventId={id} />
        <h3 style={{ margin: '32px 0 12px' }}>Submissions</h3>
        <ResponsiveTable rowKey="userId" rows={subs} empty={<EmptyState title="No submissions yet" hint="Submissions appear here once participants submit." />}
          columns={[{ key: 'userId', label: 'Participant' }, { key: 'link', label: 'Link', render: (s) => s.link ? <a href={s.link} target="_blank" rel="noreferrer">Open</a> : '—' }, { key: 'score', label: 'Score', render: (s) => s.evaluation?.total ?? '—' }]} />
        <button style={{ ...btn(), marginTop: 16 }} onClick={() => navigate('/organizer/review')}>Open 6-factor rubric evaluation →</button>
      </>)}

      {tab === 'Check-in' && (<div style={{ display: 'grid', gap: 16 }}>
        <p style={{ color: 'var(--muted-light)', margin: 0 }}>{regs.filter((r) => r.checkedIn).length} of {regs.filter((r) => String(r.status).toLowerCase() === 'approved').length} approved participants checked in. Scan each participant's pass QR.</p>
        <QrScanner eventId={id} onCheckedIn={load} />
      </div>)}

      {tab === 'Announcements' && (<div style={{ display: 'grid', gap: 16 }}>
        <textarea aria-label="Announcement" placeholder="Write an announcement (Markdown supported)" value={annText} onChange={(e) => setAnnText(e.target.value)} style={{ ...input, minHeight: 90 }} />
        <div><button style={btn('primary')} onClick={postAnn}><Megaphone size={12} /> Post</button></div>
        {anns.length === 0 ? <EmptyState icon={<Megaphone />} title="No announcements" hint="Post one to notify all participants." /> :
          anns.map((a) => <div key={a.id} style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 16, padding: 16 }}>{a.message}</div>)}
      </div>)}

      {tab === 'Analytics' && (<div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 16, padding: 16 }}>
        <h3 style={{ marginTop: 0 }}>Drop-off funnel</h3>
        <div style={{ height: 300 }}><ResponsiveContainer><BarChart data={funnel}><CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" /><XAxis dataKey="stage" stroke="var(--muted-light)" /><YAxis allowDecimals={false} stroke="var(--muted-light)" /><Tooltip /><Bar dataKey="value" fill="#8B5CF6" radius={[8, 8, 0, 0]} /></BarChart></ResponsiveContainer></div>
      </div>)}

      {tab === 'Certificates' && <EmptyState title="Issue certificates from the review tools" hint="Certificates are issued per evaluated submission." action={<button style={btn('primary')} onClick={() => navigate('/organizer/review')}>Open review tools</button>} />}

      {tab === 'Settings' && (<div style={{ display: 'grid', gap: 24 }}>
        <section><h3>Lifecycle</h3><p style={{ color: 'var(--muted-light)', fontSize: 14 }}>Current status: <StatusBadge status={event.status} /></p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(STATUS_TRANSITIONS[status] || []).map((to) => <button key={to} style={btn(to === 'archived' ? 'danger' : 'ghost')} onClick={() => go(to)}>{LABEL[to] || to}</button>)}
            {!(STATUS_TRANSITIONS[status] || []).length && <span style={{ color: 'var(--muted-light)' }}>No further transitions.</span>}
          </div></section>
        <section><h3>Duplicate</h3><button style={btn()} onClick={async () => navigate(`/organizer/events/${await duplicateEvent(id, currentUser.uid)}`)}>Clone into new draft</button></section>
        <section><h3>Co-organizers</h3>
          <div style={{ display: 'flex', gap: 8 }}><input aria-label="Co-organizer email" placeholder="email@college.edu" value={coEmail} onChange={(e) => setCoEmail(e.target.value)} style={input} />
            <button style={btn('primary')} onClick={async () => { if (!coEmail.includes('@')) return toast.error('Enter a valid email'); await inviteCoOrganizer(id, coEmail, currentUser.uid); setCoEmail(''); load(); }}>Invite</button></div>
          <ul style={{ paddingLeft: 18 }}>{coOrgs.map((c) => <li key={c.id}>{c.email} — {c.status} <button style={{ ...btn(), padding: '2px 8px', marginLeft: 8 }} onClick={async () => { await removeCoOrganizer(id, c.id); load(); }}>Remove</button></li>)}</ul>
          <p style={{ fontSize: 12, color: 'var(--muted-light)' }}>Co-organizers are scoped to this event only.</p></section>
      </div>)}
    </PageTemplate>
  );
}
