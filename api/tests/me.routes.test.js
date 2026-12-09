jest.mock('../src/models/user.model');
jest.mock('../src/middlewares/dbSession', () => (req, res, next) => {
  req.db = {};
  next();
});

const request = require('supertest');
const app = require('../src/app');
const userModel = require('../src/models/user.model');
const { signToken } = require('../src/utils/token');

const auth = { Authorization: `Bearer ${signToken({ id: 7, role: 'ENGINEER' })}` };

beforeEach(() => {
  jest.resetAllMocks();
});

describe('GET /api/auth/me', () => {
  it('needs a token', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
  });

  it('returns the current user from the database, without the hash', async () => {
    userModel.findById.mockResolvedValue({
      id: 7, email: 'a@example.test', role: 'APPROVER', passwordHash: 'secret-hash',
    });

    const res = await request(app).get('/api/auth/me').set(auth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: { id: 7, email: 'a@example.test', role: 'APPROVER' } });
    expect(userModel.findById.mock.calls[0][1]).toBe(7);
  });

  it('answers 401 when the user no longer exists', async () => {
    userModel.findById.mockResolvedValue(null);

    const res = await request(app).get('/api/auth/me').set(auth);

    expect(res.status).toBe(401);
  });
});