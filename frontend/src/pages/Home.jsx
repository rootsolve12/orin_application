import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  ChevronRight, ArrowRight, Eye, Bookmark, Target, Award
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getAllEvents, isPublicEvent, getUserRegistrations } from '../firebase/firestore';
import ActivityPanel from '../components/ActivityPanel';
import EventCard from '../components/EventCard';

export default function Home() {
  const { currentUser, userProfile } = useAuth();
  const navigate = useNavigate();

  const [dbEvents, setDbEvents] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activityTab, setActivityTab] = useState('Registrations');

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [data, regs] = await Promise.all([
          getAllEvents(),
          currentUser ? getUserRegistrations(currentUser.uid) : Promise.resolve([]),
        ]);
        setDbEvents(data.filter(isPublicEvent));
        setRegistrations(regs);
      } catch (err) {
        console.error('Firebase Error:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [currentUser]);

  const activityTabs = ['Registrations', 'Watchlist', 'Recently Viewed', 'My Rounds'];

  // Clean dashboard styling components
  const SectionHeader = ({ title, subtitle, onViewAll }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px', marginTop: '32px' }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ width: '4px', height: '24px', background: 'var(--primary)', borderRadius: '4px' }} />
          <h2 style={{ fontSize: '24px', fontWeight: '800', color: 'var(--text-light)', margin: 0, letterSpacing: '-0.5px' }}>{title}</h2>
        </div>
        {subtitle && <p style={{ fontSize: '14px', color: 'var(--muted-light)', marginTop: '4px', marginLeft: '12px' }}>{subtitle}</p>}
      </div>
      {onViewAll && (
        <button onClick={onViewAll} className="touch-target" style={{ 
          background: 'var(--surface)', border: '1px solid var(--border-light)', 
          padding: '8px 16px', borderRadius: '20px', fontSize: '13px', fontWeight: '700', 
          color: 'var(--primary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', transition: 'all 0.2s' 
        }} onMouseOver={e => e.currentTarget.style.background = 'var(--bg-light)'} onMouseOut={e => e.currentTarget.style.background = 'var(--surface)'}>
          View All <ArrowRight size={14} />
        </button>
      )}
    </div>
  );

  const HorizontalScroll = ({ children }) => (
    <div style={{ 
      display: 'flex', gap: '16px', overflowX: 'auto', paddingBottom: '16px', 
      scrollbarWidth: 'none', msOverflowStyle: 'none', WebkitOverflowScrolling: 'touch' 
    }}>
      {children}
    </div>
  );

  return (
    <div style={{ padding: '0 24px 80px', maxWidth: '1200px', margin: '0 auto' }}>
      
      {/* Mobile-only header compensation if needed, handled by AppLayout */}
      
      {/* MY ACTIVITY SECTION */}
      <div style={{ background: 'var(--surface)', borderRadius: '24px', padding: '24px', marginTop: '24px', border: '1px solid var(--border-light)' }}>
        <SectionHeader title="My Activity" />
        
        <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', overflowX: 'auto', paddingBottom: '4px' }}>
          {activityTabs.map(tab => (
            <button
              key={tab}
              onClick={() => setActivityTab(tab)}
              style={{
                padding: '8px 20px', borderRadius: '20px', fontSize: '13px', fontWeight: '600', cursor: 'pointer', whiteSpace: 'nowrap',
                background: activityTab === tab ? 'var(--surface)' : 'transparent',
                border: activityTab === tab ? '1px solid var(--primary)' : '1px solid var(--border-light)',
                color: activityTab === tab ? 'var(--primary)' : 'var(--muted-light)',
                boxShadow: activityTab === tab ? '0 2px 8px rgba(0,0,0,0.05)' : 'none',
                transition: 'all 0.2s'
              }}
            >
              {tab}
            </button>
          ))}
          <div style={{ flex: 1 }} />
          <button style={{ 
            background: 'var(--surface)', border: '1px solid var(--primary)', padding: '8px 16px', 
            borderRadius: '20px', fontSize: '13px', fontWeight: '700', color: 'var(--primary)', 
            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', transition: 'all 0.2s' 
          }} onMouseOver={e => e.currentTarget.style.background = 'var(--bg-light)'} onMouseOut={e => e.currentTarget.style.background = 'var(--surface)'}>
            View All <ChevronRight size={14} />
          </button>
        </div>

        <ActivityPanel tab={activityTab} registrations={registrations} />
      </div>

      {/* COMPETITIONS SECTION */}
      <SectionHeader title="Competitions" subtitle="Uncover the most talked-about competitions today." onViewAll={() => navigate('/explore')} />
      
      {loading ? (
        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted-light)' }}>Loading competitions...</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '20px' }}>
          {dbEvents.filter(e => !registrations.find(r => (r.id || r.eventId) === e.id)).slice(0, 6).map(event => (
            <EventCard key={event.id} event={event} />
          ))}
        </div>
      )}

    </div>
  );
}
