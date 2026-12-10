const { getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getAppCheck } = require('firebase-admin/app-check');
const { getFirestore } = require('firebase-admin/firestore');
const { useLocalFirebase, localAppCheckToken } = require('../lib/localFirebase');
const { collegeSuspended } = require('../lib/collegeAccess');

const requireWebSession = async (req, res, next) => {
  const local = useLocalFirebase() && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
  const webAppId = local ? localAppCheckToken : process.env.ORIN_WEB_FIREBASE_APP_ID;
  if (!webAppId) return res.status(503).json({ message: 'Web organizer actions are unavailable.' });

  const bearer = req.get('Authorization')?.match(/^Bearer (\S+)$/i);
  const appCheckToken = req.get('X-Firebase-AppCheck');
  if (!bearer || !appCheckToken) return res.status(401).json({ message: 'Authentication required.' });

  const firebase = getApps()[0] ?? initializeApp();
  let actor;
  let attestation;
  try {
    [actor, attestation] = await Promise.all([
      getAuth(firebase).verifyIdToken(bearer[1], true),
      local && appCheckToken === localAppCheckToken
        ? { appId: localAppCheckToken }
        : getAppCheck(firebase).verifyToken(appCheckToken),
    ]);
  } catch {
    return res.status(401).json({ message: 'Session or app verification failed.' });
  }

  if (actor.email_verified !== true || attestation.appId !== webAppId) {
    return res.status(403).json({ message: 'Verified web access required.' });
  }

  req.orin = { actor, db: getFirestore(firebase) };
  return next();
};


function requireWebOrganizer(req, res, next) {
  return requireWebSession(req, res, async () => {
    if (req.orin.actor.role !== 'organizer') {
      return res.status(403).json({ message: 'Web organizer access required.' });
    }
    try {
      if (await collegeSuspended(req.orin.db, req.orin.actor.verifiedInstitution)) {
        return res.status(403).json({ message: 'Organizer operations are suspended for this college.' });
      }
      return next();
    } catch (error) {
      return next(error);
    }
  });
}

module.exports = { requireWebSession, requireWebOrganizer };
