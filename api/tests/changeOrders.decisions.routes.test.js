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

const engineer = { Authorization: `Bearer ${signToken({ id: 1, role: 'ENGINEER' })}` };
const approver = { Authorization: `Bearer ${signToken({ id: 2, role: 'APPROVER' })}` };

function packageError(code, text) {
  return Object.assign(new Error(`ORA-${code}: ${text}`), { errorNum: code });
}

beforeEach(() => {
  jest.resetAllMocks();
  mockExecute.mockResolvedValue({});
  model.findById.mockResolvedValue({ id: 5, status: 'APPROVED' });
  model.findLines.mockResolvedValue([]);
  model.findApprovals.mockResolvedValue([]);
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('POST /api/change-orders/:id/approve', () => {
  it('needs a token', async () => {
    const res = await request(app).post('/api/change-orders/5/approve');

    expect(res.status).toBe(401);
  });

  it('refuses an engineer before touching anything', async () => {
    const res = await request(app).post('/api/change-orders/5/approve').set(engineer);

    expect(res.status).toBe(403);
    expect(model.approve).not.toHaveBeenCalled();
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('approves as the logged in approver and commits', async () => {
    const res = await request(app)
      .post('/api/change-orders/5/approve')
      .set(approver)
      .send({ comments: ' Looks good ' });

    expect(res.status).toBe(200);
    expect(model.approve.mock.calls[0].slice(1)).toEqual([5, 2, 'Looks good']);
    expect(mockExecute).toHaveBeenCalledWith('BEGIN plm_audit.set_user(:id); END;', { id: 2 });
    expect(mockCommit).toHaveBeenCalledTimes(1);
  });

  it('accepts an approval without any body', async () => {
    const res = await request(app).post('/api/change-orders/5/approve').set(approver);

    expect(res.status).toBe(200);
    expect(model.approve.mock.calls[0].slice(1)).toEqual([5, 2, undefined]);
  });

  it('answers 403 when the package finds a self approval, without committing', async () => {
    model.approve.mockRejectedValue(
      packageError(20010, 'The creator cannot approve their own change order CO-2026-006')
    );

    const res = await request(app).post('/api/change-orders/5/approve').set(approver);

    expect(res.status).toBe(403);
    expect(mockCommit).not.toHaveBeenCalled();
  });

  it('answers 409 for a change order that was not submitted', async () => {
    model.approve.mockRejectedValue(
      packageError(20006, 'Change order CO-2026-006 cannot move from DRAFT to APPROVED')
    );

    const res = await request(app).post('/api/change-orders/5/approve').set(approver);

    expect(res.status).toBe(409);
    expect(mockCommit).not.toHaveBeenCalled();
  });
});

describe('POST /api/change-orders/:id/reject', () => {
  it('refuses an engineer', async () => {
    const res = await request(app).post('/api/change-orders/5/reject').set(engineer).send({ comments: 'No' });

    expect(res.status).toBe(403);
    expect(model.reject).not.toHaveBeenCalled();
  });

  it.each([
    ['no comment', {}],
    ['a blank comment', { comments: '   ' }],
  ])('answers 400 for %s', async (label, body) => {
    const res = await request(app).post('/api/change-orders/5/reject').set(approver).send(body);

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('A comment is required');
    expect(model.reject).not.toHaveBeenCalled();
  });

  it('rejects with a comment and commits', async () => {
    const res = await request(app)
      .post('/api/change-orders/5/reject')
      .set(approver)
      .send({ comments: 'Too risky' });

    expect(res.status).toBe(200);
    expect(model.reject.mock.calls[0].slice(1)).toEqual([5, 2, 'Too risky']);
    expect(mockCommit).toHaveBeenCalledTimes(1);
  });
});

describe('POST /api/change-orders/:id/implement', () => {
  it('refuses an engineer', async () => {
    const res = await request(app).post('/api/change-orders/5/implement').set(engineer);

    expect(res.status).toBe(403);
    expect(model.implement).not.toHaveBeenCalled();
  });

  it('implements as the logged in approver and commits', async () => {
    const res = await request(app).post('/api/change-orders/5/implement').set(approver);

    expect(res.status).toBe(200);
    expect(model.implement.mock.calls[0].slice(1)).toEqual([5, 2]);
    expect(mockCommit).toHaveBeenCalledTimes(1);
  });

  it('answers 422 for a stale change, without committing', async () => {
    model.implement.mockRejectedValue(
      packageError(20012, 'Stale change: quantity of EB-2202 in EB-1320 is now 34 but the change order expects 36')
    );

    const res = await request(app).post('/api/change-orders/5/implement').set(approver);

    expect(res.status).toBe(422);
    expect(res.body.message).toContain('Stale change');
    expect(mockCommit).not.toHaveBeenCalled();
  });

  it('answers 409 for a change order that is not approved', async () => {
    model.implement.mockRejectedValue(
      packageError(20006, 'Change order CO-2026-003 cannot move from SUBMITTED to IMPLEMENTED')
    );

    const res = await request(app).post('/api/change-orders/5/implement').set(approver);

    expect(res.status).toBe(409);
  });
});

describe('GET /api/change-orders/:id/impact', () => {
  it('needs a token', async () => {
    const res = await request(app).get('/api/change-orders/5/impact');

    expect(res.status).toBe(401);
  });

  it('lets an engineer read the report', async () => {
    model.impact.mockResolvedValue([{ lineId: 1, affected: [{ itemNumber: 'EB-1000' }] }]);

    const res = await request(app).get('/api/change-orders/5/impact').set(engineer);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ changeOrderId: 5, lines: [{ lineId: 1, affected: [{ itemNumber: 'EB-1000' }] }] });
  });

  it('answers 404 for a change order that does not exist', async () => {
    model.impact.mockRejectedValue(packageError(20005, 'Change order not found: 999999'));

    const res = await request(app).get('/api/change-orders/999999/impact').set(engineer);

    expect(res.status).toBe(404);
  });
});