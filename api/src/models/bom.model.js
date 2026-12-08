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

// the package checks cycles, duplicates, obsolete items and quantities
async function createLine(conn, { parentItemId, childItemId, quantity }) {
  const result = await conn.execute(
    'BEGIN :id := plm_pkg.add_bom_line(:parent, :child, :qty); END;',
    {
      id: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
      parent: parentItemId,
      child: childItemId,
      qty: quantity,
    }
  );
  return result.outBinds.id;
}

async function removeLine(conn, id) {
  await conn.execute('BEGIN plm_pkg.remove_bom_line(:id); END;', { id });
}

async function findLine(conn, id) {
  const result = await conn.execute(
    `SELECT b.bom_line_id, b.parent_item_id, p.item_number AS parent_number,
            b.child_item_id, c.item_number AS child_number, b.quantity
     FROM bom_lines b
     JOIN items p ON p.item_id = b.parent_item_id
     JOIN items c ON c.item_id = b.child_item_id
     WHERE b.bom_line_id = :id`,
    { id },
    asObjects
  );
  const row = result.rows[0];
  return row
    ? {
        id: row.BOM_LINE_ID,
        parentItemId: row.PARENT_ITEM_ID,
        parentItemNumber: row.PARENT_NUMBER,
        childItemId: row.CHILD_ITEM_ID,
        childItemNumber: row.CHILD_NUMBER,
        quantity: row.QUANTITY,
      }
    : null;
}

module.exports = { explode, whereUsed, createLine, removeLine, findLine };