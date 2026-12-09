const request = require('supertest');
const app = require('../src/app');
const { signToken } = require('../src/utils/token');
const { initPool, closePool, withConnection } = require('../src/config/db');

let ids = {};
let engineerId;
let approverId;
let engineer;
let approver;

async function itemId(conn, number) {
  const row = await conn.execute('SELECT item_id FROM items WHERE item_number = :num', { num: number });
  return row.rows[0].ITEM_ID;
}

// the flow commits for real, so change orders, approvals, the added BOM line
// and every audit row they produced are removed again
async function cleanup() {
  await withConnection(async (conn) => {
    const orders = await conn.execute("SELECT co_id FROM change_orders WHERE title LIKE 'WFJEST %'");
    const lines = await conn.execute(
      'SELECT bom_line_id FROM bom_lines WHERE parent_item_id = :p AND child_item_id = :c',
      { p: ids.frame, c: ids.bolt }
    );
    await conn.execute(
      "DELETE FROM approvals WHERE co_id IN (SELECT co_id FROM change_orders WHERE title LIKE 'WFJEST %')"
    );
    await conn.execute("DELETE FROM change_orders WHERE title LIKE 'WFJEST %'");
    await conn.execute('DELETE FROM bom_lines WHERE parent_item_id = :p AND child_item_id = :c', {
      p: ids.frame, c: ids.bolt,
    });
    for (const row of orders.rows) {
      await conn.execute(
        "DELETE FROM audit_log WHERE table_name = 'CHANGE_ORDERS' AND record_id = :id",
        { id: row.CO_ID }
      );
    }
    for (const row of lines.rows) {
      await conn.execute(
        "DELETE FROM audit_log WHERE table_name = 'BOM_LINES' AND record_id = :id",
        { id: row.BOM_LINE_ID }
      );
    }
    await conn.commit();
  });
}

const draft = (token, title) => request(app).post('/api/change-orders').set(token).send({ title });

beforeAll(async () => {
  await initPool();
  await withConnection(async (conn) => {
    ids = {
      frame: await itemId(conn, 'EB-1100'),
      bolt: await itemId(conn, 'EB-2901'),
      cockpit: await itemId(conn, 'EB-1500'),
      bolt8: await itemId(conn, 'EB-2902'),
    };
    const users = await conn.execute(
      "SELECT user_id, role FROM users WHERE email IN ('engineer@bomtrace.dev', 'approver@bomtrace.dev')"
    );
    engineerId = users.rows.find((row) => row.ROLE === 'ENGINEER').USER_ID;
    approverId = users.rows.find((row) => row.ROLE === 'APPROVER').USER_ID;
  });
  engineer = { Authorization: `Bearer ${signToken({ id: engineerId, role: 'ENGINEER' })}` };
  approver = { Authorization: `Bearer ${signToken({ id: approverId, role: 'APPROVER' })}` };
  await cleanup();
});

afterAll(async () => {
  await cleanup();
  await closePool();
});

describe('the whole workflow through the API', () => {
  let coId;

  it('an engineer drafts and submits, and the impact report shows the bike', async () => {
    coId = (await draft(engineer, 'WFJEST flow')).body.changeOrder.id;
    await request(app)
      .post(`/api/change-orders/${coId}/items`)
      .set(engineer)
      .send({ itemId: ids.frame, changeType: 'ADD_COMPONENT', newValue: 2, relatedItemId: ids.bolt });

    const impact = await request(app).get(`/api/change-orders/${coId}/impact`).set(engineer);
    const submitted = await request(app).post(`/api/change-orders/${coId}/submit`).set(engineer);

    expect(impact.status).toBe(200);
    expect(impact.body.lines).toHaveLength(1);
    expect(impact.body.lines[0].affected).toEqual([
      expect.objectContaining({ itemNumber: 'EB-1000', level: 1, totalQty: 1, isTopLevel: true }),
    ]);
    expect(submitted.body.changeOrder.status).toBe('SUBMITTED');
  });

  it('an engineer cannot decide or implement', async () => {
    const approve = await request(app).post(`/api/change-orders/${coId}/approve`).set(engineer);
    const reject = await request(app)
      .post(`/api/change-orders/${coId}/reject`)
      .set(engineer)
      .send({ comments: 'No' });
    const implement = await request(app).post(`/api/change-orders/${coId}/implement`).set(engineer);

    expect([approve.status, reject.status, implement.status]).toEqual([403, 403, 403]);
  });

  it('an approver cannot approve their own change order but can reject it with a comment', async () => {
    const own = (await draft(approver, 'WFJEST own')).body.changeOrder.id;
    await request(app)
      .post(`/api/change-orders/${own}/items`)
      .set(approver)
      .send({ itemId: ids.cockpit, changeType: 'ADD_COMPONENT', newValue: 1, relatedItemId: ids.bolt8 });
    await request(app).post(`/api/change-orders/${own}/submit`).set(approver);

    const self = await request(app).post(`/api/change-orders/${own}/approve`).set(approver);
    const noComment = await request(app).post(`/api/change-orders/${own}/reject`).set(approver).send({});
    const rejected = await request(app)
      .post(`/api/change-orders/${own}/reject`)
      .set(approver)
      .send({ comments: 'Withdrawn' });

    expect(self.status).toBe(403);
    expect(noComment.status).toBe(400);
    expect(rejected.status).toBe(200);
    expect(rejected.body.changeOrder.status).toBe('REJECTED');
    expect(rejected.body.changeOrder.approvals[0]).toMatchObject({ decision: 'REJECTED', comments: 'Withdrawn' });
  });

  it('an approver approves and implements, and a second implement is refused', async () => {
    const approved = await request(app)
      .post(`/api/change-orders/${coId}/approve`)
      .set(approver)
      .send({ comments: 'Fine' });
    const implemented = await request(app).post(`/api/change-orders/${coId}/implement`).set(approver);
    const again = await request(app).post(`/api/change-orders/${coId}/implement`).set(approver);

    expect(approved.body.changeOrder.status).toBe('APPROVED');
    expect(approved.body.changeOrder.approvals[0]).toMatchObject({ decision: 'APPROVED', comments: 'Fine' });
    expect(implemented.status).toBe(200);
    expect(implemented.body.changeOrder.status).toBe('IMPLEMENTED');
    expect(again.status).toBe(409);
  });

  it('the BOM changed and the audit trail names the approver', async () => {
    const line = await withConnection((conn) =>
      conn.execute(
        'SELECT quantity, bom_line_id FROM bom_lines WHERE parent_item_id = :p AND child_item_id = :c',
        { p: ids.frame, c: ids.bolt }
      )
    );
    expect(line.rows).toHaveLength(1);
    expect(line.rows[0].QUANTITY).toBe(2);

    const audit = await withConnection((conn) =>
      conn.execute(
        "SELECT changed_by FROM audit_log WHERE table_name = 'BOM_LINES' AND record_id = :id AND action = 'INSERT'",
        { id: line.rows[0].BOM_LINE_ID }
      )
    );
    expect(audit.rows).toEqual([{ CHANGED_BY: approverId }]);
  });
});