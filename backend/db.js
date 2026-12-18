// MySQL connection pool. Settings come from .env (NFR-03: no passwords in the code).
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'arkila',
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: false
});

// Run several queries as one transaction: all of them happen, or none do.
//   await db.transaction(async (conn) => { await conn.query(...); ... });
pool.transaction = async function (work) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
};

module.exports = pool;
