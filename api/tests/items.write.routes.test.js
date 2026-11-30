const mockCommit = jest.fn();
const mockExecute = jest.fn();
jest.mock('../src/models/item.model');
jest.mock('../src/middlewares/dbSession', () => (req, res, next) => {
  req.db = { commit: mockCommit, execute: mockExecute };
  next();
});

const request = require('supertest');
const app = require('../src/app');
const itemModel = require('../src/models/item.model');
const { signToken } = require('../src/utils/token');

const auth = { Authorization: `Bearer ${signToken({ id: 1, role: 'ENGINEER' })}` };
const validItem = { itemNumber: 'ab-100', name: 'Test part', itemType: 'BUY' };

beforeEach(() => {
  jest.resetAllMocks();
  mockExecute.mockResolvedValue({});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('POST /api/items', () => {
  it('needs a token', async () => {
    const res = await request(app).post('/api/items').send(validItem);

    expect(res.status).toBe(401);
  });

  it('creates the item as the logged in user, commits, and returns it', async () => {
    itemModel.create.mockResolvedValue(77);
    itemModel.findById.mockResolvedValue({ id: 77, itemNumber: 'AB-100' });

    const res = await request(app).post('/api/items').set(auth).send(validItem);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ item: { id: 77, itemNumber: 'AB-100' } });
    expect(itemModel.create.mock.calls[0][1]).toEqual({ createdBy: 1, ...validItem });
    expect(mockExecute).toHaveBeenCalledWith('BEGIN plm_audit.set_user(:id); END;', { id: 1 });
    expect(mockCommit).toHaveBeenCalledTimes(1);
  });

  it('ignores a lifecycle status or creator in the body', async () => {
    itemModel.create.mockResolvedValue(78);
    itemModel.findById.mockResolvedValue({ id: 78 });

    await request(app)
      .post('/api/items')
      .set(auth)
      .send({ ...validItem, lifecycleStatus: 'ACTIVE', createdBy: 999 });

    expect(itemModel.create.mock.calls[0][1]).toEqual({ createdBy: 1, ...validItem });
  });

  it.each([
    ['a missing item number', { name: 'x', itemType: 'BUY' }, 'Item number is required'],
    ['a missing name', { itemNumber: 'A', itemType: 'BUY' }, 'Name is required'],
    ['an unknown type', { ...validItem, itemType: 'GADGET' }, 'MAKE, BUY or ASSEMBLY'],
    ['a number over 30 characters', { ...validItem, itemNumber: 'x'.repeat(31) }, 'at most 30'],
  ])('answers 400 for %s and takes no connection action', async (label, body, text) => {
    const res = await request(app).post('/api/items').set(auth).send(body);

    expect(res.status).toBe(400);
    expect(res.body.message).toContain(text);
    expect(itemModel.create).not.toHaveBeenCalled();
  });

  it('answers 409 when the package reports a duplicate number, without committing', async () => {
    itemModel.create.mockRejectedValue(
      Object.assign(new Error('ORA-20015: Item number already exists: AB-100'), { errorNum: 20015 })
    );

    const res = await request(app).post('/api/items').set(auth).send(validItem);

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Item number already exists: AB-100');
    expect(mockCommit).not.toHaveBeenCalled();
  });
});

describe('PATCH /api/items/:id', () => {
  it('updates, commits, and returns the item', async () => {
    itemModel.findById.mockResolvedValue({ id: 5, name: 'New name' });

    const res = await request(app).patch('/api/items/5').set(auth).send({ name: ' New name ' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ item: { id: 5, name: 'New name' } });
    expect(itemModel.update.mock.calls[0].slice(1)).toEqual([5, { name: 'New name' }]);
    expect(mockExecute).toHaveBeenCalledWith('BEGIN plm_audit.set_user(:id); END;', { id: 1 });
    expect(mockCommit).toHaveBeenCalledTimes(1);
  });

  it('answers 400 when there is nothing to update', async () => {
    const res = await request(app).patch('/api/items/5').set(auth).send({});

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('Nothing to update');
    expect(itemModel.update).not.toHaveBeenCalled();
  });

  it('answers 409 for an obsolete item', async () => {
    itemModel.update.mockRejectedValue(
      Object.assign(new Error('ORA-20004: Item EB-2999 is OBSOLETE and cannot be changed or used'), {
        errorNum: 20004,
      })
    );

    const res = await request(app).patch('/api/items/9').set(auth).send({ name: 'Rename' });

    expect(res.status).toBe(409);
    expect(res.body.message).toContain('OBSOLETE');
    expect(mockCommit).not.toHaveBeenCalled();
  });

  it('answers 400 for an id that is not a number', async () => {
    const res = await request(app).patch('/api/items/abc').set(auth).send({ name: 'x' });

    expect(res.status).toBe(400);
    expect(itemModel.update).not.toHaveBeenCalled();
  });
});