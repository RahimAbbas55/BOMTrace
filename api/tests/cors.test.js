const request = require('supertest');
const app = require('../src/app');

describe('CORS', () => {
  it('answers the preflight of the dev frontend, Authorization header included', async () => {
    const res = await request(app)
      .options('/api/items')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'GET')
      .set('Access-Control-Request-Headers', 'authorization');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-headers']).toMatch(/authorization/i);
  });

  it('does not allow another origin', async () => {
    const res = await request(app)
      .options('/api/items')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'GET');

    expect(res.headers['access-control-allow-origin']).not.toBe('https://evil.example');
  });
});