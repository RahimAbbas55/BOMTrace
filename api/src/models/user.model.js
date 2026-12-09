const oracledb = require('oracledb');

const asObjects = { outFormat: oracledb.OUT_FORMAT_OBJECT };

function toUser(row) {
  if (!row) return null;
  return { id: row.USER_ID, email: row.EMAIL, passwordHash: row.PASSWORD_HASH, role: row.ROLE };
}

// returns the user or null, models take the request connection and never commit
async function findByEmail(conn, email) {
  const result = await conn.execute(
    'SELECT user_id, email, password_hash, role FROM users WHERE email = :email',
    { email },
    asObjects
  );
  return toUser(result.rows[0]);
}

// returns the new user id
async function create(conn, { email, passwordHash, role }) {
  const result = await conn.execute(
    `INSERT INTO users (email, password_hash, role)
     VALUES (:email, :passwordHash, :role)
     RETURNING user_id INTO :id`,
    {
      email,
      passwordHash,
      role,
      id: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
    }
  );
  return result.outBinds.id[0];
}

async function findById(conn, id) {
  const result = await conn.execute(
    'SELECT user_id, email, password_hash, role FROM users WHERE user_id = :id',
    { id },
    asObjects
  );
  return toUser(result.rows[0]);
}

module.exports = { findByEmail, findById, create };