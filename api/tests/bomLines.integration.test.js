const request = require('supertest');
const app = require('../src/app');
const { signToken } = require('../src/utils/token');
const { initPool, closePool, withConnection } = require('../src/config/db');

let engineerId;
let auth;
let ids = {};
let lineId;

async function idOf(conn, number) {
  const row = await conn.execute('SELECT item_id FROM items WHERE item_number = :num', { num: number });
  return row.rows[0].ITEM_ID;
}

// the test line is really committed, so the line and its audit rows are removed again
async function removeTestLine() {
  await withConnection(async (conn) => {
    const lines = await conn.execute(
      'SELECT bom_line_id FROM bom_lines WHERE parent_item_id = :p AND child_item_id = :c',
      { p: ids.frame, c: ids.bolt }
    );
    for (const row of lines.rows) {
      await conn.execute('DELETE FROM bom_lines WHERE bom_line_id = :id', { id: row.BOM_LINE_ID });
      await conn.execute(
        "DELETE FROM audit_log WHERE table_name = 'BOM_LINES' AND record_id = :id",
        { id: row.BOM_LINE_ID }
      );
    }
    if (lineId) {
      await conn.execute(
        "DELETE FROM audit_log WHERE table_name = 'BOM_LINES' AND record_id = :id",
        { id: lineId }
      );
    }
    await conn.commit();
  });
}

beforeAll(async () => {
  await initPool();
  await withConnection(async (conn) => {
    ids = {
      frame: await idOf(conn, 'EB-1100'),
      bolt: await idOf(conn, 'EB-2901'),
      bike: await idOf(conn, 'EB-1000'),
      mosfet: await idOf(conn, 'EB-2112'),
      controller: await idOf(conn, 'EB-1220'),
      obsolete: await idOf(conn, 'EB-2999'),
    };
    const user = await conn.execute("SELECT user_id FROM users WHERE email = 'engineer@bomtrace.dev'");
    engineerId = user.rows[0].USER_ID;
  });
  auth = { Authorization: `Bearer ${signToken({ id: engineerId, role: 'ENGINEER' })}` };
  await removeTestLine();
});

afterAll(async () => {
  await removeTestLine();
  await closePool();
});

describe('BOM lines with a real database', () => {
  it('adds a line and records the logged in user in the audit trail', async () => {
    const res = await request(app)
      .post('/api/bom-lines')
      .set(auth)
      .send({ parentItemId: ids.frame, childItemId: ids.bolt, quantity: 2 });

    expect(res.status).toBe(201);
    expect(res.body.line).toMatchObject({
      parentItemNumber: 'EB-1100', childItemNumber: 'EB-2901', quantity: 2,
    });
    lineId = res.body.line.id;

    const audit = await withConnection((conn) =>
      conn.execute(
        "SELECT action, changed_by FROM audit_log WHERE table_name = 'BOM_LINES' AND record_id = :id",
        { id: lineId }
      )
    );
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({ ACTION: 'INSERT', CHANGED_BY: engineerId });
  });

  it('refuses a duplicate, a cycle and an obsolete item with 409', async () => {
    const duplicate = await request(app)
      .post('/api/bom-lines')
      .set(auth)
      .send({ parentItemId: ids.frame, childItemId: ids.bolt, quantity: 1 });
    const cycle = await request(app)
      .post('/api/bom-lines')
      .set(auth)
      .send({ parentItemId: ids.mosfet, childItemId: ids.bike, quantity: 1 });
    const obsolete = await request(app)
      .post('/api/bom-lines')
      .set(auth)
      .send({ parentItemId: ids.controller, childItemId: ids.obsolete, quantity: 1 });

    expect(duplicate.status).toBe(409);
    expect(cycle.status).toBe(409);
    expect(cycle.body.message).toContain('BOM cycle');
    expect(obsolete.status).toBe(409);
    expect(obsolete.body.message).toContain('OBSOLETE');
  });

  it('removes the line, and a second removal is a 404', async () => {
    const removed = await request(app).delete(`/api/bom-lines/${lineId}`).set(auth);
    const again = await request(app).delete(`/api/bom-lines/${lineId}`).set(auth);

    expect(removed.status).toBe(204);
    expect(again.status).toBe(404);
  });
});