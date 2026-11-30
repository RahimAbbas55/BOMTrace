const request = require('supertest');
const app = require('../src/app');

describe('security headers', () => {
  it('sets the Helmet headers and hides the framework', async () => {
    const res = await request(app).get('/api/nope');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('adds the headers to error responses too', async () => {
    const res = await request(app).post('/api/auth/login').send({});

    expect(res.status).toBe(400);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});