import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Globe, Users, MapPin, ArrowRight, Share2, Heart,
  Clock, Eye, Calendar, Trophy, Phone, Mail, ShieldCheck, Flag, Layers, Sparkles
} from 'lucide-react';
import RegistrationModal from '../components/RegistrationModal';
import StatusBadge from '../components/ui/StatusBadge';
import MarkdownRenderer from '../components/ui/MarkdownRenderer';
import EmptyState from '../components/ui/EmptyState';
import { SkeletonBlock } from '../components/ui/SkeletonLoader';
import {
  getEvent, getEventRounds, getEventRegistration, toggleSaveEvent,
  trackRecentlyViewed, recordEventView, flagEventForModeration
} from '../firebase/firestore';
import {
  normalizeRounds, formatShortDate, formatCountdown, deriveEventDisplayStatus, toMillis
} from '../utils/rounds';
import { useAuth } from '../contexts/AuthContext';

export default function EventDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { currentUser, userProfile, refreshProfile } = useAuth();

  const [event, setEvent] = useState(null);
  const [subRounds, setSubRounds] = useState([]);
  const [registration, setRegistration] = useState(null);
  const [showRegistrationModal, setShowRegistrationModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [countdownText, setCountdownText] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [shareCopied, setShareCopied] = useState(false);
  const [flagMsg, setFlagMsg] = useState('');
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    let active = true;
    const fetchEventData = async () => {
      setLoading(true);
      try {
        const [data, roundsFromSub] = await Promise.all([
          getEvent(id),
          getEventRounds(id),
        ]);
        if (!active) return;
        setEvent(data);
        setSubRounds(roundsFromSub);
        if (data) {
          void trackRecentlyViewed(currentUser?.uid, id);
          if (currentUser) {
            void recordEventView(id);
            const reg = await getEventRegistration(id, currentUser.uid).catch(() => null);
            if (active) setRegistration(reg);
          }
        }
      } catch (err) {
        console.error('Error loading event details:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchEventData();
    return () => { active = false; };
  }, [id, currentUser]);

  // Live countdown ticker
  useEffect(() => {
    if (!event) return undefined;
    const target = event.registrationDeadline || event.date;
    const update = () => {
      setNowMs(Date.now());
      setCountdownText(formatCountdown(target) || 'Open');
    };
    update();
    const timer = setInterval(update, 30000);
    return () => clearInterval(timer);
  }, [event]);

  if (loading) {
    return (
      <div style={{ maxWidth: 1180, margin: '0 auto', padding: '24px' }}>
        <SkeletonBlock width={140} height={24} style={{ marginBottom: 20 }} />
        <SkeletonBlock height={220} radius={20} style={{ marginBottom: 24 }} />
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 340px', gap: 28 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <SkeletonBlock height={44} radius={12} />
            <SkeletonBlock height={260} radius={16} />
          </div>
          <SkeletonBlock height={300} radius={20} />
        </div>
      </div>
    );
  }

  if (!event) {
    return (
      <div style={{ maxWidth: 680, margin: '48px auto', padding: '0 20px' }}>
        <EmptyState
          icon={Layers}
          title="Opportunity not found"
          description="This event may have been removed, archived, or is restricted to another campus."
          actionLabel="Browse Competitions"
          onAction={() => navigate('/explore')}
        />
      </div>
    );
  }

  const title = event.title || 'Untitled Opportunity';
  const category = event.category || 'Event';
  const description = event.aboutText ?? event.description ?? '';
  const format = event.mode || event.format || 'Online';
  const registeredCount = event.registeredCount || 0;
  const viewsCount = event.viewCount ?? event.viewsCount ?? 0;
  const organizer = event.organizerName || event.organizer || 'Orin Organizer';
  const eligibility = event.eligibility || 'Open to All';
  const teamSize = event.isTeamEvent
    ? `${event.minTeamSize || 2}–${event.maxTeamSize || 4} Members`
    : 'Individual';
  const isOnline = format.toLowerCase().includes('online');
  const displayStatus = deriveEventDisplayStatus(event);
  const rounds = normalizeRounds(event.rounds, subRounds);
  const themeIntro = event.themeAndTracks?.intro ?? event.themeIntro ?? '';
  const trackEntries = event.themeAndTracks?.tracks ?? event.tracks;
  const tracks = Array.isArray(trackEntries) ? trackEntries.filter((t) => t?.name || t?.title) : [];
  const gallery = Array.isArray(event.gallery) ? event.gallery.filter((g) => typeof g === 'string' ? g.trim() : g?.url) : [];
  const contacts = Array.isArray(event.contacts) ? event.contacts.filter((c) => c?.name || c?.email || c?.phone) : [];
  const rewards = Array.isArray(event.rewards) ? event.rewards.filter((r) => r?.position || r?.prize) : [];
  const faqs = Array.isArray(event.faqs) ? event.faqs.filter((f) => f?.q || f?.a) : [];
  const hasDetails = Boolean(
    event.rules || event.details || event.assessmentGuidelines ||
    (Array.isArray(event.resources) && event.resources.some((r) => r?.title && r?.url))
  );
  const hasAboutHost = Boolean(event.aboutHost || event.hostingCollege || event.hostLogo);

  const availableTabs = [
    { id: 'overview', label: 'Overview', visible: true },
    { id: 'rounds', label: `Rounds (${rounds.length})`, visible: rounds.length > 0 },
    { id: 'tracks', label: 'Theme & Tracks', visible: Boolean(themeIntro) || tracks.length > 0 },
    { id: 'details', label: 'Details & Rules', visible: hasDetails },
    { id: 'gallery', label: 'Gallery', visible: gallery.length > 0 },
    { id: 'contacts', label: 'Contacts', visible: contacts.length > 0 },
    { id: 'rewards', label: 'Rewards', visible: rewards.length > 0 },
    { id: 'host', label: 'About Host', visible: hasAboutHost },
  ].filter((t) => t.visible);

  const resolvedTab = availableTabs.some((t) => t.id === activeTab) ? activeTab : 'overview';

  const savedEvents = userProfile?.savedEvents || [];
  const isSaved = savedEvents.includes(id);

  const deadlineMs = toMillis(event.registrationDeadline || event.date);
  const registrationClosed = ['Closed', 'Completed', 'Archived', 'Paused', 'Registration Closed'].includes(displayStatus) ||
    (Number.isFinite(deadlineMs) && deadlineMs <= nowMs);
  const isFull = event.maxCapacity > 0 && registeredCount >= event.maxCapacity && !event.waitlistEnabled;

  const handleToggleSave = async () => {
    if (!currentUser) {
      navigate('/login');
      return;
    }
    try {
      await toggleSaveEvent(currentUser.uid, id);
      await refreshProfile();
    } catch (err) {
      console.error(err);
    }
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 2000);
  };

  const handleFlagEvent = async () => {
    const reason = window.prompt('Describe the issue with this event for moderation review:')?.trim();
    if (!reason) return;
    try {
      await flagEventForModeration(id, reason);
      setFlagMsg('Thank you — flagged for Super Admin review.');
    } catch (err) {
      setFlagMsg(err.message || 'Unable to submit flag.');
    }
  };

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', padding: isMobile ? '16px 16px 80px' : '24px 24px 80px', color: 'var(--text-light)' }}>
      {/* Top Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: 12 }}>
        <button
          onClick={() => navigate(-1)}
          style={{ background: 'none', border: 'none', color: 'var(--muted-light)', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: '700' }}
        >
          <ArrowLeft size={16} /> Back
        </button>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button
            onClick={handleToggleSave}
            style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', padding: '8px 14px', borderRadius: '10px', color: isSaved ? '#EAB308' : 'var(--text-light)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}
          >
            <Heart size={16} fill={isSaved ? '#EAB308' : 'none'} /> {isSaved ? 'Saved' : 'Save'}
          </button>
          <button
            onClick={handleShare}
            style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', padding: '8px 14px', borderRadius: '10px', color: 'var(--text-light)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}
          >
            <Share2 size={16} /> {shareCopied ? 'Copied!' : 'Share'}
          </button>
          {currentUser && (
            <button
              onClick={handleFlagEvent}
              title="Report an issue"
              style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', padding: '8px 10px', borderRadius: '10px', color: 'var(--muted-light)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
            >
              <Flag size={15} />
            </button>
          )}
        </div>
      </div>
      {flagMsg && <p role="status" style={{ marginBottom: 14, fontSize: 13, fontWeight: 600, color: 'var(--primary)' }}>{flagMsg}</p>}

      {/* Banner & Header */}
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: '22px', overflow: 'hidden', marginBottom: '24px' }}>
        {event.bannerUrl && (
          <div style={{ height: isMobile ? 160 : 230, width: '100%', overflow: 'hidden', borderBottom: '1px solid var(--border-light)' }}>
            <img src={event.bannerUrl} alt={title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
        )}
        <div style={{ padding: isMobile ? '20px' : '28px 32px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '14px' }}>
            <StatusBadge status={displayStatus} size="md" />
            <span style={{ background: 'var(--primary-light)', color: 'var(--primary)', padding: '5px 12px', borderRadius: '999px', fontSize: '12px', fontWeight: '800' }}>
              {category}
            </span>
            <span style={{ background: 'var(--bg-light)', border: '1px solid var(--border-light)', color: 'var(--text-light)', padding: '5px 12px', borderRadius: '999px', fontSize: '12px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              {isOnline ? <Globe size={13} color="#10B981" /> : <MapPin size={13} color="#F59E0B" />} {format}
            </span>
            <span style={{ background: 'var(--bg-light)', border: '1px solid var(--border-light)', color: 'var(--text-light)', padding: '5px 12px', borderRadius: '999px', fontSize: '12px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Users size={13} color="var(--primary)" /> {teamSize}
            </span>
            <span style={{ background: 'var(--bg-light)', border: '1px solid var(--border-light)', color: 'var(--muted-light)', padding: '5px 12px', borderRadius: '999px', fontSize: '12px', fontWeight: '700' }}>
              {eligibility}
            </span>
          </div>

          <h1 className="heading-1" style={{ fontSize: isMobile ? '26px' : '36px', marginBottom: '10px', lineHeight: 1.15 }}>
            {title}
          </h1>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--muted-light)', fontSize: '14px', fontWeight: '600', marginBottom: '20px', flexWrap: 'wrap' }}>
            <span>Hosted by <strong style={{ color: 'var(--text-light)' }}>{event.hostingCollege || organizer}</strong></span>
            {event.date && <span>&bull; Starts {formatShortDate(event.date)}</span>}
            {event.location && !isOnline && <span>&bull; {event.location}</span>}
          </div>

          {/* Stats Bar */}
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, minmax(0, 1fr))', gap: '12px', padding: '14px', background: 'var(--bg-light)', borderRadius: '14px', border: '1px solid var(--border-light)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Eye size={18} color="var(--primary)" />
              <div>
                <div style={{ fontSize: 15, fontWeight: 800 }}>{viewsCount}</div>
                <div style={{ fontSize: 11, color: 'var(--muted-light)', fontWeight: 600 }}>Views</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Users size={18} color="#10B981" />
              <div>
                <div style={{ fontSize: 15, fontWeight: 800 }}>
                  {registeredCount}{event.maxCapacity > 0 ? ` / ${event.maxCapacity}` : ''}
                </div>
                <div style={{ fontSize: 11, color: 'var(--muted-light)', fontWeight: 600 }}>Registered</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Clock size={18} color="#F59E0B" />
              <div>
                <div style={{ fontSize: 15, fontWeight: 800 }}>{countdownText}</div>
                <div style={{ fontSize: 11, color: 'var(--muted-light)', fontWeight: 600 }}>Reg. Countdown</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Calendar size={18} color="#6366F1" />
              <div>
                <div style={{ fontSize: 15, fontWeight: 800 }}>{rounds.length} {rounds.length === 1 ? 'Round' : 'Rounds'}</div>
                <div style={{ fontSize: 11, color: 'var(--muted-light)', fontWeight: 600 }}>Timeline</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Two Column Grid: Tabbed Content + Sticky Registration CTA */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 340px', gap: '28px', alignItems: 'start' }}>
        {/* LEFT COLUMN: Tabbed Section */}
        <div style={{ minWidth: 0 }}>
          {/* Tab Strip */}
          <div className="swipe-container" style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-light)', paddingBottom: '12px', marginBottom: '20px' }}>
            {availableTabs.map((tab) => {
              const active = resolvedTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  style={{
                    padding: '9px 16px',
                    borderRadius: '10px',
                    border: active ? '1px solid var(--primary)' : '1px solid var(--border-light)',
                    background: active ? 'var(--primary)' : 'var(--surface)',
                    color: active ? 'white' : 'var(--text-light)',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* TAB CONTENT PANEL */}
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: '20px', padding: isMobile ? '20px' : '28px' }}>
            {resolvedTab === 'overview' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                <div>
                  <h2 style={{ fontSize: '20px', fontWeight: 800, marginBottom: '12px' }}>About this Opportunity</h2>
                  {description ? (
                    <MarkdownRenderer content={description} />
                  ) : (
                    <p style={{ color: 'var(--muted-light)', fontSize: 14 }}>No overview provided yet.</p>
                  )}
                </div>

                {event.tags && (
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {(Array.isArray(event.tags) ? event.tags : String(event.tags).split(',')).map((tag, idx) => (
                      tag.trim() ? (
                        <span key={idx} style={{ background: 'var(--bg-light)', border: '1px solid var(--border-light)', padding: '5px 12px', borderRadius: '999px', fontSize: 12, fontWeight: 600, color: 'var(--muted-light)' }}>
                          #{tag.trim()}
                        </span>
                      ) : null
                    ))}
                  </div>
                )}

                {faqs.length > 0 && (
                  <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: '20px' }}>
                    <h3 style={{ fontSize: '17px', fontWeight: 800, marginBottom: '14px' }}>Frequently Asked Questions</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {faqs.map((faq, idx) => (
                        <div key={idx} style={{ padding: '14px 16px', borderRadius: '12px', background: 'var(--bg-light)', border: '1px solid var(--border-light)' }}>
                          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>{faq.q}</div>
                          <MarkdownRenderer content={faq.a} style={{ fontSize: 13 }} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {resolvedTab === 'rounds' && (
              <div>
                <h2 style={{ fontSize: '20px', fontWeight: 800, marginBottom: '18px' }}>Organizer-Defined Rounds</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {rounds.map((round, idx) => {
                    const isCurrent = (event.currentRoundIndex ?? 0) === idx;
                    return (
                      <div
                        key={round.id || idx}
                        style={{
                          padding: '18px 20px',
                          borderRadius: '16px',
                          border: isCurrent ? '1.5px solid var(--primary)' : '1px solid var(--border-light)',
                          background: isCurrent ? 'var(--primary-light)' : 'var(--bg-light)',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 8 }}>
                          <div>
                            <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase' }}>
                              Round {idx + 1} &bull; {round.type}
                            </span>
                            <h3 style={{ fontSize: 17, fontWeight: 800, margin: '4px 0 0' }}>{round.name}</h3>
                          </div>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                            {round.cutoffCount && (
                              <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: 'var(--surface)', border: '1px solid var(--border-light)' }}>
                                Cutoff: Top {round.cutoffCount}
                              </span>
                            )}
                            {isCurrent && <StatusBadge status="Live" label="Current Round" />}
                          </div>
                        </div>
                        {(round.startDate || round.endDate) && (
                          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted-light)', marginBottom: 8 }}>
                            Schedule: {round.startDate ? formatShortDate(round.startDate) : 'TBD'}
                            {round.endDate ? ` — ${formatShortDate(round.endDate)}` : ''}
                          </div>
                        )}
                        {round.instructions ? (
                          <MarkdownRenderer content={round.instructions} style={{ fontSize: 14 }} />
                        ) : (
                          <p style={{ margin: 0, fontSize: 13, color: 'var(--muted-light)' }}>
                            Round instructions will be shared by the organizer when this stage opens.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {resolvedTab === 'tracks' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <h2 style={{ fontSize: '20px', fontWeight: 800, margin: 0 }}>Theme & Problem Tracks</h2>
                {themeIntro && <MarkdownRenderer content={themeIntro} />}
                {tracks.length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 16 }}>
                    {tracks.map((track, idx) => (
                      <div key={idx} style={{ background: 'var(--bg-light)', border: '1px solid var(--border-light)', borderRadius: 16, overflow: 'hidden' }}>
                        {track.image && (
                          <img src={track.image} alt={track.name || track.title} style={{ width: '100%', height: 120, objectFit: 'cover' }} />
                        )}
                        <div style={{ padding: 16 }}>
                          <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Sparkles size={15} color="var(--primary)" /> {track.name || track.title}
                          </div>
                          {track.description && <MarkdownRenderer content={track.description} style={{ fontSize: 13 }} />}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {resolvedTab === 'details' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <h2 style={{ fontSize: '20px', fontWeight: 800, margin: 0 }}>Rules, Format & Guidelines</h2>
                {(event.details || event.rules) && <MarkdownRenderer content={event.details || event.rules} />}
                {event.assessmentGuidelines && (
                  <div style={{ padding: 16, borderRadius: 12, background: 'var(--bg-light)', border: '1px solid var(--border-light)' }}>
                    <h3 style={{ fontSize: 15, fontWeight: 800, marginBottom: 8 }}>Submission & Evaluation Guidelines</h3>
                    <MarkdownRenderer content={event.assessmentGuidelines} style={{ fontSize: 14 }} />
                  </div>
                )}
                {Array.isArray(event.resources) && event.resources.some((r) => r?.title && r?.url) && (
                  <div>
                    <h3 style={{ fontSize: 15, fontWeight: 800, marginBottom: 10 }}>Reference Resources</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {event.resources.filter((r) => r?.title && r?.url).map((res, idx) => (
                        <a key={idx} href={res.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary)', fontWeight: 600, fontSize: 14 }}>
                          {res.title} &rarr;
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {resolvedTab === 'gallery' && (
              <div>
                <h2 style={{ fontSize: '20px', fontWeight: 800, marginBottom: 16 }}>Event Gallery</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 14 }}>
                  {gallery.map((item, idx) => {
                    const src = typeof item === 'string' ? item : item.url;
                    const caption = typeof item === 'object' ? item.caption : '';
                    return (
                      <figure key={idx} style={{ margin: 0, borderRadius: 14, overflow: 'hidden', border: '1px solid var(--border-light)', background: 'var(--bg-light)' }}>
                        <img src={src} alt={caption || `Gallery ${idx + 1}`} style={{ width: '100%', height: 160, objectFit: 'cover', display: 'block' }} />
                        {caption && <figcaption style={{ padding: '8px 10px', fontSize: 12, color: 'var(--muted-light)' }}>{caption}</figcaption>}
                      </figure>
                    );
                  })}
                </div>
              </div>
            )}

            {resolvedTab === 'contacts' && (
              <div>
                <h2 style={{ fontSize: '20px', fontWeight: 800, marginBottom: 16 }}>Organizer Contacts</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 14 }}>
                  {contacts.map((c, idx) => (
                    <div key={idx} style={{ padding: 16, borderRadius: 14, background: 'var(--bg-light)', border: '1px solid var(--border-light)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ fontWeight: 800, fontSize: 15 }}>{c.name}</div>
                      {c.role && <div style={{ fontSize: 12, color: 'var(--primary)', fontWeight: 700 }}>{c.role}</div>}
                      {c.email && (
                        <div style={{ fontSize: 13, color: 'var(--muted-light)', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Mail size={13} /> {c.email}
                        </div>
                      )}
                      {c.phone && (
                        <div style={{ fontSize: 13, color: 'var(--muted-light)', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Phone size={13} /> {c.phone}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {resolvedTab === 'rewards' && (
              <div>
                <h2 style={{ fontSize: '20px', fontWeight: 800, marginBottom: 16 }}>Rewards & Prizes</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 14 }}>
                  {rewards.map((reward, idx) => (
                    <div key={idx} style={{ padding: 18, borderRadius: 14, background: 'var(--bg-light)', border: '1px solid var(--border-light)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#D97706', fontWeight: 800, fontSize: 13 }}>
                        <Trophy size={16} /> {reward.position || `Prize ${idx + 1}`}
                      </div>
                      <div style={{ fontSize: 18, fontWeight: 800 }}>{reward.prize}</div>
                      {reward.description && <p style={{ fontSize: 12, color: 'var(--muted-light)', margin: 0 }}>{reward.description}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {resolvedTab === 'host' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <h2 style={{ fontSize: '20px', fontWeight: 800, margin: 0 }}>About the Host</h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  {event.hostLogo ? (
                    <img src={event.hostLogo} alt="Host logo" style={{ width: 54, height: 54, borderRadius: 12, objectFit: 'cover' }} />
                  ) : (
                    <div style={{ width: 54, height: 54, borderRadius: 12, background: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <ShieldCheck size={24} />
                    </div>
                  )}
                  <div>
                    <div style={{ fontSize: 17, fontWeight: 800 }}>{event.hostingCollege || organizer}</div>
                    {event.hostDepartment && <div style={{ fontSize: 13, color: 'var(--muted-light)' }}>{event.hostDepartment}</div>}
                  </div>
                </div>
                {event.aboutHost && <MarkdownRenderer content={event.aboutHost} />}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Sticky Registration CTA */}
        <aside style={{ position: isMobile ? 'static' : 'sticky', top: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: '20px', overflow: 'hidden', boxShadow: '0 12px 32px rgba(0,0,0,0.06)' }}>
            <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--bg-light)' }}>
              <span style={{ fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--muted-light)' }}>
                {event.isTeamEvent ? 'Team Event' : 'Solo Entry'}
              </span>
              <StatusBadge status={registration ? registration.status : displayStatus} />
            </div>

            <div style={{ padding: '22px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: 'var(--muted-light)' }}>Deadline</span>
                <strong>{event.registrationDeadline ? formatShortDate(event.registrationDeadline) : formatShortDate(event.date)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: 'var(--muted-light)' }}>Participation</span>
                <strong>{teamSize}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span style={{ color: 'var(--muted-light)' }}>Fee</span>
                <strong>{event.registrationFeeType === 'Paid' ? `₹${event.registrationFeeAmount}` : 'Free'}</strong>
              </div>

              {registration ? (
                <button
                  onClick={() => navigate(`/event/${event.id}/timeline`)}
                  className="btn-primary"
                  style={{ width: '100%', padding: '14px', borderRadius: '12px', fontSize: '15px', fontWeight: '800', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
                >
                  Open Competition Workspace <ArrowRight size={17} />
                </button>
              ) : (
                <button
                  disabled={registrationClosed || isFull}
                  onClick={() => (currentUser ? setShowRegistrationModal(true) : navigate('/login'))}
                  className="btn-primary"
                  style={{
                    width: '100%', padding: '14px', borderRadius: '12px', fontSize: '15px', fontWeight: '800',
                    opacity: (registrationClosed || isFull) ? 0.6 : 1,
                    cursor: (registrationClosed || isFull) ? 'not-allowed' : 'pointer',
                  }}
                >
                  {registrationClosed
                    ? 'Registration Closed'
                    : isFull
                      ? 'Event Full'
                      : event.isTeamEvent
                        ? 'Register (Team Flow)'
                        : 'Register Now (Solo)'}
                </button>
              )}

              {event.isTeamEvent && !registration && (
                <p style={{ margin: 0, fontSize: 12, color: 'var(--muted-light)', lineHeight: 1.45 }}>
                  After registering, you can form or join a team ({teamSize}) inside your Competition Workspace.
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>

      {showRegistrationModal && (
        <RegistrationModal
          event={event}
          onClose={() => setShowRegistrationModal(false)}
          onSuccess={() => {
            setShowRegistrationModal(false);
            navigate(`/event/${event.id}/timeline`, { state: { justRegistered: true } });
          }}
        />
      )}
    </div>
  );
}
