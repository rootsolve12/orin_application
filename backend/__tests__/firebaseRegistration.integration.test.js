const assert = require('node:assert/strict');
const { describe, it, before, mock } = require('node:test');
const request = require('supertest');
const { randomUUID } = require('node:crypto');
const { getApp, initializeApp } = require('firebase-admin/app');
const { getAppCheck } = require('firebase-admin/app-check');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const { deliverRoundNotices } = require('../lib/roundNotices');
const { deliverResultNotices } = require('../lib/resultNotices');
const { deliverPushBatch } = require('../lib/pushWorker');
const app = require('../app');

const useEmulators = process.env.ORIN_FIREBASE_INTEGRATION === 'true';


describe('Firebase registration integration', { skip: !useEmulators, timeout: 90000 }, () => {
  const projectId = 'demo-orin';
  let db;
  let auth;
  let first;
  let second;
  let owner;
  let visible;
  let draft;
  let expired;

  async function account(role) {
    const tag = randomUUID();
    const email = `${tag}@example.test`;
    const password = `Test-${tag}`;
    const user = await auth.createUser({ email, password, emailVerified: true });
    if (role) await auth.setCustomUserClaims(user.uid, typeof role === 'string' ? { role } : role);
    await db.collection('users').doc(user.uid).set({ institution: 'Test Institute' });
    const response = await fetch(
      `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=emulator`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) },
    );
    if (!response.ok) throw new Error(`Auth emulator sign-in failed with ${response.status}`);
    return { uid: user.uid, email, token: (await response.json()).idToken };
  }

  before(async () => {
    const emulators = [process.env.FIRESTORE_EMULATOR_HOST, process.env.FIREBASE_AUTH_EMULATOR_HOST];
    if (emulators.some(host => !/^(localhost|127\.0\.0\.1):\d+$/.test(host ?? ''))) {
      throw new Error('Registration integration tests require local Auth and Firestore emulators.');
    }
    const firebaseApp = initializeApp({ projectId });
    db = getFirestore(firebaseApp);
    auth = getAuth(firebaseApp);
    [first, second, owner] = await Promise.all([account(), account(), account('organizer')]);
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

  it('promotes the oldest waitlisted student once when a registration is cancelled', async () => {
    const event = await db.collection('events').add({
      title: 'Capacity workshop', status: 'Published', organizerId: owner.uid,
      maxCapacity: 1, registeredCount: 0, waitlistEnabled: true,
      registrationDeadline: Timestamp.fromMillis(Date.now() + 120_000),
    });
    const signup = (student, status) => request(app).post(`/api/firebase-registrations/${event.id}`)
      .set('Authorization', `Bearer ${student.token}`).send(details).expect(201, { status });
    await signup(first, 'Pending');
    await signup(second, 'Waitlisted');
    await signup(owner, 'Waitlisted');
    const cancel = () => request(app).post(`/api/firebase-registrations/${event.id}/cancel`)
      .set('Authorization', `Bearer ${first.token}`).expect(204);
    await Promise.all([cancel(), cancel()]);
    const registrations = event.collection('registrations');
    assert.equal((await registrations.doc(first.uid).get()).get('status'), 'Cancelled');
    assert.equal((await registrations.doc(second.uid).get()).get('status'), 'Pending');
    assert.equal((await registrations.doc(owner.uid).get()).get('status'), 'Waitlisted');
    assert.equal((await event.get()).get('registeredCount'), 1);
    assert.equal((await registrations.doc(second.uid).collection('decisions').get()).size, 1);
  });

  it('versions drafts and rejects changes after a final submission', async () => {
    const event = await db.collection('events').add({
      title: 'Project showcase', status: 'Published', organizerId: owner.uid,
      endDate: Timestamp.fromMillis(Date.now() + 60_000),
      rounds: ['Registration', 'Submission'], currentRoundIndex: 1,
    });
    await event.collection('registrations').doc(first.uid).create({ status: 'Approved' });
    const submit = (student, payload) => request(app).post(`/api/projects/${event.id}`)
      .set('Authorization', `Bearer ${student.token}`).send(payload);
    const project = { links: [{ type: 'Demo', url: 'https://projects.example/demo' }], files: [], isFinalLock: false };
    await submit(second, project).expect(403);
    await submit(first, { ...project, links: [{ type: 'Demo', url: 'javascript:alert(1)' }] }).expect(400);
    await submit(first, project).expect(200);
    await submit(first, { ...project, isFinalLock: true }).expect(200);
    await submit(first, project).expect(409);
    const stored = await event.collection('submissions').doc(first.uid).get();
    assert.equal(stored.get('status'), 'Submitted');
    assert.equal(stored.get('versions').length, 2);
    assert.equal(stored.get('isFinalLock'), true);
  });

  it('enforces web assignment scope and records evaluated results and credentials', async () => {
    const event = await db.collection('events').add({
      title: 'Design review', status: 'Published', organizerId: owner.uid,
      rounds: ['Registration', 'Submission', 'Review', 'Results', 'Certification'], currentRoundIndex: 2,
    });
    const entry = event.collection('registrations').doc(first.uid);
    await entry.create({ status: 'Pending', userId: first.uid });
    await event.collection('submissions').doc(first.uid).create({
      isFinalLock: true, links: [{ type: 'Demo', url: 'https://projects.example/design' }], userId: first.uid,
    });
    const oldAppId = process.env.ORIN_WEB_FIREBASE_APP_ID;
    process.env.ORIN_WEB_FIREBASE_APP_ID = 'test-web-app';
    // The emulator issues the user tokens. Stub only external App Check verification.
    const attestation = mock.method(getAppCheck(getApp()), 'verifyToken', async token => ({ appId: token }));
    const post = (path, user, body, appId = 'test-web-app') => request(app).post(path)
      .set('Authorization', `Bearer ${user.token}`).set('X-Firebase-AppCheck', appId).send(body);
    try {
      await post(`/api/registration-review/${event.id}/${first.uid}`, owner, { status: 'Approved' }, 'android-app').expect(403);
      const batchPath = `/api/registration-review/${event.id}/bulk-decisions`;
      const batch = { status: 'Approved', userIds: [first.uid, second.uid] };
      await post(batchPath, first, batch).expect(403);
      const decisions = await post(batchPath, owner, batch).expect(200);
      assert.deepEqual(decisions.body.results, [{ userId: first.uid, code: 204 }, { userId: second.uid, code: 404 }]);
      const pass = await post(`/api/attendance/${event.id}/pass`, first, {}).expect(200);
      assert.match(pass.body.qr, /^data:image\/png;base64,/);
      await post(`/api/attendance/${event.id}/check-in`, second, { code: pass.body.code }).expect(403);
      await post(`/api/attendance/${event.id}/check-in`, owner, { code: pass.body.code }).expect(204);
      await post(`/api/attendance/${event.id}/check-in`, owner, { code: pass.body.code }).expect(204);
      assert.equal((await entry.collection('decisions').get()).size, 2);
      await post(`/api/projects/${event.id}/${first.uid}/assign`, owner, { email: second.email }).expect(204);
      const queue = await post('/api/projects/evaluator/queue', second, {}).expect(200);
      assert.equal(queue.body.assignments[0].eventId, event.id);
      const evaluation = {
        rubricScores: { innovation: 10, technicalDepth: 9, problemSolving: 8, feasibility: 7, impact: 6, presentation: 5 },
        feedback: 'Clear documentation and a working demo.', isShortlisted: false,
      };
      await post(`/api/projects/evaluator/${event.id}/${first.uid}`, first, evaluation).expect(404);
      await post(`/api/projects/evaluator/${event.id}/${first.uid}`, second, { ...evaluation, action: 'draft' }).expect(204);
      const assignment = db.collection('evaluationAssignments').doc(`${event.id}~${first.uid}`);
      assert.equal((await assignment.get()).get('draft.feedback'), evaluation.feedback);
      assert.equal((await event.collection('submissions').doc(first.uid).get()).get('totalScore'), undefined);
      await post(`/api/projects/evaluator/${event.id}/${first.uid}`, second, evaluation).expect(204);
      await post(`/api/projects/${event.id}/publish-results`, owner, {}).expect(204);
      await Promise.all([deliverResultNotices(db), deliverResultNotices(db)]);
      const readNotices = user => db.collection('users').doc(user.uid).collection('notifications')
        .where('eventId', '==', event.id).get();
      const recipientNotices = await readNotices(first);
      const otherNotices = await readNotices(second);
      assert.equal(recipientNotices.docs.filter(doc => doc.get('title') === 'Results published').length, 1);
      assert.equal(otherNotices.docs.filter(doc => doc.get('title') === 'Results published').length, 0);
      const result = await event.collection('results').doc(first.uid).get();
      assert.equal(result.get('rank'), 1);
      assert.equal(result.get('score'), 45);
      await db.collection('users').doc(first.uid).update({ displayName: 'Alex Example' });
      const issued = await post(`/api/credentials/${event.id}/${first.uid}/issue`, owner, {}).expect(200);
      const again = await post(`/api/credentials/${event.id}/${first.uid}/issue`, owner, {}).expect(200);
      assert.equal(again.body.certId, issued.body.certId);
      await request(app).get(`/api/credentials/${issued.body.certId}`).expect(200);
    } finally {
      attestation.mock.restore();
      if (oldAppId === undefined) delete process.env.ORIN_WEB_FIREBASE_APP_ID;
      else process.env.ORIN_WEB_FIREBASE_APP_ID = oldAppId;
    }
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

  it('keeps private profile fields out of directory results and requires portfolio opt-in', async () => {
    const username = `alex-${randomUUID()}`;
    const profile = db.collection('users').doc(first.uid);
    await profile.update({ username, displayName: 'Alex Example', phone: 'private', email: first.email });
    await request(app).get(`/api/profiles/public/${username}`).expect(404);
    await request(app).post(`/api/profiles/directory/${first.uid}`).expect(401);
    const directory = await request(app).post(`/api/profiles/directory/${first.uid}`)
      .set('Authorization', `Bearer ${second.token}`).expect(200);
    assert.equal(directory.body.displayName, 'Alex Example');
    assert.equal(directory.body.email, undefined);
    assert.equal(directory.body.phone, undefined);
    await profile.update({ publicPortfolio: true });
    const shared = await request(app).get(`/api/profiles/public/${username}`).expect(200);
    assert.equal(shared.body.displayName, 'Alex Example');
    assert.equal(shared.body.email, undefined);
    assert.equal(shared.body.phone, undefined);
  });

  it('validates event readiness before the organizer can publish', async () => {
    const event = await db.collection('events').add({ status: 'Draft', organizerId: owner.uid });
    const path = `/api/event-publication/${event.id}/publish`;
    const originalAppId = process.env.ORIN_WEB_FIREBASE_APP_ID;
    process.env.ORIN_WEB_FIREBASE_APP_ID = 'test-web-app';
    const attestation = mock.method(getAppCheck(getApp()), 'verifyToken', async token => ({ appId: token }));
    const publish = user => request(app).post(path)
      .set('Authorization', `Bearer ${user.token}`).set('X-Firebase-AppCheck', 'test-web-app').send({});
    try {
      await publish(first).expect(403);
      const rejected = await publish(owner).expect(422);
      assert.ok(rejected.body.issues.includes('Enter an event title.'));
      const future = Timestamp.fromMillis(Date.now() + 86_400_000);
      await event.update({
        title: 'Research symposium', description: 'Student research presentation and discussion.',
        date: future, endDate: future, mode: 'Online', maxCapacity: 20,
        registrationDeadline: Timestamp.fromMillis(Date.now() + 3_600_000),
      });
      await publish(owner).expect(204);
      await publish(owner).expect(204);
      const metrics = account => request(app).post(`/api/event-metrics/${event.id}`)
        .set('Authorization', `Bearer ${account.token}`).set('X-Firebase-AppCheck', 'test-web-app').send({});
      await metrics(first).expect(403);
      await event.collection('registrations').doc(first.uid).set({ status: 'Approved', checkedIn: true });
      await metrics(owner).expect(200, { requests: 1, approved: 1, attended: 1, projects: 0, evaluated: 0, ranked: 0 });
      assert.equal((await event.get()).get('status'), 'Published');
      const view = () => request(app).post(`/api/event-publication/${event.id}/view`)
        .set('Authorization', `Bearer ${first.token}`).set('X-Firebase-AppCheck', 'test-web-app').send({});
      await view().expect(200, { views: 1 });
      await view().expect(200, { views: 1 });
      const lifecycle = (user, action) => request(app).post(`/api/event-publication/${event.id}/lifecycle`)
        .set('Authorization', `Bearer ${user.token}`).set('X-Firebase-AppCheck', 'test-web-app').send({ action });
      await lifecycle(owner, 'start').expect(409);
      await lifecycle(owner, 'close-registration').expect(204);
      await register(event, second).send(details).expect(409);
      await event.update({ date: Timestamp.fromMillis(Date.now() - 60000) });
      await lifecycle(owner, 'start').expect(204);
      assert.equal((await event.get()).get('status'), 'Active');
    } finally {
      attestation.mock.restore();
      if (originalAppId === undefined) delete process.env.ORIN_WEB_FIREBASE_APP_ID;
      else process.env.ORIN_WEB_FIREBASE_APP_ID = originalAppId;
    }
  });

  it('publishes only valid persisted rounds and enforces their submission deadline', async () => {
    const now = Date.now();
    const event = await db.collection('events').add({
      status: 'Draft', organizerId: owner.uid, title: 'Academic trials', description: 'Two authored rounds.',
      date: Timestamp.fromMillis(now + 120000), endDate: Timestamp.fromMillis(now + 300000),
      registrationDeadline: Timestamp.fromMillis(now + 60000), currentRoundIndex: 0, roundSchemaVersion: 1,
      mode: 'Online', registeredCount: 0,
    });
    const originalAppId = process.env.ORIN_WEB_FIREBASE_APP_ID;
    process.env.ORIN_WEB_FIREBASE_APP_ID = 'test-web-app';
    const attestation = mock.method(getAppCheck(getApp()), 'verifyToken', async token => ({ appId: token }));
    const publish = () => request(app).post(`/api/event-publication/${event.id}/publish`)
      .set('Authorization', `Bearer ${owner.token}`).set('X-Firebase-AppCheck', 'test-web-app').send({});
    const submit = (roundId = 'prototype', isFinalLock = false) => request(app).post(`/api/projects/${event.id}`).set('Authorization', `Bearer ${first.token}`)
      .send({ links: [{ type: 'Repository', url: 'https://example.test/project' }], files: [],
        isFinalLock, roundId });
    try {
      await publish().expect(422);
      const rounds = event.collection('rounds');
      const candidate = { instructions: '**Ship your project**', type: 'Submission', name: 'Prototype delivery',
        startsAt: new Date(now + 120000).toISOString(), endsAt: new Date(now + 240000).toISOString(), cutoffCount: 1, position: 1 };
      await rounds.doc('prototype').set(candidate);
      await publish().expect(422);
      await rounds.doc('prototype').update({ position: 0 });
      await rounds.doc('final').set({ ...candidate, name: 'Final project', cutoffCount: '', position: 1,
        startsAt: new Date(now + 240000).toISOString(), endsAt: new Date(now + 300000).toISOString() });
      await publish().expect(204);
      assert.deepEqual((await event.get()).get('rounds'), ['Prototype delivery', 'Final project']);
      await event.collection('registrations').doc(first.uid).set({ status: 'Approved' });
      await Promise.all([deliverRoundNotices(db, now + 125000), deliverRoundNotices(db, now + 125000)]);
      const roundNotices = await db.collection('users').doc(first.uid).collection('notifications').where('eventId', '==', event.id).get();
      const otherNotices = await db.collection('users').doc(second.uid).collection('notifications').where('eventId', '==', event.id).get();
      assert.equal(roundNotices.docs.filter(doc => doc.get('title') === 'Competition round opened').length, 1);
      assert.equal(roundNotices.docs.filter(doc => doc.get('title') === 'Competition deadline approaching').length, 2);
      assert.equal(otherNotices.size, 0);
      await submit().expect(409);
      await rounds.doc('prototype').update({ startsAt: new Date(now - 60000).toISOString() });
      await submit().expect(200);
      assert.equal((await event.collection('submissions').doc(`${first.uid}~prototype`).get()).get('roundId'), 'prototype');
      const getTrends = user => request(app).post(`/api/event-metrics/${event.id}/trends`)
        .set('Authorization', `Bearer ${user.token}`).set('X-Firebase-AppCheck', 'test-web-app').send({});
      await getTrends(first).expect(403);
      const trends = await getTrends(owner).expect(200);
      assert.equal(trends.body.series.length, 7);
      assert.deepEqual(trends.body.byRound, [{ id: 'prototype', name: 'Prototype delivery', submitted: 0, shortlisted: 0 },
        { id: 'final', name: 'Final project', submitted: 0, shortlisted: 0 }]);
      await submit('prototype', true).expect(200);
      await rounds.doc('prototype').update({ endsAt: new Date(now - 1000).toISOString() });
      await submit().expect(409);
      await rounds.doc('final').update({ startsAt: new Date(now - 1000).toISOString() });
      const advance = () => request(app).post(`/api/event-publication/${event.id}/lifecycle`)
        .set('Authorization', `Bearer ${owner.token}`).set('X-Firebase-AppCheck', 'test-web-app')
        .send({ action: 'advance-round', expectedIndex: 0 });
      await advance().expect(204);
      await advance().expect(409);
      await submit('prototype').expect(409);
      await submit('final').expect(403);
      const firstProject = event.collection('submissions').doc(`${first.uid}~prototype`);
      await firstProject.update({ status: 'Shortlisted', totalScore: 36, evaluatorId: owner.uid, evaluatedAt: Timestamp.now() });
      await submit('final', true).expect(200);
      const finalProject = event.collection('submissions').doc(`${first.uid}~final`);
      assert.equal((await firstProject.get()).get('versions').length, 2);
      assert.equal((await finalProject.get()).get('versions').length, 1);
      const post = (path, body = {}) => request(app).post(path).set('Authorization', `Bearer ${owner.token}`)
        .set('X-Firebase-AppCheck', 'test-web-app').send(body);
      const rubricScores = { innovation: 8, technicalDepth: 8, problemSolving: 8, feasibility: 8, impact: 8, presentation: 8 };
      await post(`/api/projects/${event.id}/${finalProject.id}/evaluate`, { rubricScores, feedback: 'Final review', isShortlisted: false }).expect(204);
      await post(`/api/projects/${event.id}/publish-results`).expect(204);
      const results = await event.collection('results').get();
      assert.deepEqual(results.docs.map(doc => [doc.id, doc.get('score')]), [[first.uid, 48]]);
    } finally {
      attestation.mock.restore();
      if (originalAppId === undefined) delete process.env.ORIN_WEB_FIREBASE_APP_ID;
      else process.env.ORIN_WEB_FIREBASE_APP_ID = originalAppId;
    }
  });

  it('keeps draft rounds private and prevents published rounds from being rewritten', async () => {
    const eventId = `draft-rules-${randomUUID()}`;
    const eventPath = `projects/${projectId}/databases/(default)/documents/events/${eventId}`;
    const root = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/`;
    const roundPath = `${eventPath}/rounds/demo`;
    const write = (path, fields) => ({ update: { name: path, fields } });
    const requestAs = (user, path, options = {}) => fetch(root + path, {
      ...options, headers: { Authorization: `Bearer ${user.token}`, 'Content-Type': 'application/json' },
    });
    const writing = {
      method: 'POST',
      body: JSON.stringify({ writes: [
        write(eventPath, { status: { stringValue: 'Draft' }, organizerId: { stringValue: owner.uid },
          roundSchemaVersion: { integerValue: 1 }, registeredCount: { integerValue: 0 } }),
        write(roundPath, { name: { stringValue: 'Demo' }, position: { integerValue: 0 } }),
      ] }),
    };
    const commit = `projects/${projectId}/databases/(default)/documents:commit`;
    const saved = await requestAs(owner, commit, writing);
    assert.equal(saved.status, 200, await saved.text());
    assert.equal((await requestAs(first, roundPath)).status, 403);
    await db.collection('events').doc(eventId).update({ status: 'Published' });
    assert.equal((await requestAs(first, roundPath)).status, 200);
    assert.equal((await requestAs(owner, commit, {
      method: 'POST', body: JSON.stringify({ writes: [write(roundPath, { name: { stringValue: 'Changed' } })] }),
    })).status, 403);
  });

  it('allows only the owning account to revoke a notification registration', async () => {
    const token = `fixture:${randomUUID()}`;
    const send = (account, action) => request(app).post(`/api/push-devices/${action}`)
      .set('Authorization', `Bearer ${account.token}`).send({ token });
    await send(first, 'register').expect(204);
    await send(second, 'revoke').expect(204);
    assert.equal((await db.collection('pushDevices').where('uid', '==', first.uid).get()).size, 1);
    await send(first, 'revoke').expect(204);
    assert.equal((await db.collection('pushDevices').where('uid', '==', first.uid).get()).size, 0);
  });

  it('delivers queued push notifications from the Node backend to the intended device only', async () => {
    const target = db.collection('pushDevices').doc('push-fixture-target');
    const unrelated = db.collection('pushDevices').doc('push-fixture-unrelated');
    const job = db.collection('pushOutbox').doc('push-fixture-job');
    await Promise.all([
      target.set({ uid: first.uid, token: 'fixture-target' }),
      unrelated.set({ uid: second.uid, token: 'fixture-unrelated' }),
      job.set({ uid: first.uid, attempts: 0, deliverAfter: Timestamp.now() }),
    ]);
    const deliveries = [];
    const messaging = {
      async sendEachForMulticast(message) {
        deliveries.push(message);
        return { responses: message.tokens.map(() => ({ success: true })) };
      },
    };
    await Promise.all([deliverPushBatch(db, messaging), deliverPushBatch(db, messaging)]);
    const matches = deliveries.filter(message => message.android.notification.tag === job.id);
    assert.equal(matches.length, 1);
    assert.deepEqual(matches[0].tokens, ['fixture-target']);
    assert.equal((await job.get()).exists, false);
    await Promise.all([target.delete(), unrelated.delete()]);
  });

  it('requires a Super Admin to approve a pending college application', async () => {
    const administrator = await account('admin');
    const student = await account();
    const other = await account({ role: 'institution', verifiedInstitution: 'Other College' });
    const requestedCollege = `College ${randomUUID()}`;
    const originalAppId = process.env.ORIN_WEB_FIREBASE_APP_ID;
    process.env.ORIN_WEB_FIREBASE_APP_ID = 'test-web-app';
    const attestation = mock.method(getAppCheck(getApp()), 'verifyToken', async token => ({ appId: token }));
    const post = (path, user, body = {}) => request(app).post(`/api/governance${path}`)
      .set('Authorization', `Bearer ${user.token}`).set('X-Firebase-AppCheck', 'test-web-app').send(body);
    try {
      await post('/college-request/submit', student, { college: requestedCollege, reason: 'I coordinate events for the university.' }).expect(204);
      const status = await post('/college-request', student).expect(200);
      assert.equal(status.body.status, 'Pending');
      const path = `/college-requests/${student.uid}/approve`;
      await post(path, student).expect(403);
      await post(path, other).expect(403);
      await post(path, administrator).expect(204);
      await post(path, administrator).expect(204);
      const approved = await auth.getUser(student.uid);
      assert.equal(approved.customClaims.role, 'institution');
      assert.equal(approved.customClaims.verifiedInstitution, requestedCollege);
      const colleges = await db.collection('colleges').where('adminUid', '==', student.uid).get();
      assert.equal(colleges.size, 1);
      assert.equal(colleges.docs[0].get('status'), 'Verified');
      const express = require('express');
      const governance = express().use(express.json()).use(require('../routes/governance'));
      const action = path => request(governance).post(path)
        .set('Authorization', `Bearer ${administrator.token}`).set('X-Firebase-AppCheck', 'test-web-app');
      const directory = await action('/colleges').send({}).expect(200);
      assert.equal(directory.body.colleges.find(college => college.name === requestedCollege).events, 0);
      await action(`/colleges/${colleges.docs[0].id}/suspension`).send({ suspended: true }).expect(204);
      const suspended = await account({ role: 'organizer', verifiedInstitution: requestedCollege });
      const fetchMetrics = () => request(app).post('/api/event-metrics/not-found')
        .set('Authorization', `Bearer ${suspended.token}`).set('X-Firebase-AppCheck', 'test-web-app').send({});
      await fetchMetrics().expect(403);
      await action(`/colleges/${colleges.docs[0].id}/suspension`).send({ suspended: false }).expect(204);
      await fetchMetrics().expect(404);
      const audit = await db.collection('governanceAudit').where('targetId', '==', student.uid).get();
      assert.equal(audit.docs.filter(doc => doc.get('action') === 'college-admin-approved').length, 1);
    } finally {
      attestation.mock.restore();
      if (originalAppId === undefined) delete process.env.ORIN_WEB_FIREBASE_APP_ID;
      else process.env.ORIN_WEB_FIREBASE_APP_ID = originalAppId;
    }
  });

  it('restricts organizer review to the applicant’s College Admin and records recognition and revocation', async () => {
    const institution = `Scope ${randomUUID()}`;
    const [collegeAdmin, outside, superAdmin, applicant] = await Promise.all([
      account({ role: 'institution', verifiedInstitution: institution }),
      account({ role: 'institution', verifiedInstitution: 'Elsewhere' }),
      account('admin'),
      account({ role: 'participant', verifiedInstitution: institution }),
    ]);
    const profile = db.collection('users').doc(applicant.uid);
    await profile.update({ organizerInterest: true });
    const originalAppId = process.env.ORIN_WEB_FIREBASE_APP_ID;
    process.env.ORIN_WEB_FIREBASE_APP_ID = 'test-web-app';
    const attestation = mock.method(getAppCheck(getApp()), 'verifyToken', async token => ({ appId: token }));
    const act = (action, user) => request(app).post(`/api/governance/organizers/${applicant.uid}/${action}`)
      .set('Authorization', `Bearer ${user.token}`).set('X-Firebase-AppCheck', 'test-web-app').send({ note: 'Affiliation checked.' });
    try {
      await act('approve', outside).expect(404);
      await act('approve', superAdmin).expect(403);
      await act('approve', collegeAdmin).expect(204);
      await act('approve', collegeAdmin).expect(204);
      assert.equal((await auth.getUser(applicant.uid)).customClaims.role, 'organizer');
      assert.deepEqual((await profile.get()).get('organizerDecision'), { status: 'Approved', note: 'Affiliation checked.', institution });
      await act('revoke', collegeAdmin).expect(204);
      assert.equal((await auth.getUser(applicant.uid)).customClaims.role, 'participant');
      assert.equal((await profile.get()).get('organizerDecision').status, 'Revoked');
      const entries = await db.collection('governanceAudit').where('targetId', '==', applicant.uid).get();
      assert.deepEqual(entries.docs.map(doc => doc.get('action')).sort(), ['organizer-approved', 'organizer-revoked']);
    } finally {
      attestation.mock.restore();
      if (originalAppId === undefined) delete process.env.ORIN_WEB_FIREBASE_APP_ID;
      else process.env.ORIN_WEB_FIREBASE_APP_ID = originalAppId;
    }
  });

  it('grants and revokes operational access for an accepted same-college collaborator', async () => {
    const scope = `College ${randomUUID()}`;
    const [eventOwner, guest, outsider] = await Promise.all([
      account({ role: 'organizer', verifiedInstitution: scope }),
      account({ role: 'organizer', verifiedInstitution: scope }),
      account({ role: 'organizer', verifiedInstitution: 'Elsewhere' }),
    ]);
    const event = await db.collection('events').add({ title: 'Campus forum', organizerId: eventOwner.uid,
      institutionScope: scope, status: 'Draft', createdAt: Timestamp.now(), registeredCount: 0 });
    const oldAppId = process.env.ORIN_WEB_FIREBASE_APP_ID;
    process.env.ORIN_WEB_FIREBASE_APP_ID = 'test-web-app';
    const attestation = mock.method(getAppCheck(getApp()), 'verifyToken', async token => ({ appId: token }));
    const post = (path, user, body = {}) => request(app).post(path)
      .set('Authorization', `Bearer ${user.token}`).set('X-Firebase-AppCheck', 'test-web-app').send(body);
    const invite = `/api/event-collaborators/${event.id}`;
    const metrics = `/api/event-metrics/${event.id}`;
    const readEvent = actor => fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${projectId}/databases/(default)/documents/events/${event.id}`,
      { headers: { Authorization: `Bearer ${actor.token}` } });
    try {
      await post(`${invite}/invite`, eventOwner, { email: outsider.email }).expect(403);
      await post(`${invite}/invite`, eventOwner, { email: guest.email }).expect(204);
      await post(metrics, guest).expect(404);
      assert.equal((await readEvent(guest)).status, 403);
      await post(`${invite}/respond`, outsider, { accept: true }).expect(404);
      await post(`${invite}/respond`, guest, { accept: true }).expect(204);
      await post(metrics, guest).expect(200);
      assert.equal((await readEvent(guest)).status, 200);
      await post(`/api/event-publication/${event.id}/publish`, guest).expect(404);
      await post(`${invite}/revoke`, eventOwner, { uid: guest.uid }).expect(204);
      await post(metrics, guest).expect(404);
      assert.equal((await readEvent(guest)).status, 403);
    } finally {
      attestation.mock.restore();
      if (oldAppId === undefined) delete process.env.ORIN_WEB_FIREBASE_APP_ID;
      else process.env.ORIN_WEB_FIREBASE_APP_ID = oldAppId;
    }
  });

  it('limits institution oversight and prevents unauthorized governance actions', async () => {
    const administrator = await account('admin');
    const scoped = await account({ role: 'institution', verifiedInstitution: 'Scoped Institute' });
    const event = await db.collection('events').add({ title: 'Scoped workshop', status: 'Published', institutionScope: 'Scoped Institute' });
    const originalAppId = process.env.ORIN_WEB_FIREBASE_APP_ID;
    process.env.ORIN_WEB_FIREBASE_APP_ID = 'test-web-app';
    const attestation = mock.method(getAppCheck(getApp()), 'verifyToken', async token => ({ appId: token }));
    const post = (path, user, body = {}) => request(app).post(`/api/governance${path}`)
      .set('Authorization', `Bearer ${user.token}`).set('X-Firebase-AppCheck', 'test-web-app').send(body);
    try {
      await post('/overview', first).expect(403);
      const overview = await post('/overview', scoped).expect(200);
      assert.deepEqual(overview.body.events.map(item => item.id), [event.id]);
      assert.deepEqual(overview.body.accounts, []);
      await post(`/events/${event.id}/pause`, scoped).expect(403);
      await post(`/events/${event.id}/pause`, administrator).expect(204);
      assert.equal((await event.get()).get('moderationStatus'), 'Paused');
      const flag = `/events/${event.id}/moderation`;
      await post(`${flag}/flag`, scoped, { reason: 'Review registration claims.' }).expect(403);
      await post(`${flag}/flag`, administrator, { reason: 'Review registration claims.' }).expect(204);
      const platform = await post('/overview', administrator).expect(200);
      assert.equal(platform.body.eventFlags.find(item => item.eventId === event.id).reason, 'Review registration claims.');
      await post(`${flag}/unpublish`, administrator).expect(204);
      assert.equal((await db.collection('eventModeration').doc(event.id).get()).get('status'), 'Unpublished');
    } finally {
      attestation.mock.restore();
      if (originalAppId === undefined) delete process.env.ORIN_WEB_FIREBASE_APP_ID;
      else process.env.ORIN_WEB_FIREBASE_APP_ID = originalAppId;
    }
  });

  it('denies browser origins outside the allowlist', async () => {
    const denied = await request(app).get('/health').set('Origin', 'https://untrusted.example');
    const local = await request(app).get('/health').set('Origin', 'http://localhost:5173');
    assert.equal(denied.headers['access-control-allow-origin'], undefined);
    assert.equal(local.headers['access-control-allow-origin'], 'http://localhost:5173');
  });
});
