const oracledb = require('oracledb');

const asObjects = { outFormat: oracledb.OUT_FORMAT_OBJECT };

const toHeader = (row) => ({
  id: row.CO_ID,
  coNumber: row.CO_NUMBER,
  title: row.TITLE,
  description: row.DESCRIPTION,
  status: row.STATUS,
  createdBy: row.CREATED_BY,
  createdAt: row.CREATED_AT,
  submittedAt: row.SUBMITTED_AT,
  decidedAt: row.DECIDED_AT,
});

const columns = `c.co_id, c.co_number, c.title, c.description, c.status,
                 u.email AS created_by, c.created_at, c.submitted_at, c.decided_at`;

// one page of change orders, newest first, and the total number of matches
async function list(conn, { status, page, pageSize }) {
  const filter = 'WHERE (:status IS NULL OR c.status = :status)';
  const binds = { status: status || null };

  const count = await conn.execute(
    `SELECT COUNT(*) AS total FROM change_orders c ${filter}`,
    binds,
    asObjects
  );
  const rows = await conn.execute(
    `SELECT ${columns}
     FROM change_orders c
     JOIN users u ON u.user_id = c.created_by
     ${filter}
     ORDER BY c.created_at DESC, c.co_id DESC
     OFFSET :skip ROWS FETCH NEXT :take ROWS ONLY`,
    { ...binds, skip: (page - 1) * pageSize, take: pageSize },
    asObjects
  );

  return { changeOrders: rows.rows.map(toHeader), total: count.rows[0].TOTAL };
}

// the header of one change order, or null
async function findById(conn, id) {
  const result = await conn.execute(
    `SELECT ${columns}
     FROM change_orders c
     JOIN users u ON u.user_id = c.created_by
     WHERE c.co_id = :id`,
    { id },
    asObjects
  );
  return result.rows[0] ? toHeader(result.rows[0]) : null;
}

async function findLines(conn, id) {
  const result = await conn.execute(
    `SELECT l.co_item_id, l.change_type, i.item_number, i.name AS item_name,
            r.item_number AS related_item_number, r.name AS related_item_name,
            l.old_value, l.new_value
     FROM change_order_items l
     JOIN items i ON i.item_id = l.item_id
     LEFT JOIN items r ON r.item_id = l.related_item_id
     WHERE l.co_id = :id
     ORDER BY l.co_item_id`,
    { id },
    asObjects
  );
  return result.rows.map((row) => ({
    id: row.CO_ITEM_ID,
    changeType: row.CHANGE_TYPE,
    itemNumber: row.ITEM_NUMBER,
    itemName: row.ITEM_NAME,
    relatedItemNumber: row.RELATED_ITEM_NUMBER,
    relatedItemName: row.RELATED_ITEM_NAME,
    oldValue: row.OLD_VALUE,
    newValue: row.NEW_VALUE,
  }));
}

async function findApprovals(conn, id) {
  const result = await conn.execute(
    `SELECT a.approval_id, u.email AS approver, a.decision, a.comments, a.decided_at
     FROM approvals a
     JOIN users u ON u.user_id = a.approver_id
     WHERE a.co_id = :id
     ORDER BY a.decided_at, a.approval_id`,
    { id },
    asObjects
  );
  return result.rows.map((row) => ({
    id: row.APPROVAL_ID,
    approver: row.APPROVER,
    decision: row.DECISION,
    comments: row.COMMENTS,
    decidedAt: row.DECIDED_AT,
  }));
}

// the package numbers the change order, checks the creator and starts it as a DRAFT
async function create(conn, { createdBy, title, description }) {
  const result = await conn.execute(
    'BEGIN :id := plm_pkg.create_change_order(:createdBy, :title, :description); END;',
    {
      id: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
      createdBy,
      title,
      description: description ?? null,
    }
  );
  return result.outBinds.id;
}

// the package validates the line for its type and records the old value itself
async function addLine(conn, id, { itemId, changeType, newValue, relatedItemId }) {
  const result = await conn.execute(
    'BEGIN :lineId := plm_pkg.add_co_item(:id, :itemId, :changeType, :newValue, :relatedItemId); END;',
    {
      lineId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
      id,
      itemId,
      changeType,
      newValue: newValue === undefined ? null : String(newValue),
      relatedItemId: relatedItemId ?? null,
    }
  );
  return result.outBinds.lineId;
}

async function submit(conn, id) {
  await conn.execute('BEGIN plm_pkg.submit_change_order(:id); END;', { id });
}

module.exports = { list, findById, findLines, findApprovals, create, addLine, submit };