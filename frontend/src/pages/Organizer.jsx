import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, Users, CheckCircle, Plus, ChevronRight, Layers, Sparkles, Clock } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getOrganizerEvents, getEventRegistrations, getEventSubmissions } from '../firebase/firestore';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';
import { SkeletonCardGrid } from '../components/ui/SkeletonLoader';
import { formatShortDate, normalizeRounds } from '../utils/rounds';

const FILTER_TABS = ['All', 'Published', 'In Progress', 'Draft', 'Pending Approval', 'Completed'];

export default function Organizer() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [events, setEvents] = useState([]);
  const [eventMeta, setEventMeta] = useState({});
  const [activeFilter, setActiveFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!currentUser?.uid) {
        setLoading(false);
        return;
      }
      try {
        const list = await getOrganizerEvents(currentUser.uid);
        if (!active) return;
        setEvents(list);

        const metaEntries = await Promise.all(
          list.map(async (ev) => {
            const [regs, subs] = await Promise.all([
              getEventRegistrations(ev.id).catch(() => []),
              getEventSubmissions(ev.id).catch(() => []),
            ]);
            const pendingCount = regs.filter((r) => r.status === 'Pending').length;
            const unreviewedSubs = subs.filter((s) => s.isFinalLock && s.totalScore === undefined).length;
            return [ev.id, { pendingCount, unreviewedSubs, totalRegs: regs.length, totalSubs: subs.length }];
          })
        );
        if (active) setEventMeta(Object.fromEntries(metaEntries));
      } catch (err) {
        console.error('Error loading organizer overview:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [currentUser]);

  const stats = useMemo(() => {
    const totalEvents = events.length;
    const activeCompetitions = events.filter((e) => ['Published', 'Active', 'In Progress'].includes(e.status)).length;
    const totalRegistrations = events.reduce((sum, e) => sum + (e.registeredCount || 0), 0);
    const pendingApprovals = Object.values(eventMeta).reduce((sum, m) => sum + (m.pendingCount || 0), 0);
    return { totalEvents, activeCompetitions, totalRegistrations, pendingApprovals };
  }, [events, eventMeta]);

  const filteredEvents = useMemo(() => {
    if (activeFilter === 'All') return events;
    if (activeFilter === 'Published') return events.filter((e) => ['Published', 'Active'].includes(e.status));
    return events.filter((e) => String(e.status || '').toLowerCase() === activeFilter.toLowerCase());
  }, [activeFilter, events]);

  const getNudge = (ev) => {
    const meta = eventMeta[ev.id] || { pendingCount: 0, unreviewedSubs: 0 };
    if (ev.status === 'Draft') return 'Draft · complete the readiness check and submit for approval';
    if (meta.pendingCount > 0) return `${meta.pendingCount} pending ${meta.pendingCount === 1 ? 'approval' : 'approvals'}`;
    if (meta.unreviewedSubs > 0) {
      const rounds = normalizeRounds(ev.rounds);
      const roundName = rounds[ev.currentRoundIndex || 0]?.name || 'Current round';
      return `${roundName}: ${meta.unreviewedSubs} ready to score & shortlist`;
    }
    if (ev.status === 'Completed') return 'Completed — issue & verify certificates';
    return 'All registrations & evaluations up to date';
  };

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: '28px 24px 64px', color: 'var(--text-light)' }}>
      {/* Top Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16, marginBottom: 28 }}>
        <div>
          <h1 className="heading-1" style={{ fontSize: 30, margin: 0 }}>Organizer Dashboard</h1>
          <p className="text-muted" style={{ margin: '6px 0 0', fontSize: 14 }}>
            Manage your events, track registrations, and launch each event&apos;s Command Center.
          </p>
        </div>
        <button
          onClick={() => navigate('/organizer/create')}
          className="btn-primary"
          style={{ padding: '12px 22px', fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 8, borderRadius: 12 }}
        >
          <Plus size={18} /> Create New Event
        </button>
      </div>

      {/* Stats Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 16, marginBottom: 28 }}>
        {[
          { label: 'Total Events', value: stats.totalEvents, icon: <Layers size={20} color="var(--primary)" /> },
          { label: 'Active Competitions', value: stats.activeCompetitions, icon: <Sparkles size={20} color="#10B981" /> },
          { label: 'Total Registrations', value: stats.totalRegistrations, icon: <Users size={20} color="#3B82F6" /> },
          { label: 'Pending Approvals', value: stats.pendingApprovals, icon: <CheckCircle size={20} color="#F59E0B" /> },
        ].map((card) => (
          <div key={card.label} style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 16, padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              {card.icon}
              <span style={{ fontSize: 26, fontWeight: 800 }}>{card.value}</span>
            </div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--muted-light)', marginTop: 8 }}>{card.label}</div>
          </div>
        ))}
      </div>

      {/* Filterable Tabs */}
      <div className="swipe-container" style={{ display: 'flex', gap: 10, marginBottom: 22, borderBottom: '1px solid var(--border-light)', paddingBottom: 12 }}>
        {FILTER_TABS.map((tab) => {
          const active = activeFilter === tab;
          return (
            <button
              key={tab}
              onClick={() => setActiveFilter(tab)}
              style={{
                padding: '8px 18px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap',
                background: active ? 'var(--primary)' : 'var(--surface)',
                color: active ? 'white' : 'var(--text-light)',
                border: `1px solid ${active ? 'var(--primary)' : 'var(--border-light)'}`,
              }}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {/* Events Grid */}
      {loading ? (
        <SkeletonCardGrid count={3} />
      ) : filteredEvents.length === 0 ? (
        <EmptyState
          icon={Activity}
          title={events.length === 0 ? 'No events created yet' : `No ${activeFilter.toLowerCase()} events`}
          description={
            events.length === 0
              ? 'Launch your first hackathon, workshop, or competition using the Event Creation Wizard.'
              : 'Switch tabs or create a new event to get started.'
          }
          actionLabel="Create New Event"
          onAction={() => navigate('/organizer/create')}
          secondaryLabel={events.length > 0 ? 'Show All Events' : undefined}
          onSecondary={events.length > 0 ? () => setActiveFilter('All') : undefined}
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 18 }}>
          {filteredEvents.map((ev) => {
            const cap = Number(ev.maxCapacity || 0);
            const regCount = Number(ev.registeredCount || 0);
            const pct = cap > 0 ? Math.min(100, Math.round((regCount / cap) * 100)) : 0;
            const nudge = getNudge(ev);
            const rounds = normalizeRounds(ev.rounds);
            const currentRound = rounds[ev.currentRoundIndex || 0]?.name || 'Registration';

            return (
              <div
                key={ev.id}
                onClick={() => navigate(`/organizer/events/${ev.id}`)}
                style={{
                  background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 18,
                  padding: 20, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 14,
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <StatusBadge status={ev.status} />
                    {ev.isCoOrganizer && (
                      <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 999, background: 'var(--bg-light)', border: '1px solid var(--border-light)', color: 'var(--muted-light)' }}>
                        Co-organizer
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--muted-light)', fontWeight: 600 }}>
                    {ev.date ? formatShortDate(ev.date) : 'Date TBD'}
                  </span>
                </div>

                <div>
                  <h3 style={{ fontSize: 17, fontWeight: 800, margin: '0 0 4px', lineHeight: 1.3 }}>{ev.title}</h3>
                  <div style={{ fontSize: 12, color: 'var(--muted-light)' }}>
                    {ev.category || 'Event'} &bull; Active Round: <strong>{currentRound}</strong>
                  </div>
                </div>

                {/* Capacity Bar */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                    <span>Registrations</span>
                    <span>{regCount}{cap > 0 ? ` / ${cap}` : ' (Unlimited)'}</span>
                  </div>
                  <div style={{ height: 7, borderRadius: 999, background: 'var(--bg-light)', overflow: 'hidden' }}>
                    <div style={{ width: `${cap > 0 ? pct : Math.min(100, regCount * 5)}%`, height: '100%', background: 'var(--primary)', borderRadius: 999 }} />
                  </div>
                </div>

                {/* Action Nudge */}
                <div style={{ marginTop: 'auto', padding: '10px 12px', borderRadius: 10, background: 'var(--primary-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Clock size={13} /> {nudge}
                  </span>
                  <ChevronRight size={15} color="var(--primary)" />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
