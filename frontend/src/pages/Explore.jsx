import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { subscribeToAllEvents } from '../firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import EventCard from '../components/EventCard';
import EmptyState from '../components/ui/EmptyState';
import { SkeletonCardGrid } from '../components/ui/SkeletonLoader';
import { toMillis } from '../utils/rounds';

export default function Explore() {
  const { userProfile } = useAuth();
  const [dbEvents, setDbEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('For You');

  const [isPreferenceModalOpen, setIsPreferenceModalOpen] = useState(false);
  const [prefCategory, setPrefCategory] = useState('All');
  const [prefMode, setPrefMode] = useState('All');
  const [prefDifficulty, setPrefDifficulty] = useState('All');
  const [prefTag, setPrefTag] = useState('All');

  useEffect(() => {
    const unsubscribe = subscribeToAllEvents(
      (events) => {
        setDbEvents(events);
        setLoadError(false);
        setLoading(false);
      },
      () => {
        setLoadError(true);
        setLoading(false);
      },
    );
    return () => unsubscribe?.();
  }, [retry]);

  const categories = useMemo(() => {
    const vals = new Set(dbEvents.map((e) => e.category).filter(Boolean));
    return ['All', ...vals];
  }, [dbEvents]);

  const allTags = useMemo(() => {
    const vals = new Set();
    dbEvents.forEach((e) => {
      const list = Array.isArray(e.tags) ? e.tags : String(e.tags ?? '').split(',');
      list.forEach((t) => { if (t.trim()) vals.add(t.trim()); });
    });
    return ['All', ...[...vals].slice(0, 20)];
  }, [dbEvents]);

  const getTabFilteredEvents = () => {
    let list = [...dbEvents];
    if (activeTab === 'Trending') {
      list.sort((a, b) => (b.registeredCount || 0) - (a.registeredCount || 0));
    } else if (activeTab === 'New') {
      list.sort((a, b) => (toMillis(b.createdAt) || toMillis(b.date) || 0) - (toMillis(a.createdAt) || toMillis(a.date) || 0));
    } else if (activeTab === 'Closing Soon') {
      list = list
        .filter((e) => toMillis(e.registrationDeadline || e.date) > Date.now())
        .sort((a, b) => toMillis(a.registrationDeadline || a.date) - toMillis(b.registrationDeadline || b.date));
    }
    return list;
  };

  const finalFiltered = getTabFilteredEvents().filter((event) => {
    const q = searchQuery.trim().toLowerCase();
    const tagString = Array.isArray(event.tags) ? event.tags.join(',') : String(event.tags ?? '');
    const matchesSearch = !q
      || event.title?.toLowerCase().includes(q)
      || event.description?.toLowerCase().includes(q)
      || tagString.toLowerCase().includes(q)
      || event.category?.toLowerCase().includes(q);

    if (prefCategory !== 'All' && (event.category || '').toLowerCase() !== prefCategory.toLowerCase()) return false;
    if (prefMode !== 'All' && !(event.mode || 'Online').toLowerCase().includes(prefMode.toLowerCase())) return false;
    if (prefDifficulty !== 'All' && (event.difficulty || 'Intermediate').toLowerCase() !== prefDifficulty.toLowerCase()) return false;
    if (prefTag !== 'All' && !tagString.toLowerCase().includes(prefTag.toLowerCase())) return false;

    return matchesSearch;
  });

  // Recommendations for "For You" based on student's skills, interests, and college
  const profileTags = [
    ...(Array.isArray(userProfile?.skills) ? userProfile.skills : []),
    ...(Array.isArray(userProfile?.interests) ? userProfile.interests : []),
    ...(Array.isArray(userProfile?.techStack) ? userProfile.techStack : []),
  ]
    .filter((value) => typeof value === 'string' && value.trim())
    .map((value) => value.trim().toLowerCase());

  const userCollege = String(userProfile?.institution || '').trim().toLowerCase();

  const recommendations = finalFiltered.map((event) => {
    const values = [event.category, ...(Array.isArray(event.tags) ? event.tags : String(event.tags ?? '').split(','))];
    const tags = new Set(values.filter((value) => typeof value === 'string').map((value) => value.trim().toLowerCase()));
    const matches = [...new Set(profileTags)].filter((tag) => tags.has(tag));
    const collegeMatch = userCollege && String(event.hostingCollege || event.institutionScope || '').trim().toLowerCase() === userCollege;
    if (collegeMatch) matches.push(userProfile.institution);
    return { event, matches };
  })
    .filter((item) => item.matches.length)
    .sort((a, b) => b.matches.length - a.matches.length)
    .slice(0, 6);

  const trendList = [...finalFiltered].sort((a, b) => (b.registeredCount ?? 0) - (a.registeredCount ?? 0)).slice(0, 6);
  const hasActiveFilter = prefCategory !== 'All' || prefMode !== 'All' || prefDifficulty !== 'All' || prefTag !== 'All';

  const resetFilters = () => {
    setSearchQuery('');
    setPrefCategory('All');
    setPrefMode('All');
    setPrefDifficulty('All');
    setPrefTag('All');
  };

  return (
    <div style={{ padding: '28px 24px 60px', maxWidth: '1200px', margin: '0 auto', minHeight: '100vh' }}>
      <div style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="heading-1" style={{ fontSize: '32px', marginBottom: '6px' }}>Explore Opportunities</h1>
          <p style={{ color: 'var(--muted-light)', fontSize: '15px', margin: 0 }}>Discover hackathons, workshops, and academic challenges</p>
        </div>
        <Link to="/explore/compare" style={{ color: 'var(--primary)', fontWeight: 700, fontSize: 13 }}>Compare opportunities &rarr;</Link>
      </div>

      {/* Search & Filter Controls */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
        <div style={{
          flex: 1, background: 'var(--surface)', border: '1px solid var(--border-light)',
          borderRadius: '14px', display: 'flex', alignItems: 'center', padding: '0 16px',
        }}>
          <Search size={19} color="var(--muted-light)" />
          <input
            type="text"
            placeholder="Search by title, skill, or #tag..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ flex: 1, border: 'none', background: 'transparent', padding: '14px', fontSize: '15px', outline: 'none', color: 'var(--text-light)' }}
          />
        </div>

        <button
          onClick={() => setIsPreferenceModalOpen(true)}
          aria-label="Open filters"
          style={{
            background: hasActiveFilter ? 'var(--primary-light)' : 'var(--surface)',
            border: `1px solid ${hasActiveFilter ? 'var(--primary)' : 'var(--border-light)'}`,
            borderRadius: '14px', padding: '0 18px', display: 'flex', alignItems: 'center', gap: 8,
            cursor: 'pointer', color: hasActiveFilter ? 'var(--primary)' : 'var(--text-light)', fontWeight: 700, fontSize: 13
          }}
        >
          <SlidersHorizontal size={18} /> Filters
        </button>
      </div>

      {/* Inline Quick Filter Bar */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '20px', alignItems: 'center' }}>
        <select value={prefCategory} onChange={(e) => setPrefCategory(e.target.value)} className="form-input" style={{ width: 'auto', padding: '7px 12px', fontSize: 13 }}>
          {categories.map((c) => <option key={c} value={c}>{c === 'All' ? 'All Categories' : c}</option>)}
        </select>
        <select value={prefMode} onChange={(e) => setPrefMode(e.target.value)} className="form-input" style={{ width: 'auto', padding: '7px 12px', fontSize: 13 }}>
          {['All', 'Online', 'Offline', 'Hybrid'].map((m) => <option key={m} value={m}>{m === 'All' ? 'All Formats' : m}</option>)}
        </select>
        <select value={prefDifficulty} onChange={(e) => setPrefDifficulty(e.target.value)} className="form-input" style={{ width: 'auto', padding: '7px 12px', fontSize: 13 }}>
          {['All', 'Beginner', 'Intermediate', 'Advanced'].map((d) => <option key={d} value={d}>{d === 'All' ? 'All Levels' : d}</option>)}
        </select>
        {allTags.length > 1 && (
          <select value={prefTag} onChange={(e) => setPrefTag(e.target.value)} className="form-input" style={{ width: 'auto', padding: '7px 12px', fontSize: 13 }}>
            {allTags.map((t) => <option key={t} value={t}>{t === 'All' ? 'All Tags' : `#${t}`}</option>)}
          </select>
        )}
        {(hasActiveFilter || searchQuery) && (
          <button onClick={resetFilters} style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>
            Reset
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="swipe-container" style={{ display: 'flex', gap: '10px', paddingBottom: '12px', marginBottom: '28px', borderBottom: '1px solid var(--border-light)' }}>
        {['For You', 'Trending', 'New', 'Closing Soon'].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              background: activeTab === tab ? 'var(--primary)' : 'var(--surface)',
              color: activeTab === tab ? 'white' : 'var(--text-light)',
              border: `1px solid ${activeTab === tab ? 'var(--primary)' : 'var(--border-light)'}`,
              padding: '9px 20px', borderRadius: '999px', fontSize: '13px', fontWeight: '700',
              cursor: 'pointer', whiteSpace: 'nowrap',
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {loading ? (
        <SkeletonCardGrid count={6} />
      ) : loadError ? (
        <EmptyState
          icon={Search}
          title="Could not load opportunities"
          description="We ran into an error fetching published events."
          actionLabel="Try again"
          onAction={() => { setLoading(true); setLoadError(false); setRetry((v) => v + 1); }}
        />
      ) : activeTab === 'For You' && !searchQuery && !hasActiveFilter ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '40px' }}>
          <div>
            <h3 style={{ fontSize: '20px', fontWeight: '800', marginBottom: '6px' }}>Recommended For You</h3>
            <p style={{ fontSize: '13px', color: 'var(--muted-light)', marginBottom: '18px' }}>Matched by your skills, interests, and institution.</p>
            {recommendations.length ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '20px' }}>
                {recommendations.map(({ event, matches }) => (
                  <div key={event.id}>
                    <EventCard event={event} />
                    <p style={{ marginTop: 8, fontSize: 12, color: 'var(--primary)', fontWeight: 600 }}>Matches: {matches.join(', ')}</p>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                compact
                icon={Search}
                title="No profile matches yet"
                description="Add skills or interests in your profile to personalize recommendations, or explore trending events below."
                actionLabel="View Trending"
                onAction={() => setActiveTab('Trending')}
              />
            )}
          </div>

          <div>
            <h3 style={{ fontSize: '20px', fontWeight: '800', marginBottom: '6px' }}>Trending by Registration Velocity</h3>
            <p style={{ fontSize: '13px', color: 'var(--muted-light)', marginBottom: '18px' }}>Published events ranked by current registrations.</p>
            {trendList.length ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '20px' }}>
                {trendList.map((event) => <EventCard key={event.id} event={event} />)}
              </div>
            ) : (
              <EmptyState compact icon={Search} title="No published opportunities yet" description="New competitions will appear here once organizers publish them." />
            )}
          </div>
        </div>
      ) : finalFiltered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching events"
          description="Try clearing a filter or searching with another keyword or tag."
          actionLabel="Clear Filters"
          onAction={resetFilters}
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '20px' }}>
          {finalFiltered.map((event) => <EventCard key={event.id} event={event} />)}
        </div>
      )}

      {isPreferenceModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
          <div style={{ background: 'var(--surface)', padding: '24px', borderRadius: '20px', width: '420px', maxWidth: '100%', border: '1px solid var(--border-light)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>Filter Opportunities</h2>
              <button onClick={() => setIsPreferenceModalOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted-light)' }}><X size={18} /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label className="form-label">Category</label>
                <select value={prefCategory} onChange={(e) => setPrefCategory(e.target.value)} className="form-input">
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="form-label">Format</label>
                <select value={prefMode} onChange={(e) => setPrefMode(e.target.value)} className="form-input">
                  {['All', 'Online', 'Offline', 'Hybrid'].map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="form-label">Difficulty</label>
                <select value={prefDifficulty} onChange={(e) => setPrefDifficulty(e.target.value)} className="form-input">
                  {['All', 'Beginner', 'Intermediate', 'Advanced'].map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className="form-label">Tag</label>
                <select value={prefTag} onChange={(e) => setPrefTag(e.target.value)} className="form-input">
                  {allTags.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '24px' }}>
              <button onClick={() => { resetFilters(); setIsPreferenceModalOpen(false); }} style={{ padding: '10px 18px', background: 'var(--bg-light)', color: 'var(--text-light)', border: '1px solid var(--border-light)', borderRadius: '10px', cursor: 'pointer', fontWeight: 700 }}>Clear</button>
              <button onClick={() => setIsPreferenceModalOpen(false)} className="btn-primary" style={{ padding: '10px 18px', borderRadius: '10px' }}>Apply</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
