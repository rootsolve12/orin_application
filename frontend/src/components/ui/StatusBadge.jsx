const STATUS_STYLES = {
  // Event statuses
  draft: { bg: 'rgba(100, 116, 139, 0.14)', color: '#475569', border: 'rgba(100, 116, 139, 0.28)', label: 'Draft' },
  published: { bg: 'rgba(16, 185, 129, 0.14)', color: '#047857', border: 'rgba(16, 185, 129, 0.28)', label: 'Published' },
  active: { bg: 'rgba(16, 185, 129, 0.14)', color: '#047857', border: 'rgba(16, 185, 129, 0.28)', label: 'Live' },
  live: { bg: 'rgba(16, 185, 129, 0.14)', color: '#047857', border: 'rgba(16, 185, 129, 0.28)', label: 'Live' },
  upcoming: { bg: 'rgba(59, 130, 246, 0.14)', color: '#1D4ED8', border: 'rgba(59, 130, 246, 0.28)', label: 'Upcoming' },
  'in progress': { bg: 'rgba(109, 40, 217, 0.14)', color: '#6D28D9', border: 'rgba(109, 40, 217, 0.28)', label: 'In Progress' },
  'registration closed': { bg: 'rgba(245, 158, 11, 0.15)', color: '#B45309', border: 'rgba(245, 158, 11, 0.3)', label: 'Registration Closed' },
  paused: { bg: 'rgba(245, 158, 11, 0.15)', color: '#B45309', border: 'rgba(245, 158, 11, 0.3)', label: 'Paused' },
  completed: { bg: 'rgba(14, 116, 144, 0.14)', color: '#0E7490', border: 'rgba(14, 116, 144, 0.28)', label: 'Completed' },
  archived: { bg: 'rgba(100, 116, 139, 0.14)', color: '#475569', border: 'rgba(100, 116, 139, 0.28)', label: 'Archived' },
  closed: { bg: 'rgba(239, 68, 68, 0.14)', color: '#B91C1C', border: 'rgba(239, 68, 68, 0.28)', label: 'Closed' },

  // Registration & Request statuses
  pending: { bg: 'rgba(245, 158, 11, 0.15)', color: '#B45309', border: 'rgba(245, 158, 11, 0.3)', label: 'Pending' },
  approved: { bg: 'rgba(16, 185, 129, 0.14)', color: '#047857', border: 'rgba(16, 185, 129, 0.28)', label: 'Approved' },
  shortlisted: { bg: 'rgba(16, 185, 129, 0.14)', color: '#047857', border: 'rgba(16, 185, 129, 0.28)', label: 'Shortlisted' },
  waitlisted: { bg: 'rgba(99, 102, 241, 0.14)', color: '#4338CA', border: 'rgba(99, 102, 241, 0.28)', label: 'Waitlisted' },
  rejected: { bg: 'rgba(239, 68, 68, 0.14)', color: '#B91C1C', border: 'rgba(239, 68, 68, 0.28)', label: 'Rejected' },
  cancelled: { bg: 'rgba(100, 116, 139, 0.14)', color: '#475569', border: 'rgba(100, 116, 139, 0.28)', label: 'Cancelled' },
  submitted: { bg: 'rgba(109, 40, 217, 0.14)', color: '#6D28D9', border: 'rgba(109, 40, 217, 0.28)', label: 'Submitted' },
  evaluated: { bg: 'rgba(14, 116, 144, 0.14)', color: '#0E7490', border: 'rgba(14, 116, 144, 0.28)', label: 'Evaluated' },
  open: { bg: 'rgba(59, 130, 246, 0.14)', color: '#1D4ED8', border: 'rgba(59, 130, 246, 0.28)', label: 'Open' },
  suspended: { bg: 'rgba(239, 68, 68, 0.14)', color: '#B91C1C', border: 'rgba(239, 68, 68, 0.28)', label: 'Suspended' },
  flagged: { bg: 'rgba(239, 68, 68, 0.14)', color: '#B91C1C', border: 'rgba(239, 68, 68, 0.28)', label: 'Flagged' },
  dismissed: { bg: 'rgba(100, 116, 139, 0.14)', color: '#475569', border: 'rgba(100, 116, 139, 0.28)', label: 'Dismissed' },
};

export default function StatusBadge({ status, label, size = 'sm', style = {} }) {
  const key = String(status || 'pending').trim().toLowerCase();
  const token = STATUS_STYLES[key] || {
    bg: 'rgba(100, 116, 139, 0.12)',
    color: '#475569',
    border: 'rgba(100, 116, 139, 0.24)',
    label: status || 'Unknown',
  };

  const pad = size === 'md' ? '5px 12px' : '3px 9px';
  const fontSize = size === 'md' ? '12px' : '11px';

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        padding: pad,
        borderRadius: '999px',
        fontSize,
        fontWeight: 700,
        letterSpacing: '0.2px',
        background: token.bg,
        color: token.color,
        border: `1px solid ${token.border}`,
        whiteSpace: 'nowrap',
        lineHeight: 1.3,
        ...style,
      }}
    >
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: token.color, flexShrink: 0 }} />
      {label || token.label}
    </span>
  );
}
