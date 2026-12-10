const express = require('express');
const { createHash } = require('node:crypto');
const { getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { FieldValue, getFirestore } = require('firebase-admin/firestore');

const router = express.Router();

router.post('/:action', async (req, res) => {
  const { action } = req.params;
  const token = req.body?.token;
  if (!['register', 'revoke'].includes(action) || typeof token !== 'string' ||
      !/^[A-Za-z0-9:_-]{40,4096}$/.test(token)) {
    return res.status(400).json({ message: 'Invalid notification device.' });
  }
  const bearer = req.get('Authorization')?.match(/^Bearer (\S+)$/i);
  if (!bearer) return res.sendStatus(401);
  const app = getApps()[0] ?? initializeApp();
  let actor;
  try { actor = await getAuth(app).verifyIdToken(bearer[1], true); }
  catch { return res.sendStatus(401); }

  const db = getFirestore(app);
  const devices = db.collection('pushDevices');
  const device = devices.doc(createHash('sha256').update(token).digest('hex'));
  const registered = await db.runTransaction(async tx => {
    const previous = await tx.get(device);
    if (action === 'revoke') {
      if (previous.get('uid') === actor.uid) tx.delete(device);
      return true;
    }
    if (previous.get('uid') !== actor.uid) {
      const recent = await tx.get(devices.where('uid', '==', actor.uid).limit(10));
      if (recent.size >= 10) return false;
    }
    tx.set(device, { uid: actor.uid, token, updatedAt: FieldValue.serverTimestamp() });
    return true;
  });
  if (!registered) return res.status(409).json({ message: 'Too many notification devices are registered for this account.' });
  return res.sendStatus(204);
});

module.exports = router;
