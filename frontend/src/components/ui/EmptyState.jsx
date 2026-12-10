export default function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
  compact = false,
}) {
  return (
    <div
      style={{
        background: 'var(--surface)',
        border: '1px dashed var(--border-light)',
        borderRadius: '18px',
        padding: compact ? '28px 20px' : '48px 24px',
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '10px',
        width: '100%',
      }}
    >
      {Icon && (
        <div
          style={{
            width: compact ? 44 : 56,
            height: compact ? 44 : 56,
            borderRadius: '14px',
            background: 'var(--primary-light)',
            color: 'var(--primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '4px',
          }}
        >
          <Icon size={compact ? 22 : 26} />
        </div>
      )}
      <h3 style={{ fontSize: compact ? '15px' : '18px', fontWeight: 800, color: 'var(--text-light)', margin: 0 }}>
        {title}
      </h3>
      {description && (
        <p style={{ fontSize: '13px', color: 'var(--muted-light)', maxWidth: '420px', lineHeight: 1.55, margin: 0 }}>
          {description}
        </p>
      )}
      {(actionLabel || secondaryLabel) && (
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '8px' }}>
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="btn-primary"
              style={{ padding: '10px 18px', borderRadius: '10px', fontSize: '13px', fontWeight: 700 }}
            >
              {actionLabel}
            </button>
          )}
          {secondaryLabel && onSecondary && (
            <button
              type="button"
              onClick={onSecondary}
              style={{
                padding: '10px 18px',
                borderRadius: '10px',
                fontSize: '13px',
                fontWeight: 700,
                background: 'var(--bg-light)',
                color: 'var(--text-light)',
                border: '1px solid var(--border-light)',
                cursor: 'pointer',
              }}
            >
              {secondaryLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
