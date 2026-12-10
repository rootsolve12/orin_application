const { describe, it, afterEach } = require('node:test');
const request = require('supertest');
const app = require('../app');

describe('Registration review configuration', () => {
  const endpoint = '/api/registration-review/event/participant';
  const originalAppId = process.env.ORIN_WEB_FIREBASE_APP_ID;

  afterEach(() => {
    if (originalAppId === undefined) delete process.env.ORIN_WEB_FIREBASE_APP_ID;
    else process.env.ORIN_WEB_FIREBASE_APP_ID = originalAppId;
  });

  it('fails closed without a configured web app', async () => {
    delete process.env.ORIN_WEB_FIREBASE_APP_ID;
    await request(app).post(endpoint).send({ status: 'Approved' }).expect(503);
  });

  it('requires both a user token and app attestation', async () => {
    process.env.ORIN_WEB_FIREBASE_APP_ID = 'test-web-app';
    await request(app).post(endpoint).set('Authorization', 'Bearer test').send({ status: 'Approved' }).expect(401);
    await request(app).post(endpoint).set('X-Firebase-AppCheck', 'test').send({ status: 'Approved' }).expect(401);
  });
});
