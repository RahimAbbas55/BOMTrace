jest.mock('../src/models/changeOrder.model');
jest.mock('../src/middlewares/dbSession', () => (req, res, next) => {
  req.db = {};
  next();
});

const request = require('supertest');
const app = require('../src/app');
const model = require('../src/models/changeOrder.model');
const { signToken } = require('../src/utils/token');

const auth = { Authorization: `Bearer ${signToken({ id: 1, role: 'ENGINEER' })}` };

beforeEach(() => {
  jest.resetAllMocks();
});

describe('GET /api/change-orders', () => {
  it('needs a token', async () => {
    const res = await request(app).get('/api/change-orders');

    expect(res.status).toBe(401);
  });

  it('uses the defaults and reports the paging', async () => {
    model.list.mockResolvedValue({ changeOrders: [{ id: 1 }], total: 45 });

    const res = await request(app).get('/api/change-orders').set(auth);

    expect(res.status).toBe(200);
    expect(model.list.mock.calls[0][1]).toEqual({ status: undefined, page: 1, pageSize: 20 });
    expect(res.body).toEqual({ changeOrders: [{ id: 1 }], page: 1, pageSize: 20, total: 45, totalPages: 3 });
  });

  it('passes the status and paging to the model', async () => {
    model.list.mockResolvedValue({ changeOrders: [], total: 0 });

    await request(app).get('/api/change-orders?status=SUBMITTED&page=2&pageSize=5').set(auth);

    expect(model.list.mock.calls[0][1]).toEqual({ status: 'SUBMITTED', page: 2, pageSize: 5 });
  });

  it.each([
    ['an unknown status', 'status=DONE'],
    ['page 0', 'page=0'],
    ['a page size over 100', 'pageSize=101'],
  ])('answers 400 for %s', async (label, query) => {
    const res = await request(app).get(`/api/change-orders?${query}`).set(auth);

    expect(res.status).toBe(400);
    expect(model.list).not.toHaveBeenCalled();
  });
});

describe('GET /api/change-orders/:id', () => {
  it('returns the header with its lines and approvals', async () => {
    model.findById.mockResolvedValue({ id: 3, coNumber: 'CO-2026-003' });
    model.findLines.mockResolvedValue([{ id: 10 }]);
    model.findApprovals.mockResolvedValue([{ id: 20 }]);

    const res = await request(app).get('/api/change-orders/3').set(auth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      changeOrder: { id: 3, coNumber: 'CO-2026-003', lines: [{ id: 10 }], approvals: [{ id: 20 }] },
    });
  });

  it('answers 404 without reading lines when the change order does not exist', async () => {
    model.findById.mockResolvedValue(null);

    const res = await request(app).get('/api/change-orders/999999').set(auth);

    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Change order not found: 999999');
    expect(model.findLines).not.toHaveBeenCalled();
  });

  it('answers 400 for an id that is not a number', async () => {
    const res = await request(app).get('/api/change-orders/abc').set(auth);

    expect(res.status).toBe(400);
    expect(model.findById).not.toHaveBeenCalled();
  });
});