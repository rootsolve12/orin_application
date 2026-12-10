import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark, Compass, Calendar, ArrowRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getUserRegistrations, getEventRegistration } from '../firebase/firestore';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';
import { SkeletonList } from '../components/ui/SkeletonLoader';
import { formatShortDate } from '../utils/rounds';

export default function MyRegistrations() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [registrations, setRegistrations] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchRegs = async () => {
      if (!currentUser) {
        setLoading(false);
        return;
      }
      try {
        const regs = await getUserRegistrations(currentUser.uid);
        const regsWithStatus = await Promise.all(
          regs.map(async (event) => {
            try {
              const regDoc = await getEventRegistration(event.id, currentUser.uid);
              return {
                ...event,
                registrationStatus: regDoc?.status || 'Pending',
                organizerNote: regDoc?.organizerNote || '',
                checkedIn: Boolean(regDoc?.checkedIn),
              };
            } catch {
              return { ...event, registrationStatus: 'Pending', organizerNote: '', checkedIn: false };
            }
          })
        );
        setRegistrations(regsWithStatus);
      } catch (err) {
        console.error('Error fetching registrations:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchRegs();
  }, [currentUser]);

  const statuses = ['All', 'Approved', 'Pending', 'Waitlisted', 'Rejected', 'Cancelled'];
  const filtered = registrations.filter(
    (item) => statusFilter === 'All' || item.registrationStatus.toLowerCase() === statusFilter.toLowerCase()
  );

  return (
    <div style={{ maxWidth: '1080px', margin: '0 auto', padding: '28px 24px 60px' }}>
      <div style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 className="heading-1" style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px', fontSize: 28 }}>
            <Bookmark size={26} color="var(--primary)" fill="var(--primary)" /> My Registrations
          </h1>
          <p className="text-muted" style={{ margin: 0, fontSize: 14 }}>
            Track approval status and jump directly into each competition&apos;s workspace.
          </p>
        </div>
        <button
          onClick={() => navigate('/my-events')}
          style={{
            display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 18px', borderRadius: '10px',
            background: 'var(--surface)', border: '1px solid var(--border-light)', color: 'var(--text-light)',
            fontWeight: 700, fontSize: 13, cursor: 'pointer',
          }}
        >
          <Calendar size={16} /> Academic Calendar
        </button>
      </div>

      {/* Status Filter Pills */}
      <div className="swipe-container" style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
        {statuses.map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            style={{
              padding: '8px 16px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap',
              background: statusFilter === st ? 'var(--primary)' : 'var(--surface)',
              color: statusFilter === st ? 'white' : 'var(--text-light)',
              border: `1px solid ${statusFilter === st ? 'var(--primary)' : 'var(--border-light)'}`,
            }}
          >
            {st} ({st === 'All' ? registrations.length : registrations.filter((r) => r.registrationStatus.toLowerCase() === st.toLowerCase()).length})
          </button>
        ))}
      </div>

      {loading ? (
        <SkeletonList count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Compass}
          title={registrations.length === 0 ? 'No registrations yet' : `No ${statusFilter.toLowerCase()} registrations`}
          description={
            registrations.length === 0
              ? 'Explore upcoming hackathons, workshops, and academic events to get started.'
              : 'Try another status filter or explore new opportunities.'
          }
          actionLabel={registrations.length === 0 ? 'Explore Events' : 'Show All'}
          onAction={() => (registrations.length === 0 ? navigate('/explore') : setStatusFilter('All'))}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {filtered.map((event) => (
            <div
              key={event.id}
              style={{
                background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 16,
                padding: '18px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                gap: 16, flexWrap: 'wrap',
              }}
            >
              <div style={{ minWidth: 220, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                  <StatusBadge status={event.registrationStatus} size="md" />
                  {event.checkedIn && <StatusBadge status="Approved" label="Checked In" />}
                  <span style={{ fontSize: 12, color: 'var(--muted-light)', fontWeight: 600 }}>
                    {event.category} &bull; {event.mode || 'Online'}
                  </span>
                </div>
                <h3 style={{ fontSize: 17, fontWeight: 800, margin: '0 0 4px' }}>{event.title}</h3>
                <div style={{ fontSize: 12, color: 'var(--muted-light)' }}>
                  Event Date: {formatShortDate(event.date)}
                  {event.organizerNote ? ` · Note: ${event.organizerNote}` : ''}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  onClick={() => navigate(`/event/${event.id}`)}
                  style={{
                    padding: '9px 14px', borderRadius: 10, border: '1px solid var(--border-light)',
                    background: 'var(--bg-light)', color: 'var(--text-light)', fontWeight: 700, fontSize: 13, cursor: 'pointer',
                  }}
                >
                  Event Details
                </button>
                <button
                  onClick={() => navigate(`/event/${event.id}/timeline`)}
                  className="btn-primary"
                  style={{ padding: '9px 16px', borderRadius: 10, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  Open Workspace <ArrowRight size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
