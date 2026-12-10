const express = require('express');
const { getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');

const router = express.Router();
const uidPattern = /^[\w-]{1,128}$/;
const usernamePattern = /^[a-z0-9._-]{2,50}$/;
const firebase = () => getApps()[0] ?? initializeApp();

function publicText(value) {
  return typeof value === 'string' ? value.slice(0, 240) : '';
}
function publicUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch { /* No public URL to return. */ }
  return null;
}
function directoryEntry(doc) {
  return {
    id: doc.id, displayName: publicText(doc.get('displayName')), username: publicText(doc.get('username')),
    photoURL: publicUrl(doc.get('photoURL')),
  };
}

router.get('/public/:username', async (req, res) => {
  const username = req.params.username.toLowerCase();
  if (!usernamePattern.test(username)) return res.sendStatus(404);
  const db = getFirestore(firebase());
  const matches = await db.collection('users').where('username', '==', username).limit(2).get();
  if (matches.size !== 1 || matches.docs[0].get('publicPortfolio') !== true) return res.sendStatus(404);
  const doc = matches.docs[0];
  const entries = await db.collection('achievements').where('userId', '==', doc.id).limit(100).get();
  return res.set('Cache-Control', 'no-store').json({
    ...directoryEntry(doc),
    institution: publicText(doc.get('institution')),
    department: publicText(doc.get('department')),
    degreeProgram: publicText(doc.get('degreeProgram')),
    academicYear: publicText(doc.get('academicYear')),
    skills: Array.isArray(doc.get('skills')) ? doc.get('skills').filter(item => typeof item === 'string').slice(0, 30) : [],
    interests: Array.isArray(doc.get('interests')) ? doc.get('interests').filter(item => typeof item === 'string').slice(0, 30) : [],
    github: publicUrl(doc.get('github')), linkedin: publicUrl(doc.get('linkedin')),
    leetcode: publicUrl(doc.get('leetcode')), kaggle: publicUrl(doc.get('kaggle')), portfolioUrl: publicUrl(doc.get('portfolioUrl')),
    achievements: entries.docs.map(item => ({
      id: item.id, title: publicText(item.get('title')), issuer: publicText(item.get('issuer')),
      date: publicText(item.get('date')), type: publicText(item.get('type')),
      description: typeof item.get('description') === 'string' ? item.get('description').slice(0, 2000) : '',
      link: publicUrl(item.get('link')),
    })),
  });
});

router.use(async (req, res, next) => {
  const bearer = req.get('Authorization')?.match(/^Bearer (\S+)$/i);
  if (!bearer) return res.status(401).json({ message: 'Sign in to use the directory.' });
  const app = firebase();
  try { await getAuth(app).verifyIdToken(bearer[1], true); }
  catch { return res.status(401).json({ message: 'Sign in to use the directory.' }); }
  req.directory = getFirestore(app).collection('users');
  return next();
});

router.post('/directory', async (req, res) => {
  const snapshot = await req.directory.limit(200).get();
  return res.json({ users: snapshot.docs.map(directoryEntry) });
});

router.post('/directory/:uid', async (req, res) => {
  if (!uidPattern.test(req.params.uid)) return res.sendStatus(400);
  const doc = await req.directory.doc(req.params.uid).get();
  return doc.exists ? res.json(directoryEntry(doc)) : res.sendStatus(404);
});

router.post('/username-availability', async (req, res) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  if (!usernamePattern.test(username)) return res.json({ available: false });
  const matches = await req.directory.where('username', '==', username).limit(1).get();
  return res.json({ available: matches.empty });
});

module.exports = router;
