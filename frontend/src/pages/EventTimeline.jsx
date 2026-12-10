import { useState, useEffect } from 'react';
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, Check, AlertCircle, Award, QrCode, Zap, ArrowRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { cancelRegistration, getEvent, getEventRounds, getAnnouncements, getEventRegistration, getUserCertificateForEvent, getEventResult, getAttendancePass } from '../firebase/firestore';
import Markdown from 'react-markdown';
import SubmissionManager from '../components/SubmissionManager';

export default function EventTimeline() {
  const { id: eventId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();

  const justRegistered = location.state?.justRegistered || false;
  const [showWelcomeModal, setShowWelcomeModal] = useState(justRegistered);

  const [event, setEvent] = useState(null);
  const [rounds, setRounds] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [registration, setRegistration] = useState(null);
  const [certificate, setCertificate] = useState(null);
  const [result, setResult] = useState(null);
  const [pass, setPass] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancellationError, setCancellationError] = useState('');
  const [passMessage, setPassMessage] = useState('');
  
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(clock);
  }, []);
  const [refreshKey, setRefreshKey] = useState(0);

  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Load Timeline Data
  useEffect(() => {
    if (!currentUser || !eventId) return;
    const fetchData = async () => {
      try {
        const eventData = await getEvent(eventId);
        setEvent(eventData);
        if (eventData) {
          const [definitions, updates] = await Promise.all([getEventRounds(eventData), getAnnouncements(eventId)]);
          setRounds(definitions);
          setAnnouncements(updates);
        }

        const regData = await getEventRegistration(eventId, currentUser.uid);
        setRegistration(regData);

        const certData = await getUserCertificateForEvent(eventId, currentUser.uid);
        setCertificate(certData);
        setResult(eventData?.resultsPublishedAt ? await getEventResult(eventId, currentUser.uid) : null);

      } catch (err) {
        console.error("Error loading timeline data:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [eventId, currentUser, refreshKey]);

  async function cancel() {
    if (!window.confirm('Cancel your registration for this event?')) return;
    setCancelling(true);
    setCancellationError('');
    try {
      await cancelRegistration(eventId);
      setRegistration(previous => ({ ...previous, status: 'Cancelled' }));
      setPass(null);
    } catch (error) {
      setCancellationError(error.message);
    } finally {
      setCancelling(false);
    }
  }

  async function requestPass() {
    setPassMessage('Creating attendance pass…');
    try {
      setPass(null);
      setPass(await getAttendancePass(eventId));
      setPassMessage('');
    } catch (error) {
      setPassMessage(error.message);
    }
  }

  if (loading) {
    return <div style={{ padding: '40px', textAlign: 'center', color: '#6C757D' }}>Loading Event Timeline...</div>;
  }

  if (!event) {
    return <div style={{ padding: '40px', textAlign: 'center', color: '#6C757D' }}>Event not found.</div>;
  }

  const currentRoundIndex = event.currentRoundIndex ?? 0;
  const currentRound = rounds[currentRoundIndex];
  const roundIsOpen = currentRound && (!currentRound.startsAt || Date.parse(currentRound.startsAt) <= now)
    && (!currentRound.endsAt || Date.parse(currentRound.endsAt) > now);

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: '0 24px 40px', color: 'var(--text-light)' }}>
      
      {/* Welcome / Screening Modal overlay */}
      {showWelcomeModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999
        }}>
          <div style={{
            background: 'var(--surface)', borderRadius: '24px', padding: '40px',
            width: '100%', maxWidth: '500px', textAlign: 'center',
            boxShadow: '0 24px 48px rgba(0,0,0,0.1)'
          }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(123, 97, 255, 0.1)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
              <Zap size={32} />
            </div>
            <h2 style={{ fontSize: '24px', fontWeight: '800', marginBottom: '12px' }}>Welcome to the Action Center!</h2>
            <p style={{ color: 'var(--text-light)', fontSize: '15px', marginBottom: '32px', lineHeight: '1.6' }}>
              Your registration request has been submitted. Follow its status and the event schedule here.
            </p>
            
            <button 
              onClick={() => setShowWelcomeModal(false)}
              className="btn-primary" 
              style={{ width: '100%', fontSize: '16px', padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            >
              View event timeline <ArrowRight size={18} />
            </button>
            <button 
              onClick={() => setShowWelcomeModal(false)}
              style={{ background: 'none', border: 'none', color: 'var(--muted-light)', fontSize: '14px', marginTop: '16px', cursor: 'pointer', fontWeight: '600' }}
            >
              Skip for now
            </button>
          </div>
        </div>
      )}

      {/* Top Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '24px 0 16px' }}>
        <button 
          onClick={() => navigate(`/event/${eventId}`)} 
          style={{ background: 'none', border: 'none', color: '#6C757D', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '15px', fontWeight: '500' }}
        >
          <ArrowLeft size={18} /> Back to Event Details
        </button>
      </div>

      {/* Header Banner */}
      <div style={{ 
        background: 'linear-gradient(135deg, #7B61FF, #9D85FF)', 
        borderRadius: '24px', 
        padding: '32px', 
        color: 'white',
        marginBottom: '32px',
        boxShadow: '0 10px 24px rgba(123,97,255,0.2)',
        position: 'relative',
        overflow: 'hidden'
      }}>
        <span style={{ background: 'rgba(255,255,255,0.2)', padding: '4px 12px', borderRadius: '16px', fontSize: '12px', fontWeight: 'bold', textTransform: 'uppercase' }}>
          Competition Journey
        </span>
        <h1 style={{ fontSize: '28px', fontWeight: '800', marginTop: '12px', marginBottom: '8px' }}>{event.title}</h1>
        <p style={{ opacity: 0.9, fontSize: '14px' }}>
          Current Phase: <strong>{currentRound?.name || 'Awaiting schedule'}</strong>
        </p>
      </div>

      {announcements.length > 0 && <section className="event-panel" style={{ marginBottom: 20 }}>
        <h2>Announcements</h2>
        <ul className="event-round-list">{[...announcements].sort((first, second) => Number(Boolean(second.pinned)) - Number(Boolean(first.pinned)))
          .map(item => <li key={item.id}>{item.pinned && <strong>Pinned · </strong>}{item.message}</li>)}</ul>
      </section>}
      {/* Grid: Timeline Left, Context Right */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.2fr 1fr', gap: isMobile ? '24px' : '32px' }}>
        
        {/* Left Column: Timeline Stepper */}
        <div style={{ background: 'var(--surface)', borderRadius: '20px', border: '1px solid var(--border-light)', padding: '32px' }}>
          <h2 style={{ fontSize: '18px', fontWeight: '800', marginBottom: '24px' }}>Lifecycle Stages</h2>
          
          <div style={{ position: 'relative', paddingLeft: '20px' }}>
            {/* Vertical Line */}
            <div style={{ position: 'absolute', top: '8px', bottom: '8px', left: '6px', width: '2px', background: '#E9ECEF' }} />
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {rounds.map((stage, idx) => {
                const isCompleted = idx < currentRoundIndex;
                const isActive = idx === currentRoundIndex;

                let dotColor = '#E9ECEF';
                let textColor = '#6C757D';
                let icon = null;

                if (isCompleted) {
                  dotColor = '#28A745';
                  textColor = '#28A745';
                  icon = <Check size={10} color="white" strokeWidth={4} />;
                } else if (isActive) {
                  dotColor = 'var(--primary)';
                  textColor = 'var(--primary)';
                }

                return (
                  <div key={stage.id} style={{ position: 'relative', paddingLeft: '24px', display: 'flex', flexDirection: 'column' }}>
                    {/* Dot */}
                    <div style={{ 
                      position: 'absolute', 
                      left: '-20px', 
                      top: '4px', 
                      width: '14px', 
                      height: '14px', 
                      borderRadius: '50%', 
                      background: dotColor, 
                      border: '2px solid white',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: isActive ? '0 0 0 4px rgba(123,97,255,0.2)' : 'none',
                    }}>
                      {icon}
                    </div>

                    <div style={{ fontSize: '14px', fontWeight: isActive ? '800' : '600', color: textColor }}>
                      {stage.name}
                    </div>
                    
                    {isActive && (
                      <div style={{ fontSize: '12px', color: 'var(--text-light)', marginTop: '4px' }}>
                        {roundIsOpen ? 'Open' : 'Outside scheduled hours'}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Dynamic Action details */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          
          {/* Registration Status Info Card */}
          <div style={{ background: 'var(--surface)', borderRadius: '20px', border: '1px solid var(--border-light)', padding: '24px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '800', marginBottom: '16px' }}>Your Status</h3>
            {registration ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--surface)', padding: '12px', borderRadius: '12px' }}>
                  <span style={{ fontSize: '13px', fontWeight: '600' }}>Approval Status</span>
                  <span style={{ 
                    fontSize: '12px', fontWeight: 'bold', padding: '4px 10px', borderRadius: '8px',
                    background: registration.status === 'Approved' ? 'rgba(40,167,69,0.1)' : 'rgba(255,161,22,0.1)',
                    color: registration.status === 'Approved' ? '#28A745' : '#FFA116'
                  }}>{registration.status}</span>
                </div>
                
                {!registration.checkedIn && ['Pending', 'Approved', 'Waitlisted'].includes(registration.status) && (
                  <button type="button" disabled={cancelling} onClick={cancel}>Cancel registration</button>
                )}
                {cancellationError && <p role="alert">{cancellationError}</p>}
                {registration.status === 'Waitlisted' && <p>You’ll be notified if a seat becomes available.</p>}
                {registration.status === 'Pending' && (
                  <div style={{ display: 'flex', gap: '8px', color: '#856404', background: '#FFF3CD', padding: '12px', borderRadius: '8px', fontSize: '13px' }}>
                    <AlertCircle size={18} style={{ flexShrink: 0 }} />
                    <span>Your application is currently being screened by organizers. Check back soon.</span>
                  </div>
                )}

                {registration.status === 'Approved' && (
                  <div style={{ display: 'flex', gap: '8px', color: '#155724', background: '#D4EDDA', padding: '12px', borderRadius: '8px', fontSize: '13px' }}>
                    <Check size={18} style={{ flexShrink: 0 }} />
                    <span>Congratulations! You are officially cleared to compete.</span>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '16px' }}>
                <p style={{ fontSize: '13px', color: 'var(--text-light)', marginBottom: '16px' }}>You have not registered for this event yet.</p>
                <button 
                  onClick={() => navigate(`/event/${eventId}`)} 
                  className="btn-primary" 
                  style={{ width: '100%' }}
                >
                  Register Now
                </button>
              </div>
            )}
          </div>

          {/* Offline Pass QR Check-in */}
          {registration?.status === 'Approved' && (event.mode === 'Offline' || event.mode === 'Hybrid') && (
            <div style={{ background: 'var(--surface)', borderRadius: '20px', border: '1px solid var(--border-light)', padding: '24px', textAlign: 'center' }}>
              <h3 style={{ fontSize: '16px', fontWeight: '800', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center' }}>
                <QrCode size={18} color="var(--primary)" /> Digital Check-In Pass
              </h3>
              
              {!registration.checkedIn && (
                <div style={{ padding: 16 }}>
                  {pass && (
                    <div>
                      <img src={pass.qr} alt="ORIN attendance QR pass" width="180" height="180" />
                      <p>Valid until {new Date(pass.expiresAt).toLocaleTimeString()}.</p>
                    </div>
                  )}
                  <button type="button" onClick={requestPass}>{pass ? 'Refresh pass' : 'Show QR pass'}</button>
                  {passMessage && <p role="status">{passMessage}</p>}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: registration.checkedIn ? 'rgba(40,167,69,0.08)' : 'rgba(255,161,22,0.08)', borderRadius: '10px', border: '1px solid', borderColor: registration.checkedIn ? 'rgba(40,167,69,0.2)' : 'rgba(255,161,22,0.2)', fontSize: '13px' }}>
                <span style={{ fontWeight: '600' }}>Attendance Status</span>
                <span style={{ fontWeight: '800', color: registration.checkedIn ? '#28A745' : '#FFA116' }}>
                  {registration.checkedIn ? '✓ Checked In' : 'Pending Check-In'}
                </span>
              </div>
            </div>
          )}

          {registration?.status === 'Approved' && currentRound && <section className="event-panel">
            <h3>{currentRound.name}</h3>
            {currentRound.endsAt && <p>Deadline {new Date(currentRound.endsAt).toLocaleString()}</p>}
            <div className="event-copy"><Markdown skipHtml>{currentRound.instructions || ''}</Markdown></div>
            {roundIsOpen && ['Quiz', 'Interview'].includes(currentRound.type) && /^https:\/\//i.test(currentRound.actionUrl ?? '') &&
              <a href={currentRound.actionUrl} target="_blank" rel="noopener noreferrer">
                {currentRound.type === 'Quiz' ? 'Open quiz' : 'Open interview scheduling'}
              </a>}
            {!roundIsOpen && <p>This round is outside its scheduled hours.</p>}
          </section>}
          {registration?.status === 'Approved' && event.isTeamEvent && <section className="event-panel">
            <h3>Team collaboration</h3>
            <Link to="/team">Open roster, chat, tasks and files</Link>
          </section>}

          {result && (
            <section style={{ border: '1px solid var(--border-light)', padding: 24, borderRadius: 20 }}>
              <h3>Your result</h3>
              <p>Rank {result.rank} · Score {result.score}/60</p>
            </section>
          )}

          {/* Submission Gate */}
          {registration?.status === 'Approved' && roundIsOpen && currentRound.type === 'Submission' && (
            <SubmissionManager
              key={currentRound.id}
              roundId={event.roundSchemaVersion === 1 ? currentRound.id : undefined}
              eventId={eventId} 
              onComplete={() => setRefreshKey(k => k + 1)} 
            />
          )}

          {/* Certificate Claim */}
          {certificate && (
            <div style={{ background: 'var(--surface)', borderRadius: '20px', border: '1px solid #FFD700', padding: '24px', textAlign: 'center' }}>
              <Award size={32} color="#FFD700" style={{ margin: '0 auto 12px' }} />
              <h4 style={{ fontWeight: '800', fontSize: '15px', marginBottom: '8px' }}>Verified Certificate Issued!</h4>
              <p style={{ fontSize: '12px', color: 'var(--text-light)', marginBottom: '16px' }}>
                Orin verified credential has been successfully minted for your profile.
              </p>
              <button 
                onClick={() => navigate(`/verify/${certificate.certId || certificate.id}`)}
                className="btn-primary" 
                style={{ background: '#FFD700', color: 'var(--text-light)', width: '100%', fontWeight: '700' }}
              >
                View Credential Page
              </button>
            </div>
          )}

        </div>

      </div>

      {/* TIMED ASSESSMENT WORKSPACE FULL MODAL */}
    </div>
  );
}
