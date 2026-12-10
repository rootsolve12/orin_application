import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ListChecks, Clock, ArrowRight, Compass } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getUserRegistrations, getEventRegistration, getEventRounds } from '../firebase/firestore';
import { normalizeRounds, formatShortDate, formatCountdown, toMillis } from '../utils/rounds';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';
import { SkeletonList } from '../components/ui/SkeletonLoader';

export default function MyRounds() {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('All');

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!currentUser) {
        setLoading(false);
        return;
      }
      try {
        const regs = await getUserRegistrations(currentUser.uid);
        const rows = [];
        await Promise.all(
          regs.map(async (ev) => {
            const [regDoc, subRounds] = await Promise.all([
              getEventRegistration(ev.id, currentUser.uid).catch(() => null),
              getEventRounds(ev.id),
            ]);
            if (regDoc?.status === 'Rejected' || regDoc?.status === 'Cancelled') return;
            const rounds = normalizeRounds(ev.rounds, subRounds);
            rounds.forEach((round, idx) => {
              const deadline = round.endDate || round.startDate || ev.registrationDeadline || ev.date;
              const ms = toMillis(deadline);
              const isCurrent = (ev.currentRoundIndex ?? 0) === idx;
              const isPast = idx < (ev.currentRoundIndex ?? 0);
              rows.push({
                id: `${ev.id}_${round.id}`,
                eventId: ev.id,
                eventTitle: ev.title,
                regStatus: regDoc?.status || 'Pending',
                roundName: round.name,
                roundType: round.type,
                deadline,
                ms: Number.isFinite(ms) ? ms : Number.MAX_SAFE_INTEGER,
                isCurrent,
                isPast,
                quizUrl: round.quizUrl,
                meetingUrl: round.meetingUrl,
              });
            });
          })
        );
        rows.sort((a, b) => a.ms - b.ms);
        if (active) setItems(rows);
      } catch (err) {
        console.error('Error loading rounds:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [currentUser]);

  const filtered = items.filter((item) => {
    if (filterType === 'Active') return item.isCurrent;
    if (filterType === 'Upcoming') return !item.isPast;
    return true;
  });

  const actionLabel = (type) => {
    if (type === 'Submission') return 'Upload Submission';
    if (type === 'Quiz') return 'Open Assessment';
    if (type === 'Interview') return 'Interview Slot';
    return 'Open Workspace';
  };

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', padding: '28px 20px 60px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14, marginBottom: 24 }}>
        <div>
          <h1 className="heading-1" style={{ fontSize: 28, display: 'flex', alignItems: 'center', gap: 10, margin: 0 }}>
            <ListChecks size={26} color="var(--primary)" /> My Rounds
          </h1>
          <p style={{ fontSize: 14, color: 'var(--muted-light)', margin: '6px 0 0' }}>
            What&apos;s due next across all your registered competitions, sorted by upcoming deadline.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {['All', 'Active', 'Upcoming'].map((tab) => (
            <button
              key={tab}
              onClick={() => setFilterType(tab)}
              style={{
                padding: '8px 14px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: 'pointer',
                background: filterType === tab ? 'var(--primary)' : 'var(--surface)',
                color: filterType === tab ? 'white' : 'var(--text-light)',
                border: `1px solid ${filterType === tab ? 'var(--primary)' : 'var(--border-light)'}`,
              }}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <SkeletonList count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No upcoming rounds due"
          description="Register for an active competition to see submission, quiz, and interview deadlines here."
          actionLabel="Explore Competitions"
          onAction={() => navigate('/explore')}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filtered.map((item) => (
            <div
              key={item.id}
              style={{
                background: 'var(--surface)', border: item.isCurrent ? '1.5px solid var(--primary)' : '1px solid var(--border-light)',
                borderRadius: 16, padding: '18px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                gap: 16, flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 220, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <StatusBadge status={item.isCurrent ? 'Live' : item.isPast ? 'Completed' : 'Upcoming'} label={item.isCurrent ? 'Active Round' : item.isPast ? 'Past' : 'Upcoming'} />
                  <StatusBadge status={item.regStatus} />
                  <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--primary)', background: 'var(--primary-light)', padding: '3px 8px', borderRadius: 999 }}>
                    {item.roundType}
                  </span>
                </div>
                <div style={{ fontSize: 16, fontWeight: 800 }}>{item.roundName}</div>
                <div style={{ fontSize: 13, color: 'var(--muted-light)' }}>{item.eventTitle}</div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 13, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 5, color: 'var(--text-light)' }}>
                    <Clock size={14} color="var(--primary)" /> {formatCountdown(item.deadline) || formatShortDate(item.deadline)}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--muted-light)' }}>{formatShortDate(item.deadline)}</div>
                </div>
                <button
                  onClick={() => navigate(`/event/${item.eventId}/timeline`)}
                  className="btn-primary"
                  style={{ padding: '10px 16px', fontSize: 13, borderRadius: 10, display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  {actionLabel(item.roundType)} <ArrowRight size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
