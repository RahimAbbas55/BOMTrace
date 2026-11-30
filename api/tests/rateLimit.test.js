const express = require('express');
const request = require('supertest');
const { createAuthLimiter } = require('../src/middlewares/rateLimit');
const errorHandler = require('../src/middlewares/errorHandler');

// a small app with a tight limit, so the test needs no database
function buildApp(limit) {
  const app = express();
  app.post('/attempt', createAuthLimiter({ limit }), (req, res) => res.json({ status: 'ok' }));
  app.use(errorHandler);
  return app;
}

describe('auth rate limit', () => {
  it('lets requests through up to the limit and then answers 429 as JSON', async () => {
    const app = buildApp(3);

    for (let i = 0; i < 3; i += 1) {
      const res = await request(app).post('/attempt');
      expect(res.status).toBe(200);
    }

    const blocked = await request(app).post('/attempt');
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ status: 'error', message: 'Too many attempts, try again later' });
  });

  it('tells the client how many attempts are left', async () => {
    const res = await request(buildApp(5)).post('/attempt');

    expect(res.headers.ratelimit).toBeDefined();
  });
});