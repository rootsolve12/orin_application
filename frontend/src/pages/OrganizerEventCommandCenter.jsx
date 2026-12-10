import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Users, Layers, Megaphone, BarChart3, Award, Settings as SettingsIcon,
  Download, Search, CheckCircle, AlertTriangle, Pin, Copy, Edit, UserPlus, Trash2,
  ExternalLink, Lock, Send
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  getEvent, getEventRounds, getEventRegistrations, getEventSubmissions,
  updateRegistrationStatus, bulkUpdateRegistrationStatus, checkInParticipant,
  evaluateSubmission, assignProjectEvaluator, publishEventResults,
  publishEvent, updateEventStatus, advanceEventRound, createEvent,
  getAnnouncements, postAnnouncement, toggleAnnouncementPin, addEmergencyAlert,
  issueCertificate, bulkIssueCertificates, revokeCertificate, downloadSubmissionFile,
  manageCoOrganizer, getEventDetailedMetrics
} from '../firebase/firestore';
import { normalizeRounds, formatShortDate, toMillis } from '../utils/rounds';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';
import MarkdownRenderer from '../components/ui/MarkdownRenderer';
import { SkeletonList } from '../components/ui/SkeletonLoader';
import EventImpactReport from '../components/EventImpactReport';

function csvCell(value) {
  const text = String(value ?? '');
  const safe = /^[\s]*[=+@-]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

const SUB_TABS = [
  { id: 'registrations', label: 'Registrations', icon: Users },
  { id: 'rounds', label: 'Rounds & Shortlisting', icon: Layers },
  { id: 'announcements', label: 'Announcements', icon: Megaphone },
  { id: 'analytics', label: 'Analytics & Funnel', icon: BarChart3 },
  { id: 'certificates', label: 'Certificates', icon: Award },
  { id: 'lifecycle', label: 'Edit / Publish / Archive', icon: SettingsIcon },
];

export default function OrganizerEventCommandCenter() {
  const { id: eventId } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  const [event, setEvent] = useState(null);
  const [rounds, setRounds] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsError, setAnalyticsError] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('registrations');
  const [bannerMsg, setBannerMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [nowMs] = useState(() => Date.now());

  // Registrations tab state
  const [regSearch, setRegSearch] = useState('');
  const [regStatusFilter, setRegStatusFilter] = useState('All');
  const [selectedIds, setSelectedIds] = useState([]);

  // Rounds & scoring state
  const [selectedRoundFilter, setSelectedRoundFilter] = useState('All');
  const [selectedSub, setSelectedSub] = useState(null);
  const [rubric, setRubric] = useState({
    innovation: 0, technicalDepth: 0, problemSolving: 0, feasibility: 0, impact: 0, presentation: 0,
  });
  const [writtenFeedback, setWrittenFeedback] = useState('');

  // Announcements state
  const [announcementText, setAnnouncementText] = useState('');
  const [announcementPin, setAnnouncementPin] = useState(false);
  const [emergencyText, setEmergencyText] = useState('');

  // Co-organizer invite state
  const [coOrgEmail, setCoOrgEmail] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [ev, subRounds, regs, subs, anns] = await Promise.all([
          getEvent(eventId),
          getEventRounds(eventId),
          getEventRegistrations(eventId).catch(() => []),
          getEventSubmissions(eventId).catch(() => []),
          getAnnouncements(eventId).catch(() => []),
        ]);
        if (!active) return;
        setEvent(ev);
        setRounds(normalizeRounds(ev?.rounds, subRounds));
        setRegistrations(regs);
        setSubmissions(subs);
        setAnnouncements(anns);
      } catch (err) {
        console.error('Command center load error:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [eventId, refreshKey]);

  useEffect(() => {
    if (activeTab !== 'analytics' || !eventId) return undefined;
    let active = true;
    getEventDetailedMetrics(eventId)
      .then((res) => {
        if (!active) return;
        setAnalyticsError('');
        setAnalytics(res);
      })
      .catch((err) => {
        if (active) setAnalyticsError(err.message || 'Analytics unavailable.');
      });
    return () => { active = false; };
  }, [activeTab, eventId, refreshKey]);

  const filteredRegistrations = useMemo(() => {
    const q = regSearch.trim().toLowerCase();
    return registrations.filter((reg) => {
      if (regStatusFilter !== 'All' && reg.status !== regStatusFilter) return false;
      if (!q) return true;
      const p = reg.autoFilledProfile || {};
      return [p.name, p.email, p.institution, reg.userId].some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [registrations, regSearch, regStatusFilter]);

  const toggleSelect = (uid) => {
    setSelectedIds((prev) => (prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredRegistrations.length) setSelectedIds([]);
    else setSelectedIds(filteredRegistrations.map((r) => r.userId || r.id));
  };

  const runAction = async (fn, successMsg) => {
    setBusy(true);
    setBannerMsg('');
    try {
      const res = await fn();
      if (successMsg) setBannerMsg(typeof successMsg === 'function' ? successMsg(res) : successMsg);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setBannerMsg(err.message || 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleBulkDecision = async (status) => {
    if (!selectedIds.length) return;
    await runAction(
      () => bulkUpdateRegistrationStatus(eventId, selectedIds, status),
      (res) => `Updated ${res.updated} registration(s) to ${status}${res.skipped ? ` (${res.skipped} skipped)` : ''}.`
    );
    setSelectedIds([]);
  };

  const handleExportRegistrations = () => {
    const rows = [
      ['Name', 'Email', 'Institution', 'Degree', 'Year', 'Status', 'Checked In'],
      ...registrations.map((reg) => {
        const p = reg.autoFilledProfile || {};
        return [
          p.name || reg.userId,
          p.email || reg.userId,
          p.institution || '',
          p.degreeProgram || '',
          p.academicYear || '',
          reg.status || 'Pending',
          reg.checkedIn ? 'Yes' : 'No',
        ];
      }),
    ];
    const csv = rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(event?.title || 'event').replace(/\s+/g, '_')}_registrations.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const handleDuplicateEvent = async () => {
    if (!event) return;
    const privateKeys = new Set(['id', 'createdAt', 'updatedAt', 'organizerId', 'registeredCount', 'publishedAt', 'resultsPublishedAt', 'moderationStatus', 'viewsCount', 'coOrganizerIds', 'coOrganizerProfiles', 'approvalRequestedAt']);
    const clone = Object.fromEntries(Object.entries(event).filter(([k]) => !privateKeys.has(k)));
    const clearedRounds = rounds.map((r) => ({ ...r, startDate: '', endDate: '' }));
    await runAction(async () => {
      const newId = await createEvent(currentUser.uid, {
        ...clone,
        title: `${clone.title || 'Event'} (Copy)`,
        date: '',
        endDate: '',
        registrationDeadline: '',
        rounds: clearedRounds,
        status: 'Draft',
      });
      navigate(`/organizer/events/${newId}/edit`);
    });
  };

  if (loading) {
    return (
      <div style={{ maxWidth: 1180, margin: '0 auto', padding: '28px 20px' }}>
        <SkeletonList count={5} />
      </div>
    );
  }

  if (!event) {
    return (
      <div style={{ maxWidth: 680, margin: '48px auto', padding: '0 20px' }}>
        <EmptyState
          icon={Layers}
          title="Event not found"
          description="This event does not exist or you no longer have organizer access."
          actionLabel="Back to Organizer Hub"
          onAction={() => navigate('/organizer')}
        />
      </div>
    );
  }

  const currentRoundIdx = Math.min(event.currentRoundIndex || 0, Math.max(0, rounds.length - 1));
  const currentRound = rounds[currentRoundIdx];
  const currentRoundEndMs = toMillis(currentRound?.endDate);
  const isRoundAutoLocked = Number.isFinite(currentRoundEndMs) && currentRoundEndMs <= nowMs;

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 20px 64px', color: 'var(--text-light)' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginBottom: 20 }}>
        <div>
          <button onClick={() => navigate('/organizer')} style={{ background: 'none', border: 'none', color: 'var(--muted-light)', fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <ArrowLeft size={15} /> All Events
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 className="heading-1" style={{ fontSize: 26, margin: 0 }}>{event.title}</h1>
            <StatusBadge status={event.status} size="md" />
          </div>
          <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--muted-light)' }}>
            {event.category} &bull; {event.mode || 'Online'} &bull; Active Round: <strong>{currentRound?.name || 'Registration'}</strong>
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            onClick={() => navigate(`/event/${eventId}`)}
            style={{ padding: '9px 14px', borderRadius: 10, border: '1px solid var(--border-light)', background: 'var(--surface)', color: 'var(--text-light)', fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <ExternalLink size={14} /> Public Page
          </button>
          <button
            onClick={() => navigate(`/organizer/events/${eventId}/edit`)}
            className="btn-primary"
            style={{ padding: '9px 16px', borderRadius: 10, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <Edit size={14} /> Edit Event
          </button>
        </div>
      </div>

      {bannerMsg && (
        <div role="status" style={{ padding: '12px 16px', borderRadius: 12, background: 'var(--primary-light)', color: 'var(--primary)', fontWeight: 700, fontSize: 13, marginBottom: 18 }}>
          {bannerMsg}
        </div>
      )}

      {/* Sub-tabs */}
      <div className="swipe-container" style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--border-light)', paddingBottom: 12, marginBottom: 22 }}>
        {SUB_TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              style={{
                padding: '9px 15px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap',
                display: 'flex', alignItems: 'center', gap: 7,
                background: active ? 'var(--primary)' : 'var(--surface)',
                color: active ? 'white' : 'var(--text-light)',
                border: `1px solid ${active ? 'var(--primary)' : 'var(--border-light)'}`,
              }}
            >
              <t.icon size={15} /> {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: REGISTRATIONS */}
      {activeTab === 'registrations' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: 1 }}>
              <div style={{ position: 'relative', minWidth: 220, flex: '1 1 240px', maxWidth: 340 }}>
                <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted-light)' }} />
                <input
                  type="text"
                  className="form-input"
                  placeholder="Search name, email, or college..."
                  value={regSearch}
                  onChange={(e) => setRegSearch(e.target.value)}
                  style={{ paddingLeft: 36, paddingTop: 9, paddingBottom: 9, fontSize: 13 }}
                />
              </div>
              <select value={regStatusFilter} onChange={(e) => setRegStatusFilter(e.target.value)} className="form-input" style={{ width: 'auto', padding: '9px 12px', fontSize: 13 }}>
                {['All', 'Pending', 'Approved', 'Waitlisted', 'Rejected', 'Cancelled'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <button
              onClick={handleExportRegistrations}
              style={{ padding: '9px 14px', borderRadius: 10, border: '1px solid var(--border-light)', background: 'var(--surface)', color: 'var(--text-light)', fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <Download size={14} /> Export CSV
            </button>
          </div>

          {/* Bulk action bar */}
          {selectedIds.length > 0 && (
            <div style={{ padding: '12px 16px', borderRadius: 12, background: 'var(--primary-light)', border: '1px solid var(--primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <strong style={{ fontSize: 13, color: 'var(--primary)' }}>{selectedIds.length} selected</strong>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button disabled={busy} onClick={() => handleBulkDecision('Approved')} style={{ padding: '7px 12px', borderRadius: 8, border: 'none', background: '#10B981', color: 'white', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>Bulk Approve</button>
                <button disabled={busy} onClick={() => handleBulkDecision('Waitlisted')} style={{ padding: '7px 12px', borderRadius: 8, border: 'none', background: '#6366F1', color: 'white', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>Bulk Waitlist</button>
                <button disabled={busy} onClick={() => handleBulkDecision('Rejected')} style={{ padding: '7px 12px', borderRadius: 8, border: 'none', background: '#EF4444', color: 'white', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>Bulk Reject</button>
              </div>
            </div>
          )}

          {filteredRegistrations.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No matching registrations"
              description="Registrations appear here as students apply to your event."
            />
          ) : (
            <>
              {/* Desktop Table */}
              <div className="orin-table-desktop" style={{ background: 'var(--surface)', borderRadius: 16, border: '1px solid var(--border-light)', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead style={{ background: 'var(--bg-light)', borderBottom: '1px solid var(--border-light)', textAlign: 'left' }}>
                    <tr>
                      <th style={{ padding: 14, width: 36 }}>
                        <input type="checkbox" checked={selectedIds.length === filteredRegistrations.length && filteredRegistrations.length > 0} onChange={toggleSelectAll} />
                      </th>
                      <th style={{ padding: 14 }}>Participant</th>
                      <th style={{ padding: 14 }}>Institution</th>
                      <th style={{ padding: 14 }}>Status</th>
                      <th style={{ padding: 14, textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRegistrations.map((reg) => {
                      const uid = reg.userId || reg.id;
                      const p = reg.autoFilledProfile || {};
                      return (
                        <tr key={uid} style={{ borderBottom: '1px solid var(--border-light)' }}>
                          <td style={{ padding: 14 }}>
                            <input type="checkbox" checked={selectedIds.includes(uid)} onChange={() => toggleSelect(uid)} />
                          </td>
                          <td style={{ padding: 14 }}>
                            <div style={{ fontWeight: 700 }}>{p.name || uid}</div>
                            <div style={{ fontSize: 12, color: 'var(--muted-light)' }}>{p.email || uid}</div>
                          </td>
                          <td style={{ padding: 14 }}>{p.institution || 'N/A'}</td>
                          <td style={{ padding: 14 }}>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              <StatusBadge status={reg.status} />
                              {reg.checkedIn && <StatusBadge status="Approved" label="Checked In" />}
                            </div>
                          </td>
                          <td style={{ padding: 14, textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: 6 }}>
                              {['Pending', 'Waitlisted'].includes(reg.status) && (
                                <>
                                  <button disabled={busy} onClick={() => runAction(() => updateRegistrationStatus(eventId, uid, 'Approved'), 'Participant approved.')} style={{ padding: '6px 10px', borderRadius: 8, border: 'none', background: '#10B981', color: 'white', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>Approve</button>
                                  {reg.status === 'Pending' && (
                                    <button disabled={busy} onClick={() => runAction(() => updateRegistrationStatus(eventId, uid, 'Waitlisted'), 'Moved to waitlist.')} style={{ padding: '6px 10px', borderRadius: 8, border: 'none', background: '#6366F1', color: 'white', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>Waitlist</button>
                                  )}
                                  <button disabled={busy} onClick={() => runAction(() => updateRegistrationStatus(eventId, uid, 'Rejected'), 'Registration rejected.')} style={{ padding: '6px 10px', borderRadius: 8, border: 'none', background: '#EF4444', color: 'white', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>Reject</button>
                                </>
                              )}
                              {reg.status === 'Approved' && !reg.checkedIn && (
                                <button disabled={busy} onClick={() => runAction(() => checkInParticipant(eventId, uid), 'Checked in.')} className="btn-primary" style={{ padding: '6px 10px', fontSize: 12 }}>Check In</button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card Fallback (<768px) */}
              <div className="orin-cards-mobile">
                {filteredRegistrations.map((reg) => {
                  const uid = reg.userId || reg.id;
                  const p = reg.autoFilledProfile || {};
                  return (
                    <div key={uid} style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <input type="checkbox" checked={selectedIds.includes(uid)} onChange={() => toggleSelect(uid)} />
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 14 }}>{p.name || uid}</div>
                            <div style={{ fontSize: 12, color: 'var(--muted-light)' }}>{p.email || uid}</div>
                          </div>
                        </label>
                        <StatusBadge status={reg.status} />
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--muted-light)' }}>{p.institution || 'N/A'}</div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {['Pending', 'Waitlisted'].includes(reg.status) && (
                          <>
                            <button disabled={busy} onClick={() => runAction(() => updateRegistrationStatus(eventId, uid, 'Approved'), 'Approved.')} style={{ flex: 1, padding: 8, borderRadius: 8, border: 'none', background: '#10B981', color: 'white', fontWeight: 700, fontSize: 12 }}>Approve</button>
                            <button disabled={busy} onClick={() => runAction(() => updateRegistrationStatus(eventId, uid, 'Rejected'), 'Rejected.')} style={{ flex: 1, padding: 8, borderRadius: 8, border: 'none', background: '#EF4444', color: 'white', fontWeight: 700, fontSize: 12 }}>Reject</button>
                          </>
                        )}
                        {reg.status === 'Approved' && !reg.checkedIn && (
                          <button disabled={busy} onClick={() => runAction(() => checkInParticipant(eventId, uid), 'Checked in.')} className="btn-primary" style={{ flex: 1, padding: 8, fontSize: 12 }}>Check In</button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: ROUNDS & SHORTLISTING */}
      {activeTab === 'rounds' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 16, padding: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase' }}>
                Round {currentRoundIdx + 1} of {rounds.length} &bull; {currentRound?.type || 'General'}
              </div>
              <h3 style={{ margin: '4px 0', fontSize: 18, fontWeight: 800 }}>{currentRound?.name || 'Registration'}</h3>
              <div style={{ fontSize: 12, color: 'var(--muted-light)', display: 'flex', alignItems: 'center', gap: 8 }}>
                {currentRound?.endDate && <span>Deadline: {formatShortDate(currentRound.endDate)}</span>}
                {isRoundAutoLocked && (
                  <span style={{ color: '#D97706', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Lock size={12} /> Deadline passed (auto-locked for new submissions)
                  </span>
                )}
              </div>
            </div>
            <button
              disabled={busy || currentRoundIdx >= rounds.length - 1 || !['Registration Closed', 'In Progress'].includes(event.status)}
              onClick={() => runAction(() => advanceEventRound(eventId), 'Advanced to next round and notified approved participants.')}
              className="btn-primary"
              style={{ opacity: currentRoundIdx >= rounds.length - 1 ? 0.5 : 1 }}
            >
              Advance to Next Round &rarr;
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 16, padding: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
                <h3 style={{ fontSize: 16, fontWeight: 800, margin: 0 }}>Submissions ({submissions.length})</h3>
                {rounds.length > 0 && (
                  <select
                    value={selectedRoundFilter}
                    onChange={(e) => setSelectedRoundFilter(e.target.value)}
                    className="form-input"
                    style={{ width: 'auto', padding: '6px 10px', fontSize: 12 }}
                    aria-label="Filter submissions by round"
                  >
                    <option value="All">All Rounds</option>
                    {rounds.map((r, i) => (
                      <option key={r.id || `round-${i + 1}`} value={r.id || `round-${i + 1}`}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {(() => {
                const visibleSubs = selectedRoundFilter === 'All'
                  ? submissions
                  : submissions.filter((s) => s.roundId === selectedRoundFilter || s.roundName === rounds.find((r) => r.id === selectedRoundFilter)?.name);
                if (visibleSubs.length === 0) {
                  return <EmptyState compact icon={Layers} title="No submissions yet" description="Participant deliverables will appear here once submitted for this round." />;
                }
                return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {visibleSubs.map((sub) => (
                    <div
                      key={sub.id}
                      onClick={() => {
                        setSelectedSub(sub);
                        if (sub.rubricScores) setRubric(sub.rubricScores);
                        setWrittenFeedback(sub.feedback || '');
                      }}
                      style={{
                        padding: 14, borderRadius: 12, cursor: 'pointer',
                        border: selectedSub?.id === sub.id ? '1.5px solid var(--primary)' : '1px solid var(--border-light)',
                        background: selectedSub?.id === sub.id ? 'var(--primary-light)' : 'var(--bg-light)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: 14 }}>{sub.autoFilledProfile?.name || sub.userId}</strong>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          {sub.roundName && (
                            <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: 'var(--surface)', border: '1px solid var(--border-light)', color: 'var(--primary)' }}>
                              {sub.roundName}
                            </span>
                          )}
                          <StatusBadge status={sub.status || 'Draft'} />
                        </div>
                      </div>
                      {sub.totalScore !== undefined && (
                        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', marginTop: 6 }}>
                          Score: {sub.totalScore} / 60
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                );
              })()}
            </div>

            <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 16, padding: 20 }}>
              {selectedSub ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <h3 style={{ fontSize: 16, fontWeight: 800, margin: 0 }}>6-Factor Rubric Evaluation</h3>
                    <button
                      type="button"
                      onClick={async () => {
                        const email = window.prompt('Email address of verified evaluator:')?.trim();
                        if (!email) return;
                        await runAction(() => assignProjectEvaluator(eventId, selectedSub.userId, email), 'Evaluator assigned.');
                      }}
                      style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border-light)', background: 'var(--bg-light)', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                    >
                      Assign Evaluator
                    </button>
                  </div>

                  <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-light)', border: '1px solid var(--border-light)', fontSize: 13 }}>
                    {selectedSub.links?.map((l, i) => (
                      <div key={i}><strong>{l.type}:</strong> <a href={l.url} target="_blank" rel="noreferrer" style={{ color: 'var(--primary)' }}>{l.url}</a></div>
                    ))}
                    {selectedSub.files?.map((f, i) => (
                      <div key={i} style={{ marginTop: 4 }}>
                        <button type="button" onClick={() => downloadSubmissionFile(f)} style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 700, cursor: 'pointer', padding: 0 }}>
                          Download {f.name}
                        </button>
                      </div>
                    ))}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    {[
                      ['innovation', 'Innovation'],
                      ['technicalDepth', 'Tech Depth'],
                      ['problemSolving', 'Problem Solving'],
                      ['feasibility', 'Feasibility'],
                      ['impact', 'Impact'],
                      ['presentation', 'Presentation'],
                    ].map(([key, label]) => (
                      <div key={key}>
                        <label className="form-label">{label} (0–10)</label>
                        <input
                          type="number"
                          min="0"
                          max="10"
                          className="form-input"
                          value={rubric[key] ?? 0}
                          onChange={(e) => setRubric((p) => ({ ...p, [key]: Math.min(10, Math.max(0, Number(e.target.value))) }))}
                        />
                      </div>
                    ))}
                  </div>

                  <textarea
                    className="form-input"
                    rows={3}
                    placeholder="Written feedback for participant..."
                    value={writtenFeedback}
                    onChange={(e) => setWrittenFeedback(e.target.value)}
                  />

                  <div style={{ display: 'flex', gap: 10 }}>
                    <button
                      disabled={busy}
                      onClick={() => runAction(() => evaluateSubmission(eventId, selectedSub.userId, { rubricScores: rubric, feedback: writtenFeedback, isShortlisted: false, ...(selectedSub.roundId ? { roundId: selectedSub.roundId } : {}) }), 'Evaluation saved.')}
                      style={{ flex: 1, padding: 10, borderRadius: 10, border: '1px solid var(--border-light)', background: 'var(--bg-light)', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Save Evaluation
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => runAction(() => evaluateSubmission(eventId, selectedSub.userId, { rubricScores: rubric, feedback: writtenFeedback, isShortlisted: true, ...(selectedSub.roundId ? { roundId: selectedSub.roundId } : {}) }), 'Submission evaluated and shortlisted!')}
                      className="btn-primary"
                      style={{ flex: 1, background: '#10B981' }}
                    >
                      Evaluate & Shortlist
                    </button>
                  </div>
                </div>
              ) : (
                <EmptyState compact icon={CheckCircle} title="Select a submission" description="Pick a submission on the left to inspect files and score with the 6-factor rubric." />
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ANNOUNCEMENTS */}
      {activeTab === 'announcements' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 16, padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3 style={{ fontSize: 16, fontWeight: 800, margin: 0 }}>Post Announcement (Markdown)</h3>
            <textarea
              className="form-input"
              rows={4}
              value={announcementText}
              onChange={(e) => setAnnouncementText(e.target.value)}
              placeholder="Share schedule updates, rules clarifications, or round hints..."
            />
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
              <input type="checkbox" checked={announcementPin} onChange={(e) => setAnnouncementPin(e.target.checked)} />
              Pin this announcement to top
            </label>
            <button
              disabled={busy || !announcementText.trim()}
              onClick={async () => {
                await runAction(() => postAnnouncement(eventId, currentUser.uid, announcementText.trim(), announcementPin), 'Announcement posted.');
                setAnnouncementText('');
                setAnnouncementPin(false);
              }}
              className="btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <Send size={14} /> Post Update
            </button>

            <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: 16, marginTop: 6 }}>
              <h4 style={{ fontSize: 14, fontWeight: 800, color: '#DC2626', display: 'flex', alignItems: 'center', gap: 6, margin: '0 0 8px' }}>
                <AlertTriangle size={16} /> Emergency Banner Broadcast
              </h4>
              <textarea
                className="form-input"
                rows={2}
                value={emergencyText}
                onChange={(e) => setEmergencyText(e.target.value)}
                placeholder="Urgent venue change or live alert..."
                style={{ marginBottom: 10 }}
              />
              <button
                disabled={busy || !emergencyText.trim()}
                onClick={async () => {
                  await runAction(() => addEmergencyAlert(eventId, emergencyText.trim()), 'Emergency banner broadcasted.');
                  setEmergencyText('');
                }}
                style={{ width: '100%', padding: 10, borderRadius: 10, border: 'none', background: '#DC2626', color: 'white', fontWeight: 700, cursor: 'pointer' }}
              >
                Broadcast Emergency Alert
              </button>
            </div>
          </div>

          <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 16, padding: 20 }}>
            <h3 style={{ fontSize: 16, fontWeight: 800, marginBottom: 14 }}>Posted Updates ({announcements.length})</h3>
            {announcements.length === 0 ? (
              <EmptyState compact icon={Megaphone} title="No announcements yet" description="Updates posted here appear in participants' Competition Journey." />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {announcements.map((ann) => (
                  <div key={ann.id} style={{ padding: 14, borderRadius: 12, background: ann.pinned ? 'var(--primary-light)' : 'var(--bg-light)', border: '1px solid var(--border-light)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <span style={{ fontSize: 11, fontWeight: 800, color: ann.pinned ? 'var(--primary)' : 'var(--muted-light)' }}>
                        {ann.pinned ? 'PINNED' : 'UPDATE'}
                      </span>
                      <button
                        onClick={() => runAction(() => toggleAnnouncementPin(eventId, ann.id, ann.pinned), ann.pinned ? 'Unpinned.' : 'Pinned.')}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--primary)', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}
                      >
                        <Pin size={13} /> {ann.pinned ? 'Unpin' : 'Pin'}
                      </button>
                    </div>
                    <MarkdownRenderer content={ann.message} style={{ fontSize: 13 }} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: ANALYTICS & DROP-OFF FUNNEL */}
      {activeTab === 'analytics' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <EventImpactReport key={eventId} eventId={eventId} />
          {analyticsError && <p role="alert" style={{ color: '#DC2626', fontSize: 13 }}>{analyticsError}</p>}

          {analytics && (
            <>
              {/* Drop-off Funnel */}
              <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 18, padding: 24 }}>
                <h3 style={{ fontSize: 18, fontWeight: 800, marginBottom: 6 }}>Drop-Off Funnel</h3>
                <p style={{ fontSize: 13, color: 'var(--muted-light)', marginBottom: 18 }}>
                  Participant progression from initial registration through rounds, shortlisting, and completion.
                </p>
                {(() => {
                  const maxCount = Math.max(1, ...analytics.funnel.map((f) => f.count));
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {analytics.funnel.map((step, idx) => {
                        const pctOfMax = Math.round((step.count / maxCount) * 100);
                        const conv = idx === 0
                          ? 100
                          : analytics.funnel[idx - 1].count > 0
                            ? Math.round((step.count / analytics.funnel[idx - 1].count) * 100)
                            : 0;
                        return (
                          <div key={idx}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, marginBottom: 5 }}>
                              <span>{step.stage}</span>
                              <span>{step.count} {idx > 0 && <span style={{ color: 'var(--muted-light)', fontWeight: 600 }}>({conv}% of prev)</span>}</span>
                            </div>
                            <div style={{ height: 22, borderRadius: 8, background: 'var(--bg-light)', overflow: 'hidden' }}>
                              <div style={{ width: `${Math.max(step.count > 0 ? 4 : 0, pctOfMax)}%`, height: '100%', background: 'linear-gradient(90deg, var(--primary), var(--secondary))', borderRadius: 8, transition: 'width 0.3s ease' }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {/* Trend & Participant Breakdown */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
                <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 18, padding: 20 }}>
                  <h4 style={{ fontSize: 15, fontWeight: 800, marginBottom: 14 }}>Registration Trend Over Time</h4>
                  {analytics.trend.length === 0 ? (
                    <p style={{ fontSize: 13, color: 'var(--muted-light)' }}>No dated registration timestamps recorded yet.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {analytics.trend.map((pt) => (
                        <div key={pt.date} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
                          <span style={{ width: 90, color: 'var(--muted-light)', fontWeight: 600 }}>{pt.date}</span>
                          <div style={{ flex: 1, height: 12, background: 'var(--bg-light)', borderRadius: 999, overflow: 'hidden' }}>
                            <div style={{ width: `${Math.min(100, pt.count * 12)}%`, height: '100%', background: 'var(--primary)' }} />
                          </div>
                          <strong>{pt.count}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 18, padding: 20 }}>
                  <h4 style={{ fontSize: 15, fontWeight: 800, marginBottom: 14 }}>Participant Breakdown</h4>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted-light)', marginBottom: 6 }}>By Domain / Branch</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
                    {Object.entries(analytics.demographics.byDomain).map(([k, v]) => (
                      <span key={k} style={{ padding: '4px 10px', borderRadius: 999, background: 'var(--bg-light)', border: '1px solid var(--border-light)', fontSize: 12, fontWeight: 600 }}>
                        {k}: <strong>{v}</strong>
                      </span>
                    ))}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted-light)', marginBottom: 6 }}>By Graduation Year</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {Object.entries(analytics.demographics.byYear).map(([k, v]) => (
                      <span key={k} style={{ padding: '4px 10px', borderRadius: 999, background: 'var(--bg-light)', border: '1px solid var(--border-light)', fontSize: 12, fontWeight: 600 }}>
                        {k}: <strong>{v}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 5: CERTIFICATES & RESULTS */}
      {activeTab === 'certificates' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 16, padding: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 800, margin: 0 }}>Credentials & Final Results</h3>
              <p style={{ fontSize: 12, color: 'var(--muted-light)', margin: '4px 0 0' }}>
                Publish final results to mark the event Completed, then issue verified QR-enabled PDF certificates.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                disabled={busy}
                onClick={() => runAction(() => publishEventResults(eventId), 'Final results published and participants notified.')}
                style={{ padding: '9px 14px', borderRadius: 10, border: 'none', background: '#EAB308', color: '#111827', fontWeight: 800, fontSize: 13, cursor: 'pointer' }}
              >
                Publish Results
              </button>
              <button
                disabled={busy}
                onClick={() => runAction(() => bulkIssueCertificates(eventId, 'checked-in'), (r) => `Issued ${r.issued} certificate(s) (${r.existing} already issued).`)}
                className="btn-primary"
                style={{ padding: '9px 14px', fontSize: 13 }}
              >
                Bulk Issue (Checked-In)
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  const certId = window.prompt('Enter credential ID to revoke (e.g. ORIN-...):')?.trim();
                  if (certId) runAction(() => revokeCertificate(certId), 'Credential revoked.');
                }}
                style={{ padding: '9px 14px', borderRadius: 10, border: '1px solid var(--border-light)', background: 'var(--bg-light)', color: '#EF4444', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
              >
                Revoke Credential
              </button>
            </div>
          </div>

          {/* Template Preview */}
          <div style={{ background: 'var(--surface)', border: '2px solid var(--primary)', borderRadius: 16, padding: 24, textAlign: 'center' }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--primary)', letterSpacing: 1.5, textTransform: 'uppercase' }}>ORIN Credential Preview</div>
            <div style={{ fontSize: 22, fontWeight: 800, margin: '8px 0 4px' }}>Certificate of Participation</div>
            <div style={{ fontSize: 13, color: 'var(--muted-light)' }}>Presented to <strong>[Participant Name]</strong> for <strong>{event.title}</strong></div>
          </div>

          {submissions.length === 0 ? (
            <EmptyState compact icon={Award} title="No evaluated participants yet" description="Evaluated submissions and checked-in attendees appear here for individual issuance." />
          ) : (
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 16, overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead style={{ background: 'var(--bg-light)', borderBottom: '1px solid var(--border-light)', textAlign: 'left' }}>
                  <tr>
                    <th style={{ padding: 14 }}>Rank</th>
                    <th style={{ padding: 14 }}>Participant</th>
                    <th style={{ padding: 14 }}>Score</th>
                    <th style={{ padding: 14 }}>Status</th>
                    <th style={{ padding: 14, textAlign: 'right' }}>Credential</th>
                  </tr>
                </thead>
                <tbody>
                  {[...submissions].sort((a, b) => (b.totalScore || 0) - (a.totalScore || 0)).map((sub, idx) => (
                    <tr key={sub.id} style={{ borderBottom: '1px solid var(--border-light)' }}>
                      <td style={{ padding: 14, fontWeight: 800 }}>#{idx + 1}</td>
                      <td style={{ padding: 14 }}>{sub.autoFilledProfile?.name || sub.userId}</td>
                      <td style={{ padding: 14, fontWeight: 700 }}>{sub.totalScore ?? 0} / 60</td>
                      <td style={{ padding: 14 }}><StatusBadge status={sub.status || 'Submitted'} /></td>
                      <td style={{ padding: 14, textAlign: 'right' }}>
                        <button
                          disabled={busy}
                          onClick={() => runAction(() => issueCertificate(eventId, sub.userId), (certId) => `Certificate issued: ${certId}`)}
                          className="btn-primary"
                          style={{ padding: '6px 12px', fontSize: 12 }}
                        >
                          Issue Certificate
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: EDIT / PUBLISH / ARCHIVE + CO-ORGANIZERS + DUPLICATE */}
      {activeTab === 'lifecycle' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 16, padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3 style={{ fontSize: 16, fontWeight: 800, margin: 0 }}>Lifecycle State Transitions</h3>
            <div style={{ fontSize: 13, color: 'var(--muted-light)' }}>
              Current Status: <StatusBadge status={event.status} />
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {event.status === 'Draft' && (
                <button disabled={busy} onClick={() => runAction(() => publishEvent(eventId), 'Event submitted for approval.')} className="btn-primary" style={{ background: '#10B981' }}>
                  Submit for Approval
                </button>
              )}
              {['Published', 'Active'].includes(event.status) && (
                <button disabled={busy} onClick={() => runAction(() => updateEventStatus(eventId, 'Registration Closed'), 'Registrations closed.')} className="btn-primary">
                  Close Registrations
                </button>
              )}
              {event.status === 'Registration Closed' && (
                <button disabled={busy} onClick={() => runAction(() => updateEventStatus(eventId, 'In Progress'), 'Event marked In Progress.')} className="btn-primary">
                  Mark In Progress
                </button>
              )}
              {event.status === 'In Progress' && (
                <button disabled={busy} onClick={() => runAction(() => updateEventStatus(eventId, 'Completed'), 'Event marked Completed.')} style={{ padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border-light)', background: 'var(--bg-light)', fontWeight: 700, cursor: 'pointer' }}>
                  Mark Completed
                </button>
              )}
              {event.status === 'Paused' && (
                <button disabled={busy} onClick={() => runAction(() => publishEvent(eventId), 'Event resumed.')} className="btn-primary">
                  Resume Event
                </button>
              )}
              {event.status === 'Completed' && (
                <button disabled={busy} onClick={() => runAction(() => updateEventStatus(eventId, 'Archived'), 'Event archived.')} style={{ padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border-light)', background: 'var(--bg-light)', color: '#EF4444', fontWeight: 700, cursor: 'pointer' }}>
                  Archive Event
                </button>
              )}
            </div>

            <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: 14, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button onClick={() => navigate(`/organizer/events/${eventId}/edit`)} className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Edit size={14} /> Open Full Edit Wizard
              </button>
              <button disabled={busy} onClick={handleDuplicateEvent} style={{ padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border-light)', background: 'var(--bg-light)', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Copy size={14} /> Duplicate This Event
              </button>
            </div>
          </div>

          {/* Co-Organizer Invites */}
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 16, padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3 style={{ fontSize: 16, fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <UserPlus size={17} color="var(--primary)" /> Co-Organizer Invites
            </h3>
            <p style={{ fontSize: 12, color: 'var(--muted-light)', margin: 0 }}>
              Invite another approved organizer from your institution to collaborate on this event&apos;s Command Center only.
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="email"
                className="form-input"
                placeholder="Approved organizer email..."
                value={coOrgEmail}
                onChange={(e) => setCoOrgEmail(e.target.value)}
              />
              <button
                disabled={busy || !coOrgEmail.trim()}
                onClick={async () => {
                  await runAction(() => manageCoOrganizer(eventId, { action: 'add', email: coOrgEmail.trim() }), 'Co-organizer added.');
                  setCoOrgEmail('');
                }}
                className="btn-primary"
                style={{ whiteSpace: 'nowrap' }}
              >
                Invite
              </button>
            </div>

            {(event.coOrganizerProfiles || []).length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {event.coOrganizerProfiles.map((co) => (
                  <div key={co.uid} style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--bg-light)', border: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{co.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--muted-light)' }}>{co.email}</div>
                    </div>
                    <button
                      disabled={busy}
                      onClick={() => runAction(() => manageCoOrganizer(eventId, { action: 'remove', uid: co.uid }), 'Co-organizer removed.')}
                      style={{ background: 'none', border: 'none', color: '#EF4444', cursor: 'pointer' }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
