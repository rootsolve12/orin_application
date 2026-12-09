const assert = require('node:assert/strict');
const { describe, it, before } = require('node:test');
const request = require('supertest');
const { randomUUID } = require('node:crypto');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const app = require('../app');

const useEmulators = process.env.ORIN_FIREBASE_INTEGRATION === 'true';


describe('Firebase registration integration', { skip: !useEmulators, timeout: 30000 }, () => {
  const projectId = 'demo-orin';
  let db;
  let auth;
  let first;
  let second;
  let owner;
  let visible;
  let draft;
  let expired;

  async function account() {
    const tag = randomUUID();
    const email = `${tag}@example.test`;
    const password = `Test-${tag}`;
    const user = await auth.createUser({ email, password, emailVerified: true });
    await db.collection('users').doc(user.uid).set({ institution: 'Test Institute' });
    const response = await fetch(
      `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=emulator`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) },
    );
    if (!response.ok) throw new Error(`Auth emulator sign-in failed with ${response.status}`);
    return { uid: user.uid, token: (await response.json()).idToken };
  }

  before(async () => {
    const emulators = [process.env.FIRESTORE_EMULATOR_HOST, process.env.FIREBASE_AUTH_EMULATOR_HOST];
    if (emulators.some(host => !/^(localhost|127\.0\.0\.1):\d+$/.test(host ?? ''))) {
      throw new Error('Registration integration tests require local Auth and Firestore emulators.');
    }
    const firebaseApp = initializeApp({ projectId });
    db = getFirestore(firebaseApp);
    auth = getAuth(firebaseApp);
    [first, second, owner] = await Promise.all([account(), account(), account()]);
    [visible, draft, expired] = ['visible', 'draft', 'expired'].map(name => db.collection('events').doc(`${name}-${randomUUID()}`));
    await Promise.all([
      visible.set({ title: 'Research showcase', organizerId: owner.uid, status: 'Published', maxCapacity: 1, registeredCount: 0, registrationDeadline: Timestamp.fromMillis(Date.now() + 60_000) }),
      draft.set({ title: 'Draft seminar', organizerId: owner.uid, status: 'Draft', registeredCount: 0 }),
      expired.set({ title: 'Past science fair', organizerId: owner.uid, status: 'Active', registeredCount: 0, registrationDeadline: '2000-01-01' }),
    ]);
  });

  const details = { consent: true, registrationData: { firstName: 'Alex', institute: 'Test Institute', mobile: '0000000000' } };
  const register = (event, student) => request(app)
    .post(`/api/firebase-registrations/${event.id}`).set('Authorization', `Bearer ${student.token}`);

  it('returns only published previews and excludes private fields', async () => {
    const response = await request(app).get('/api/public-events').expect(200);
    assert.ok(response.body.events.some(event => event.id === visible.id));
    assert.deepEqual(response.body.events.find(event => event.id === visible.id), { id: visible.id, title: 'Research showcase', category: '', mode: '' });
    assert.ok(!response.body.events.some(event => event.id === draft.id));
  });

  it('rejects unsigned, closed, expired and malformed registration requests', async () => {
    await request(app).post(`/api/firebase-registrations/${visible.id}`).send(details).expect(401);
    await register(draft, first).send(details).expect(409);
    await register(expired, first).send(details).expect(409);
    await register(visible, first).send({ ...details, consent: false }).expect(400);
  });

  it('rejects campus registration based only on self-entered affiliation', async () => {
    const campusEvent = db.collection('events').doc(`campus-${randomUUID()}`);
    await campusEvent.create({
      title: 'Campus research day', status: 'Published', organizerId: owner.uid,
      eligibility: 'In-Campus (Restricted to Hosting College)', hostingCollege: 'Test Institute',
      registrationDeadline: Timestamp.fromMillis(Date.now() + 60_000), registeredCount: 0,
    });
    await register(campusEvent, first).send(details).expect(403);
    const previews = await request(app).get('/api/public-events').expect(200);
    assert.ok(!previews.body.events.some(event => event.id === campusEvent.id));
  });

  it('reserves one slot across competing requests and handles retries idempotently', async () => {
    const results = await Promise.all([first, second].map(student => register(visible, student).send(details)));
    assert.deepEqual(results.map(result => result.status).sort(), [201, 409]);
    const winner = results[0].status === 201 ? first : second;
    await register(visible, winner).send(details).expect(200, { status: 'Pending' });
    const [saved, profile, event] = await Promise.all([
      visible.collection('registrations').get(),
      db.collection('users').doc(winner.uid).get(),
      visible.get(),
    ]);
    assert.deepEqual(saved.docs.map(doc => doc.id), [winner.uid]);
    assert.deepEqual(profile.get('registeredEvents'), [visible.id]);
    assert.equal(event.get('registeredCount'), 1);
  });

  it('keeps team membership and invite changes transactional', async () => {
    const action = (path, user, body = {}) => request(app).post(`/api/teams/${path}`)
      .set('Authorization', `Bearer ${user.token}`).send(body);
    const created = await action('create', first, { name: 'Research team' }).expect(201);
    assert.match(created.body.inviteCode, /^[0-9A-F]{24}$/);
    const teamId = created.body.id;
    await action('join', second, { code: created.body.inviteCode }).expect(200, { id: teamId });
    await action('join', second, { code: created.body.inviteCode }).expect(200, { id: teamId });
    const team = db.collection('teams').doc(teamId);
    assert.deepEqual((await team.get()).get('memberIds'), [first.uid, second.uid]);
    await action(`${teamId}/disband`, second).expect(404);
    await action(`${teamId}/leave`, first).expect(409);
    await action(`${teamId}/leave`, second).expect(204);
    await action(`${teamId}/disband`, first).expect(204);
    await action('join', owner, { code: created.body.inviteCode }).expect(404);
    assert.equal((await db.collection('users').doc(first.uid).get()).get('teamId'), null);
    assert.equal((await db.collection('users').doc(second.uid).get()).get('teamId'), null);
  });

  it('verifies official credentials and returns a real QR-enabled PDF', async () => {
    const certId = `ORIN-${randomUUID()}`;
    const cert = db.collection('certificates').doc(certId);
    const credential = { issuer: 'orin-v1', userId: first.uid, participantName: 'Alex Example', eventTitle: 'Research showcase', issuedAt: Timestamp.now() };
    await cert.create(credential);
    process.env.ORIN_PUBLIC_WEB_URL = 'https://orin.example';
    try {
      const verified = await request(app).get(`/api/credentials/${certId}`).expect(200);
      assert.equal(verified.body.participantName, 'Alex Example');
      assert.equal(verified.body.userId, undefined);
      const pdf = await request(app).get(`/api/credentials/${certId}/pdf`).expect(200).expect('Content-Type', /pdf/);
      assert.equal(pdf.body.subarray(0, 5).toString(), '%PDF-');
      await cert.update({ revokedAt: Timestamp.now() });
      await request(app).get(`/api/credentials/${certId}`).expect(404);
      await request(app).get(`/api/credentials/${certId}/pdf`).expect(404);
    } finally {
      delete process.env.ORIN_PUBLIC_WEB_URL;
    }
  });

  it('applies Firestore rules to user-owned profiles and server-owned registrations', async () => {
    const documents = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${projectId}/databases/(default)/documents`;
    function patch(path, fields, mask = '') {
      return fetch(`${documents}/${path}${mask}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${first.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields }),
      });
    }
    const forbidden = await patch(`users/${first.uid}`, { role: { stringValue: 'organizer' } }, '?updateMask.fieldPaths=role');
    assert.equal(forbidden.status, 403, await forbidden.text());
    const permitted = await patch(`users/${first.uid}`, { displayName: { stringValue: 'Alex' } }, '?updateMask.fieldPaths=displayName');
    assert.equal(permitted.status, 200, await permitted.text());
    const registration = await patch(`events/${draft.id}/registrations/${first.uid}`, { status: { stringValue: 'Approved' } });
    assert.equal(registration.status, 403, await registration.text());
  });

  it('denies browser origins outside the allowlist', async () => {
    const denied = await request(app).get('/health').set('Origin', 'https://untrusted.example');
    const local = await request(app).get('/health').set('Origin', 'http://localhost:5173');
    assert.equal(denied.headers['access-control-allow-origin'], undefined);
    assert.equal(local.headers['access-control-allow-origin'], 'http://localhost:5173');
  });
});
