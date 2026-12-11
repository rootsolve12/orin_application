import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Copy, AlertCircle, Calendar } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { getOrganizerEvents, getEventRegistrations, duplicateEvent, normalizeStatus } from '../firebase/firestore';
import { PageTemplate, StatusBadge, ResponsiveTable, Skeleton, EmptyState, btn } from '../components/ui';

export default function OrganizerOverview() {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [events, setEvents] = useState(null);
  const [pending, setPending] = useState(0);

  const load = async () => {
    const evs = await getOrganizerEvents(currentUser.uid);
    setEvents(evs);
    const regs = await Promise.all(evs.filter((e) => ['published', 'registration_closed', 'in_progress'].includes(normalizeStatus(e.status))).map((e) => getEventRegistrations(e.id).catch(() => [])));
    setPending(regs.flat().filter((r) => String(r.status).toLowerCase() === 'pending').length);
  };
  useEffect(() => { load().catch(() => setEvents([])); /* eslint-disable-next-line */ }, [currentUser]);

  const dup = async (id) => { try { const nid = await duplicateEvent(id, currentUser.uid); toast.success('Draft created'); navigate(`/organizer/events/${nid}`); } catch (e) { toast.error(e.message); } };
  const list = events || [];
  const live = list.filter((e) => ['published', 'in_progress', 'registration_closed'].includes(normalizeStatus(e.status))).length;
  const drafts = list.filter((e) => normalizeStatus(e.status) === 'draft');

  return (
    <PageTemplate title="Organizer overview" subtitle="Everything you host, at a glance"
      actions={<><button style={btn('primary')} onClick={() => navigate('/organizer/create')}><Plus size={14} /> New event</button><button style={btn()} onClick={() => navigate('/organizer/review')}>Review tools</button></>}
      stats={[
        { label: 'Events', value: list.length }, { label: 'Live', value: live },
        { label: 'Registrations', value: list.reduce((s, e) => s + (e.registeredCount || 0), 0) },
        { label: 'Views', value: list.reduce((s, e) => s + (e.viewCount || 0), 0) },
      ]}>
      {events && (pending > 0 || drafts.length > 0) && (
        <div style={{ display: 'grid', gap: 8, marginBottom: 24 }}>
          {pending > 0 && <div style={{ padding: 12, borderRadius: 12, background: 'rgba(245,158,11,.12)', color: '#B45309', fontWeight: 700, display: 'flex', gap: 8 }}><AlertCircle size={16} /> {pending} registration{pending > 1 ? 's' : ''} awaiting your review</div>}
          {drafts.length > 0 && <div style={{ padding: 12, borderRadius: 12, background: 'rgba(107,114,128,.12)', fontWeight: 700, display: 'flex', gap: 8 }}><Calendar size={16} /> {drafts.length} draft{drafts.length > 1 ? 's' : ''} not yet published</div>}
        </div>)}
      {!events ? <Skeleton /> : (
        <ResponsiveTable rows={list} empty={<EmptyState icon={<Calendar />} title="No events yet" hint="Create your first event to start collecting registrations." action={<button style={btn('primary')} onClick={() => navigate('/organizer/create')}>Create event</button>} />}
          columns={[
            { key: 'title', label: 'Event', render: (e) => <a href={`/organizer/events/${e.id}`} onClick={(ev) => { ev.preventDefault(); navigate(`/organizer/events/${e.id}`); }} style={{ fontWeight: 800, color: 'var(--text-light)' }}>{e.title}</a> },
            { key: 'status', label: 'Status', render: (e) => <StatusBadge status={e.status} /> },
            { key: 'registeredCount', label: 'Registered', render: (e) => e.registeredCount || 0 },
            { key: 'viewCount', label: 'Views', render: (e) => e.viewCount || 0 },
            { key: 'act', label: '', render: (e) => <button style={btn()} onClick={() => dup(e.id)}><Copy size={12} /> Duplicate</button> },
          ]} />)}
    </PageTemplate>
  );
}
