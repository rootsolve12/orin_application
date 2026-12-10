import { useNavigate } from 'react-router-dom';
import { MapPin, Bookmark, ChevronRight, Globe, Trophy, Clock } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { toggleSaveEvent } from '../firebase/firestore';
import StatusBadge from './ui/StatusBadge';
import { daysLeftNumber, deriveEventDisplayStatus } from '../utils/rounds';

export default function EventCard({ event }) {
  const navigate = useNavigate();
  const { currentUser, userProfile, refreshProfile } = useAuth();

  const savedEvents = userProfile?.savedEvents || [];
  const isSaved = savedEvents.includes(event.id);

  const mode = event.mode || event.format || 'Online';
  const isOnline = mode.toLowerCase().includes('online');
  const displayStatus = deriveEventDisplayStatus(event);
  const daysLeft = daysLeftNumber(event.registrationDeadline || event.date);

  return (
    <div
      onClick={() => navigate(`/event/${event.id}`)}
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border-light)',
        borderRadius: '16px',
        overflow: 'hidden',
        cursor: 'pointer',
        minWidth: '280px',
        flex: '1',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        transition: 'transform 0.2s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.2s',
        boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
      }}
      onMouseOver={(e) => {
        e.currentTarget.style.transform = 'translateY(-3px)';
        e.currentTarget.style.boxShadow = '0 12px 24px rgba(0,0,0,0.09)';
      }}
      onMouseOut={(e) => {
        e.currentTarget.style.transform = 'none';
        e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.04)';
      }}
    >
      <div style={{ height: '4px', width: '100%', background: 'linear-gradient(90deg, var(--primary), var(--secondary))' }} />

      {/* Banner Area */}
      <div
        style={{
          height: '140px',
          background: 'var(--bg-light)',
          borderBottom: '1px solid var(--border-light)',
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {event.bannerUrl || event.image ? (
          <img
            src={event.bannerUrl || event.image}
            alt={event.title}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <>
            <div style={{ position: 'absolute', inset: 0, opacity: 0.1, backgroundImage: 'radial-gradient(circle at 2px 2px, var(--primary) 1px, transparent 0)', backgroundSize: '16px 16px' }} />
            <Trophy size={40} color="var(--primary)" strokeWidth={1.5} style={{ opacity: 0.75 }} />
          </>
        )}

        <div style={{ position: 'absolute', top: '10px', left: '10px' }}>
          <StatusBadge status={displayStatus} />
        </div>

        <button
          onClick={async (e) => {
            e.stopPropagation();
            if (!currentUser) return;
            try {
              await toggleSaveEvent(currentUser.uid, event.id);
              await refreshProfile();
            } catch (err) {
              console.error('Error toggling event bookmark:', err);
            }
          }}
          aria-label={isSaved ? 'Remove from watchlist' : 'Save to watchlist'}
          className="touch-target"
          style={{
            position: 'absolute',
            top: '10px',
            right: '10px',
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            background: 'var(--surface)',
            border: '1px solid var(--border-light)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: isSaved ? '#EAB308' : 'var(--muted-light)',
            padding: 0,
          }}
        >
          <Bookmark size={15} fill={isSaved ? '#EAB308' : 'none'} />
        </button>

        <div style={{ position: 'absolute', bottom: '10px', right: '10px', background: 'rgba(15,23,42,0.75)', backdropFilter: 'blur(4px)', color: 'white', fontSize: '11px', fontWeight: '700', padding: '4px 10px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
          {isOnline ? <Globe size={12} /> : <MapPin size={12} />} {mode}
        </div>
      </div>

      {/* Content */}
      <div style={{ padding: '18px', flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '10px' }}>
          <span style={{ background: 'var(--primary-light)', color: 'var(--primary)', fontSize: '11px', fontWeight: '800', padding: '3px 9px', borderRadius: '999px' }}>
            {event.category || 'Event'}
          </span>
          {daysLeft !== null && (
            <span style={{ fontSize: '11px', fontWeight: '700', color: daysLeft <= 2 && daysLeft >= 0 ? '#DC2626' : 'var(--muted-light)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <Clock size={12} />
              {daysLeft < 0 ? 'Closed' : daysLeft === 0 ? 'Ends today' : `${daysLeft}d left`}
            </span>
          )}
        </div>

        <h3 style={{ fontSize: '17px', fontWeight: '800', color: 'var(--text-light)', marginBottom: '8px', lineHeight: '1.3', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {event.title}
        </h3>

        <p style={{ fontSize: '13px', color: 'var(--muted-light)', marginBottom: '18px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: '1.5' }}>
          {String(event.description || 'Explore rounds, eligibility, and timeline details.').replace(/[#*`>]/g, '')}
        </p>

        <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-light)', paddingTop: '14px' }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '14px', fontWeight: '800', color: 'var(--text-light)' }}>{event.registeredCount || 0}</span>
            <span style={{ fontSize: '10px', fontWeight: '600', color: 'var(--muted-light)', textTransform: 'uppercase' }}>Registered</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--primary)', fontSize: '13px', fontWeight: '700' }}>
            View Details <ChevronRight size={14} />
          </div>
        </div>
      </div>
    </div>
  );
}
