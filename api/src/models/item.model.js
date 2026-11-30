const oracledb = require('oracledb');

const asObjects = { outFormat: oracledb.OUT_FORMAT_OBJECT };

// % and _ are wildcards in LIKE, a search for 100% must not match everything
const likePattern = (text) => `%${text.toUpperCase().replace(/[\\%_]/g, '\\$&')}%`;

const filter = `
  WHERE (:status IS NULL OR i.lifecycle_status = :status)
    AND (:pattern IS NULL
         OR UPPER(i.item_number) LIKE :pattern ESCAPE '\\'
         OR UPPER(i.name) LIKE :pattern ESCAPE '\\')`;

function toItem(row) {
  return {
    id: row.ITEM_ID,
    itemNumber: row.ITEM_NUMBER,
    name: row.NAME,
    description: row.DESCRIPTION,
    itemType: row.ITEM_TYPE,
    lifecycleStatus: row.LIFECYCLE_STATUS,
    uom: row.UOM,
    createdAt: row.CREATED_AT,
  };
}

// one page of items and the total number of matches
async function list(conn, { search, status, page, pageSize }) {
  const binds = { status: status || null, pattern: search ? likePattern(search) : null };

  const count = await conn.execute(
    `SELECT COUNT(*) AS total FROM items i ${filter}`,
    binds,
    asObjects
  );

  const rows = await conn.execute(
    `SELECT i.item_id, i.item_number, i.name, i.description, i.item_type,
            i.lifecycle_status, i.uom, i.created_at
     FROM items i ${filter}
     ORDER BY i.item_number
     OFFSET :skip ROWS FETCH NEXT :take ROWS ONLY`,
    { ...binds, skip: (page - 1) * pageSize, take: pageSize },
    asObjects
  );

  return { items: rows.rows.map(toItem), total: count.rows[0].TOTAL };
}

// returns the item with its creator, or null
async function findById(conn, id) {
  const result = await conn.execute(
    `SELECT i.item_id, i.item_number, i.name, i.description, i.item_type,
            i.lifecycle_status, i.uom, i.created_at, u.email AS created_by
     FROM items i
     JOIN users u ON u.user_id = i.created_by
     WHERE i.item_id = :id`,
    { id },
    asObjects
  );
  const row = result.rows[0];
  return row ? { ...toItem(row), createdBy: row.CREATED_BY } : null;
}

// the package checks the rules and raises ORA-200xx errors, the error handler maps them to HTTP
async function create(conn, { createdBy, itemNumber, name, itemType, description, uom }) {
  const result = await conn.execute(
    'BEGIN :id := plm_pkg.create_item(:createdBy, :itemNumber, :name, :itemType, :description, :uom); END;',
    {
      id: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
      createdBy,
      itemNumber,
      name,
      itemType,
      description: description ?? null,
      uom: uom ?? null,
    }
  );
  return result.outBinds.id;
}

// a null argument keeps the current value
async function update(conn, id, { name, description, uom }) {
  await conn.execute('BEGIN plm_pkg.update_item(:id, :name, :description, :uom); END;', {
    id,
    name: name ?? null,
    description: description ?? null,
    uom: uom ?? null,
  });
}

module.exports = { list, findById, create, update };