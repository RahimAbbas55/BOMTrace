const mockCommit = jest.fn();
const mockExecute = jest.fn();
jest.mock('../src/models/changeOrder.model');
jest.mock('../src/middlewares/dbSession', () => (req, res, next) => {
  req.db = { commit: mockCommit, execute: mockExecute };
  next();
});

const request = require('supertest');
const app = require('../src/app');
const model = require('../src/models/changeOrder.model');
const { signToken } = require('../src/utils/token');

const auth = { Authorization: `Bearer ${signToken({ id: 1, role: 'ENGINEER' })}` };
const line = { itemId: 4, changeType: 'ADD_COMPONENT', newValue: 2, relatedItemId: 9 };

function packageError(code, text) {
  return Object.assign(new Error(`ORA-${code}: ${text}`), { errorNum: code });
}

beforeEach(() => {
  jest.resetAllMocks();
  mockExecute.mockResolvedValue({});
  model.findById.mockResolvedValue({ id: 5, coNumber: 'CO-2026-006', status: 'DRAFT' });
  model.findLines.mockResolvedValue([]);
  model.findApprovals.mockResolvedValue([]);
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('POST /api/change-orders', () => {
  it('needs a token', async () => {
    const res = await request(app).post('/api/change-orders').send({ title: 'x' });

    expect(res.status).toBe(401);
  });

  it('creates the change order as the logged in user and returns it', async () => {
    model.create.mockResolvedValue(5);

    const res = await request(app).post('/api/change-orders').set(auth).send({ title: ' Brake upgrade ' });

    expect(res.status).toBe(201);
    expect(res.body.changeOrder).toMatchObject({ id: 5, status: 'DRAFT', lines: [], approvals: [] });
    expect(model.create.mock.calls[0][1]).toEqual({ createdBy: 1, title: 'Brake upgrade' });
    expect(mockExecute).toHaveBeenCalledWith('BEGIN plm_audit.set_user(:id); END;', { id: 1 });
    expect(mockCommit).toHaveBeenCalledTimes(1);
  });

  it('answers 400 without a title', async () => {
    const res = await request(app).post('/api/change-orders').set(auth).send({});

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('Title is required');
    expect(model.create).not.toHaveBeenCalled();
  });
});

describe('POST /api/change-orders/:id/items', () => {
  it('adds the line, commits, and returns the change order', async () => {
    model.addLine.mockResolvedValue(11);

    const res = await request(app).post('/api/change-orders/5/items').set(auth).send(line);

    expect(res.status).toBe(201);
    expect(model.addLine.mock.calls[0].slice(1)).toEqual([5, line]);
    expect(mockCommit).toHaveBeenCalledTimes(1);
    expect(res.body.changeOrder.id).toBe(5);
  });

  it.each([
    ['a missing item id', { changeType: 'CHANGE_QTY' }, 'Item id is required'],
    ['an unknown change type', { itemId: 4, changeType: 'SWAP' }, 'Change type must be'],
    ['a related item id sent as text', { ...line, relatedItemId: '9' }, 'relatedItemId'],
  ])('answers 400 for %s', async (label, payload, text) => {
    const res = await request(app).post('/api/change-orders/5/items').set(auth).send(payload);

    expect(res.status).toBe(400);
    expect(res.body.message).toContain(text);
    expect(model.addLine).not.toHaveBeenCalled();
  });

  it('answers 409 when the package finds a cycle, without committing', async () => {
    model.addLine.mockRejectedValue(packageError(20002, 'BOM cycle: EB-1000 already contains EB-2112'));

    const res = await request(app).post('/api/change-orders/5/items').set(auth).send(line);

    expect(res.status).toBe(409);
    expect(mockCommit).not.toHaveBeenCalled();
  });
});

describe('POST /api/change-orders/:id/submit', () => {
  it('submits, commits, and returns the change order', async () => {
    const res = await request(app).post('/api/change-orders/5/submit').set(auth);

    expect(res.status).toBe(200);
    expect(model.submit.mock.calls[0][1]).toBe(5);
    expect(mockCommit).toHaveBeenCalledTimes(1);
  });

  it('answers 422 for a change order without lines', async () => {
    model.submit.mockRejectedValue(packageError(20007, 'Change order CO-2026-006 has no lines and cannot be submitted'));

    const res = await request(app).post('/api/change-orders/5/submit').set(auth);

    expect(res.status).toBe(422);
    expect(mockCommit).not.toHaveBeenCalled();
  });

  it('answers 404 for a change order that does not exist', async () => {
    model.submit.mockRejectedValue(packageError(20005, 'Change order not found: 999999'));

    const res = await request(app).post('/api/change-orders/999999/submit').set(auth);

    expect(res.status).toBe(404);
  });

  it('answers 400 for an id that is not a number', async () => {
    const res = await request(app).post('/api/change-orders/abc/submit').set(auth);

    expect(res.status).toBe(400);
    expect(model.submit).not.toHaveBeenCalled();
  });
});