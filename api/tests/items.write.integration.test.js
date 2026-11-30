const request = require('supertest');
const app = require('../src/app');
const { signToken } = require('../src/utils/token');
const { initPool, closePool, withConnection } = require('../src/config/db');

const number = `JEST-${Date.now()}`;
let engineerId;
let auth;

// these items are really committed, so they and their audit rows are removed again
async function removeTestItems() {
  await withConnection(async (conn) => {
    const ids = await conn.execute("SELECT item_id FROM items WHERE item_number LIKE 'JEST-%'");
    await conn.execute("DELETE FROM items WHERE item_number LIKE 'JEST-%'");
    for (const row of ids.rows) {
      await conn.execute(
        "DELETE FROM audit_log WHERE table_name = 'ITEMS' AND record_id = :id",
        { id: row.ITEM_ID }
      );
    }
    await conn.commit();
  });
}

beforeAll(async () => {
  await initPool();
  await removeTestItems();
  const user = await withConnection((conn) =>
    conn.execute("SELECT user_id FROM users WHERE email = 'engineer@bomtrace.dev'")
  );
  engineerId = user.rows[0].USER_ID;
  auth = { Authorization: `Bearer ${signToken({ id: engineerId, role: 'ENGINEER' })}` };
});

afterAll(async () => {
  await removeTestItems();
  await closePool();
});

describe('creating and updating items with a real database', () => {
  let itemId;

  it('creates a PROTOTYPE item owned by the logged in user', async () => {
    const res = await request(app)
      .post('/api/items')
      .set(auth)
      .send({ itemNumber: number.toLowerCase(), name: '  Jest part  ', itemType: 'BUY' });

    expect(res.status).toBe(201);
    expect(res.body.item).toMatchObject({
      itemNumber: number, name: 'Jest part', lifecycleStatus: 'PROTOTYPE', uom: 'EA',
      createdBy: 'engineer@bomtrace.dev',
    });
    itemId = res.body.item.id;
  });

  it('refuses a second item with the same number', async () => {
    const res = await request(app)
      .post('/api/items')
      .set(auth)
      .send({ itemNumber: number, name: 'Again', itemType: 'MAKE' });

    expect(res.status).toBe(409);
    expect(res.body.message).toContain('already exists');
  });

  it('updates the item and leaves the lifecycle alone', async () => {
    const res = await request(app)
      .patch(`/api/items/${itemId}`)
      .set(auth)
      .send({ description: 'Edited', lifecycleStatus: 'ACTIVE' });

    expect(res.status).toBe(200);
    expect(res.body.item).toMatchObject({ description: 'Edited', lifecycleStatus: 'PROTOTYPE' });
  });

  it('refuses to edit an obsolete item and a missing one', async () => {
    const obsolete = await withConnection((conn) =>
      conn.execute("SELECT item_id FROM items WHERE item_number = 'EB-2999'")
    );

    const locked = await request(app)
      .patch(`/api/items/${obsolete.rows[0].ITEM_ID}`)
      .set(auth)
      .send({ name: 'Rename' });
    const missing = await request(app).patch('/api/items/999999').set(auth).send({ name: 'Rename' });

    expect(locked.status).toBe(409);
    expect(locked.body.message).toContain('OBSOLETE');
    expect(missing.status).toBe(404);
  });

  it('records the logged in user in the audit trail', async () => {
    const audit = await withConnection((conn) =>
      conn.execute(
        `SELECT action, changed_by FROM audit_log
         WHERE table_name = 'ITEMS' AND record_id = :id ORDER BY audit_id`,
        { id: itemId }
      )
    );

    expect(audit.rows.map((row) => row.ACTION)).toEqual(['INSERT', 'UPDATE']);
    expect(audit.rows.every((row) => row.CHANGED_BY === engineerId)).toBe(true);
  });
});