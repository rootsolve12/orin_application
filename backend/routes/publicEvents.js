const express = require('express');
const { getApps, initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

const router = express.Router();

router.get('/', async (req, res) => {
  const firebase = getApps()[0] ?? initializeApp();
  const snapshot = await getFirestore(firebase).collection('events')
    .where('status', 'in', ['Active', 'Published'])
    .limit(100)
    .get();

  const events = snapshot.docs.flatMap(doc => {
    const { title, category, mode, eligibility, visibility } = doc.data();
    if (typeof title !== 'string' ||
        eligibility === 'In-Campus (Restricted to Hosting College)' ||
        (visibility != null && (typeof visibility !== 'string' || visibility.toLowerCase() !== 'public'))) return [];
    return [{ id: doc.id, title, category: typeof category === 'string' ? category : '', mode: typeof mode === 'string' ? mode : '' }];
  });
  res.set('Cache-Control', 'public, max-age=60').json({ events: events.slice(0, 6) });
});

module.exports = router;
