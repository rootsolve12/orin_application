function renderInline(text, keyPrefix) {
  const parts = [];
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match;
  let idx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(<strong key={`${keyPrefix}-b-${idx++}`} style={{ color: 'var(--text-light)', fontWeight: 700 }}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(<em key={`${keyPrefix}-i-${idx++}`}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`${keyPrefix}-c-${idx++}`}
          style={{
            background: 'var(--bg-light)',
            border: '1px solid var(--border-light)',
            padding: '2px 6px',
            borderRadius: '6px',
            fontSize: '0.9em',
            fontFamily: 'monospace',
          }}
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const [, label, rawUrl] = linkMatch;
        let safeHref = null;
        try {
          const parsed = new URL(rawUrl, window.location.origin);
          if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            safeHref = parsed.href;
          }
        } catch {
          safeHref = null;
        }
        if (safeHref) {
          parts.push(
            <a
              key={`${keyPrefix}-a-${idx++}`}
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'underline' }}
            >
              {label}
            </a>
          );
        } else {
          parts.push(label);
        }
      }
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

export default function MarkdownRenderer({ content, style = {} }) {
  if (!content || typeof content !== 'string') return null;
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let listItems = [];
  let listOrdered = false;

  const flushList = (key) => {
    if (!listItems.length) return;
    const Tag = listOrdered ? 'ol' : 'ul';
    blocks.push(
      <Tag key={`list-${key}`} style={{ paddingLeft: '22px', margin: '8px 0 14px', display: 'flex', flexDirection: 'column', gap: '6px', lineHeight: 1.65 }}>
        {listItems.map((item, i) => (
          <li key={i}>{renderInline(item, `li-${key}-${i}`)}</li>
        ))}
      </Tag>
    );
    listItems = [];
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(index);
      return;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushList(index);
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const sizes = { 1: '22px', 2: '18px', 3: '15px' };
      blocks.push(
        <div
          key={`h-${index}`}
          style={{
            fontSize: sizes[level],
            fontWeight: 800,
            color: 'var(--text-light)',
            marginTop: index === 0 ? 0 : '18px',
            marginBottom: '8px',
            lineHeight: 1.3,
          }}
        >
          {renderInline(text, `h-${index}`)}
        </div>
      );
      return;
    }

    if (/^---+$/.test(line)) {
      flushList(index);
      blocks.push(<hr key={`hr-${index}`} style={{ border: 'none', borderTop: '1px solid var(--border-light)', margin: '14px 0' }} />);
      return;
    }

    const bulletMatch = line.match(/^[-*]\s+(.+)$/);
    if (bulletMatch) {
      if (listItems.length && listOrdered) flushList(index);
      listOrdered = false;
      listItems.push(bulletMatch[1]);
      return;
    }

    const orderedMatch = line.match(/^\d+\.\s+(.+)$/);
    if (orderedMatch) {
      if (listItems.length && !listOrdered) flushList(index);
      listOrdered = true;
      listItems.push(orderedMatch[1]);
      return;
    }

    const quoteMatch = line.match(/^>\s+(.+)$/);
    if (quoteMatch) {
      flushList(index);
      blocks.push(
        <blockquote
          key={`q-${index}`}
          style={{
            borderLeft: '3px solid var(--primary)',
            padding: '8px 14px',
            margin: '10px 0',
            background: 'var(--bg-light)',
            borderRadius: '0 8px 8px 0',
            color: 'var(--text-light)',
          }}
        >
          {renderInline(quoteMatch[1], `q-${index}`)}
        </blockquote>
      );
      return;
    }

    flushList(index);
    blocks.push(
      <p key={`p-${index}`} style={{ margin: '0 0 10px', lineHeight: 1.7 }}>
        {renderInline(line, `p-${index}`)}
      </p>
    );
  });

  flushList('end');

  return (
    <div style={{ color: 'var(--muted-light)', fontSize: '15px', ...style }}>
      {blocks}
    </div>
  );
}
