function isEventOrganizer(eventData, uid) {
  if (!eventData || !uid) return false;
  if (eventData.organizerId === uid) return true;
  return Array.isArray(eventData.coOrganizerIds) && eventData.coOrganizerIds.includes(uid);
}

function resolveRoundName(round) {
  if (typeof round === 'string') return round;
  if (round && typeof round === 'object') return String(round.name || round.title || '');
  return '';
}

function resolveRoundType(round) {
  if (round && typeof round === 'object' && typeof round.type === 'string') return round.type;
  const name = resolveRoundName(round).toLowerCase();
  if (name.includes('submit') || name.includes('submission') || name.includes('project')) return 'Submission';
  if (name.includes('quiz') || name.includes('assess')) return 'Quiz';
  if (name.includes('interview') || name.includes('pitch')) return 'Interview';
  if (name.includes('result') || name.includes('winner')) return 'Results';
  if (name.includes('cert')) return 'Certification';
  return 'General';
}

module.exports = { isEventOrganizer, resolveRoundName, resolveRoundType };
