const deadlineMillis = require('./deadline');

const labels = Object.freeze({
  draft: 'Draft',
  pending_approval: 'Pending Approval',
  published: 'Published',
  registration_closed: 'Registration Closed',
  in_progress: 'In Progress',
  completed: 'Completed',
  archived: 'Archived',
});

function lifecycleOf(event) {
  if (Object.hasOwn(labels, event.lifecycleStatus)) return event.lifecycleStatus;
  if (['Active', 'Paused'].includes(event.status)) return 'published';
  return Object.keys(labels).find(state => labels[state] === event.status) ?? 'draft';
}

function lifecycleFields(state) {
  return { lifecycleStatus: state, status: labels[state] };
}

function publicationIssues(event, now) {
  const issues = [];
  if (typeof event.title !== 'string' || !event.title.trim()) issues.push('Enter an event title.');
  const about = event.aboutText ?? event.description;
  if (typeof about !== 'string' || !about.trim()) issues.push('Describe the event.');
  const start = deadlineMillis(event.date);
  const end = deadlineMillis(event.endDate || event.date);
  const registrationDeadline = deadlineMillis(event.registrationDeadline);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || end <= now) {
    issues.push('Enter a valid schedule that ends in the future.');
  }
  if (!Number.isFinite(registrationDeadline) || registrationDeadline <= now || registrationDeadline > start) {
    issues.push('Set a future registration deadline on or before the event start date.');
  }
  const capacity = Number(event.maxCapacity ?? 0);
  if (!Number.isSafeInteger(capacity) || capacity < 0 || capacity < (event.registeredCount ?? 0) && capacity !== 0) {
    issues.push('Capacity must be a whole number that accommodates existing registrations.');
  }
  if (!['Online', 'Offline', 'Hybrid'].includes(event.mode)) issues.push('Choose an event format.');
  if (['Offline', 'Hybrid'].includes(event.mode) && (typeof event.location !== 'string' || !event.location.trim())) {
    issues.push('Add the city or venue for in-person attendance.');
  }
  if (event.isTeamEvent) {
    const minimum = Number(event.minTeamSize);
    const maximum = Number(event.maxTeamSize);
    if (!Number.isInteger(minimum) || !Number.isInteger(maximum) || minimum < 1 || maximum < minimum || maximum > 20) {
      issues.push('Team sizes must be between 1 and 20, with the minimum below or equal to the maximum.');
    }
  }
  return issues;
}

module.exports = { labels, lifecycleOf, lifecycleFields, publicationIssues };
