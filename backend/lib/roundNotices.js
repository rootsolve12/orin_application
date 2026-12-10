const { FieldPath, FieldValue, Timestamp } = require('firebase-admin/firestore');
const deadlineMillis = require('./deadline');
const { addNotification } = require('./notifications');

const pageSize = 100;
const retryDelay = 5 * 60_000;

function scheduleRoundNotices(tx, db, eventId, rounds, now) {
  for (const round of rounds) {
    const starts = deadlineMillis(round.get('startsAt'));
    const ends = deadlineMillis(round.get('endsAt'));
    for (const [kind, time] of [['opens', starts], ['deadline', Math.max(now, ends - 86_400_000)]]) {
      if (ends <= now) continue;
      tx.create(db.collection('roundNoticeJobs').doc(`${eventId}~${round.id}~${kind}`), {
        eventId, roundId: round.id, kind, deliverAt: Timestamp.fromMillis(time),
      });
    }
  }
}

async function deliverRoundNotices(db, now = Date.now()) {
  const jobs = await db.collection('roundNoticeJobs').where('deliverAt', '<=', Timestamp.fromMillis(now))
    .orderBy('deliverAt').limit(10).get();
  for (const job of jobs.docs) {
    await db.runTransaction(async tx => {
      const latest = await tx.get(job.ref);
      if (!latest.exists || latest.get('deliverAt').toMillis() > now) return;
      const { eventId, roundId, kind, cursor } = latest.data();
      const event = db.collection('events').doc(eventId);
      const [eventDoc, round] = await tx.getAll(event, event.collection('rounds').doc(roundId));
      const status = eventDoc.get('status');
      if (!round.exists || !['Active', 'Published', 'Paused'].includes(status) || !(deadlineMillis(round.get('endsAt')) > now)) {
        tx.delete(job.ref);
        return;
      }
      const active = eventDoc.get('currentRoundIndex') ?? 0;
      const position = round.get('position');
      if (active > position) {
        tx.delete(job.ref);
        return;
      }
      if (status === 'Paused' || (kind === 'opens' && active < position)) {
        tx.update(job.ref, { deliverAt: Timestamp.fromMillis(now + retryDelay) });
        return;
      }

      let entries = event.collection('registrations').where('status', '==', 'Approved')
        .orderBy(FieldPath.documentId()).limit(pageSize);
      if (cursor) entries = entries.startAfter(cursor);
      const page = await tx.get(entries);
      for (const entry of page.docs) {
        const name = round.get('name');
        addNotification(tx, db, entry.id, {
          eventId, roundId,
          title: kind === 'opens' ? 'Competition round opened' : 'Competition deadline approaching',
          message: kind === 'opens'
            ? `${name} is open. Visit your competition journey for details.`
            : `${name} ends within 24 hours. Check your competition journey for the deadline.`,
        });
      }
      if (page.size < pageSize) tx.delete(job.ref);
      else tx.update(job.ref, { cursor: page.docs.at(-1).id, updatedAt: FieldValue.serverTimestamp() });
    });
  }
}

module.exports = { scheduleRoundNotices, deliverRoundNotices };
