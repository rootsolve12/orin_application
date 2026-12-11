import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { normalizeStatus } from '../../firebase/firestore';

/* ───── Status badges: one color per state, used everywhere ───── */
const STATUS_STYLE = {
  draft: { bg: 'rgba(107,114,128,.15)', fg: '#6B7280', label: 'Draft' },
  pending_approval: { bg: 'rgba(245,158,11,.15)', fg: '#D97706', label: 'Pending approval' },
  published: { bg: 'rgba(59,130,246,.15)', fg: '#2563EB', label: 'Published' },
  registration_closed: { bg: 'rgba(59,130,246,.10)', fg: '#3B82F6', label: 'Registration closed' },
  in_progress: { bg: 'rgba(139,92,246,.15)', fg: 'var(--primary)', label: 'In progress' },
  completed: { bg: 'rgba(16,185,129,.15)', fg: '#059669', label: 'Completed' },
  archived: { bg: 'rgba(156,163,175,.15)', fg: '#9CA3AF', label: 'Archived' },
  rejected: { bg: 'rgba(239,68,68,.15)', fg: '#DC2626', label: 'Rejected' },
  flagged: { bg: 'rgba(239,68,68,.15)', fg: '#DC2626', label: 'Flagged' },
  approved: { bg: 'rgba(16,185,129,.15)', fg: '#059669', label: 'Approved' },
  pending: { bg: 'rgba(245,158,11,.15)', fg: '#D97706', label: 'Pending' },
  waitlisted: { bg: 'rgba(245,158,11,.15)', fg: '#D97706', label: 'Waitlisted' },
  suspended: { bg: 'rgba(239,68,68,.15)', fg: '#DC2626', label: 'Suspended' },
};

export function StatusBadge({ status, lifecycle = true }) {
  const key = lifecycle ? normalizeStatus(status) : String(status || '').toLowerCase().replace(/\s+/g, '_');
  const st = STATUS_STYLE[key] || STATUS_STYLE.draft;
  return (
    <span style={{ background: st.bg, color: st.fg, padding: '4px 10px', borderRadius: 999, fontSize: 12, fontWeight: 800, whiteSpace: 'nowrap' }}>
      {st.label}
    </span>
  );
}

/* ───── Markdown renderer: no raw ** or ## ever reaches a reader ───── */
export function Markdown({ children, style }) {
  if (!children) return null;
  return (
    <div className="orin-md" style={{ lineHeight: 1.75, color: 'var(--muted-light)', fontSize: 15, wordBreak: 'break-word', ...style }}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ a: (p) => <a {...p} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary)' }} /> }}>
        {String(children)}
      </ReactMarkdown>
    </div>
  );
}

/* ───── Hook ───── */
export function useIsMobile(bp = 768) {
  const [m, setM] = useState(typeof window !== 'undefined' && window.innerWidth <= bp);
  useEffect(() => {
    const f = () => setM(window.innerWidth <= bp);
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, [bp]);
  return m;
}

/* ───── Loading / empty states ───── */
export function Skeleton({ height = 72, count = 3 }) {
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} style={{ height, borderRadius: 16, background: 'linear-gradient(90deg,var(--surface),var(--border-light),var(--surface))', backgroundSize: '200% 100%', animation: 'orin-shimmer 1.4s infinite' }} />
      ))}
      <style>{'@keyframes orin-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}'}</style>
    </div>
  );
}

export function EmptyState({ icon, title, hint, action }) {
  return (
    <div style={{ padding: 32, background: 'var(--surface)', borderRadius: 16, border: '1px dashed var(--border-light)', textAlign: 'center' }}>
      <div style={{ marginBottom: 12, color: 'var(--muted-light)', display: 'flex', justifyContent: 'center' }}>{icon}</div>
      <h4 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-light)', margin: '0 0 4px' }}>{title}</h4>
      {hint && <p style={{ fontSize: 13, color: 'var(--muted-light)', margin: 0 }}>{hint}</p>}
      {action && <div style={{ marginTop: 16 }}>{action}</div>}
    </div>
  );
}

/* ───── Shared page template: header → stats bar → tabs → panel ───── */
export function PageTemplate({ title, subtitle, badges, actions, stats, tabs, activeTab, onTab, children, accent = 'var(--primary)' }) {
  const mobile = useIsMobile();
  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: mobile ? '16px 16px 80px' : '24px 24px 80px', color: 'var(--text-light)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
        <div style={{ minWidth: 0 }}>
          <h1 style={{ fontSize: mobile ? 24 : 32, fontWeight: 800, letterSpacing: '-0.5px', margin: 0 }}>{title}</h1>
          {(badges || subtitle) && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
              {badges}
              {subtitle && <span style={{ color: 'var(--muted-light)', fontSize: 14 }}>{subtitle}</span>}
            </div>
          )}
        </div>
        {actions && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{actions}</div>}
      </div>

      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(stats.length, mobile ? 2 : 4)},1fr)`, gap: 12, marginBottom: 24 }}>
          {stats.map((s) => (
            <div key={s.label} style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 16, padding: 16, borderTop: `3px solid ${accent}` }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted-light)', textTransform: 'uppercase', letterSpacing: .5 }}>{s.label}</div>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>{s.value}</div>
              {s.hint && <div style={{ fontSize: 12, color: 'var(--muted-light)' }}>{s.hint}</div>}
            </div>
          ))}
        </div>
      )}

      {tabs && (
        <div role="tablist" style={{ display: 'flex', gap: 4, overflowX: 'auto', borderBottom: '1px solid var(--border-light)', marginBottom: 24 }}>
          {tabs.map((t) => {
            const id = t.id || t; const label = t.label || t;
            return (
              <button key={id} role="tab" aria-selected={activeTab === id} onClick={() => onTab(id)}
                style={{ padding: '12px 16px', background: 'none', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', fontWeight: 700, fontSize: 14,
                  color: activeTab === id ? accent : 'var(--muted-light)', borderBottom: `3px solid ${activeTab === id ? accent : 'transparent'}` }}>
                {label}
              </button>
            );
          })}
        </div>
      )}
      <div>{children}</div>
    </div>
  );
}

/* ───── Table that collapses into stacked cards under 768px ───── */
export function ResponsiveTable({ columns, rows, rowKey = 'id', empty }) {
  const mobile = useIsMobile();
  if (!rows.length) return empty || null;
  if (mobile) {
    return (
      <div style={{ display: 'grid', gap: 12 }}>
        {rows.map((r) => (
          <div key={r[rowKey]} style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 16, padding: 16, display: 'grid', gap: 8 }}>
            {columns.map((c) => (
              <div key={c.key} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14 }}>
                <span style={{ color: 'var(--muted-light)', fontWeight: 700 }}>{c.label}</span>
                <span style={{ textAlign: 'right', minWidth: 0 }}>{c.render ? c.render(r) : r[c.key]}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  }
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border-light)', borderRadius: 16, overflow: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead>
          <tr>{columns.map((c) => <th key={c.key} style={{ textAlign: 'left', padding: '12px 16px', color: 'var(--muted-light)', fontSize: 12, textTransform: 'uppercase', borderBottom: '1px solid var(--border-light)' }}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[rowKey]}>{columns.map((c) => <td key={c.key} style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-light)' }}>{c.render ? c.render(r) : r[c.key]}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const btn = (variant = 'ghost') => ({
  padding: '8px 16px', borderRadius: 12, fontWeight: 700, fontSize: 13, cursor: 'pointer',
  border: variant === 'ghost' ? '1px solid var(--border-light)' : 'none',
  background: variant === 'primary' ? 'var(--primary)' : variant === 'danger' ? '#DC2626' : 'var(--surface)',
  color: variant === 'ghost' ? 'var(--text-light)' : '#fff',
});
