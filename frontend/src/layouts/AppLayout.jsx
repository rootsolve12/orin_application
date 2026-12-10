import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Award, Bookmark, Briefcase, CalendarDays, ChevronLeft, ChevronRight, CircleHelp,
  Compass, Grid2X2, LogOut, Menu, Moon, Search, Settings, Shield, Sun, Users, X,
} from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { logout } from '../firebase/auth';
import { getAllEvents, getAllUsers } from '../firebase/firestore';
import ActivityInbox from '../components/ActivityInbox';
import './workspace-shell.css';

const studentNav = [
  ['/', Grid2X2, 'Overview'], ['/explore', Compass, 'Explore events'], ['/team', Users, 'Team workspace'],
  ['/my-events', CalendarDays, 'Calendar'], ['/my-registrations', Bookmark, 'Registrations'], ['/certificates', Award, 'Certificates'],
];
const organizerNav = [
  ['/organizer', Grid2X2, 'Organizer home'], ['/organizer/create', Briefcase, 'Create event'], ['/team', Users, 'Team workspace'],
];
const collegeNav = [
  ['/governance', Grid2X2, 'College monitor'],
  ['/governance?section=Organizer+requests', Briefcase, 'Organizer requests'],
  ['/governance?section=Organizer+directory', Users, 'Organizer directory'],
];
const adminNav = [
  ['/governance', Grid2X2, 'Platform monitor'],
  ['/governance?section=College+requests', Briefcase, 'College requests'],
  ['/governance?section=Colleges', Users, 'College directory'],
  ['/governance?section=Moderation', Shield, 'Moderation'],
  ['/governance?section=Audit+log', Bookmark, 'Audit log'],
];
const accountNav = [['/settings', Settings, 'Settings'], ['/support', CircleHelp, 'Help center']];
const authPages = new Set(['/login', '/signup', '/forgot-password', '/onboarding']);
const pathLabels = {
  '/explore/compare': 'Compare events', '/profile': 'Your profile', '/portfolio': 'Portfolio',
  '/saved-events': 'Saved events', '/college/apply': 'College application', '/organizer/apply': 'Organizer application',
};

function WorkspaceSearch({ onClose }) {
  const [term, setTerm] = useState('');
  const [source, setSource] = useState(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const query = term.trim().toLowerCase();
  const matches = item => item.haystack.some(value => String(value ?? '').toLowerCase().includes(query));
  const items = query ? (source ?? []).filter(matches).slice(0, 8) : [];

  async function search() {
    setOpen(true);
    if (source || loading) return;
    setLoading(true);
    try {
      const [events, people] = await Promise.all([getAllEvents(), getAllUsers().catch(() => [])]);
      setSource([
        ...events.map(event => ({ key: event.id, title: event.title, type: 'Event', path: `/event/${event.id}`, haystack: [event.title, event.tags, event.category] })),
        ...people.filter(user => user.username).map(user => ({
          key: user.id, title: user.displayName || user.username, type: 'Portfolio',
          path: `/u/${encodeURIComponent(user.username)}`, haystack: [user.displayName, user.username],
        })),
      ]);
    } catch { setSource([]); }
    finally { setLoading(false); }
  }

  return <div className="shell-search" onKeyDown={event => { if (event.key === 'Escape') { setOpen(false); onClose?.(); } }}>
    <div className="shell-searchfield">
      <Search size={18} aria-hidden="true" />
      <input aria-label="Search events and portfolios" placeholder="Search events and portfolios" value={term}
        onFocus={search} onChange={event => { setTerm(event.target.value); setOpen(true); }} />
      {term && <button className="shell-icon" aria-label="Clear search" onClick={() => setTerm('')}><X size={16} /></button>}
    </div>
    {query && open && <div className="shell-results">
      {loading ? <p>Searching…</p> : items.length ? items.map(item =>
        <Link key={item.path} to={item.path} onClick={() => { setTerm(''); setOpen(false); onClose?.(); }}>
          <span>{item.title}</span><small>{item.type}</small>
        </Link>) : <p>No matches found.</p>}
    </div>}
  </div>;
}

export default function AppLayout({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { currentUser, userProfile, isOrganizer, isGovernance, isSuperAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [menuPath, setMenuPath] = useState(null);
  const [searchPath, setSearchPath] = useState(null);
  const [collapsed, setCollapsed] = useState(false);

  if (!currentUser || authPages.has(location.pathname)) return <div className="orin-guest">{children}</div>;

  const role = isSuperAdmin ? 'Super Admin' : isGovernance ? 'College Admin' : isOrganizer ? 'Organizer' : 'Student';
  const home = isGovernance ? '/governance' : isOrganizer ? '/organizer' : '/';
  const nav = isSuperAdmin ? adminNav : isGovernance ? collegeNav : isOrganizer ? organizerNav : studentNav;
  const tools = [...(!isGovernance ? [['/evaluator', Award, 'Evaluations']] : []), ...accountNav];
  const fullPath = location.pathname + location.search;
  const active = path => path === fullPath || (path === '/organizer' && location.pathname.startsWith('/organizer/events/'));
  const title = [...nav, ...tools].find(([path]) => active(path))?.[2] ??
    (location.pathname.startsWith('/event/') ? 'Competition workspace' : pathLabels[location.pathname] ?? 'Workspace');
  const name = userProfile?.displayName || currentUser.displayName || 'Your account';
  const menuOpen = menuPath === location.key;
  const searchOpen = searchPath === location.key;

  const links = items => items.map(([path, Icon, label]) => <Link key={path} to={path} title={label}
    aria-current={active(path) ? 'page' : undefined} onClick={() => setMenuPath(null)}>
    <Icon size={19} aria-hidden="true" /><span>{label}</span>
  </Link>);

  async function signOut() {
    await logout();
    navigate('/login');
  }

  return <div className={`orin-shell${collapsed ? ' shell-collapsed' : ''}${menuOpen ? ' shell-menu-open' : ''}`}
    onKeyDown={event => { if (event.key === 'Escape') { setMenuPath(null); setSearchPath(null); } }}>
    <a className="shell-skip" href="#orin-content">Skip to content</a>
    {menuOpen && <button className="shell-scrim" aria-label="Close navigation" onClick={() => setMenuPath(null)} />}
    <aside className="shell-sidebar" aria-label="Workspace navigation" id="workspace-navigation">
      <div className="shell-brandbar">
        <Link to={home} className="shell-brand" aria-label="ORIN home">
          <img src="/master_icon.png" alt="" width="36" height="36" /><span>ORIN<small>{role} workspace</small></span>
        </Link>
        <button className="shell-icon shell-collapse" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed(value => !value)}>
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
        <button className="shell-icon shell-mobile" aria-label="Close menu" onClick={() => setMenuPath(null)}><X size={19} /></button>
      </div>
      <nav className="shell-navigation" aria-label="Pages">{links(nav)}<div className="shell-navgroup">{links(tools)}</div></nav>
      <div className="shell-footer"><button onClick={signOut}><LogOut size={18} /><span>Sign out</span></button></div>
    </aside>
    <div className="shell-body">
      <header className="shell-header">
        <div className="shell-location">
          <button className="shell-icon shell-mobile" aria-label="Open menu" aria-expanded={menuOpen} aria-controls="workspace-navigation"
            onClick={() => setMenuPath(menuOpen ? null : location.key)}><Menu size={22} /></button>
          <span>{title}</span>
        </div>
        <div className={`shell-search-area${searchOpen ? ' shell-search-open' : ''}`}>
          <WorkspaceSearch key={location.key} onClose={() => setSearchPath(null)} />
        </div>
        <div className="shell-actions">
          <button className="shell-icon shell-mobile" aria-label="Search workspace" aria-expanded={searchOpen}
            onClick={() => setSearchPath(searchOpen ? null : location.key)}><Search size={20} /></button>
          <ActivityInbox key={currentUser.uid} uid={currentUser.uid} />
          <button className="shell-icon" onClick={toggleTheme} aria-label="Switch appearance">{theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}</button>
          <Link to="/profile" className="shell-account" aria-label={`Profile for ${name}`}>
            <span>{name}</span><b>{name[0].toUpperCase()}</b>
          </Link>
        </div>
      </header>
      <div key={location.pathname} id="orin-content" className="shell-content" tabIndex={-1}>{children}</div>
    </div>
  </div>;
}
