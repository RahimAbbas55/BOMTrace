const request = require('supertest');
const app = require('../src/app');
const { signToken } = require('../src/utils/token');
const { initPool, closePool, withConnection } = require('../src/config/db');

const auth = { Authorization: `Bearer ${signToken({ id: 1, role: 'ENGINEER' })}` };

async function idOf(number) {
  const row = await withConnection((conn) =>
    conn.execute('SELECT co_id FROM change_orders WHERE co_number = :num', { num: number })
  );
  return row.rows[0].CO_ID;
}

beforeAll(async () => {
  await initPool();
});

afterAll(async () => {
  await closePool();
});

describe('change orders with the seeded database', () => {
  it('lists the five seeded change orders and filters by status', async () => {
    const all = await request(app).get('/api/change-orders').set(auth);
    const submitted = await request(app).get('/api/change-orders?status=SUBMITTED').set(auth);

    expect(all.status).toBe(200);
    expect(all.body.total).toBeGreaterThanOrEqual(5);
    expect(submitted.body.changeOrders.map((co) => co.coNumber)).toContain('CO-2026-003');
    expect(submitted.body.changeOrders.every((co) => co.status === 'SUBMITTED')).toBe(true);
  });

  it('returns a rejected change order with its line and the rejection comment', async () => {
    const res = await request(app).get(`/api/change-orders/${await idOf('CO-2026-004')}`).set(auth);
    const co = res.body.changeOrder;

    expect(res.status).toBe(200);
    expect(co).toMatchObject({ coNumber: 'CO-2026-004', status: 'REJECTED', createdBy: 'engineer@bomtrace.dev' });
    expect(co.lines).toHaveLength(1);
    expect(co.lines[0]).toMatchObject({
      changeType: 'REMOVE_COMPONENT', itemNumber: 'EB-1110', relatedItemNumber: 'EB-2013', oldValue: '2',
    });
    expect(co.approvals).toHaveLength(1);
    expect(co.approvals[0]).toMatchObject({ approver: 'approver@bomtrace.dev', decision: 'REJECTED' });
    expect(co.approvals[0].comments).toContain('Bearings are required');
  });

  it('returns lifecycle lines without a related item, and answers 404 for a missing one', async () => {
    const res = await request(app).get(`/api/change-orders/${await idOf('CO-2026-003')}`).set(auth);
    const missing = await request(app).get('/api/change-orders/999999').set(auth);

    expect(res.body.changeOrder.lines.map((line) => line.itemNumber)).toEqual(['EB-1510', 'EB-2403']);
    expect(res.body.changeOrder.lines[0].relatedItemNumber).toBeNull();
    expect(res.body.changeOrder.approvals).toEqual([]);
    expect(missing.status).toBe(404);
  });
});