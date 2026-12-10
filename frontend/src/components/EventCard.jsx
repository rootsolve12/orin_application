import { Link } from 'react-router-dom';
import { MapPin, Bookmark, ChevronRight, Globe, Trophy } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { toggleSaveEvent } from '../firebase/firestore';
import { useState } from 'react';

export default function EventCard({ event }) {
  const [now] = useState(Date.now);
  const dateMillis = value => typeof value?.toMillis === 'function' ? value.toMillis() : Date.parse(value);
  const start = dateMillis(event.date);
  const rawDeadline = event.registrationDeadline;
  const deadline = dateMillis(rawDeadline) + (typeof rawDeadline === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDeadline) ? 86_400_000 : 0);
  const daysLeft = Math.ceil((deadline - now) / 86_400_000);
  const banner = event.bannerUrl || event.image;
  const hasBanner = typeof banner === 'string' && /^(https:\/\/|blob:|data:image\/jpeg;base64,)/i.test(banner);
  const { currentUser, userProfile, refreshProfile } = useAuth();

  const savedEvents = userProfile?.savedEvents || [];
  const isSaved = savedEvents.includes(event.id);
  
  const mode = event.mode || event.format || 'Online';
  const isOnline = mode.toLowerCase().includes('online');

  return (
    <article className="event-card"
      style={{ 
        background: 'var(--surface)', 
        border: '1px solid var(--border-light)', 
        borderRadius: '16px', 
        overflow: 'hidden', 
        cursor: 'pointer',
        minWidth: 0,
        width: '100%',
        maxWidth: '400px',
        flex: '1',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        transition: 'transform 0.2s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.2s',
        boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
      }}
      onMouseOver={e => {
        e.currentTarget.style.transform = 'translateY(-4px)';
        e.currentTarget.style.boxShadow = '0 12px 24px rgba(0,0,0,0.1)';
      }}
      onMouseOut={e => {
        e.currentTarget.style.transform = 'none';
        e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.04)';
      }}
    >
      {/* Top Accent Strip */}
      <div style={{ height: '4px', width: '100%', background: 'linear-gradient(90deg, var(--primary), var(--secondary))' }} />

      {/* Top Banner / Image Area */}
      <div style={{ 
        height: '140px', 
        background: 'var(--bg-light)', 
        borderBottom: '1px solid var(--border-light)',
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden'
      }}>
        {/* Abstract pattern overlay for texture */}
        <div style={{ position: 'absolute', inset: 0, opacity: 0.1, backgroundImage: 'radial-gradient(circle at 2px 2px, var(--primary) 1px, transparent 0)', backgroundSize: '16px 16px' }} />

        {hasBanner && <img src={banner} alt="" loading="lazy" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
        {(() => {
          const closed = ['Completed', 'Paused', 'Archived', 'Registration Closed'].includes(event.status) ||
            (event.status !== 'Draft' && Number.isFinite(deadline) && deadline <= now && (!Number.isFinite(start) || start > now));
          const live = !closed && (event.status === 'Active' || event.status === 'In Progress' ||
            (event.status === 'Published' && Number.isFinite(start) && start <= now && dateMillis(event.endDate || event.date) + 86_400_000 > now));
          const label = event.status === 'Draft' ? 'Draft' : closed ? 'Closed' : live ? 'Live' : 'Upcoming';
          return <span style={{ position: 'absolute', top: 12, left: 12, background: closed ? '#991b1b' : live ? '#047857' : '#1e40af',
            color: 'white', fontSize: 11, fontWeight: 800, padding: '6px 12px', borderRadius: 8 }}>{label}</span>;
        })()}
        <button
          type="button" aria-pressed={isSaved} aria-label={isSaved ? 'Remove saved event' : 'Save event'}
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
          className="touch-target"
          style={{
            position: 'absolute',
            top: '12px',
            right: '12px',
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            background: 'var(--surface)',
            border: '1px solid var(--border-light)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
            color: isSaved ? '#FFD700' : 'var(--muted-light)',
            padding: 0,
            boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
          }}
          onMouseOver={e => e.currentTarget.style.transform = 'scale(1.1)'}
          onMouseOut={e => e.currentTarget.style.transform = 'none'}
        >
          <Bookmark size={16} fill={isSaved ? '#FFD700' : 'none'} strokeWidth={isSaved ? 0 : 2} />
        </button>

        {/* Central Icon */}
        {!hasBanner && <Trophy size={40} color="var(--primary)" strokeWidth={1.5} style={{ opacity: 0.8 }} />}
        
        <div style={{ position: 'absolute', bottom: '12px', right: '12px', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', color: 'white', fontSize: '11px', fontWeight: '700', padding: '4px 10px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
          {isOnline ? <Globe size={12} /> : <MapPin size={12} />} {mode}
        </div>
      </div>

      {/* Content Area */}
      <div style={{ padding: '20px', flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <span style={{ color: 'var(--primary)', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            {event.category || 'Event'}
          </span>
          <div style={{ width: '4px', height: '4px', borderRadius: '50%', background: 'var(--border-light)' }} />
          <span style={{ color: 'var(--muted-light)', fontSize: '12px', fontWeight: '600' }}>
            {event.difficulty || ''}
          </span>
        </div>

        <h3 style={{ fontSize: '18px', fontWeight: '800', color: 'var(--text-light)', marginBottom: '8px', lineHeight: '1.3', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {event.title}
        </h3>
        
        <p style={{ fontSize: '14px', color: 'var(--muted-light)', marginBottom: '24px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: '1.5' }}>
          {event.description || ''}
        </p>
        
        <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-light)', paddingTop: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '14px', fontWeight: '800', color: 'var(--text-light)' }}>{event.registeredCount || 0}</span>
              <span style={{ fontSize: '10px', fontWeight: '600', color: 'var(--muted-light)', textTransform: 'uppercase' }}>Registered</span>
            </div>
          </div>
          
          {Number.isFinite(daysLeft) && daysLeft > 0 && <span>{daysLeft} {daysLeft === 1 ? 'day' : 'days'} left</span>}
          <Link to={`/event/${event.id}`} aria-label={`View details for ${event.title}`}
            style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--primary)', fontSize: '13px', fontWeight: '700' }}>
            View details <ChevronRight size={14} />
          </Link>
        </div>
      </div>
    </article>
  );
}
