const mockCommit = jest.fn();
jest.mock('../src/models/item.model');
jest.mock('../src/middlewares/dbSession', () => (req, res, next) => {
  req.db = { commit: mockCommit };
  next();
});

const request = require('supertest');
const app = require('../src/app');
const itemModel = require('../src/models/item.model');
const { signToken } = require('../src/utils/token');

const auth = { Authorization: `Bearer ${signToken({ id: 1, role: 'ENGINEER' })}` };

beforeEach(() => {
  jest.resetAllMocks();
});

describe('GET /api/items', () => {
  it('needs a token', async () => {
    const res = await request(app).get('/api/items');

    expect(res.status).toBe(401);
  });

  it('uses the defaults and reports the paging', async () => {
    itemModel.list.mockResolvedValue({ items: [{ id: 1 }], total: 45 });

    const res = await request(app).get('/api/items').set(auth);

    expect(res.status).toBe(200);
    expect(itemModel.list.mock.calls[0][1]).toEqual({
      search: undefined, status: undefined, page: 1, pageSize: 20,
    });
    expect(res.body).toEqual({ items: [{ id: 1 }], page: 1, pageSize: 20, total: 45, totalPages: 3 });
  });

  it('passes search, status and paging to the model as numbers', async () => {
    itemModel.list.mockResolvedValue({ items: [], total: 0 });

    await request(app).get('/api/items?search=%20bolt%20&status=ACTIVE&page=2&pageSize=5').set(auth);

    expect(itemModel.list.mock.calls[0][1]).toEqual({
      search: 'bolt', status: 'ACTIVE', page: 2, pageSize: 5,
    });
  });

  it.each([
    ['an unknown status', 'status=DONE'],
    ['page 0', 'page=0'],
    ['a page size over 100', 'pageSize=101'],
  ])('answers 400 for %s', async (label, query) => {
    const res = await request(app).get(`/api/items?${query}`).set(auth);

    expect(res.status).toBe(400);
    expect(itemModel.list).not.toHaveBeenCalled();
  });
});

describe('GET /api/items/:id', () => {
  it('returns the item', async () => {
    itemModel.findById.mockResolvedValue({ id: 5, itemNumber: 'EB-1000' });

    const res = await request(app).get('/api/items/5').set(auth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ item: { id: 5, itemNumber: 'EB-1000' } });
    expect(itemModel.findById.mock.calls[0][1]).toBe(5);
  });

  it('answers 404 for an item that does not exist', async () => {
    itemModel.findById.mockResolvedValue(null);

    const res = await request(app).get('/api/items/999999').set(auth);

    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Item not found: 999999');
  });

  it('answers 400 for an id that is not a number', async () => {
    const res = await request(app).get('/api/items/abc').set(auth);

    expect(res.status).toBe(400);
    expect(itemModel.findById).not.toHaveBeenCalled();
  });
});