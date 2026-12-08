const mockCommit = jest.fn();
const mockExecute = jest.fn();
jest.mock('../src/models/bom.model');
jest.mock('../src/middlewares/dbSession', () => (req, res, next) => {
  req.db = { commit: mockCommit, execute: mockExecute };
  next();
});

const request = require('supertest');
const app = require('../src/app');
const bomModel = require('../src/models/bom.model');
const { signToken } = require('../src/utils/token');

const auth = { Authorization: `Bearer ${signToken({ id: 1, role: 'ENGINEER' })}` };
const body = { parentItemId: 1, childItemId: 2, quantity: 2 };

beforeEach(() => {
  jest.resetAllMocks();
  mockExecute.mockResolvedValue({});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('POST /api/bom-lines', () => {
  it('needs a token', async () => {
    const res = await request(app).post('/api/bom-lines').send(body);

    expect(res.status).toBe(401);
  });

  it('adds the line as the logged in user, commits, and returns it', async () => {
    bomModel.createLine.mockResolvedValue(55);
    bomModel.findLine.mockResolvedValue({ id: 55 });

    const res = await request(app).post('/api/bom-lines').set(auth).send(body);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({ line: { id: 55 } });
    expect(bomModel.createLine.mock.calls[0][1]).toEqual(body);
    expect(mockExecute).toHaveBeenCalledWith('BEGIN plm_audit.set_user(:id); END;', { id: 1 });
    expect(mockCommit).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a missing parent', { childItemId: 2, quantity: 1 }, 'Parent item id is required'],
    ['a zero quantity', { ...body, quantity: 0 }, 'greater than zero'],
    ['a quantity sent as text', { ...body, quantity: '2' }, 'Quantity must be a number'],
  ])('answers 400 for %s', async (label, payload, text) => {
    const res = await request(app).post('/api/bom-lines').set(auth).send(payload);

    expect(res.status).toBe(400);
    expect(res.body.message).toContain(text);
    expect(bomModel.createLine).not.toHaveBeenCalled();
  });

  it('answers 409 when the package finds a cycle, without committing', async () => {
    bomModel.createLine.mockRejectedValue(
      Object.assign(new Error('ORA-20002: BOM cycle: EB-1000 already contains EB-2112'), { errorNum: 20002 })
    );

    const res = await request(app).post('/api/bom-lines').set(auth).send(body);

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('BOM cycle: EB-1000 already contains EB-2112');
    expect(mockCommit).not.toHaveBeenCalled();
  });
});

describe('DELETE /api/bom-lines/:id', () => {
  it('removes the line, commits, and answers 204', async () => {
    const res = await request(app).delete('/api/bom-lines/9').set(auth);

    expect(res.status).toBe(204);
    expect(bomModel.removeLine.mock.calls[0][1]).toBe(9);
    expect(mockCommit).toHaveBeenCalledTimes(1);
  });

  it('answers 404 for a line that does not exist', async () => {
    bomModel.removeLine.mockRejectedValue(
      Object.assign(new Error('ORA-20013: BOM line not found: 999999'), { errorNum: 20013 })
    );

    const res = await request(app).delete('/api/bom-lines/999999').set(auth);

    expect(res.status).toBe(404);
    expect(mockCommit).not.toHaveBeenCalled();
  });

  it('answers 400 for an id that is not a number', async () => {
    const res = await request(app).delete('/api/bom-lines/abc').set(auth);

    expect(res.status).toBe(400);
    expect(bomModel.removeLine).not.toHaveBeenCalled();
  });
});