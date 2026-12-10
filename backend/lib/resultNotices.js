const { getApps, initializeApp } = require('firebase-admin/app');
const { FieldPath, FieldValue, getFirestore } = require('firebase-admin/firestore');
const { addNotification } = require('./notifications');
const { useLocalFirebase } = require('./localFirebase');
const { deliverRoundNotices } = require('./roundNotices');

const pageSize = 100;

async function deliverResultNotices(db) {
  const jobs = await db.collection('resultNoticeJobs').orderBy('createdAt').limit(5).get();
  for (const job of jobs.docs) {
    await db.runTransaction(async tx => {
      const latest = await tx.get(job.ref);
      if (!latest.exists) return;
      let results = db.collection('events').doc(job.id).collection('results').orderBy(FieldPath.documentId()).limit(pageSize);
      const cursor = latest.get('cursor');
      if (cursor) results = results.startAfter(cursor);
      const page = await tx.get(results);
      for (const result of page.docs) {
        addNotification(tx, db, result.id, {
          title: 'Results published',
          message: 'Your result is ready in your competition journey.',
          eventId: job.id,
        });
      }
      if (page.size < pageSize) tx.delete(job.ref);
      else tx.update(job.ref, { cursor: page.docs.at(-1).id, updatedAt: FieldValue.serverTimestamp() });
    });
  }
}

function startActivityNotices() {
  if (process.env.FIRESTORE_EMULATOR_HOST && !useLocalFirebase()) return () => {};
  const app = getApps()[0] ?? initializeApp();
  const db = getFirestore(app);
  let pending;
  const interval = setInterval(() => {
    if (!pending) {
      pending = Promise.allSettled([deliverResultNotices(db), deliverRoundNotices(db)])
        .then(results => {
          for (const result of results) {
            if (result.status === 'rejected') console.error('ORIN notification delivery failed', { code: result.reason?.code ?? 'unknown' });
          }
        })
        .finally(() => { pending = null; });
    }
  }, 30_000);
  interval.unref();
  return async () => { clearInterval(interval); await pending; };
}

module.exports = { deliverResultNotices, startActivityNotices };
