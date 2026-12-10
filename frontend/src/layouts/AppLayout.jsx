import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Home, Search, Calendar, User, Award, Bookmark, Shield, Briefcase, HelpCircle,
  LogOut, Target, Menu, Moon, Sun, ChevronLeft, ChevronRight, Bell, Check, Trash2,
  Building2, Flag, Activity, Layers, ListChecks, X
} from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { logout } from '../firebase/auth';
import {
  getAllEvents, getAllUsers, subscribeToNotifications,
  markNotificationRead, deleteNotification, getMyCollegeAdminRequest
} from '../firebase/firestore';

export default function AppLayout({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    currentUser, userProfile, role, isDemoMode, switchDemoRole, exitDemo, resetDemo,
    isOrganizer, isEvaluator, isCollegeAdmin, isSuperAdmin, isGovernance, verifiedInstitution
  } = useAuth();

  const currentRouteKey = `${location.pathname}${location.search}`;
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 1024);
  const [openMenuPath, setOpenMenuPath] = useState(null);
  const mobileMenuOpen = openMenuPath === currentRouteKey;
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const isDarkMode = theme === 'dark';

  const [universalSearchQuery, setUniversalSearchQuery] = useState('');
  const [searchSource, setSearchSource] = useState({ events: [], users: [] });
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [searching, setSearching] = useState(false);

  // Real-time notifications drawer
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [collegeRequest, setCollegeRequest] = useState(null);

  useEffect(() => {
    if (!currentUser?.uid) return undefined;
    const unsub = subscribeToNotifications(currentUser.uid, setNotifications);
    getMyCollegeAdminRequest(currentUser.uid).then(setCollegeRequest).catch(() => null);
    return () => unsub?.();
  }, [currentUser?.uid]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleSearchFocus = async () => {
    setShowSearchDropdown(true);
    if (searchSource.events.length === 0 && searchSource.users.length === 0) {
      setSearching(true);
      try {
        const [evs, usrs] = await Promise.all([
          getAllEvents(),
          getAllUsers().catch(() => [])
        ]);
        setSearchSource({ events: evs, users: usrs });
      } catch (err) {
        console.error('Error loading search sources:', err);
      } finally {
        setSearching(false);
      }
    }
  };

  const q = universalSearchQuery.trim().toLowerCase();
  const searchResults = {
    events: q ? searchSource.events.filter((event) =>
      [event.title, event.category, event.tags].some((value) => String(value ?? '').toLowerCase().includes(q))
    ).slice(0, 5) : [],
    users: q ? searchSource.users.filter((user) =>
      [user.displayName, user.username, `${user.firstName ?? ''} ${user.lastName ?? ''}`]
        .some((value) => String(value ?? '').toLowerCase().includes(q))
    ).slice(0, 5) : [],
  };

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 1024);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const hideNavRoutes = [
    '/login',
    '/signup',
    '/forgot-password',
    '/onboarding',
    '/authority/login',
    '/organizer/login',
    '/evaluator/login',
    '/college-admin/login',
    '/institution/login',
    '/admin/login',
    '/governance/login',
  ];
  const isAuthRoute = hideNavRoutes.includes(location.pathname);

  const roleLoginPath = isSuperAdmin
    ? '/admin/login'
    : isCollegeAdmin
      ? '/college-admin/login'
      : isOrganizer
        ? '/organizer/login'
        : isEvaluator
          ? '/evaluator/login'
          : '/login';

  const handleLogout = async () => {
    if (isDemoMode) {
      exitDemo();
      navigate(isSuperAdmin || isCollegeAdmin || isOrganizer || isEvaluator ? roleLoginPath : '/');
      return;
    }
    await logout();
    navigate(roleLoginPath);
  };

  if (isAuthRoute || (!currentUser && (location.pathname === '/' || location.pathname.startsWith('/u/') || location.pathname.startsWith('/verify/')))) {
    return <>{children}</>;
  }

  // Determine active visual context
  const consoleContext = isSuperAdmin ? 'super' : isCollegeAdmin ? 'college' : 'app';

  const collegeNavItems = [
    { path: '/governance', icon: <Activity size={19} />, label: 'College Dashboard' },
    { path: '/governance?tab=requests', icon: <ListChecks size={19} />, label: 'Organizer Requests' },
    { path: '/governance?tab=directory', icon: <UsersIcon />, label: 'Organizer Directory' },
    { path: '/governance?tab=events', icon: <Layers size={19} />, label: 'Events Monitor' },
    { path: '/governance?tab=audit', icon: <Shield size={19} />, label: 'Audit Trail' },
  ];

  const superNavItems = [
    { path: '/governance', icon: <Activity size={19} />, label: 'Platform Overview' },
    { path: '/governance?tab=college-requests', icon: <Building2 size={19} />, label: 'College Requests' },
    { path: '/governance?tab=colleges', icon: <Layers size={19} />, label: 'All Colleges' },
    { path: '/governance?tab=flagged', icon: <Flag size={19} />, label: 'Flagged & Moderation' },
    { path: '/governance?tab=audit', icon: <Shield size={19} />, label: 'Audit Log Viewer' },
    { path: '/governance?tab=accounts', icon: <User size={19} />, label: 'Accounts & Support' },
  ];

  const studentNavItems = [
    { path: '/', icon: <Home size={20} />, label: 'Home' },
    { path: '/explore', icon: <Search size={20} />, label: 'Competitions' },
    { path: '/my-rounds', icon: <ListChecks size={20} />, label: 'My Rounds' },
    { path: '/my-registrations', icon: <Bookmark size={20} />, label: 'My Registrations' },
    { path: '/my-events', icon: <Calendar size={20} />, label: 'Calendar' },
    { path: '/team', icon: <Target size={20} />, label: 'Team Workspace' },
    { path: '/certificates', icon: <Award size={20} />, label: 'Certificates' },
  ];

  const organizerNavItems = [
    { path: '/', icon: <Home size={20} />, label: 'Home' },
    { path: '/organizer', icon: <Briefcase size={20} />, label: 'Organizer Hub' },
    { path: '/organizer/create', icon: <Layers size={20} />, label: 'Create Event' },
    { path: '/explore', icon: <Search size={20} />, label: 'Competitions' },
    { path: '/team', icon: <Target size={20} />, label: 'Team Workspace' },
    { path: '/profile', icon: <User size={20} />, label: 'Profile' },
  ];

  const evaluatorNavItems = [
    { path: '/evaluator', icon: <Award size={20} />, label: 'Evaluation Studio' },
    { path: '/explore', icon: <Search size={20} />, label: 'Competitions' },
    { path: '/profile', icon: <User size={20} />, label: 'Profile' },
  ];

  const navItems = isSuperAdmin
    ? superNavItems
    : isCollegeAdmin
      ? collegeNavItems
      : isOrganizer
        ? organizerNavItems
        : isEvaluator
          ? evaluatorNavItems
          : studentNavItems;

  const hasAppliedOrganizer = userProfile?.organizerInterest === true;
  const hasAppliedCollegeAdmin = collegeRequest?.status === 'Pending';

  const secondaryItems = isGovernance
    ? [
        { path: '/explore', icon: <Search size={19} />, label: 'Browse Public App' },
        { path: '/settings', icon: <Shield size={19} />, label: 'Settings' },
        { path: '/support', icon: <HelpCircle size={19} />, label: 'Help Center' },
      ]
    : [
        { path: '/portfolio', icon: <User size={20} />, label: 'Portfolio' },
        { path: '/evaluator', icon: <Award size={20} />, label: 'Evaluations' },
        ...(!isOrganizer && !hasAppliedOrganizer ? [{ path: '/organizer/apply', icon: <Briefcase size={20} />, label: 'Become Organizer' }] : []),
        ...(!isOrganizer && !hasAppliedCollegeAdmin ? [{ path: '/college-admin/apply', icon: <Building2 size={20} />, label: 'Represent College' }] : []),
        { path: '/settings', icon: <Shield size={20} />, label: 'Settings' },
        { path: '/support', icon: <HelpCircle size={20} />, label: 'Help Center' },
      ];

  const isNavItemActive = (itemPath) => {
    const currentFull = `${location.pathname}${location.search}`;
    if (itemPath.includes('?')) return currentFull === itemPath;
    if (itemPath === '/governance' && location.pathname === '/governance') {
      return !location.search || location.search === '?tab=overview';
    }
    return location.pathname === itemPath;
  };

  const consoleBadge = isSuperAdmin
    ? { label: 'SUPER ADMIN CONTROL', bg: 'rgba(14, 165, 233, 0.16)', color: '#38BDF8', border: 'rgba(56, 189, 248, 0.35)' }
    : isCollegeAdmin
      ? { label: `COLLEGE ADMIN · ${verifiedInstitution || 'INSTITUTION'}`, bg: 'rgba(15, 118, 110, 0.14)', color: 'var(--primary)', border: 'rgba(15, 118, 110, 0.3)' }
      : null;

  const sidebarContent = (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--surface)', transition: 'all 0.25s ease' }}>
      <div style={{ padding: isGovernance ? '18px 16px' : '22px 20px', display: 'flex', alignItems: 'center', justifyContent: isSidebarCollapsed && !isMobile ? 'center' : 'space-between', borderBottom: '1px solid var(--border-light)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          <img src="/master_icon.png" alt="Logo" style={{ width: 32, height: 32, borderRadius: 8 }} />
          {(!isSidebarCollapsed || isMobile) && (
            <div style={{ minWidth: 0 }}>
              <span style={{ fontSize: '20px', fontWeight: '800', color: 'var(--text-light)', letterSpacing: '-0.5px', display: 'block', lineHeight: 1.1 }}>
                {isSuperAdmin ? 'ORIN Root' : isCollegeAdmin ? 'ORIN Campus' : 'Orin'}
              </span>
              {isGovernance && (
                <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.6px' }}>
                  {isSuperAdmin ? 'Platform Console' : 'Institution Console'}
                </span>
              )}
            </div>
          )}
        </div>
        {!isMobile && (
          <button
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted-light)', display: 'flex' }}
            aria-label="Toggle sidebar"
          >
            {isSidebarCollapsed ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
          </button>
        )}
      </div>

      <nav style={{ flex: 1, padding: isGovernance ? '16px 12px' : '20px 14px', display: 'flex', flexDirection: 'column', gap: isGovernance ? '4px' : '6px', overflowY: 'auto' }}>
        {(!isSidebarCollapsed || isMobile) && (
          <div style={{ fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', color: 'var(--muted-light)', letterSpacing: '1px', marginBottom: '6px', paddingLeft: '12px' }}>
            {isGovernance ? 'Console' : 'Menu'}
          </div>
        )}
        {navItems.map((item, idx) => {
          const isActive = isNavItemActive(item.path);
          return (
            <Link
              key={idx}
              to={item.path}
              title={isSidebarCollapsed && !isMobile ? item.label : undefined}
              style={{
                display: 'flex', alignItems: 'center', gap: '12px', padding: isGovernance ? '10px 12px' : '11px 12px',
                justifyContent: isSidebarCollapsed && !isMobile ? 'center' : 'flex-start',
                borderRadius: '10px', textDecoration: 'none',
                background: isActive ? 'var(--primary)' : 'transparent',
                color: isActive ? (isSuperAdmin ? '#0F172A' : 'white') : 'var(--text-light)',
                fontWeight: isActive ? '700' : '600',
                fontSize: isGovernance ? '13px' : '14px',
                transition: 'all 0.15s ease'
              }}
            >
              <div style={{ color: isActive ? (isSuperAdmin ? '#0F172A' : 'white') : 'var(--muted-light)', display: 'flex' }}>{item.icon}</div>
              {(!isSidebarCollapsed || isMobile) && item.label}
            </Link>
          );
        })}

        {(!isSidebarCollapsed || isMobile) && (
          <div style={{ fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', color: 'var(--muted-light)', letterSpacing: '1px', marginBottom: '6px', paddingLeft: '12px', marginTop: '18px' }}>
            {isGovernance ? 'Workspace' : 'Other'}
          </div>
        )}
        {secondaryItems.map((item, idx) => {
          const isActive = isNavItemActive(item.path);
          return (
            <Link
              key={idx}
              to={item.path}
              title={isSidebarCollapsed && !isMobile ? item.label : undefined}
              style={{
                display: 'flex', alignItems: 'center', gap: '12px', padding: isGovernance ? '10px 12px' : '11px 12px',
                justifyContent: isSidebarCollapsed && !isMobile ? 'center' : 'flex-start',
                borderRadius: '10px', textDecoration: 'none',
                background: isActive ? 'var(--primary)' : 'transparent',
                color: isActive ? (isSuperAdmin ? '#0F172A' : 'white') : 'var(--text-light)',
                fontWeight: isActive ? '700' : '600',
                fontSize: isGovernance ? '13px' : '14px',
                transition: 'all 0.15s ease'
              }}
            >
              <div style={{ color: isActive ? (isSuperAdmin ? '#0F172A' : 'white') : 'var(--muted-light)', display: 'flex' }}>{item.icon}</div>
              {(!isSidebarCollapsed || isMobile) && item.label}
            </Link>
          );
        })}
      </nav>

      <div style={{ padding: '16px', borderTop: '1px solid var(--border-light)', display: 'flex', justifyContent: isSidebarCollapsed && !isMobile ? 'center' : 'flex-start' }}>
        <button
          onClick={handleLogout}
          title={isSidebarCollapsed && !isMobile ? 'Sign Out' : undefined}
          style={{
            width: isSidebarCollapsed && !isMobile ? 'auto' : '100%',
            display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 12px',
            borderRadius: '10px', background: 'transparent', border: 'none', cursor: 'pointer',
            color: '#EF4444', fontWeight: '600', fontSize: '14px'
          }}
        >
          <LogOut size={19} /> {(!isSidebarCollapsed || isMobile) && 'Sign Out'}
        </button>
      </div>
    </div>
  );

  return (
    <div
      data-console={consoleContext}
      style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg-light)', color: 'var(--text-light)', transition: 'background 0.3s' }}
    >
      {!isMobile && (
        <aside style={{ width: isSidebarCollapsed ? '78px' : (isGovernance ? '248px' : '260px'), transition: 'width 0.25s cubic-bezier(0.4, 0, 0.2, 1)', flexShrink: 0, borderRight: '1px solid var(--border-light)', zIndex: 100 }}>
          {sidebarContent}
        </aside>
      )}

      {isMobile && mobileMenuOpen && (
        <div onClick={() => setOpenMenuPath(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 999 }} />
      )}

      {isMobile && (
        <div style={{
          position: 'fixed', top: 0, left: 0, bottom: 0, width: '280px',
          transform: mobileMenuOpen ? 'translateX(0)' : 'translateX(-100%)',
          transition: 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)', zIndex: 1000,
          boxShadow: mobileMenuOpen ? '4px 0 24px rgba(0,0,0,0.18)' : 'none'
        }}>
          {sidebarContent}
        </div>
      )}

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', position: 'relative', overflow: 'hidden' }}>
        <header style={{
          height: isGovernance ? '62px' : '68px', background: 'var(--surface)', borderBottom: '1px solid var(--border-light)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 20px',
          flexShrink: 0, zIndex: 20, gap: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
            {isMobile && (
              <button onClick={() => setOpenMenuPath(currentRouteKey)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-light)', display: 'flex', alignItems: 'center' }}>
                <Menu size={24} />
              </button>
            )}

            {consoleBadge && (
              <span style={{
                padding: '5px 10px', borderRadius: '8px', fontSize: '11px', fontWeight: 800,
                background: consoleBadge.bg, color: consoleBadge.color, border: `1px solid ${consoleBadge.border}`,
                letterSpacing: '0.4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: isMobile ? '180px' : '340px'
              }}>
                {consoleBadge.label}
              </span>
            )}

            {!isMobile && !isGovernance && (
              <div style={{ position: 'relative', width: '380px', maxWidth: '100%' }}>
                <Search size={17} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--muted-light)' }} />
                <input
                  type="text"
                  placeholder="Search opportunities or users..."
                  value={universalSearchQuery}
                  onChange={(e) => setUniversalSearchQuery(e.target.value)}
                  onFocus={handleSearchFocus}
                  onBlur={() => setTimeout(() => setShowSearchDropdown(false), 200)}
                  style={{
                    width: '100%', padding: '10px 14px 10px 40px', borderRadius: '10px', border: '1px solid var(--border-light)',
                    background: 'var(--bg-light)', color: 'var(--text-light)', fontSize: '14px', outline: 'none'
                  }}
                />
                {showSearchDropdown && universalSearchQuery.trim() && (
                  <div style={{
                    position: 'absolute', top: '100%', left: 0, right: 0,
                    background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: '14px',
                    maxHeight: '360px', overflowY: 'auto', zIndex: 1000, marginTop: '8px',
                    boxShadow: '0 12px 32px rgba(0,0,0,0.14)', padding: '12px'
                  }}>
                    {searching ? (
                      <div style={{ textAlign: 'center', padding: '16px', color: 'var(--muted-light)', fontSize: '13px' }}>Indexing opportunities & users...</div>
                    ) : (
                      <>
                        <div style={{ marginBottom: '10px' }}>
                          <div style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: '800', color: 'var(--muted-light)', padding: '4px 8px' }}>Opportunities</div>
                          {searchResults.events.length === 0 ? (
                            <div style={{ padding: '6px 8px', fontSize: '12px', color: 'var(--muted-light)' }}>No matching events found.</div>
                          ) : (
                            searchResults.events.map((ev) => (
                              <div
                                key={ev.id}
                                onClick={() => { navigate(`/event/${ev.id}`); setUniversalSearchQuery(''); }}
                                style={{ padding: '8px 10px', borderRadius: '8px', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '2px' }}
                              >
                                <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-light)' }}>{ev.title}</span>
                                <span style={{ fontSize: '11px', color: 'var(--muted-light)' }}>{ev.category} &bull; {ev.mode}</span>
                              </div>
                            ))
                          )}
                        </div>
                        <div>
                          <div style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: '800', color: 'var(--muted-light)', padding: '8px 8px 4px', borderTop: '1px solid var(--border-light)' }}>Users</div>
                          {searchResults.users.length === 0 ? (
                            <div style={{ padding: '6px 8px', fontSize: '12px', color: 'var(--muted-light)' }}>No matching users found.</div>
                          ) : (
                            searchResults.users.map((usr) => (
                              <div
                                key={usr.id}
                                onClick={() => { navigate(usr.username ? `/u/${usr.username}` : '/portfolio'); setUniversalSearchQuery(''); }}
                                style={{ padding: '8px 10px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}
                              >
                                <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: 'linear-gradient(135deg, var(--primary), var(--secondary))', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '12px', fontWeight: '800' }}>
                                  {(usr.displayName || 'U')[0].toUpperCase()}
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column' }}>
                                  <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-light)' }}>{usr.displayName}</span>
                                  <span style={{ fontSize: '11px', color: 'var(--muted-light)' }}>@{usr.username || 'user'}</span>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {isMobile && !isGovernance && (
              <button onClick={() => navigate('/explore')} style={{ background: 'none', border: 'none', color: 'var(--text-light)', cursor: 'pointer', display: 'flex', padding: '6px' }} aria-label="Search competitions">
                <Search size={20} />
              </button>
            )}

            {/* Notifications Drawer Trigger */}
            <div style={{ position: 'relative' }}>
              <button
                onClick={() => setShowNotifications((v) => !v)}
                aria-label="Notifications"
                style={{
                  position: 'relative', background: 'none', border: '1px solid var(--border-light)',
                  cursor: 'pointer', color: 'var(--text-light)', display: 'flex', alignItems: 'center',
                  justifyContent: 'center', width: 38, height: 38, borderRadius: '10px',
                }}
              >
                <Bell size={18} />
                {unreadCount > 0 && (
                  <span style={{
                    position: 'absolute', top: -5, right: -5, minWidth: 18, height: 18, padding: '0 5px',
                    borderRadius: 999, background: '#EF4444', color: 'white', fontSize: '10px', fontWeight: 800,
                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }}>
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
            </div>

            {/* Theme Toggle (hidden in Super Admin dark control panel to keep control-panel tone, or allowed) */}
            {!isSuperAdmin && (
              <button
                onClick={toggleTheme}
                aria-label="Toggle theme"
                style={{ background: 'none', border: '1px solid var(--border-light)', cursor: 'pointer', color: 'var(--text-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, borderRadius: '10px' }}
              >
                {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
              </button>
            )}

            <Link to="/profile" style={{ display: 'flex', alignItems: 'center', gap: '10px', textDecoration: 'none', cursor: 'pointer' }}>
              <div style={{ textAlign: 'right', display: isMobile ? 'none' : 'block' }}>
                <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-light)' }}>{userProfile?.displayName || currentUser?.displayName || 'User'}</div>
                <div style={{ fontSize: '11px', color: 'var(--muted-light)' }}>
                  {isSuperAdmin ? 'Super Admin' : isCollegeAdmin ? 'College Admin' : isOrganizer ? 'Organizer' : isEvaluator ? 'Evaluator' : 'Student'}
                </div>
              </div>
              <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'linear-gradient(135deg, var(--primary), var(--secondary))', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: '700', fontSize: '14px' }}>
                {(userProfile?.displayName || currentUser?.displayName || 'U')[0].toUpperCase()}
              </div>
            </Link>
          </div>
        </header>

        {/* Real-time Notifications Drawer */}
        {showNotifications && (
          <div style={{
            position: 'fixed', top: 68, right: 16, width: isMobile ? 'calc(100vw - 32px)' : '380px', maxHeight: '75vh',
            background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: '16px',
            boxShadow: '0 20px 48px rgba(0,0,0,0.22)', zIndex: 1200, display: 'flex', flexDirection: 'column', overflow: 'hidden'
          }}>
            <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: 800, fontSize: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Bell size={16} color="var(--primary)" /> Notifications {unreadCount > 0 && `(${unreadCount})`}
              </div>
              <button onClick={() => setShowNotifications(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted-light)' }}>
                <X size={18} />
              </button>
            </div>
            <div style={{ overflowY: 'auto', flex: 1, padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {notifications.length === 0 ? (
                <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--muted-light)', fontSize: '13px' }}>
                  You&apos;re all caught up. Updates about registrations, rounds, results, and certificates appear here in real time.
                </div>
              ) : (
                notifications.map((notice) => (
                  <div
                    key={notice.id}
                    style={{
                      padding: '12px', borderRadius: '12px', border: '1px solid var(--border-light)',
                      background: notice.read ? 'transparent' : 'var(--primary-light)',
                      display: 'flex', flexDirection: 'column', gap: '6px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                      <strong
                        onClick={() => {
                          if (notice.eventId) {
                            navigate(`/event/${notice.eventId}/timeline`);
                            setShowNotifications(false);
                          }
                          if (!notice.read && currentUser?.uid) markNotificationRead(currentUser.uid, notice.id).catch(() => null);
                        }}
                        style={{ fontSize: '13px', color: 'var(--text-light)', cursor: notice.eventId ? 'pointer' : 'default' }}
                      >
                        {notice.title || 'Update'}
                      </strong>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        {!notice.read && (
                          <button
                            onClick={() => markNotificationRead(currentUser.uid, notice.id)}
                            title="Mark as read"
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--primary)', padding: 2 }}
                          >
                            <Check size={14} />
                          </button>
                        )}
                        <button
                          onClick={() => deleteNotification(currentUser.uid, notice.id)}
                          title="Delete"
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted-light)', padding: 2 }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    <p style={{ fontSize: '12px', color: 'var(--muted-light)', margin: 0, lineHeight: 1.4 }}>{notice.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        <main style={{ flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', position: 'relative' }}>
          {isDemoMode && (
            <div style={{
              background: 'var(--surface)', borderBottom: '1px solid var(--border-light)',
              padding: '8px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              flexWrap: 'wrap', gap: 10, fontSize: 12
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 800, color: 'var(--primary)', letterSpacing: '0.4px' }}>DEMO MODE</span>
                <span style={{ color: 'var(--muted-light)' }}>Switch role:</span>
                {[
                  { id: 'participant', label: 'Student', home: '/' },
                  { id: 'organizer', label: 'Organizer', home: '/organizer' },
                  { id: 'evaluator', label: 'Evaluator', home: '/evaluator' },
                  { id: 'institution', label: 'College Admin', home: '/governance' },
                  { id: 'admin', label: 'Super Admin', home: '/governance' },
                ].map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      switchDemoRole(r.id);
                      navigate(r.home);
                    }}
                    style={{
                      padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700, cursor: 'pointer',
                      background: role === r.id ? 'var(--primary)' : 'var(--bg-light)',
                      color: role === r.id ? (isSuperAdmin ? '#0F172A' : 'white') : 'var(--text-light)',
                      border: `1px solid ${role === r.id ? 'var(--primary)' : 'var(--border-light)'}`,
                    }}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" onClick={resetDemo} style={{ padding: '4px 10px', borderRadius: 8, border: '1px solid var(--border-light)', background: 'var(--bg-light)', color: 'var(--text-light)', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                  Reset Data
                </button>
                <button type="button" onClick={() => { exitDemo(); navigate(isSuperAdmin || isCollegeAdmin || isOrganizer || isEvaluator ? roleLoginPath : '/'); }} style={{ padding: '4px 10px', borderRadius: 8, border: 'none', background: '#EF4444', color: 'white', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>
                  Exit Demo
                </button>
              </div>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}

function UsersIcon() {
  return <User size={19} />;
}
