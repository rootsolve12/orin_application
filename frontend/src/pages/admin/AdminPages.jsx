import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Inbox, Building2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import {
  getOrganizerRequests, resolveOrganizerRequest, getCollegeOrganizers, revokeOrganizer, getCollegeEvents, getEvent, getEventRegistrations,
  getEventRounds, getColleges, createCollege, setCollegeSuspended, getFlaggedEvents, moderateEvent, getAuditLogs, getAllEvents, getAllUsers, normalizeStatus,
} from '../../backend/db';
import { PageTemplate, StatusBadge, ResponsiveTable, Skeleton, EmptyState, btn } from '../../components/ui';

const ACC = { college: '#0EA5E9', super: '#EF4444' };
const useLoad = (fn, deps) => {
  const [data, setData] = useState(null);
  const reload = useCallback(() => fn().then(setData).catch((e) => { console.error(e); setData([]); }), deps); // eslint-disable-line
  useEffect(() => { reload(); }, [reload]);
  return [data, reload];
};
const collegeOf = (p) => p?.collegeId || p?.college;

/* ───────── Requests queue (college-scoped, or platform-wide for college-admin requests) ───────── */
export function RequestsQueue({ scope }) {
  const { currentUser, userProfile } = useAuth();
  const cid = scope === 'college' ? collegeOf(userProfile) : null;
  const [rows, reload] = useLoad(async () => (await getOrganizerRequests(cid)).filter((r) => (scope === 'super' ? r.type === 'college_admin' : r.type !== 'college_admin')), [cid, scope]);
  const act = async (r, s) => { await resolveOrganizerRequest(r.id, s, currentUser.uid, r.userId, r.collegeId, r.type); toast.success(`Request ${s}`); reload(); };
  return (
    <PageTemplate accent={ACC[scope]} title={scope === 'super' ? 'College admin requests' : 'Organizer requests'} subtitle="Approve or reject pending requests">
      {!rows ? <Skeleton /> : <ResponsiveTable rows={rows} empty={<EmptyState icon={<Inbox />} title="Queue is empty" hint="New requests will show up here." />}
        columns={[{ key: 'name', label: 'Applicant', render: (r) => r.name || r.userId }, { key: 'collegeId', label: 'College' }, { key: 'status', label: 'Status', render: (r) => <StatusBadge lifecycle={false} status={r.status || 'pending'} /> },
          { key: 'a', label: '', render: (r) => (!r.status || r.status === 'pending') && <span style={{ display: 'flex', gap: 8 }}><button style={btn('primary')} onClick={() => act(r, 'approved')}>Approve</button><button style={btn('danger')} onClick={() => act(r, 'rejected')}>Reject</button></span> }]} />}
    </PageTemplate>
  );
}

/* ───────── Dashboards ───────── */
function EventsTable({ events, base }) {
  const navigate = useNavigate();
  return <ResponsiveTable rows={events} empty={<EmptyState title="No events" />} columns={[
    { key: 'title', label: 'Event', render: (e) => <a href={`${base}/${e.id}`} onClick={(x) => { x.preventDefault(); navigate(`${base}/${e.id}`); }} style={{ fontWeight: 800, color: 'var(--text-light)' }}>{e.title}</a> },
    { key: 's', label: 'Status', render: (e) => <StatusBadge status={e.status} /> }, { key: 'registeredCount', label: 'Registered', render: (e) => e.registeredCount || 0 }]} />;
}

export function CollegeDashboard() {
  const { userProfile } = useAuth();
  const cid = collegeOf(userProfile);
  const [data] = useLoad(async () => ({ events: await getCollegeEvents(cid), orgs: await getCollegeOrganizers(cid) }), [cid]);
  return (
    <PageTemplate accent={ACC.college} title="College dashboard" subtitle={cid} stats={data && [
      { label: 'Events hosted', value: data.events.length }, { label: 'Registrations', value: data.events.reduce((s, e) => s + (e.registeredCount || 0), 0) }, { label: 'Active organizers', value: data.orgs.length }]}>
      {!data ? <Skeleton /> : <EventsTable events={data.events} base="/college-admin/events" />}
    </PageTemplate>
  );
}

export function OrganizerDirectory() {
  const { currentUser, userProfile } = useAuth();
  const cid = collegeOf(userProfile);
  const [rows, reload] = useLoad(() => getCollegeOrganizers(cid), [cid]);
  return (
    <PageTemplate accent={ACC.college} title="Organizer directory" subtitle="Approved organizers at your college">
      {!rows ? <Skeleton /> : <ResponsiveTable rows={rows} empty={<EmptyState title="No organizers yet" />} columns={[
        { key: 'displayName', label: 'Name', render: (u) => u.displayName || u.email }, { key: 'email', label: 'Email' },
        { key: 'a', label: '', render: (u) => <button style={btn('danger')} onClick={async () => { if (confirm(`Revoke ${u.displayName || u.email}?`)) { await revokeOrganizer(u.id, currentUser.uid, cid); toast.success('Revoked'); reload(); } }}>Revoke</button> }]} />}
    </PageTemplate>
  );
}

/* Event monitor: read-only drill-down, reused unscoped by Super Admin */
export function EventMonitor() {
  const { id } = useParams();
  const [d] = useLoad(async () => { const [e, r, rd] = await Promise.all([getEvent(id), getEventRegistrations(id), getEventRounds(id)]); return { e, r, rd }; }, [id]);
  if (!d) return <PageTemplate title="Loading…"><Skeleton /></PageTemplate>;
  const { e, r, rd } = d;
  return (
    <PageTemplate accent={ACC.college} title={e?.title || 'Event'} badges={e && <StatusBadge status={e.status} />}
      stats={[{ label: 'Registrations', value: r.length }, { label: 'Approved', value: r.filter((x) => String(x.status).toLowerCase() === 'approved').length }, { label: 'Rounds', value: rd.length }, { label: 'Views', value: e?.viewCount || 0 }]}>
      {e?.flagged && <div style={{ padding: 12, borderRadius: 12, background: 'rgba(239,68,68,.12)', color: '#DC2626', fontWeight: 700, marginBottom: 16 }}>Flagged: {e.flagReason || 'no reason given'}</div>}
      <h3>Round progress</h3>
      <ResponsiveTable rows={rd} empty={<EmptyState title="No rounds defined" />} columns={[{ key: 'name', label: 'Round' }, { key: 'type', label: 'Type' }, { key: 'endDate', label: 'Ends', render: (x) => x.endDate ? new Date(x.endDate).toLocaleDateString() : '—' }]} />
    </PageTemplate>
  );
}

export function SuperDashboard() {
  const [colleges, setColleges] = useState('all');
  const [d] = useLoad(async () => ({ events: await getAllEvents(), users: await getAllUsers(), cols: await getColleges() }), []);
  const events = d ? d.events.filter((e) => colleges === 'all' || e.collegeId === colleges) : [];
  return (
    <PageTemplate accent={ACC.super} title="Platform dashboard" actions={d && <select aria-label="College filter" value={colleges} onChange={(e) => setColleges(e.target.value)} style={{ padding: 8, borderRadius: 10 }}><option value="all">All colleges</option>{d.cols.map((c) => <option key={c.id} value={c.id}>{c.name || c.id}</option>)}</select>}
      stats={d && [{ label: 'Events', value: events.length }, { label: 'Registrations', value: events.reduce((s, e) => s + (e.registeredCount || 0), 0) }, { label: 'Users', value: d.users.length }, { label: 'Live', value: events.filter((e) => ['published', 'in_progress'].includes(normalizeStatus(e.status))).length }]}>
      {!d ? <Skeleton /> : <EventsTable events={events} base="/super-admin/events" />}
    </PageTemplate>
  );
}

export function AllColleges() {
  const { currentUser } = useAuth();
  const [d, reload] = useLoad(async () => ({ cols: await getColleges(), events: await getAllEvents(), users: await getAllUsers() }), []);
  return (
    <PageTemplate accent={ACC.super} title="All colleges" actions={<button style={btn('primary')} onClick={async () => { const name = prompt('College name'); if (name?.trim()) { await createCollege({ name: name.trim() }, currentUser.uid); toast.success('College added'); reload(); } }}>Add college</button>}>
      {!d ? <Skeleton /> : <ResponsiveTable rows={d.cols} empty={<EmptyState icon={<Building2 />} title="No colleges registered" />} columns={[
        { key: 'name', label: 'College', render: (c) => c.name || c.id }, { key: 'admin', label: 'Admin', render: (c) => c.adminEmail || '—' },
        { key: 'o', label: 'Organizers', render: (c) => d.users.filter((u) => u.role === 'organizer' && u.collegeId === c.id).length },
        { key: 'e', label: 'Events', render: (c) => d.events.filter((e) => e.collegeId === c.id).length },
        { key: 's', label: 'Status', render: (c) => <StatusBadge lifecycle={false} status={c.suspended ? 'suspended' : 'approved'} /> },
        { key: 'a', label: '', render: (c) => <button style={btn(c.suspended ? 'ghost' : 'danger')} onClick={async () => { await setCollegeSuspended(c.id, !c.suspended, currentUser.uid); reload(); }}>{c.suspended ? 'Unsuspend' : 'Suspend'}</button> }]} />}
    </PageTemplate>
  );
}

export function Moderation() {
  const { currentUser } = useAuth();
  const [rows, reload] = useLoad(getFlaggedEvents, []);
  const act = async (id, a) => { await moderateEvent(id, a, currentUser.uid); toast.success(a === 'dismiss' ? 'Flag dismissed' : 'Event unpublished'); reload(); };
  return (
    <PageTemplate accent={ACC.super} title="Flagged events" subtitle="Review queue">
      {!rows ? <Skeleton /> : <ResponsiveTable rows={rows} empty={<EmptyState title="Nothing flagged" hint="Flagged events will appear here for review." />} columns={[
        { key: 'title', label: 'Event' }, { key: 'flagReason', label: 'Reason', render: (e) => e.flagReason || '—' }, { key: 's', label: 'Status', render: () => <StatusBadge lifecycle={false} status="flagged" /> },
        { key: 'a', label: '', render: (e) => <span style={{ display: 'flex', gap: 8 }}><button style={btn()} onClick={() => act(e.id, 'dismiss')}>Dismiss</button><button style={btn('danger')} onClick={() => act(e.id, 'unpublish')}>Unpublish</button></span> }]} />}
    </PageTemplate>
  );
}

export function AuditLog() {
  const [rows] = useLoad(() => getAuditLogs(300), []);
  const [q, setQ] = useState('');
  const f = (rows || []).filter((r) => JSON.stringify(r).toLowerCase().includes(q.toLowerCase()));
  return (
    <PageTemplate accent={ACC.super} title="Audit log" subtitle="Every privileged action, platform-wide">
      <input aria-label="Search audit log" placeholder="Search actor, action, target…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%', padding: 12, borderRadius: 12, border: '1px solid var(--border-light)', background: 'var(--surface)', color: 'var(--text-light)', marginBottom: 16, boxSizing: 'border-box' }} />
      {!rows ? <Skeleton /> : <ResponsiveTable rows={f} empty={<EmptyState title="No matching entries" />} columns={[
        { key: 'createdAt', label: 'When', render: (r) => r.createdAt?.toDate?.().toLocaleString() || '—' }, { key: 'actorId', label: 'Actor' }, { key: 'action', label: 'Action' }, { key: 'targetId', label: 'Target', render: (r) => `${r.targetType || ''}:${r.targetId || ''}` }]} />}
    </PageTemplate>
  );
}
