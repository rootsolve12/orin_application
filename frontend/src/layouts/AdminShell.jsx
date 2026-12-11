import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Menu, X, LogOut } from 'lucide-react';
import { logout } from '../firebase/auth';
import { useIsMobile } from '../components/ui';

/** Distinct sidebar + accent per admin context. Shares components underneath. */
export default function AdminShell({ title, accent, dark, items }) {
  const mobile = useIsMobile(1024);
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const bg = dark ? '#0B0F19' : 'var(--surface)';
  const fg = dark ? '#E5E7EB' : 'var(--text-light)';
  const side = (
    <nav style={{ width: 240, background: bg, color: fg, borderRight: '1px solid var(--border-light)', height: '100%', display: 'flex', flexDirection: 'column', padding: 16, boxSizing: 'border-box' }}>
      <div style={{ fontWeight: 800, fontSize: 18, marginBottom: 24, color: accent }}>{title}</div>
      {items.map((i) => (
        <NavLink key={i.to} to={i.to} end={i.end} onClick={() => setOpen(false)}
          style={({ isActive }) => ({ padding: '10px 12px', borderRadius: 10, marginBottom: 4, textDecoration: 'none', fontWeight: 700, fontSize: 14, color: isActive ? '#fff' : fg, background: isActive ? accent : 'transparent', display: 'flex', gap: 10, alignItems: 'center' })}>
          {i.icon}{i.label}
        </NavLink>))}
      <div style={{ flex: 1 }} />
      <button onClick={async () => { await logout(); navigate('/login'); }} style={{ background: 'none', border: 'none', color: fg, cursor: 'pointer', display: 'flex', gap: 8, padding: 10, fontWeight: 700 }}><LogOut size={16} /> Sign out</button>
    </nav>
  );
  return (
    <div style={{ display: 'flex', height: '100vh', background: dark ? '#05070D' : 'var(--bg-light)', color: 'var(--text-light)',
      ...(dark ? { '--surface': '#0F1420', '--bg-light': '#05070D', '--text-light': '#F3F4F6', '--muted-light': '#9CA3AF', '--border-light': '#1F2937' } : {}) }}>
      {!mobile && side}
      {mobile && open && <div style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex' }}>{side}<div style={{ flex: 1, background: 'rgba(0,0,0,.5)' }} onClick={() => setOpen(false)} /></div>}
      <main style={{ flex: 1, overflowY: 'auto' }}>
        {mobile && <button aria-label="Menu" onClick={() => setOpen(!open)} style={{ margin: 12, background: 'none', border: 'none', color: 'inherit' }}>{open ? <X /> : <Menu />}</button>}
        <Outlet />
      </main>
    </div>
  );
}
