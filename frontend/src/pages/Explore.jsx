import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Search, SlidersHorizontal } from 'lucide-react';
import { getAllEvents } from '../firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import EventCard from '../components/EventCard';


function recentActivity(event, earliestDay) {
  return Object.entries(event.registrationActivity ?? {}).reduce((count, [day, registrations]) =>
    day >= earliestDay && Number.isSafeInteger(registrations) ? count + registrations : count, 0);
}

export default function Explore() {
  const { userProfile } = useAuth();
  const [dbEvents, setDbEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [earliestDay] = useState(() => new Date(Date.now() - 6 * 86_400_000).toISOString().slice(0, 10));
  const byVelocity = (first, second) => recentActivity(second, earliestDay) - recentActivity(first, earliestDay);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('For You');

  const [isPreferenceModalOpen, setIsPreferenceModalOpen] = useState(false);
  const [prefCategory, setPrefCategory] = useState('All');
  const [prefMode, setPrefMode] = useState('All');
  const [prefDifficulty, setPrefDifficulty] = useState('All');

  useEffect(() => {
    let active = true;
    getAllEvents().then(events => {
      if (active) setDbEvents(events);
    }).catch(() => {
      if (active) setLoadError(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [retry]);

  const sourceEvents = dbEvents;

  const getTabFilteredEvents = () => {
    let list = [...sourceEvents];
    if (activeTab === 'Trending') {
      list = list.filter(event => recentActivity(event, earliestDay) > 0).sort(byVelocity);
    } else if (activeTab === 'New') {
      list.sort((a, b) => (b.createdAt?.toMillis?.() ?? Date.parse(b.createdAt)) - (a.createdAt?.toMillis?.() ?? Date.parse(a.createdAt)));
    } else if (activeTab === 'Closing Soon') {
      list = list.filter(e => new Date(e.date || Date.now()) > new Date())
                 .sort((a, b) => new Date(a.date || Date.now()) - new Date(b.date || Date.now()));
    } else if (activeTab === 'Popular') {
      list = list.filter(e => (e.registeredCount || 0) > 100)
                 .sort((a, b) => (b.registeredCount || 0) - (a.registeredCount || 0));
    }
    return list;
  };

  const getFinalFilteredEvents = () => {
    const tabList = getTabFilteredEvents();
    
    return tabList.filter(event => {
      const matchesSearch = searchQuery === '' 
        || event.title?.toLowerCase().includes(searchQuery.toLowerCase()) 
        || (Array.isArray(event.tags) ? event.tags.join(' ') : String(event.tags ?? '')).toLowerCase().includes(searchQuery.toLowerCase());
      
      if (prefCategory !== 'All' && event.category?.toLowerCase() !== prefCategory.toLowerCase()) return false;
      if (prefMode !== 'All' && event.mode?.toLowerCase() !== prefMode.toLowerCase()) return false;
      if (prefDifficulty !== 'All' && event.difficulty?.toLowerCase() !== prefDifficulty.toLowerCase()) return false;

      return matchesSearch;
    });
  };

  const finalFiltered = getFinalFilteredEvents();

  // Overview lists for "For You"
  const profileTags = [userProfile?.skills, userProfile?.interests]
    .flatMap(value => Array.isArray(value) ? value : [])
    .filter(value => typeof value === 'string' && value.trim())
    .map(value => value.trim().toLowerCase());
  const college = String(userProfile?.institution || '').trim().toLowerCase();
  const recommendations = finalFiltered.map(event => {
    const values = [event.category, ...(Array.isArray(event.tags) ? event.tags : String(event.tags ?? '').split(','))];
    const tags = new Set(values.filter(value => typeof value === 'string').map(value => value.trim().toLowerCase()));
    const matches = [...new Set(profileTags)].filter(tag => tags.has(tag));
    const sameCollege = Boolean(college && [event.institutionScope, event.hostingCollege]
      .some(value => typeof value === 'string' && value.trim().toLowerCase() === college));
    return { event, matches, sameCollege };
  }).filter(item => item.matches.length || item.sameCollege)
    .sort((a, b) => b.matches.length + Number(b.sameCollege) - a.matches.length - Number(a.sameCollege)).slice(0, 4);
  const trendList = finalFiltered.filter(event => recentActivity(event, earliestDay) > 0).sort(byVelocity).slice(0, 4);

  return (
    <div style={{ padding: '32px 24px 48px', maxWidth: '1200px', margin: '0 auto', minHeight: '100vh' }}>
      
      {/* Header */}
      <div style={{ marginBottom: '32px' }}>
        <h1 style={{ fontSize: '36px', fontWeight: '800', color: 'var(--text-light)', letterSpacing: '-0.5px', marginBottom: '8px' }}>Explore Opportunities</h1>
        <p style={{ color: 'var(--muted-light)', fontSize: '16px' }}>Discover hackathons, workshops, competitions & academic certifications</p>
        <Link to="/explore/compare" style={{ display: 'inline-block', marginTop: 12 }}>Compare opportunities</Link>
      </div>

      {/* Search & Controls */}
      <div style={{ display: 'flex', gap: '16px', marginBottom: '24px' }}>
        <div style={{ 
          flex: 1, background: 'var(--surface)', border: '1px solid var(--border-light)', 
          borderRadius: '16px', display: 'flex', alignItems: 'center', padding: '0 20px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.02)'
        }}>
          <Search size={20} color="var(--muted-light)" />
          <input 
            type="text" 
            placeholder="Search events by name, skill, or keyword..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ flex: 1, border: 'none', background: 'transparent', padding: '16px', fontSize: '15px', outline: 'none', color: 'var(--text-light)' }} 
          />
        </div>
        
        <button 
          onClick={() => setIsPreferenceModalOpen(true)}
          style={{ 
            background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: '16px', 
            width: '60px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
            color: 'var(--text-light)', transition: 'background 0.2s'
          }}
          onMouseOver={e => e.currentTarget.style.background = 'var(--bg-light)'}
          onMouseOut={e => e.currentTarget.style.background = 'var(--surface)'}
        >
          <SlidersHorizontal size={20} />
        </button>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '12px', overflowX: 'auto', paddingBottom: '16px', scrollbarWidth: 'none', marginBottom: '32px', borderBottom: '1px solid var(--border-light)' }}>
        {['For You', 'Trending', 'New', 'Closing Soon', 'Popular'].map((tab) => (
          <button 
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              background: activeTab === tab ? 'var(--primary)' : 'transparent',
              color: activeTab === tab ? 'white' : 'var(--text-light)',
              border: activeTab === tab ? 'none' : '1px solid transparent',
              padding: '10px 24px', borderRadius: '30px', fontSize: '14px', fontWeight: '700',
              cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.2s'
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Dynamic Content Area */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px', color: 'var(--muted-light)', fontWeight: '600' }}>Loading opportunities...</div>
      ) : loadError ? (
        <p role="alert">Could not load opportunities.{' '}
          <button type="button" onClick={() => {
            setLoading(true);
            setLoadError(false);
            setRetry(value => value + 1);
          }}>Try again</button>
        </p>
      ) : activeTab === 'For You' && !searchQuery && prefCategory === 'All' && prefMode === 'All' && prefDifficulty === 'All' ? (
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '48px' }}>
          
          <div>
            <h3 style={{ fontSize: '24px', fontWeight: '800', color: 'var(--text-light)', marginBottom: '8px' }}>Recommended For You</h3>
            <p style={{ fontSize: '14px', color: 'var(--muted-light)', marginBottom: '24px' }}>Events whose categories or tags match your profile skills and interests.</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '24px' }}>
              {recommendations.length ? recommendations.map(({ event, matches, sameCollege }) => (
                <div key={event.id}>
                  <EventCard event={event} />
                  <p style={{ marginTop: 8 }}>Matches your profile · {[...matches, ...(sameCollege ? ['Your college'] : [])].join(', ')}</p>
                </div>
              )) : <p>No profile matches yet. Browse published events or update your skills and interests.</p>}
            </div>
          </div>

          <div>
            <h3 style={{ fontSize: '24px', fontWeight: '800', color: 'var(--text-light)', marginBottom: '8px' }}>Popular opportunities</h3>
            <p style={{ fontSize: '14px', color: 'var(--muted-light)', marginBottom: '24px' }}>Published events ranked by current registration count.</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '24px' }}>
              {trendList.length ? trendList.map(event => <EventCard key={event.id} event={event} />) : <p>No recent registrations match these filters yet.</p>}
            </div>
          </div>

        </div>
      ) : (
        <div>
          <h3 style={{ fontSize: '24px', fontWeight: '800', color: 'var(--text-light)', marginBottom: '24px' }}>
            {searchQuery ? `Search Results for "${searchQuery}"` : `${activeTab} Events`}
          </h3>
          {finalFiltered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '80px 20px', background: 'var(--surface)', borderRadius: '24px', border: '1px solid var(--border-light)' }}>
              <Search size={48} color="var(--muted-light)" style={{ marginBottom: '16px' }} />
              <h4 style={{ fontSize: '18px', fontWeight: '800', color: 'var(--text-light)' }}>No events found</h4>
              <p style={{ color: 'var(--muted-light)', marginTop: '8px' }}>Try adjusting your search terms or filters.</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '24px' }}>
              {finalFiltered.map(event => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Preference Filter Modal (stubbed for brevity) */}
      {isPreferenceModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: 'var(--surface)', padding: '32px', borderRadius: '24px', width: '400px', maxWidth: '90%' }}>
            <h2 style={{ color: 'var(--text-light)', marginBottom: '24px' }}>Filters</h2>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '32px' }}>
              <button onClick={() => { setPrefCategory('All'); setPrefMode('All'); setPrefDifficulty('All'); setIsPreferenceModalOpen(false); }} style={{ padding: '10px 20px', background: 'var(--bg-light)', color: 'var(--text-light)', border: 'none', borderRadius: '12px', cursor: 'pointer' }}>Clear</button>
              <button onClick={() => setIsPreferenceModalOpen(false)} style={{ padding: '10px 20px', background: 'var(--primary)', color: 'white', border: 'none', borderRadius: '12px', cursor: 'pointer' }}>Apply</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
