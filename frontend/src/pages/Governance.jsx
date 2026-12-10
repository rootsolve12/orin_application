import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Building2, Shield, Users, Layers, Flag, Activity, Search, Eye,
  CheckCircle2, XCircle, AlertTriangle, LifeBuoy, Lock
} from 'lucide-react';
import { governanceAction, getGovernanceOverview } from '../firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';
import { SkeletonList } from '../components/ui/SkeletonLoader';
import { normalizeRounds, formatShortDate } from '../utils/rounds';

export default function Governance() {
  const { isSuperAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'overview';

  const [data, setData] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  // Filters & Drill-downs
  const [collegeFilter, setCollegeFilter] = useState('All');
  const [monitorEvent, setMonitorEvent] = useState(null);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('All');

  useEffect(() => {
    let current = true;
    getGovernanceOverview()
      .then((overview) => { if (current) setData(overview); })
      .catch((error) => { if (current) setMessage(error.message); });
    return () => { current = false; };
  }, []);

  async function run(path, confirmLabel, body = {}, promptNote = false) {
    let note = '';
    if (promptNote) {
      const entered = window.prompt(`${confirmLabel}\nOptional note (leave blank if none):`);
      if (entered === null) return;
      note = entered.trim();
    } else if (!window.confirm(confirmLabel)) {
      return;
    }

    setBusy(true);
    setMessage('');
    try {
      await governanceAction(path, { ...body, ...(note ? { note } : {}) });
      setData(await getGovernanceOverview());
      setMessage('Action recorded and audited.');
    } catch (error) {
      setMessage(error.message || 'Action failed.');
    } finally {
      setBusy(false);
    }
  }

  const eventsFiltered = useMemo(() => {
    const list = data?.events || [];
    if (!isSuperAdmin || collegeFilter === 'All') return list;
    return list.filter(
      (ev) => (ev.institutionScope || ev.hostingCollege || '') === collegeFilter
    );
  }, [data, isSuperAdmin, collegeFilter]);

  const eventsGrouped = useMemo(() => {
    const groups = {};
    eventsFiltered.forEach((ev) => {
      const st = ev.status || 'Draft';
      if (!groups[st]) groups[st] = [];
      groups[st].push(ev);
    });
    return groups;
  }, [eventsFiltered]);

  const filteredAudit = useMemo(() => {
    const list = data?.audit || [];
    const q = auditSearch.trim().toLowerCase();
    return list.filter((entry) => {
      if (auditActionFilter !== 'All' && entry.action !== auditActionFilter) return false;
      if (!q) return true;
      return [entry.action, entry.targetId, entry.actorEmail, entry.actorId, entry.institution, entry.note]
        .some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [data?.audit, auditSearch, auditActionFilter]);

  const auditActions = useMemo(() => {
    const set = new Set((data?.audit || []).map((a) => a.action).filter(Boolean));
    return ['All', ...set];
  }, [data?.audit]);

  const setTab = (tab) => setSearchParams(tab === 'overview' ? {} : { tab });

  if (!data && !message) {
    return (
      <div style={{ maxWidth: 1180, margin: '24px auto', padding: '0 20px' }}>
        <SkeletonList count={5} />
      </div>
    );
  }

  const isCollegeView = Boolean(data?.institution) && !isSuperAdmin;
  const stats = data?.stats || {
    totalEvents: data?.events?.length || 0,
    totalRegistrations: (data?.events || []).reduce((s, e) => s + (e.registeredCount || 0), 0),
    activeOrganizers: data?.organizers?.length || 0,
    verifiedColleges: data?.colleges?.length || 0,
  };

  const tabBar = isSuperAdmin
    ? [
        { id: 'overview', label: 'Platform Overview' },
        { id: 'college-requests', label: `College Requests (${data?.collegeAdminRequests?.filter((r) => r.status === 'Pending').length || 0})` },
        { id: 'colleges', label: `All Colleges (${data?.colleges?.length || 0})` },
        { id: 'flagged', label: `Flagged Events (${data?.flaggedEvents?.filter((f) => f.status === 'Open').length || 0})` },
        { id: 'audit', label: 'Audit Log Viewer' },
        { id: 'accounts', label: 'Accounts & Support' },
      ]
    : [
        { id: 'overview', label: 'Dashboard' },
        { id: 'requests', label: `Organizer Requests (${data?.applicants?.length || 0})` },
        { id: 'directory', label: `Organizer Directory (${data?.organizers?.length || 0})` },
        { id: 'events', label: `Events Monitor (${data?.events?.length || 0})` },
        { id: 'audit', label: 'Audit Trail' },
      ];

  const renderEventsMonitor = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {isSuperAdmin && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <h2 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>College Events Monitor</h2>
          <select value={collegeFilter} onChange={(e) => setCollegeFilter(e.target.value)} className="form-input" style={{ width: 'auto', minWidth: 220, padding: '8px 12px', fontSize: 13 }}>
            <option value="All">All Institutions</option>
            {(data?.colleges || []).map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
          </select>
        </div>
      )}

      {eventsFiltered.length === 0 ? (
        <EmptyState icon={Layers} title="No events in scope" description="Events hosted under this scope will appear here for read-only oversight." />
      ) : (
        Object.entries(eventsGrouped).map(([statusGroup, list]) => (
          <div key={statusGroup} style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 14, overflow: 'hidden' }}>
            <div style={{ padding: '12px 16px', background: 'var(--bg-light)', borderBottom: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 13 }}>{statusGroup} ({list.length})</strong>
              <StatusBadge status={statusGroup} />
            </div>

            <div className="orin-table-desktop">
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-light)' }}>
                    <th style={{ padding: '10px 16px' }}>Event</th>
                    <th style={{ padding: '10px 16px' }}>Institution</th>
                    <th style={{ padding: '10px 16px' }}>Round Progress</th>
                    <th style={{ padding: '10px 16px' }}>Registrations</th>
                    <th style={{ padding: '10px 16px', textAlign: 'right' }}>Oversight</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((ev) => {
                    const rounds = normalizeRounds(ev.rounds);
                    const curRound = rounds[ev.currentRoundIndex || 0]?.name || 'Initial';
                    return (
                      <tr key={ev.id} style={{ borderBottom: '1px solid var(--border-light)' }}>
                        <td style={{ padding: '12px 16px', fontWeight: 700 }}>{ev.title}</td>
                        <td style={{ padding: '12px 16px', color: 'var(--muted-light)' }}>{ev.institutionScope || ev.hostingCollege || 'Open'}</td>
                        <td style={{ padding: '12px 16px' }}>{curRound} ({Math.min((ev.currentRoundIndex || 0) + 1, Math.max(1, rounds.length))}/{Math.max(1, rounds.length)})</td>
                        <td style={{ padding: '12px 16px', fontWeight: 700 }}>{ev.registeredCount || 0}{ev.maxCapacity ? ` / ${ev.maxCapacity}` : ''}</td>
                        <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 8 }}>
                            <button onClick={() => setMonitorEvent(ev)} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid var(--border-light)', background: 'var(--bg-light)', color: 'var(--text-light)', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Eye size={13} /> Drill-down
                            </button>
                            {ev.lifecycleStatus === 'pending_approval' && (
                              <button className="btn-primary" disabled={busy} onClick={() => run(`/events/${encodeURIComponent(ev.id)}/approve`, `Approve and publish ${ev.title}?`)}>Approve & Publish</button>
                            )}
                            {isSuperAdmin && ['Published', 'Active', 'In Progress'].includes(ev.status) && (
                              <button disabled={busy} onClick={() => run(`/events/${encodeURIComponent(ev.id)}/pause`, `Pause registration for ${ev.title}?`)} style={{ padding: '5px 10px', borderRadius: 8, border: 'none', background: '#EF4444', color: 'white', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                                Pause
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="orin-cards-mobile" style={{ padding: 12 }}>
              {list.map((ev) => (
                <div key={ev.id} style={{ padding: 12, borderRadius: 10, border: '1px solid var(--border-light)', background: 'var(--bg-light)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 14 }}>{ev.title}</strong>
                    <StatusBadge status={ev.status} />
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted-light)' }}>
                    {ev.institutionScope || ev.hostingCollege || 'Open'} &bull; {ev.registeredCount || 0} registered
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={() => setMonitorEvent(ev)} style={{ flex: 1, padding: 8, borderRadius: 8, border: '1px solid var(--border-light)', background: 'var(--surface)', color: 'var(--text-light)', fontSize: 12, fontWeight: 700 }}>Drill-down</button>
                    {ev.lifecycleStatus === 'pending_approval' && (
                      <button className="btn-primary" disabled={busy} onClick={() => run(`/events/${encodeURIComponent(ev.id)}/approve`, `Approve and publish ${ev.title}?`)}>Approve & Publish</button>
                    )}
                    {isSuperAdmin && ['Published', 'Active', 'In Progress'].includes(ev.status) && (
                      <button disabled={busy} onClick={() => run(`/events/${encodeURIComponent(ev.id)}/pause`, `Pause ${ev.title}?`)} style={{ padding: '8px 12px', borderRadius: 8, border: 'none', background: '#EF4444', color: 'white', fontSize: 12, fontWeight: 700 }}>Pause</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 20px 64px', color: 'var(--text-light)' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <div>
          <h1 className="heading-1" style={{ fontSize: isSuperAdmin ? 24 : 28, margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
            {isSuperAdmin ? <Shield size={24} color="var(--primary)" /> : <Building2 size={24} color="var(--primary)" />}
            {isSuperAdmin ? 'Super Admin Control Panel' : `${data?.institution || 'College'} Administration`}
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted-light)' }}>
            {isSuperAdmin
              ? 'Platform-wide trust chain, verified colleges, moderation flags, and immutable audit logs.'
              : 'Institution-scoped organizer approvals, directory management, and event monitoring.'}
          </p>
        </div>
      </div>

      {message && (
        <p role="status" style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--primary-light)', color: 'var(--primary)', fontWeight: 700, fontSize: 13, marginBottom: 16 }}>
          {message}
        </p>
      )}

      {/* Console KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, marginBottom: 20 }}>
        {isSuperAdmin && (
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 12, padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--muted-light)', fontWeight: 600 }}>Verified Colleges</div>
            <div style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>{stats.verifiedColleges}</div>
          </div>
        )}
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 12, padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted-light)', fontWeight: 600 }}>{isCollegeView ? 'College Events' : 'Total Events'}</div>
          <div style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>{stats.totalEvents}</div>
        </div>
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 12, padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted-light)', fontWeight: 600 }}>Total Registrations</div>
          <div style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>{stats.totalRegistrations}</div>
        </div>
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 12, padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--muted-light)', fontWeight: 600 }}>Active Organizers</div>
          <div style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>{stats.activeOrganizers}</div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="swipe-container" style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--border-light)', paddingBottom: 10, marginBottom: 20 }}>
        {tabBar.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              style={{
                padding: '8px 14px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap',
                background: active ? 'var(--primary)' : 'var(--surface)',
                color: active ? (isSuperAdmin ? '#0F172A' : 'white') : 'var(--text-light)',
                border: `1px solid ${active ? 'var(--primary)' : 'var(--border-light)'}`,
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW / EVENTS MONITOR */}
      {(activeTab === 'overview' || activeTab === 'events') && renderEventsMonitor()}

      {/* COLLEGE ADMIN: ORGANIZER REQUESTS */}
      {activeTab === 'requests' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>Pending Organizer Requests</h2>
          {data.applicants.length === 0 ? (
            <EmptyState icon={Users} title="No pending organizer applications" description="Verified students from your college who apply to organize events appear here." />
          ) : (
            data.applicants.map((person) => (
              <div key={person.id} style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 14, padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 15 }}>{person.name || person.email}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted-light)' }}>{person.email} {person.institution ? `· ${person.institution}` : ''}</div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button disabled={busy} onClick={() => run(`/organizers/${encodeURIComponent(person.id)}/approve`, `Approve organizer access for ${person.email}?`, {}, true)} style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: '#10B981', color: 'white', fontWeight: 700, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <CheckCircle2 size={14} /> Approve
                  </button>
                  <button disabled={busy} onClick={() => run(`/organizers/${encodeURIComponent(person.id)}/reject`, `Reject organizer access for ${person.email}?`, {}, true)} style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: '#EF4444', color: 'white', fontWeight: 700, fontSize: 12, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <XCircle size={14} /> Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* COLLEGE ADMIN: ORGANIZER DIRECTORY */}
      {activeTab === 'directory' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>Approved Organizer Directory</h2>
          {(data.organizers || []).length === 0 ? (
            <EmptyState icon={Users} title="No approved organizers yet" description="Approved organizers for this college will be listed here." />
          ) : (
            data.organizers.map((org) => (
              <div key={org.id} style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 14, padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 14 }}>{org.name || org.email}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted-light)' }}>{org.email} {org.institution ? `· ${org.institution}` : ''}</div>
                </div>
                <button disabled={busy} onClick={() => run(`/organizers/${encodeURIComponent(org.id)}/revoke`, `Revoke organizer status for ${org.email}?`, {}, true)} style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid var(--border-light)', background: 'var(--bg-light)', color: '#EF4444', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>
                  Revoke Organizer Status
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* SUPER ADMIN: COLLEGE ADMIN REQUESTS */}
      {isSuperAdmin && activeTab === 'college-requests' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>College Admin Requests</h2>
          {(data.collegeAdminRequests || []).length === 0 ? (
            <EmptyState icon={Building2} title="No college admin requests" description="Pending requests from college representatives appear here." />
          ) : (
            data.collegeAdminRequests.map((req) => (
              <div key={req.id} style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 14, padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <strong style={{ fontSize: 15 }}>{req.collegeName}</strong>
                    <StatusBadge status={req.status || 'Pending'} />
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted-light)' }}>
                    {req.name ? `${req.name} · ` : ''}{req.email} {req.designation ? `· ${req.designation}` : ''}
                  </div>
                  {req.note && <div style={{ fontSize: 12, marginTop: 4 }}>{req.note}</div>}
                </div>
                {req.status === 'Pending' && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button disabled={busy} onClick={() => run(`/college-admin/${encodeURIComponent(req.id)}/approve`, `Approve College Admin for ${req.collegeName}?`, {}, true)} style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: '#10B981', color: 'white', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>
                      Approve & Create College
                    </button>
                    <button disabled={busy} onClick={() => run(`/college-admin/${encodeURIComponent(req.id)}/reject`, `Decline request for ${req.collegeName}?`, {}, true)} style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: '#EF4444', color: 'white', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* SUPER ADMIN: ALL COLLEGES */}
      {isSuperAdmin && activeTab === 'colleges' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>Verified Colleges</h2>
          {(data.colleges || []).length === 0 ? (
            <EmptyState icon={Building2} title="No verified colleges yet" description="Approving a College Admin request automatically registers their college here." />
          ) : (
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 14, overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-light)', background: 'var(--bg-light)' }}>
                    <th style={{ padding: 14 }}>College</th>
                    <th style={{ padding: 14 }}>Admin</th>
                    <th style={{ padding: 14 }}>Organizers</th>
                    <th style={{ padding: 14 }}>Events</th>
                    <th style={{ padding: 14 }}>Status</th>
                    <th style={{ padding: 14, textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.colleges.map((col) => {
                    const suspended = col.status === 'Suspended';
                    return (
                      <tr key={col.id} style={{ borderBottom: '1px solid var(--border-light)' }}>
                        <td style={{ padding: 14, fontWeight: 700 }}>{col.name}</td>
                        <td style={{ padding: 14, color: 'var(--muted-light)' }}>{col.adminEmail || col.adminUid || '—'}</td>
                        <td style={{ padding: 14 }}>{col.organizerCount}</td>
                        <td style={{ padding: 14 }}>{col.eventCount}</td>
                        <td style={{ padding: 14 }}><StatusBadge status={suspended ? 'Suspended' : 'Approved'} label={col.status || 'Active'} /></td>
                        <td style={{ padding: 14, textAlign: 'right' }}>
                          <button disabled={busy} onClick={() => run(`/colleges/${encodeURIComponent(col.id)}/suspension`, `${suspended ? 'Restore' : 'Suspend'} ${col.name}?`, { suspended: !suspended })} style={{ padding: '6px 12px', borderRadius: 8, border: 'none', background: suspended ? '#10B981' : '#EF4444', color: 'white', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                            {suspended ? 'Restore' : 'Suspend'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUPER ADMIN: FLAGGED EVENTS / MODERATION */}
      {isSuperAdmin && activeTab === 'flagged' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>Flagged Events & Moderation</h2>
          {(data.flaggedEvents || []).length === 0 ? (
            <EmptyState icon={Flag} title="No flagged events" description="User-reported or automated moderation signals appear here." />
          ) : (
            data.flaggedEvents.map((flag) => (
              <div key={flag.id} style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 14, padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <AlertTriangle size={16} color="#F59E0B" />
                    <strong style={{ fontSize: 15 }}>{flag.eventTitle || flag.eventId}</strong>
                    <StatusBadge status={flag.status || 'Open'} />
                  </div>
                  <div style={{ fontSize: 13 }}>{flag.reason}</div>
                  <div style={{ fontSize: 11, color: 'var(--muted-light)', marginTop: 4 }}>
                    Reported by {flag.reporterEmail || flag.reporterId} {flag.institutionScope ? `· ${flag.institutionScope}` : ''}
                  </div>
                </div>
                {flag.status === 'Open' && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button disabled={busy} onClick={() => run(`/flags/${encodeURIComponent(flag.id)}/resolve`, 'Dismiss this flag?', { action: 'dismiss' }, true)} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-light)', background: 'var(--bg-light)', color: 'var(--text-light)', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>
                      Dismiss Flag
                    </button>
                    <button disabled={busy} onClick={() => run(`/flags/${encodeURIComponent(flag.id)}/resolve`, 'Unpublish (pause) this event?', { action: 'unpublish' }, true)} style={{ padding: '8px 12px', borderRadius: 8, border: 'none', background: '#EF4444', color: 'white', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>
                      Unpublish Event
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* AUDIT LOG VIEWER */}
      {activeTab === 'audit' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <h2 style={{ fontSize: 17, fontWeight: 800, margin: 0 }}>Audit Log Viewer</h2>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted-light)' }} />
                <input
                  type="text"
                  className="form-input"
                  placeholder="Filter target, actor, or note..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  style={{ paddingLeft: 32, paddingTop: 7, paddingBottom: 7, fontSize: 12 }}
                />
              </div>
              <select value={auditActionFilter} onChange={(e) => setAuditActionFilter(e.target.value)} className="form-input" style={{ width: 'auto', padding: '7px 10px', fontSize: 12 }}>
                {auditActions.map((a) => <option key={a} value={a}>{a === 'All' ? 'All Actions' : a}</option>)}
              </select>
            </div>
          </div>

          {filteredAudit.length === 0 ? (
            <EmptyState icon={Activity} title="No matching audit entries" description="Privileged approvals, rejections, flags, and suspensions are logged here." />
          ) : (
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 14, overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-light)', background: 'var(--bg-light)' }}>
                    <th style={{ padding: 12 }}>Action</th>
                    <th style={{ padding: 12 }}>Actor</th>
                    <th style={{ padding: 12 }}>Target</th>
                    <th style={{ padding: 12 }}>Institution / Note</th>
                    <th style={{ padding: 12 }}>Recorded</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAudit.map((entry) => (
                    <tr key={entry.id} style={{ borderBottom: '1px solid var(--border-light)' }}>
                      <td style={{ padding: 12, fontWeight: 700 }}>{entry.action.replaceAll('-', ' ')}</td>
                      <td style={{ padding: 12 }}>{entry.actorEmail || entry.actorId}</td>
                      <td style={{ padding: 12, fontFamily: 'monospace' }}>{entry.targetId}</td>
                      <td style={{ padding: 12, color: 'var(--muted-light)' }}>
                        {[entry.institution, entry.note].filter(Boolean).join(' — ') || '—'}
                      </td>
                      <td style={{ padding: 12, whiteSpace: 'nowrap' }}>{entry.recordedAt ? new Date(entry.recordedAt).toLocaleString() : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUPER ADMIN: ACCOUNTS, SUPPORT TICKETS & PRIVACY REQUESTS */}
      {isSuperAdmin && activeTab === 'accounts' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 14, padding: 18 }}>
            <h3 style={{ fontSize: 16, fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Lock size={16} color="var(--primary)" /> Accounts ({data.accounts.length})
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {data.accounts.map((acc) => (
                <div key={acc.id} style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--bg-light)', border: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <strong style={{ fontSize: 13 }}>{acc.email || acc.id}</strong>
                    <div style={{ fontSize: 11, color: 'var(--muted-light)' }}>
                      Role: {acc.role}{acc.institution ? ` · ${acc.institution}` : ''}{acc.disabled ? ' · SUSPENDED' : ''}
                    </div>
                  </div>
                  {acc.canSuspend && (
                    <button disabled={busy} onClick={() => run(`/accounts/${encodeURIComponent(acc.id)}/suspension`, `${acc.disabled ? 'Restore' : 'Suspend'} ${acc.email || acc.id}?`, { disabled: !acc.disabled })} style={{ padding: '6px 12px', borderRadius: 8, border: 'none', background: acc.disabled ? '#10B981' : '#EF4444', color: 'white', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                      {acc.disabled ? 'Restore' : 'Suspend'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 14, padding: 18 }}>
            <h3 style={{ fontSize: 16, fontWeight: 800, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
              <LifeBuoy size={16} color="var(--primary)" /> Support Tickets ({data.tickets.length})
            </h3>
            {data.tickets.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--muted-light)' }}>No support tickets.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {data.tickets.map((ticket) => (
                  <div key={ticket.id} style={{ padding: 12, borderRadius: 10, background: 'var(--bg-light)', border: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: 13 }}>{ticket.subject}</strong>
                        <StatusBadge status={ticket.status || 'Open'} />
                      </div>
                      <p style={{ fontSize: 12, color: 'var(--muted-light)', margin: '4px 0 0' }}>{ticket.description}</p>
                    </div>
                    {ticket.status !== 'Closed' && (
                      <button disabled={busy} onClick={() => run(`/tickets/${encodeURIComponent(ticket.id)}/close`, 'Close this support ticket?')} className="btn-primary" style={{ padding: '6px 12px', fontSize: 12 }}>
                        Close Ticket
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 14, padding: 18 }}>
            <h3 style={{ fontSize: 16, fontWeight: 800, marginBottom: 10 }}>Account Deletion Requests ({data.privacyRequests.length})</h3>
            {data.privacyRequests.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--muted-light)' }}>No account deletion requests.</p>
            ) : (
              <ul style={{ paddingLeft: 18, margin: 0, fontSize: 13 }}>
                {data.privacyRequests.map((req) => (
                  <li key={req.id}>{req.email || req.id} &bull; {req.status}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* READ-ONLY EVENT DRILL-DOWN MODAL */}
      {monitorEvent && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200, padding: 16 }}>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 18, padding: 24, width: '100%', maxWidth: 520 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 14 }}>
              <div>
                <h3 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>{monitorEvent.title}</h3>
                <span style={{ fontSize: 12, color: 'var(--muted-light)' }}>Read-only Event Monitor Drill-down</span>
              </div>
              <StatusBadge status={monitorEvent.status} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, padding: 14, borderRadius: 12, background: 'var(--bg-light)', border: '1px solid var(--border-light)' }}>
              <div><strong>Institution:</strong> {monitorEvent.institutionScope || monitorEvent.hostingCollege || 'Open'}</div>
              <div><strong>Format:</strong> {monitorEvent.mode || 'Online'}</div>
              <div><strong>Event Date:</strong> {monitorEvent.date ? formatShortDate(monitorEvent.date) : 'TBD'}</div>
              <div><strong>Registrations:</strong> {monitorEvent.registeredCount || 0}{monitorEvent.maxCapacity ? ` / ${monitorEvent.maxCapacity}` : ''}</div>
              <div><strong>Moderation Status:</strong> {monitorEvent.moderationStatus || 'Normal'}</div>
              <div>
                <strong>Rounds ({normalizeRounds(monitorEvent.rounds).length}):</strong>{' '}
                {normalizeRounds(monitorEvent.rounds).map((r, i) => (
                  <span key={i}>{i > 0 ? ' → ' : ''}{i === (monitorEvent.currentRoundIndex || 0) ? `[${r.name}]` : r.name}</span>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 18 }}>
              <button onClick={() => setMonitorEvent(null)} className="btn-primary" style={{ padding: '8px 18px', fontSize: 13 }}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
