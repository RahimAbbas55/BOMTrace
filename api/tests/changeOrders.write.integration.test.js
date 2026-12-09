const request = require('supertest');
const app = require('../src/app');
const { signToken } = require('../src/utils/token');
const { initPool, closePool, withConnection } = require('../src/config/db');

let engineerId;
let auth;
let ids = {};
const created = [];

async function idOf(conn, number) {
  const row = await conn.execute('SELECT item_id FROM items WHERE item_number = :num', { num: number });
  return row.rows[0].ITEM_ID;
}

// these change orders are really committed, so they and their audit rows are removed again
async function removeTestChangeOrders() {
  await withConnection(async (conn) => {
    const found = await conn.execute("SELECT co_id FROM change_orders WHERE title LIKE 'JEST %'");
    await conn.execute("DELETE FROM change_orders WHERE title LIKE 'JEST %'");
    for (const row of found.rows) {
      await conn.execute(
        "DELETE FROM audit_log WHERE table_name = 'CHANGE_ORDERS' AND record_id = :id",
        { id: row.CO_ID }
      );
    }
    await conn.commit();
  });
}

beforeAll(async () => {
  await initPool();
  await removeTestChangeOrders();
  await withConnection(async (conn) => {
    ids = {
      frame: await idOf(conn, 'EB-1100'),
      bolt: await idOf(conn, 'EB-2901'),
      bike: await idOf(conn, 'EB-1000'),
      mosfet: await idOf(conn, 'EB-2112'),
    };
    const user = await conn.execute("SELECT user_id FROM users WHERE email = 'engineer@bomtrace.dev'");
    engineerId = user.rows[0].USER_ID;
  });
  auth = { Authorization: `Bearer ${signToken({ id: engineerId, role: 'ENGINEER' })}` };
});

afterAll(async () => {
  await removeTestChangeOrders();
  await closePool();
});

describe('creating and submitting change orders with a real database', () => {
  let coId;

  it('creates a numbered DRAFT owned by the logged in user', async () => {
    const res = await request(app).post('/api/change-orders').set(auth).send({ title: 'JEST first' });

    expect(res.status).toBe(201);
    expect(res.body.changeOrder).toMatchObject({
      status: 'DRAFT', createdBy: 'engineer@bomtrace.dev', lines: [],
    });
    expect(res.body.changeOrder.coNumber).toMatch(/^CO-\d{4}-\d{3,}$/);
    coId = res.body.changeOrder.id;
    created.push(coId);
  });

  it('adds a valid line and records the old and new values', async () => {
    const res = await request(app)
      .post(`/api/change-orders/${coId}/items`)
      .set(auth)
      .send({ itemId: ids.frame, changeType: 'ADD_COMPONENT', newValue: 2, relatedItemId: ids.bolt });

    expect(res.status).toBe(201);
    expect(res.body.changeOrder.lines).toHaveLength(1);
    expect(res.body.changeOrder.lines[0]).toMatchObject({
      changeType: 'ADD_COMPONENT', itemNumber: 'EB-1100', relatedItemNumber: 'EB-2901', newValue: '2',
    });
  });

  it('refuses a cycle with 409 and an incomplete line with 422', async () => {
    const cycle = await request(app)
      .post(`/api/change-orders/${coId}/items`)
      .set(auth)
      .send({ itemId: ids.mosfet, changeType: 'ADD_COMPONENT', newValue: 1, relatedItemId: ids.bike });
    const incomplete = await request(app)
      .post(`/api/change-orders/${coId}/items`)
      .set(auth)
      .send({ itemId: ids.frame, changeType: 'REMOVE_COMPONENT' });

    expect(cycle.status).toBe(409);
    expect(cycle.body.message).toContain('BOM cycle');
    expect(incomplete.status).toBe(422);
  });

  it('submits it, and then refuses a second submit and new lines', async () => {
    const submitted = await request(app).post(`/api/change-orders/${coId}/submit`).set(auth);
    const again = await request(app).post(`/api/change-orders/${coId}/submit`).set(auth);
    const late = await request(app)
      .post(`/api/change-orders/${coId}/items`)
      .set(auth)
      .send({ itemId: ids.frame, changeType: 'ADD_COMPONENT', newValue: 1, relatedItemId: ids.mosfet });

    expect(submitted.status).toBe(200);
    expect(submitted.body.changeOrder.status).toBe('SUBMITTED');
    expect(submitted.body.changeOrder.submittedAt).not.toBeNull();
    expect(again.status).toBe(409);
    expect(late.status).toBe(409);
  });

  it('refuses to submit a change order without lines', async () => {
    const empty = await request(app).post('/api/change-orders').set(auth).send({ title: 'JEST empty' });
    created.push(empty.body.changeOrder.id);

    const res = await request(app).post(`/api/change-orders/${empty.body.changeOrder.id}/submit`).set(auth);

    expect(res.status).toBe(422);
  });

  it('records the logged in user in the audit trail', async () => {
    const audit = await withConnection((conn) =>
      conn.execute(
        `SELECT action, changed_by FROM audit_log
         WHERE table_name = 'CHANGE_ORDERS' AND record_id = :id ORDER BY audit_id`,
        { id: coId }
      )
    );

    expect(audit.rows.map((row) => row.ACTION)).toEqual(['INSERT', 'UPDATE']);
    expect(audit.rows.every((row) => row.CHANGED_BY === engineerId)).toBe(true);
  });
});