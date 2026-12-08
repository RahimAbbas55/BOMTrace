jest.mock('../src/models/bom.model');
jest.mock('../src/middlewares/dbSession', () => (req, res, next) => {
  req.db = {};
  next();
});

const request = require('supertest');
const app = require('../src/app');
const bomModel = require('../src/models/bom.model');
const { signToken } = require('../src/utils/token');

const auth = { Authorization: `Bearer ${signToken({ id: 1, role: 'ENGINEER' })}` };
const notFound = () =>
  Object.assign(new Error('ORA-20001: Item not found: 999999'), { errorNum: 20001 });

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('GET /api/items/:id/bom', () => {
  it('needs a token', async () => {
    const res = await request(app).get('/api/items/5/bom');

    expect(res.status).toBe(401);
  });

  it('returns the exploded BOM', async () => {
    bomModel.explode.mockResolvedValue([{ level: 1, itemNumber: 'EB-1100' }]);

    const res = await request(app).get('/api/items/5/bom').set(auth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ itemId: 5, lines: [{ level: 1, itemNumber: 'EB-1100' }] });
    expect(bomModel.explode.mock.calls[0][1]).toBe(5);
  });

  it('answers 404 when the package says the item does not exist', async () => {
    bomModel.explode.mockRejectedValue(notFound());

    const res = await request(app).get('/api/items/999999/bom').set(auth);

    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Item not found: 999999');
  });

  it('answers 400 for an id that is not a number', async () => {
    const res = await request(app).get('/api/items/abc/bom').set(auth);

    expect(res.status).toBe(400);
    expect(bomModel.explode).not.toHaveBeenCalled();
  });
});

describe('GET /api/items/:id/where-used', () => {
  it('returns the parents', async () => {
    bomModel.whereUsed.mockResolvedValue([{ level: 1, itemNumber: 'EB-1220' }]);

    const res = await request(app).get('/api/items/8/where-used').set(auth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ itemId: 8, parents: [{ level: 1, itemNumber: 'EB-1220' }] });
  });

  it('answers 404 for a missing item', async () => {
    bomModel.whereUsed.mockRejectedValue(notFound());

    const res = await request(app).get('/api/items/999999/where-used').set(auth);

    expect(res.status).toBe(404);
  });
});