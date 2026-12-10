const { randomUUID } = require('node:crypto');
const { getApps, initializeApp } = require('firebase-admin/app');
const { Timestamp, FieldValue, getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');

const retryable = new Set([
  'messaging/server-unavailable', 'messaging/internal-error',
  'messaging/quota-exceeded', 'messaging/message-rate-exceeded', 'messaging/device-message-rate-exceeded',
]);
const invalid = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token']);

async function deliverPushBatch(db, messaging) {
  const jobs = await db.collection('pushOutbox').where('deliverAfter', '<=', Timestamp.now()).limit(20).get();
  const results = await Promise.allSettled(jobs.docs.map(async snapshot => {
    const ref = snapshot.ref;
    const lease = randomUUID();
    const job = await db.runTransaction(async tx => {
      const latest = await tx.get(ref);
      if (!latest.exists || latest.get('deliverAfter').toMillis() > Date.now()) return null;
      const attempts = latest.get('attempts') + 1;
      if (attempts > 4) {
        tx.update(ref, {
          failedAt: FieldValue.serverTimestamp(),
          deliverAfter: FieldValue.delete(),
          lease: FieldValue.delete(),
        });
        return null;
      }
      tx.update(ref, { lease, attempts, deliverAfter: Timestamp.fromMillis(Date.now() + 120_000) });
      return { uid: latest.get('uid'), attempts };
    });
    if (!job) return;

    let retry = false;
    try {
      const devices = await db.collection('pushDevices').where('uid', '==', job.uid).limit(10).get();
      if (!devices.empty) {
        const sent = await messaging.sendEachForMulticast({
          tokens: devices.docs.map(device => device.get('token')),
          notification: { title: 'ORIN', body: 'You have a new update in Activity.' },
          android: { notification: { channelId: 'orin_activity', tag: ref.id } },
        });
        retry = sent.responses.some(response => retryable.has(response.error?.code));
        await Promise.all(sent.responses.map((response, index) => {
          if (!invalid.has(response.error?.code)) return;
          const device = devices.docs[index];
          return device.ref.delete({ lastUpdateTime: device.updateTime }).catch(error => {
            if (error.code !== 5 && error.code !== 9) throw error;
          });
        }));
      }
    } catch (error) {
      retry = true;
      console.error('ORIN push delivery failed', { code: error.code ?? 'unknown' });
    }

    await db.runTransaction(async tx => {
      const latest = await tx.get(ref);
      if (!latest.exists || latest.get('lease') !== lease) return;
      if (!retry) {
        tx.delete(ref);
      } else {
        tx.update(ref, {
          lease: FieldValue.delete(),
          deliverAfter: Timestamp.fromMillis(Date.now() + 30_000 * 2 ** job.attempts),
        });
      }
    });
  }));
  for (const result of results) {
    if (result.status === 'rejected') console.error('ORIN push worker job failed', { code: result.reason?.code ?? 'unknown' });
  }
}

function startPushWorker() {
  if (process.env.ORIN_PUSH_ENABLED !== 'true' || process.env.FIRESTORE_EMULATOR_HOST) return () => {};
  const app = getApps()[0] ?? initializeApp();
  const db = getFirestore(app);
  const messaging = getMessaging(app);
  let pending = null;
  const interval = setInterval(() => {
    if (!pending) {
      pending = deliverPushBatch(db, messaging)
        .catch(error => console.error('ORIN push worker failed', { code: error.code ?? 'unknown' }))
        .finally(() => { pending = null; });
    }
  }, 20_000);
  interval.unref();
  return async () => { clearInterval(interval); await pending; };
}

module.exports = { deliverPushBatch, startPushWorker };
