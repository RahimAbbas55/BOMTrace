// these tests run the whole route chain without a database,
// the user model is replaced and the request connection is a stub
const mockCommit = jest.fn();
jest.mock('../src/models/user.model');
jest.mock('../src/middlewares/dbSession', () => (req, res, next) => {
  req.db = { commit: mockCommit };
  next();
});

const request = require('supertest');
const app = require('../src/app');
const userModel = require('../src/models/user.model');
const { hashPassword } = require('../src/utils/password');
const { verifyToken } = require('../src/utils/token');

const validBody = { email: 'new.user@example.test', password: 'a-long-enough-password' };

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('POST /api/auth/register', () => {
  it('creates an ENGINEER, commits, and returns a token for that user', async () => {
    userModel.create.mockResolvedValue(42);

    const res = await request(app).post('/api/auth/register').send(validBody);

    expect(res.status).toBe(201);
    expect(res.body.user).toEqual({ id: 42, email: 'new.user@example.test', role: 'ENGINEER' });
    expect(verifyToken(res.body.token)).toEqual({ id: 42, role: 'ENGINEER' });
    expect(mockCommit).toHaveBeenCalledTimes(1);
  });

  it('stores a hash, never the plain password', async () => {
    userModel.create.mockResolvedValue(42);

    await request(app).post('/api/auth/register').send(validBody);

    const stored = userModel.create.mock.calls[0][1];
    expect(stored.passwordHash).not.toBe(validBody.password);
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$10\$/);
  });

  it('ignores a role sent in the body', async () => {
    userModel.create.mockResolvedValue(43);

    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validBody, role: 'APPROVER' });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('ENGINEER');
    expect(userModel.create.mock.calls[0][1].role).toBe('ENGINEER');
  });

  it('trims and lower cases the email', async () => {
    userModel.create.mockResolvedValue(44);

    await request(app)
      .post('/api/auth/register')
      .send({ ...validBody, email: '  New.User@Example.TEST ' });

    expect(userModel.create.mock.calls[0][1].email).toBe('new.user@example.test');
  });

  it('answers 409 for an email that is already registered', async () => {
    userModel.create.mockRejectedValue(Object.assign(new Error('ORA-00001'), { errorNum: 1 }));

    const res = await request(app).post('/api/auth/register').send(validBody);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ status: 'error', message: 'Email is already registered' });
    expect(mockCommit).not.toHaveBeenCalled();
  });

  it.each([
    ['a bad email', { ...validBody, email: 'not-an-email' }, 'Enter a valid email address'],
    ['a short password', { ...validBody, password: 'short' }, 'at least 12 characters'],
    ['a password over 72 characters', { ...validBody, password: 'x'.repeat(73) }, 'at most 72 characters'],
    ['a missing password', { email: validBody.email }, 'Password is required'],
    ['a missing email', { password: validBody.password }, 'Email is required'],
  ])('answers 400 for %s and touches nothing', async (label, body, text) => {
    const res = await request(app).post('/api/auth/register').send(body);

    expect(res.status).toBe(400);
    expect(res.body.message).toContain(text);
    expect(userModel.create).not.toHaveBeenCalled();
  });

  it('answers 400 when there is no body at all', async () => {
    const res = await request(app).post('/api/auth/register');

    expect(res.status).toBe(400);
    expect(userModel.create).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/login', () => {
  const password = 'correct-password-123';
  let user;

  beforeAll(async () => {
    user = { id: 7, email: 'worker@example.test', role: 'APPROVER', passwordHash: await hashPassword(password) };
  });

  it('returns the user and a token for the right password', async () => {
    userModel.findByEmail.mockResolvedValue(user);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'worker@example.test', password });

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: 7, email: 'worker@example.test', role: 'APPROVER' });
    expect(verifyToken(res.body.token)).toEqual({ id: 7, role: 'APPROVER' });
  });

  it('never sends the password hash back', async () => {
    userModel.findByEmail.mockResolvedValue(user);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'worker@example.test', password });

    expect(JSON.stringify(res.body)).not.toContain(user.passwordHash);
    expect(res.body.user).not.toHaveProperty('passwordHash');
  });

  it('looks the email up in lower case', async () => {
    userModel.findByEmail.mockResolvedValue(user);

    await request(app).post('/api/auth/login').send({ email: ' WORKER@Example.test ', password });

    expect(userModel.findByEmail.mock.calls[0][1]).toBe('worker@example.test');
  });

  it('answers 401 for a wrong password', async () => {
    userModel.findByEmail.mockResolvedValue(user);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'worker@example.test', password: 'wrong-password-123' });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid email or password');
  });

  it('answers the same 401 for an unknown email', async () => {
    userModel.findByEmail.mockResolvedValue(null);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.test', password });

    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid email or password');
  });

  it('answers 400 for a missing password', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'worker@example.test' });

    expect(res.status).toBe(400);
    expect(userModel.findByEmail).not.toHaveBeenCalled();
  });
});