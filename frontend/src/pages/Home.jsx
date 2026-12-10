import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronRight, ArrowRight, Target, Award, Clock, Bookmark, Eye,
  ListChecks, Briefcase, Building2, Compass
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  getAllEvents, getUserRegistrations, getEventRegistration, getUserSavedEvents,
  getEvent, getEventRounds, getRecentlyViewedEntries, getMyCollegeAdminRequest
} from '../firebase/firestore';
import EventCard from '../components/EventCard';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';
import { SkeletonCardGrid, SkeletonList } from '../components/ui/SkeletonLoader';
import { normalizeRounds, formatCountdown, formatShortDate, toMillis } from '../utils/rounds';

const SectionHeader = ({ title, subtitle, onViewAll }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px', marginTop: '28px', gap: '12px', flexWrap: 'wrap' }}>
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div style={{ width: '4px', height: '22px', background: 'var(--primary)', borderRadius: '4px' }} />
        <h2 style={{ fontSize: '22px', fontWeight: '800', color: 'var(--text-light)', margin: 0, letterSpacing: '-0.4px' }}>{title}</h2>
      </div>
      {subtitle && <p style={{ fontSize: '13px', color: 'var(--muted-light)', marginTop: '4px', marginLeft: '12px', marginBottom: 0 }}>{subtitle}</p>}
    </div>
    {onViewAll && (
      <button
        onClick={onViewAll}
        style={{
          background: 'var(--surface)', border: '1px solid var(--border-light)',
          padding: '8px 14px', borderRadius: '999px', fontSize: '13px', fontWeight: '700',
          color: 'var(--primary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px',
        }}
      >
        View All <ArrowRight size={14} />
      </button>
    )}
  </div>
);

export default function Home() {
  const { currentUser, userProfile, isOrganizer, isGovernance } = useAuth();
  const navigate = useNavigate();

  const [dbEvents, setDbEvents] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [watchlist, setWatchlist] = useState([]);
  const [recentEvents, setRecentEvents] = useState([]);
  const [upcomingRounds, setUpcomingRounds] = useState([]);
  const [collegeAdminRequest, setCollegeAdminRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activityTab, setActivityTab] = useState('Registrations');

  useEffect(() => {
    let active = true;
    const fetchData = async () => {
      try {
        const [allEvents, regs, saved, reqDoc] = await Promise.all([
          getAllEvents(),
          currentUser ? getUserRegistrations(currentUser.uid) : Promise.resolve([]),
          currentUser ? getUserSavedEvents(currentUser.uid) : Promise.resolve([]),
          currentUser ? getMyCollegeAdminRequest(currentUser.uid) : Promise.resolve(null),
        ]);

        // Enrich registrations with registration status + real organizer rounds
        const enrichedRegs = await Promise.all(
          regs.map(async (ev) => {
            const [regDoc, subRounds] = await Promise.all([
              currentUser ? getEventRegistration(ev.id, currentUser.uid).catch(() => null) : Promise.resolve(null),
              getEventRounds(ev.id),
            ]);
            return {
              ...ev,
              registrationStatus: regDoc?.status || 'Pending',
              normalizedRounds: normalizeRounds(ev.rounds, subRounds),
            };
          })
        );

        // Resolve recently viewed events (last 10)
        const recentEntries = getRecentlyViewedEntries(userProfile);
        const eventMap = new Map(allEvents.map((e) => [e.id, e]));
        const resolvedRecent = await Promise.all(
          recentEntries.map(async (entry) => {
            const cached = eventMap.get(entry.eventId);
            const ev = cached || (await getEvent(entry.eventId).catch(() => null));
            return ev ? { ...ev, viewedAt: entry.viewedAt } : null;
          })
        );

        // Build upcoming rounds list across registered events
        const now = Date.now();
        const roundItems = [];
        enrichedRegs.forEach((ev) => {
          ev.normalizedRounds.forEach((round, idx) => {
            const deadline = round.endDate || round.startDate || ev.registrationDeadline || ev.date;
            const ms = toMillis(deadline);
            if (!Number.isFinite(ms) || ms < now - 24 * 60 * 60 * 1000) return;
            roundItems.push({
              id: `${ev.id}_${round.id}`,
              eventId: ev.id,
              eventTitle: ev.title,
              roundName: round.name,
              roundType: round.type,
              roundIndex: idx,
              isCurrent: (ev.currentRoundIndex ?? 0) === idx,
              deadline,
              ms,
            });
          });
        });
        roundItems.sort((a, b) => a.ms - b.ms);

        if (!active) return;
        setDbEvents(allEvents);
        setRegistrations(enrichedRegs);
        setWatchlist(saved);
        setRecentEvents(resolvedRecent.filter(Boolean));
        setUpcomingRounds(roundItems);
        setCollegeAdminRequest(reqDoc);
      } catch (err) {
        console.error('Error loading Home:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchData();
    return () => { active = false; };
  }, [currentUser, userProfile]);

  const urgentDeadlines = useMemo(() => upcomingRounds.slice(0, 3), [upcomingRounds]);

  const activityTabs = [
    { id: 'Registrations', count: registrations.length },
    { id: 'Watchlist', count: watchlist.length },
    { id: 'Recently Viewed', count: recentEvents.length },
    { id: 'My Rounds', count: upcomingRounds.length },
  ];

  const showRoleCtas = !isOrganizer && !isGovernance && (!userProfile?.organizerInterest || !collegeAdminRequest);

  const renderActivityContent = () => {
    if (loading) return <SkeletonList count={3} />;

    if (activityTab === 'Registrations') {
      if (registrations.length === 0) {
        return (
          <EmptyState
            compact
            icon={Target}
            title="No registrations yet"
            description="Register for an upcoming hackathon, workshop, or competition to track your journey."
            actionLabel="Explore Competitions"
            onAction={() => navigate('/explore')}
          />
        );
      }
      return (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '14px' }}>
          {registrations.map((reg) => (
            <div
              key={reg.id}
              onClick={() => navigate(`/event/${reg.id}/timeline`)}
              style={{
                background: 'var(--bg-light)', borderRadius: '14px', border: '1px solid var(--border-light)',
                padding: '14px', display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer',
              }}
            >
              <div style={{ width: 46, height: 46, borderRadius: 12, background: 'var(--surface)', border: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
                {reg.bannerUrl || reg.image ? (
                  <img src={reg.bannerUrl || reg.image} alt={reg.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <Award size={20} color="var(--primary)" />
                )}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h4 style={{ fontSize: 14, fontWeight: 800, margin: '0 0 4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{reg.title}</h4>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <StatusBadge status={reg.registrationStatus} />
                  <span style={{ fontSize: 11, color: 'var(--muted-light)' }}>{reg.category || 'Event'}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (activityTab === 'Watchlist') {
      if (watchlist.length === 0) {
        return (
          <EmptyState
            compact
            icon={Bookmark}
            title="Your watchlist is empty"
            description="Bookmark opportunities you want to revisit before registration closes."
            actionLabel="Browse Opportunities"
            onAction={() => navigate('/explore')}
          />
        );
      }
      return (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '14px' }}>
          {watchlist.map((ev) => (
            <div
              key={ev.id}
              onClick={() => navigate(`/event/${ev.id}`)}
              style={{
                background: 'var(--bg-light)', borderRadius: '14px', border: '1px solid var(--border-light)',
                padding: '14px', display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer',
              }}
            >
              <Bookmark size={20} color="#EAB308" fill="#EAB308" style={{ flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <h4 style={{ fontSize: 14, fontWeight: 800, margin: '0 0 4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ev.title}</h4>
                <span style={{ fontSize: 12, color: 'var(--muted-light)' }}>{ev.category} &bull; {ev.mode || 'Online'}</span>
              </div>
              <ChevronRight size={16} color="var(--muted-light)" />
            </div>
          ))}
        </div>
      );
    }

    if (activityTab === 'Recently Viewed') {
      if (recentEvents.length === 0) {
        return (
          <EmptyState
            compact
            icon={Eye}
            title="No recently viewed events"
            description="Events you inspect will appear here for quick access."
            actionLabel="Discover Events"
            onAction={() => navigate('/explore')}
          />
        );
      }
      return (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '14px' }}>
          {recentEvents.map((ev) => (
            <div
              key={ev.id}
              onClick={() => navigate(`/event/${ev.id}`)}
              style={{
                background: 'var(--bg-light)', borderRadius: '14px', border: '1px solid var(--border-light)',
                padding: '14px', display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer',
              }}
            >
              <Eye size={18} color="var(--primary)" style={{ flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <h4 style={{ fontSize: 14, fontWeight: 800, margin: '0 0 4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ev.title}</h4>
                <span style={{ fontSize: 12, color: 'var(--muted-light)' }}>
                  Viewed {ev.viewedAt ? new Date(ev.viewedAt).toLocaleDateString() : 'recently'}
                </span>
              </div>
              <ChevronRight size={16} color="var(--muted-light)" />
            </div>
          ))}
        </div>
      );
    }

    // My Rounds tab
    if (upcomingRounds.length === 0) {
      return (
        <EmptyState
          compact
          icon={ListChecks}
          title="No upcoming rounds"
          description="Once you register for events with active rounds, your next deadlines will appear here."
          actionLabel="Explore Events"
          onAction={() => navigate('/explore')}
        />
      );
    }
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {upcomingRounds.slice(0, 5).map((item) => (
          <div
            key={item.id}
            onClick={() => navigate(`/event/${item.eventId}/timeline`)}
            style={{
              background: 'var(--bg-light)', borderRadius: '14px', border: '1px solid var(--border-light)',
              padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', cursor: 'pointer',
            }}
          >
            <div>
              <div style={{ fontSize: 14, fontWeight: 800 }}>{item.roundName}</div>
              <div style={{ fontSize: 12, color: 'var(--muted-light)' }}>
                {item.eventTitle} &bull; {item.roundType}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)' }}>
                {formatCountdown(item.deadline) || formatShortDate(item.deadline)}
              </span>
              <ChevronRight size={16} color="var(--muted-light)" />
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div style={{ padding: '0 24px 80px', maxWidth: '1200px', margin: '0 auto' }}>
      {/* UPCOMING DEADLINE STRIP */}
      {!loading && urgentDeadlines.length > 0 && (
        <section style={{ marginTop: 24, background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 20, padding: '18px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.6px', color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Clock size={14} /> Upcoming Deadlines
            </span>
            <button onClick={() => navigate('/my-rounds')} style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>
              Open My Rounds &rarr;
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            {urgentDeadlines.map((d) => (
              <div
                key={d.id}
                onClick={() => navigate(`/event/${d.eventId}/timeline`)}
                style={{ padding: '12px 14px', borderRadius: 12, background: 'var(--bg-light)', border: '1px solid var(--border-light)', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.roundName}</div>
                  <div style={{ fontSize: 11, color: 'var(--muted-light)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.eventTitle}</div>
                </div>
                <span style={{ fontSize: 11, fontWeight: 800, color: '#D97706', whiteSpace: 'nowrap' }}>
                  {formatCountdown(d.deadline) || formatShortDate(d.deadline)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* MY ACTIVITY SECTION */}
      <div style={{ background: 'var(--surface)', borderRadius: '22px', padding: '22px', marginTop: '20px', border: '1px solid var(--border-light)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: 10 }}>
          <h2 style={{ fontSize: '20px', fontWeight: '800', margin: 0 }}>My Activity</h2>
          <button
            onClick={() => {
              if (activityTab === 'My Rounds') navigate('/my-rounds');
              else if (activityTab === 'Watchlist') navigate('/saved-events');
              else navigate('/my-registrations');
            }}
            style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
          >
            View All <ChevronRight size={14} />
          </button>
        </div>

        <div className="swipe-container" style={{ display: 'flex', gap: '10px', marginBottom: '18px', overflowX: 'auto', paddingBottom: '4px' }}>
          {activityTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActivityTab(tab.id)}
              style={{
                padding: '8px 16px', borderRadius: '999px', fontSize: '13px', fontWeight: '700', cursor: 'pointer', whiteSpace: 'nowrap',
                background: activityTab === tab.id ? 'var(--primary)' : 'var(--bg-light)',
                border: `1px solid ${activityTab === tab.id ? 'var(--primary)' : 'var(--border-light)'}`,
                color: activityTab === tab.id ? 'white' : 'var(--text-light)',
              }}
            >
              {tab.id} ({tab.count})
            </button>
          ))}
        </div>

        {renderActivityContent()}
      </div>

      {/* ROLE ELEVATION CTAs (only when not elevated / not applied) */}
      {showRoleCtas && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, marginTop: 22 }}>
          {!userProfile?.organizerInterest && (
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 18, padding: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Briefcase size={17} color="var(--primary)" /> Become an Organizer
                </div>
                <p style={{ fontSize: 12, color: 'var(--muted-light)', margin: '4px 0 0' }}>
                  Host hackathons, workshops, and custom competition rounds for students.
                </p>
              </div>
              <button onClick={() => navigate('/organizer/apply')} className="btn-primary" style={{ padding: '9px 14px', fontSize: 12, whiteSpace: 'nowrap' }}>
                Apply
              </button>
            </div>
          )}
          {!collegeAdminRequest && (
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 18, padding: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Building2 size={17} color="#0F766E" /> Represent Your College
                </div>
                <p style={{ fontSize: 12, color: 'var(--muted-light)', margin: '4px 0 0' }}>
                  Review campus organizer requests and oversee events at your institution.
                </p>
              </div>
              <button onClick={() => navigate('/college-admin/apply')} style={{ padding: '9px 14px', fontSize: 12, fontWeight: 700, borderRadius: 10, border: '1px solid var(--border-light)', background: 'var(--bg-light)', color: 'var(--text-light)', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                Request Access
              </button>
            </div>
          )}
        </div>
      )}

      {/* COMPETITIONS SECTION */}
      <SectionHeader title="Competitions" subtitle="Uncover published opportunities across campuses." onViewAll={() => navigate('/explore')} />

      {loading ? (
        <SkeletonCardGrid count={3} />
      ) : dbEvents.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No published events yet"
          description="Check back soon or browse your saved events and teams."
          actionLabel="Open Competitions"
          onAction={() => navigate('/explore')}
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '20px' }}>
          {dbEvents.filter((e) => !registrations.find((r) => r.id === e.id)).slice(0, 6).map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </div>
      )}
    </div>
  );
}
