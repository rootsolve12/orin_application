export function toMillis(value) {
  if (!value) return NaN;
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (typeof value.toDate === 'function') return value.toDate().getTime();
  if (typeof value.seconds === 'number') return value.seconds * 1000;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    // Date-only values end at end of day UTC
    return Date.parse(`${value.trim()}T23:59:59Z`);
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export function formatShortDate(value) {
  const ms = toMillis(value);
  if (!Number.isFinite(ms)) return 'TBD';
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatCountdown(value) {
  const ms = toMillis(value);
  if (!Number.isFinite(ms)) return null;
  const diff = ms - Date.now();
  if (diff <= 0) return 'Ended';
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  if (days > 0) return `${days}d ${hours}h left`;
  const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  if (hours > 0) return `${hours}h ${mins}m left`;
  return `${Math.max(1, mins)}m left`;
}

export function daysLeftNumber(value) {
  const ms = toMillis(value);
  if (!Number.isFinite(ms)) return null;
  const diff = ms - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

export function inferRoundType(name) {
  const lower = String(name || '').toLowerCase();
  if (lower.includes('submit') || lower.includes('submission') || lower.includes('project') || lower.includes('prototype')) return 'Submission';
  if (lower.includes('quiz') || lower.includes('assess') || lower.includes('test')) return 'Quiz';
  if (lower.includes('interview') || lower.includes('pitch') || lower.includes('presentation')) return 'Interview';
  if (lower.includes('review') || lower.includes('judge') || lower.includes('shortlist')) return 'Review';
  if (lower.includes('result') || lower.includes('winner')) return 'Results';
  if (lower.includes('cert')) return 'Certification';
  if (lower.includes('regist') || lower.includes('screen')) return 'Registration';
  return 'General';
}

export function normalizeRounds(rawRounds, subcollectionRounds = []) {
  const source = Array.isArray(subcollectionRounds) && subcollectionRounds.length > 0
    ? [...subcollectionRounds].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    : Array.isArray(rawRounds)
      ? rawRounds
      : [];

  return source
    .map((item, idx) => {
      if (typeof item === 'string') {
        const name = item.trim();
        if (!name) return null;
        return {
          id: `round-${idx + 1}`,
          name,
          type: inferRoundType(name),
          startDate: '',
          endDate: '',
          instructions: '',
          cutoffCount: null,
          quizUrl: '',
          meetingUrl: '',
          order: idx,
        };
      }
      if (item && typeof item === 'object') {
        const name = String(item.name || item.title || `Round ${idx + 1}`).trim();
        return {
          id: item.id || `round-${idx + 1}`,
          name,
          type: item.type || inferRoundType(name),
          startDate: item.startDate || item.date || '',
          endDate: item.endDate || item.deadline || '',
          instructions: item.instructions || item.description || '',
          cutoffCount: item.cutoffCount ?? null,
          quizUrl: item.quizUrl || '',
          meetingUrl: item.meetingUrl || '',
          order: item.order ?? idx,
        };
      }
      return null;
    })
    .filter(Boolean);
}

export function deriveEventDisplayStatus(event) {
  const raw = String(event?.status || 'Draft');
  const lower = raw.toLowerCase();
  if (['draft', 'paused', 'completed', 'archived'].includes(lower)) return raw;
  const startMs = toMillis(event?.date);
  const endMs = toMillis(event?.endDate || event?.date);
  const regMs = toMillis(event?.registrationDeadline);
  const now = Date.now();
  if (Number.isFinite(endMs) && endMs < now) return 'Closed';
  if (Number.isFinite(startMs) && startMs <= now && (!Number.isFinite(endMs) || endMs >= now)) return 'Live';
  if (Number.isFinite(regMs) && regMs <= now && (!Number.isFinite(startMs) || startMs > now)) return 'Registration Closed';
  if (['published', 'active'].includes(lower)) return 'Upcoming';
  return raw;
}
