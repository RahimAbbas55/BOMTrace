const request = require('supertest');
const app = require('../src/app');
const { signToken } = require('../src/utils/token');
const { initPool, closePool, withConnection } = require('../src/config/db');

const auth = { Authorization: `Bearer ${signToken({ id: 1, role: 'ENGINEER' })}` };

async function idOf(number) {
  const row = await withConnection((conn) =>
    conn.execute('SELECT item_id FROM items WHERE item_number = :num', { num: number })
  );
  return row.rows[0].ITEM_ID;
}

beforeAll(async () => {
  await initPool();
});

afterAll(async () => {
  await closePool();
});

describe('BOM views with the seeded database', () => {
  it('explodes the bike to 4 levels with rolled up quantities', async () => {
    const res = await request(app).get(`/api/items/${await idOf('EB-1000')}/bom`).set(auth);

    expect(res.status).toBe(200);
    expect(res.body.lines).toHaveLength(66);
    expect(Math.max(...res.body.lines.map((line) => line.level))).toBe(4);
    expect(res.body.lines[0].itemNumber).toBe('EB-1100');

    const cell = res.body.lines.find((line) => line.itemNumber === 'EB-2301');
    expect(cell.rolledQty).toBe(40);
  });

  it('lists everything above the MOSFET', async () => {
    const res = await request(app).get(`/api/items/${await idOf('EB-2112')}/where-used`).set(auth);

    expect(res.body.parents.map((parent) => parent.itemNumber)).toEqual([
      'EB-1220', 'EB-1210', 'EB-1200', 'EB-1000',
    ]);
    expect(res.body.parents.every((parent) => parent.totalQty === 6)).toBe(true);
  });

  it('answers 404 for an item that does not exist', async () => {
    const res = await request(app).get('/api/items/999999/bom').set(auth);

    expect(res.status).toBe(404);
  });
});