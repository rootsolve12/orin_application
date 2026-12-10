import { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft, Check, AlertCircle, Award, QrCode, Zap, ArrowRight,
  Users, ExternalLink, Calendar, Megaphone, AlertTriangle
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  cancelRegistration, getEvent, getEventRounds, getEventRegistration,
  getUserCertificateForEvent, getEventResult, getAttendancePass,
  getAnnouncements, subscribeToEmergencies, subscribeToTeam, getUserProfile
} from '../firebase/firestore';
import { normalizeRounds, formatShortDate } from '../utils/rounds';
import SubmissionManager from '../components/SubmissionManager';
import StatusBadge from '../components/ui/StatusBadge';
import MarkdownRenderer from '../components/ui/MarkdownRenderer';
import EmptyState from '../components/ui/EmptyState';
import { SkeletonList } from '../components/ui/SkeletonLoader';

export default function EventTimeline() {
  const { id: eventId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, userProfile } = useAuth();

  const justRegistered = location.state?.justRegistered || false;
  const [showWelcomeModal, setShowWelcomeModal] = useState(justRegistered);

  const [event, setEvent] = useState(null);
  const [rounds, setRounds] = useState([]);
  const [registration, setRegistration] = useState(null);
  const [certificate, setCertificate] = useState(null);
  const [result, setResult] = useState(null);
  const [pass, setPass] = useState(null);
  const [announcements, setAnnouncements] = useState([]);
  const [emergencies, setEmergencies] = useState([]);
  const [team, setTeam] = useState(null);
  const [teamMembers, setTeamMembers] = useState([]);
  const [cancelling, setCancelling] = useState(false);
  const [cancellationError, setCancellationError] = useState('');
  const [passMessage, setPassMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!currentUser || !eventId) return undefined;
    let active = true;
    const fetchData = async () => {
      try {
        const [eventData, subRounds, regData, certData, anns] = await Promise.all([
          getEvent(eventId),
          getEventRounds(eventId),
          getEventRegistration(eventId, currentUser.uid).catch(() => null),
          getUserCertificateForEvent(eventId, currentUser.uid).catch(() => null),
          getAnnouncements(eventId).catch(() => []),
        ]);
        const resData = eventData?.resultsPublishedAt
          ? await getEventResult(eventId, currentUser.uid).catch(() => null)
          : null;
        if (!active) return;
        setEvent(eventData);
        setRounds(normalizeRounds(eventData?.rounds, subRounds));
        setRegistration(regData);
        setCertificate(certData);
        setResult(resData);
        setAnnouncements(anns);
      } catch (err) {
        console.error('Error loading timeline data:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchData();

    const unsubEmerg = subscribeToEmergencies(eventId, (items) => {
      if (active) setEmergencies(items);
    });
    return () => {
      active = false;
      unsubEmerg?.();
    };
  }, [eventId, currentUser, refreshKey]);

  // Surface team collaboration panel if user has a team
  useEffect(() => {
    if (!userProfile?.teamId) return undefined;
    const unsub = subscribeToTeam(userProfile.teamId, async (teamData) => {
      setTeam(teamData);
      if (teamData?.memberIds?.length) {
        const profiles = await Promise.all(
          teamData.memberIds.map((uid) => getUserProfile(uid).catch(() => ({ id: uid, displayName: uid })))
        );
        setTeamMembers(profiles);
      } else {
        setTeamMembers([]);
      }
    });
    return () => unsub?.();
  }, [userProfile?.teamId]);

  async function cancel() {
    if (!window.confirm('Cancel your registration for this event?')) return;
    setCancelling(true);
    setCancellationError('');
    try {
      await cancelRegistration(eventId);
      setRegistration((previous) => ({ ...previous, status: 'Cancelled' }));
      setPass(null);
    } catch (error) {
      setCancellationError(error.message);
    } finally {
      setCancelling(false);
    }
  }

  async function requestPass() {
    setPassMessage('Creating attendance pass...');
    try {
      setPass(null);
      setPass(await getAttendancePass(eventId));
      setPassMessage('');
    } catch (error) {
      setPassMessage(error.message);
    }
  }

  if (loading) {
    return (
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '28px 20px' }}>
        <SkeletonList count={4} />
      </div>
    );
  }

  if (!event) {
    return (
      <div style={{ maxWidth: 680, margin: '48px auto', padding: '0 20px' }}>
        <EmptyState
          icon={AlertCircle}
          title="Event workspace unavailable"
          description="We could not locate this event."
          actionLabel="Back to Competitions"
          onAction={() => navigate('/explore')}
        />
      </div>
    );
  }

  const activeTeam = userProfile?.teamId ? team : null;
  const activeTeamMembers = userProfile?.teamId ? teamMembers : [];
  const currentRoundIndex = Math.min(event.currentRoundIndex || 0, Math.max(0, rounds.length - 1));
  const activeRound = rounds[currentRoundIndex] || { name: 'Registration', type: 'Registration', instructions: '' };
  const activeType = String(activeRound.type || 'General');
  const isApproved = registration?.status === 'Approved';

  return (
    <div style={{ maxWidth: '1040px', margin: '0 auto', padding: '0 20px 64px', color: 'var(--text-light)' }}>
      {showWelcomeModal && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 16
        }}>
          <div style={{ background: 'var(--surface)', borderRadius: '24px', padding: '36px', width: '100%', maxWidth: '480px', textAlign: 'center', border: '1px solid var(--border-light)' }}>
            <div style={{ width: '60px', height: '60px', borderRadius: '50%', background: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 18px' }}>
              <Zap size={28} />
            </div>
            <h2 style={{ fontSize: '22px', fontWeight: '800', marginBottom: '10px' }}>Welcome to Your Competition Journey</h2>
            <p style={{ color: 'var(--muted-light)', fontSize: '14px', marginBottom: '26px', lineHeight: '1.6' }}>
              Your registration request has been submitted. Follow round schedules, announcements, and deliverables here.
            </p>
            <button onClick={() => setShowWelcomeModal(false)} className="btn-primary" style={{ width: '100%', padding: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
              Open Workspace <ArrowRight size={17} />
            </button>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 0 14px' }}>
        <button
          onClick={() => navigate(`/event/${eventId}`)}
          style={{ background: 'none', border: 'none', color: 'var(--muted-light)', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: '700' }}
        >
          <ArrowLeft size={16} /> Back to Event Details
        </button>
        <StatusBadge status={event.status} size="md" />
      </div>

      {/* Emergency Banner */}
      {emergencies.length > 0 && (
        <div style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.35)', borderRadius: 14, padding: '14px 18px', marginBottom: 18, display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <AlertTriangle size={20} color="#DC2626" style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <div style={{ fontWeight: 800, fontSize: 13, color: '#B91C1C' }}>Urgent Organizer Broadcast</div>
            <div style={{ fontSize: 13, marginTop: 2 }}>{emergencies[0].message}</div>
          </div>
        </div>
      )}

      {/* Header Banner */}
      <div style={{
        background: 'linear-gradient(135deg, var(--primary), var(--secondary))',
        borderRadius: '22px', padding: isMobile ? '22px' : '28px 32px', color: 'white', marginBottom: '26px',
      }}>
        <span style={{ background: 'rgba(255,255,255,0.2)', padding: '4px 12px', borderRadius: '999px', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase' }}>
          Competition Journey
        </span>
        <h1 style={{ fontSize: isMobile ? '22px' : '28px', fontWeight: '800', marginTop: '10px', marginBottom: '6px' }}>{event.title}</h1>
        <p style={{ opacity: 0.92, fontSize: '14px', margin: 0 }}>
          Active Round: <strong>{activeRound.name}</strong> ({activeType})
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.15fr 1fr', gap: '24px', alignItems: 'start' }}>
        {/* LEFT COLUMN: Real Organizer-Defined Rounds + Announcements */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div style={{ background: 'var(--surface)', borderRadius: '20px', border: '1px solid var(--border-light)', padding: '24px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: '800', marginBottom: '20px' }}>Event Rounds</h2>

            {rounds.length === 0 ? (
              <p style={{ color: 'var(--muted-light)', fontSize: 13 }}>No rounds defined yet.</p>
            ) : (
              <div style={{ position: 'relative', paddingLeft: '20px' }}>
                <div style={{ position: 'absolute', top: '8px', bottom: '8px', left: '6px', width: '2px', background: 'var(--border-light)' }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {rounds.map((round, idx) => {
                    const isCompleted = idx < currentRoundIndex;
                    const isActive = idx === currentRoundIndex;
                    const dotColor = isCompleted ? '#10B981' : isActive ? 'var(--primary)' : 'var(--border-light)';

                    return (
                      <div key={round.id || idx} style={{ position: 'relative', paddingLeft: '20px' }}>
                        <div style={{
                          position: 'absolute', left: '-20px', top: '4px', width: '14px', height: '14px',
                          borderRadius: '50%', background: dotColor, border: '2px solid var(--surface)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          boxShadow: isActive ? '0 0 0 4px var(--primary-light)' : 'none',
                        }}>
                          {isCompleted && <Check size={9} color="white" strokeWidth={4} />}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '15px', fontWeight: isActive ? 800 : 700, color: isActive ? 'var(--primary)' : isCompleted ? '#10B981' : 'var(--text-light)' }}>
                            {round.name}
                          </span>
                          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted-light)', background: 'var(--bg-light)', padding: '2px 8px', borderRadius: 999 }}>
                            {round.type}
                          </span>
                        </div>

                        {(round.startDate || round.endDate) && (
                          <div style={{ fontSize: 12, color: 'var(--muted-light)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 5 }}>
                            <Calendar size={12} />
                            {round.startDate ? formatShortDate(round.startDate) : 'TBD'}
                            {round.endDate ? ` — ${formatShortDate(round.endDate)}` : ''}
                          </div>
                        )}

                        {isActive && round.instructions && (
                          <div style={{ marginTop: 10, padding: '12px', borderRadius: 12, background: 'var(--bg-light)', border: '1px solid var(--border-light)' }}>
                            <MarkdownRenderer content={round.instructions} style={{ fontSize: 13 }} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Announcements */}
          <div style={{ background: 'var(--surface)', borderRadius: '20px', border: '1px solid var(--border-light)', padding: '24px' }}>
            <h3 style={{ fontSize: 16, fontWeight: 800, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Megaphone size={17} color="var(--primary)" /> Organizer Announcements
            </h3>
            {announcements.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--muted-light)', margin: 0 }}>No announcements posted yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {announcements.map((a) => (
                  <div key={a.id} style={{ padding: 12, borderRadius: 12, background: a.pinned ? 'var(--primary-light)' : 'var(--bg-light)', border: '1px solid var(--border-light)' }}>
                    {a.pinned && <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', marginBottom: 4 }}>Pinned</div>}
                    <MarkdownRenderer content={a.message} style={{ fontSize: 13 }} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Status, Pass, Round Action Area, Team Collaboration */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Registration Status */}
          <div style={{ background: 'var(--surface)', borderRadius: '20px', border: '1px solid var(--border-light)', padding: '22px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '800', marginBottom: '14px' }}>Your Status</h3>
            {registration ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-light)', padding: '12px', borderRadius: '12px' }}>
                  <span style={{ fontSize: '13px', fontWeight: '600' }}>Approval Status</span>
                  <StatusBadge status={registration.status} size="md" />
                </div>

                {registration.organizerNote && (
                  <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--bg-light)', border: '1px solid var(--border-light)', fontSize: 13 }}>
                    <strong>Organizer Note:</strong> {registration.organizerNote}
                  </div>
                )}

                {registration.status === 'Waitlisted' && (
                  <p style={{ fontSize: 13, color: 'var(--muted-light)', margin: 0 }}>You&apos;ll be notified automatically if a seat becomes available.</p>
                )}

                {!registration.checkedIn && ['Pending', 'Approved', 'Waitlisted'].includes(registration.status) && (
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={cancel}
                    style={{
                      padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border-light)',
                      background: 'var(--bg-light)', color: '#DC2626', fontWeight: 700, fontSize: 13, cursor: 'pointer',
                    }}
                  >
                    {cancelling ? 'Cancelling...' : 'Cancel registration'}
                  </button>
                )}
                {cancellationError && <p role="alert" style={{ color: '#DC2626', fontSize: 13 }}>{cancellationError}</p>}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '12px' }}>
                <p style={{ fontSize: '13px', color: 'var(--muted-light)', marginBottom: '14px' }}>You have not registered for this event yet.</p>
                <button onClick={() => navigate(`/event/${eventId}`)} className="btn-primary" style={{ width: '100%' }}>
                  Register Now
                </button>
              </div>
            )}
          </div>

          {/* Digital Check-in Pass */}
          {isApproved && (event.mode === 'Offline' || event.mode === 'Hybrid') && (
            <div style={{ background: 'var(--surface)', borderRadius: '20px', border: '1px solid var(--border-light)', padding: '22px', textAlign: 'center' }}>
              <h3 style={{ fontSize: '16px', fontWeight: '800', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center' }}>
                <QrCode size={18} color="var(--primary)" /> Digital Check-In Pass
              </h3>
              {!registration.checkedIn && (
                <div style={{ marginBottom: 14 }}>
                  {pass && (
                    <div style={{ marginBottom: 12 }}>
                      <img src={pass.qr} alt="ORIN attendance QR pass" width="180" height="180" style={{ borderRadius: 12 }} />
                      <p style={{ fontSize: 12, color: 'var(--muted-light)', margin: '6px 0 0' }}>
                        Valid until {new Date(pass.expiresAt).toLocaleTimeString()}.
                      </p>
                    </div>
                  )}
                  <button type="button" className="btn-primary" onClick={requestPass} style={{ width: '100%' }}>
                    {pass ? 'Refresh QR Pass' : 'Show QR Pass'}
                  </button>
                  {passMessage && <p role="status" style={{ fontSize: 12, marginTop: 8 }}>{passMessage}</p>}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'var(--bg-light)', borderRadius: '10px', fontSize: '13px' }}>
                <span style={{ fontWeight: '600' }}>Attendance</span>
                <StatusBadge status={registration.checkedIn ? 'Approved' : 'Pending'} label={registration.checkedIn ? 'Checked In' : 'Pending Check-In'} />
              </div>
            </div>
          )}

          {/* Round Action Area driven by activeRound.type */}
          {isApproved && (
            <div style={{ background: 'var(--surface)', borderRadius: '20px', border: '1px solid var(--border-light)', padding: '22px' }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase', marginBottom: 4 }}>
                Round Action &bull; {activeType}
              </div>
              <h3 style={{ fontSize: 16, fontWeight: 800, marginBottom: 12 }}>{activeRound.name}</h3>

              {activeType === 'Submission' ? (
                <SubmissionManager
                  eventId={eventId}
                  roundId={activeRound.id || `round-${currentRoundIndex + 1}`}
                  roundName={activeRound.name}
                  onComplete={() => setRefreshKey((k) => k + 1)}
                />
              ) : activeType === 'Quiz' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {activeRound.instructions && <MarkdownRenderer content={activeRound.instructions} style={{ fontSize: 13 }} />}
                  {activeRound.quizUrl ? (
                    <a
                      href={activeRound.quizUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-primary"
                      style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                    >
                      Open Assessment Link <ExternalLink size={15} />
                    </a>
                  ) : (
                    <p style={{ fontSize: 13, color: 'var(--muted-light)', margin: 0 }}>
                      Follow the organizer&apos;s announcements for assessment credentials and start times.
                    </p>
                  )}
                </div>
              ) : activeType === 'Interview' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {activeRound.instructions && <MarkdownRenderer content={activeRound.instructions} style={{ fontSize: 13 }} />}
                  {activeRound.meetingUrl ? (
                    <a
                      href={activeRound.meetingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-primary"
                      style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                    >
                      Join Interview / Pitch Room <ExternalLink size={15} />
                    </a>
                  ) : (
                    <p style={{ fontSize: 13, color: 'var(--muted-light)', margin: 0 }}>
                      Your panel slot link will be posted here or in announcements.
                    </p>
                  )}
                </div>
              ) : (
                <p style={{ fontSize: 13, color: 'var(--muted-light)', margin: 0 }}>
                  {activeRound.instructions ? (
                    <MarkdownRenderer content={activeRound.instructions} style={{ fontSize: 13 }} />
                  ) : (
                    'Stay tuned to organizer announcements for updates on this round.'
                  )}
                </p>
              )}
            </div>
          )}

          {/* Published Result */}
          {result && (
            <section style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', padding: 22, borderRadius: 20 }}>
              <h3 style={{ fontSize: 16, fontWeight: 800, marginBottom: 8 }}>Published Result</h3>
              <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--primary)' }}>
                Rank #{result.rank} &bull; Score {result.score}/60
              </p>
            </section>
          )}

          {/* Team Collaboration Panel (surfaced here for team events, without duplicating TeamWorkspace) */}
          {event.isTeamEvent && (
            <div style={{ background: 'var(--surface)', borderRadius: '20px', border: '1px solid var(--border-light)', padding: '22px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h3 style={{ fontSize: 16, fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Users size={17} color="var(--primary)" /> Team Collaboration
                </h3>
                {activeTeam?.inviteCode && (
                  <span style={{ fontSize: 11, fontFamily: 'monospace', fontWeight: 700, background: 'var(--bg-light)', padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border-light)' }}>
                    {activeTeam.inviteCode}
                  </span>
                )}
              </div>

              {activeTeam ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{activeTeam.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--muted-light)' }}>
                    Members: {activeTeamMembers.map((m) => m.displayName || m.username || m.id).join(', ') || `${activeTeam.memberIds?.length || 1} member(s)`}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted-light)' }}>
                    Tasks: {activeTeam.tasks?.length || 0} &bull; Vault files: {activeTeam.vault?.length || 0} &bull; Links: {activeTeam.links?.length || 0}
                  </div>
                  <button onClick={() => navigate('/team')} className="btn-primary" style={{ padding: '10px 14px', fontSize: 13 }}>
                    Open Team Chat, Tasks & Vault &rarr;
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <p style={{ fontSize: 13, color: 'var(--muted-light)', margin: 0 }}>
                    Create or join a team ({event.minTeamSize || 2}–{event.maxTeamSize || 4} members) using the Team Workspace.
                  </p>
                  <button onClick={() => navigate('/team')} className="btn-primary" style={{ padding: '10px 14px', fontSize: 13 }}>
                    Create or Join Team &rarr;
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Certificate Claim */}
          {certificate && (
            <div style={{ background: 'var(--surface)', borderRadius: '20px', border: '1.5px solid #EAB308', padding: '22px', textAlign: 'center' }}>
              <Award size={32} color="#EAB308" style={{ margin: '0 auto 10px' }} />
              <h4 style={{ fontWeight: '800', fontSize: '15px', marginBottom: '6px' }}>Verified Certificate Issued!</h4>
              <p style={{ fontSize: '12px', color: 'var(--muted-light)', marginBottom: '14px' }}>
                Your ORIN verified credential is ready to download and share.
              </p>
              <button onClick={() => navigate(`/verify/${certificate.certId || certificate.id}`)} className="btn-primary" style={{ width: '100%' }}>
                View Credential Page
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
