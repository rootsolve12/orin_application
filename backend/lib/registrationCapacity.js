const { FieldValue } = require('firebase-admin/firestore');
const deadlineMillis = require('./deadline');
const { addNotification } = require('./notifications');

function registrationOpen(event) {
  return ['Active', 'Published'].includes(event.status) && !event.registrationsClosedAt &&
    deadlineMillis(event.registrationDeadline) > Date.now();
}

async function changeSeat(tx, event, eventData, entry, nextStatus) {
  const hadSeat = entry.get('seatReserved') !== false;
  const needsSeat = ['Pending', 'Approved'].includes(nextStatus);
  if (hadSeat === needsSeat) return true;
  const capacity = Number(eventData.maxCapacity ?? 0);
  const count = eventData.registeredCount ?? 0;
  if (!Number.isSafeInteger(capacity) || capacity < 0 || !Number.isSafeInteger(count) || count < 0) return false;

  if (needsSeat) {
    if (capacity && count >= capacity) return false;
    tx.update(event, { registeredCount: count + 1 });
    return true;
  }

  const remaining = Math.max(0, count - 1);
  if (eventData.waitlistEnabled === true && registrationOpen(eventData) && (!capacity || remaining < capacity)) {
    const queue = await tx.get(event.collection('registrations')
      .where('status', '==', 'Waitlisted').orderBy('waitlistedAt').limit(2));
    const first = queue.docs.find(candidate => candidate.id !== entry.id);
    if (first) {
      const now = FieldValue.serverTimestamp();
      tx.update(first.ref, { status: 'Pending', seatReserved: true, updatedAt: now });
      tx.create(first.ref.collection('decisions').doc(), {
        action: 'waitlist-promotion', previousStatus: 'Waitlisted', status: 'Pending', decidedAt: now,
      });
      addNotification(tx, event.firestore, first.id, {
        title: 'A seat became available', message: 'Your registration is now pending organizer approval.',
        eventId: event.id,
      });
      tx.update(event, { registeredCount: remaining + 1 });
      return true;
    }
  }
  tx.update(event, { registeredCount: remaining });
  return true;
}

module.exports = { registrationOpen, changeSeat };
