function deadlineMillis(value) {
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (typeof value !== 'string') return NaN;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const start = Date.parse(value);
    return Number.isFinite(start) && new Date(start).toISOString().slice(0, 10) === value
      ? start + 86_400_000 : NaN;
  }
  return /(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? Date.parse(value) : NaN;
}

module.exports = deadlineMillis;
