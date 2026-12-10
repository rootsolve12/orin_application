export function SkeletonBlock({ width = '100%', height = 16, radius = 8, style = {} }) {
  return (
    <div
      className="orin-skeleton"
      style={{
        width,
        height,
        borderRadius: radius,
        ...style,
      }}
    />
  );
}

export function SkeletonCardGrid({ count = 3 }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '20px' }}>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border-light)',
            borderRadius: '16px',
            overflow: 'hidden',
          }}
        >
          <SkeletonBlock height={140} radius={0} />
          <div style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <SkeletonBlock width="40%" height={12} />
            <SkeletonBlock width="85%" height={20} />
            <SkeletonBlock width="100%" height={14} />
            <SkeletonBlock width="65%" height={14} />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px' }}>
              <SkeletonBlock width="30%" height={16} />
              <SkeletonBlock width="28%" height={16} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function SkeletonList({ count = 4 }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border-light)',
            borderRadius: '14px',
            padding: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <SkeletonBlock width={44} height={44} radius={12} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <SkeletonBlock width="55%" height={16} />
            <SkeletonBlock width="35%" height={12} />
          </div>
          <SkeletonBlock width={80} height={26} radius={999} />
        </div>
      ))}
    </div>
  );
}
