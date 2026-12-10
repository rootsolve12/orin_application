const assert = require('node:assert/strict');
const { describe, it, afterEach } = require('node:test');
const request = require('supertest');
const app = require('../app');
const { isEventOrganizer, resolveRoundName, resolveRoundType } = require('../lib/eventAccess');

describe('Event access and round helpers', () => {
  it('recognizes primary organizers and co-organizers', () => {
    const event = { organizerId: 'org-1', coOrganizerIds: ['org-2', 'org-3'] };
    assert.equal(isEventOrganizer(event, 'org-1'), true);
    assert.equal(isEventOrganizer(event, 'org-2'), true);
    assert.equal(isEventOrganizer(event, 'stranger'), false);
    assert.equal(isEventOrganizer(null, 'org-1'), false);
  });

  it('normalizes legacy string rounds and structured round objects', () => {
    assert.equal(resolveRoundName('Project Submission'), 'Project Submission');
    assert.equal(resolveRoundName({ name: 'Round 1: Quiz', type: 'Quiz' }), 'Round 1: Quiz');
    assert.equal(resolveRoundType('Final Submission'), 'Submission');
    assert.equal(resolveRoundType({ name: 'Custom', type: 'Interview' }), 'Interview');
  });
});

describe('Governance & organizer endpoint guards', () => {
  const originalAppId = process.env.ORIN_WEB_FIREBASE_APP_ID;

  afterEach(() => {
    if (originalAppId === undefined) delete process.env.ORIN_WEB_FIREBASE_APP_ID;
    else process.env.ORIN_WEB_FIREBASE_APP_ID = originalAppId;
  });

  it('requires authentication on college-admin apply and event flag routes', async () => {
    await request(app).post('/api/governance/college-admin/apply').send({ collegeName: 'Test College' }).expect(401);
    await request(app).post('/api/governance/events/evt-1/flag').send({ reason: 'Spam' }).expect(401);
  });

  it('fails closed on bulk registration review and co-organizer endpoints without web app config', async () => {
    delete process.env.ORIN_WEB_FIREBASE_APP_ID;
    await request(app).post('/api/registration-review/evt-1/bulk').send({ userIds: ['u1'], status: 'Approved' }).expect(503);
    await request(app).post('/api/event-publication/evt-1/co-organizers').send({ email: 'a@b.test' }).expect(503);
    await request(app).post('/api/credentials/evt-1/bulk-issue').send({ group: 'checked-in' }).expect(503);
  });
});
