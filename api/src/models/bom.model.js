const oracledb = require('oracledb');

const asObjects = { outFormat: oracledb.OUT_FORMAT_OBJECT };

// calls a package function that returns a cursor and reads all of its rows
async function fetchAll(conn, plsql, id) {
  const result = await conn.execute(
    plsql,
    { id, cur: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR } },
    asObjects
  );
  const cursor = result.outBinds.cur;
  try {
    return await cursor.getRows();
  } finally {
    await cursor.close();
  }
}

async function explode(conn, itemId) {
  const rows = await fetchAll(conn, 'BEGIN :cur := plm_pkg.explode_bom(:id); END;', itemId);
  return rows.map((row) => ({
    level: row.LVL,
    itemId: row.ITEM_ID,
    itemNumber: row.ITEM_NUMBER,
    name: row.NAME,
    itemType: row.ITEM_TYPE,
    lifecycleStatus: row.LIFECYCLE_STATUS,
    uom: row.UOM,
    parentItemId: row.PARENT_ITEM_ID,
    qtyPerParent: row.QTY_PER_PARENT,
    rolledQty: row.ROLLED_QTY,
  }));
}

async function whereUsed(conn, itemId) {
  const rows = await fetchAll(conn, 'BEGIN :cur := plm_pkg.where_used(:id); END;', itemId);
  return rows.map((row) => ({
    itemId: row.ITEM_ID,
    itemNumber: row.ITEM_NUMBER,
    name: row.NAME,
    itemType: row.ITEM_TYPE,
    lifecycleStatus: row.LIFECYCLE_STATUS,
    level: row.LVL,
    totalQty: row.TOTAL_QTY,
  }));
}

module.exports = { explode, whereUsed };