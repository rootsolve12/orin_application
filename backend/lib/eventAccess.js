function canOperateEvent(snapshot, actor) {
  if (snapshot.get('organizerId') === actor.uid) return true;
  return actor.role === 'organizer' && typeof actor.verifiedInstitution === 'string' &&
    Boolean(actor.verifiedInstitution) && actor.verifiedInstitution === snapshot.get('institutionScope') &&
    (snapshot.get('collaboratorIds') ?? []).includes(actor.uid);
}

module.exports = { canOperateEvent };
