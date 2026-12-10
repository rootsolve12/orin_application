const { FieldValue } = require('firebase-admin/firestore');

function addNotification(tx, db, uid, payload) {
  const notice = db.collection('users').doc(uid).collection('notifications').doc();
  tx.create(notice, { ...payload, read: false, createdAt: FieldValue.serverTimestamp() });
  tx.create(db.collection('pushOutbox').doc(notice.id), {
    uid, attempts: 0, deliverAfter: FieldValue.serverTimestamp(),
  });
}

module.exports = { addNotification };
