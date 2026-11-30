const request = require('supertest');
const app = require('../src/app');
const { signToken } = require('../src/utils/token');
const { initPool, closePool, withConnection } = require('../src/config/db');

const auth = { Authorization: `Bearer ${signToken({ id: 1, role: 'ENGINEER' })}` };

beforeAll(async () => {
  await initPool();
});

afterAll(async () => {
  await closePool();
});

describe('items with the seeded database', () => {
  it('finds the two bolts by name, whatever the case', async () => {
    const res = await request(app).get('/api/items?search=BOLT').set(auth);

    expect(res.status).toBe(200);
    expect(res.body.items.map((item) => item.itemNumber)).toEqual(['EB-2901', 'EB-2902']);
    expect(res.body.total).toBe(2);
  });

  it('filters by status and pages the whole list', async () => {
    const obsolete = await request(app).get('/api/items?status=OBSOLETE').set(auth);
    const page = await request(app).get('/api/items?pageSize=10').set(auth);

    expect(obsolete.body.items.map((item) => item.itemNumber)).toEqual(['EB-2999']);
    expect(page.body.items).toHaveLength(10);
    expect(page.body.total).toBeGreaterThanOrEqual(58);
  });

  it('returns an item by id and answers 404 for a missing one', async () => {
    const row = await withConnection((conn) =>
      conn.execute("SELECT item_id FROM items WHERE item_number = 'EB-1000'")
    );
    const id = row.rows[0].ITEM_ID;

    const found = await request(app).get(`/api/items/${id}`).set(auth);
    const missing = await request(app).get('/api/items/999999').set(auth);

    expect(found.status).toBe(200);
    expect(found.body.item).toMatchObject({
      itemNumber: 'EB-1000', itemType: 'ASSEMBLY', createdBy: 'engineer@bomtrace.dev',
    });
    expect(missing.status).toBe(404);
  });
});