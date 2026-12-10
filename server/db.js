// PostgreSQL database adapter. All database operations are asynchronous.
const { Pool, types } = require('pg');

// Return BIGINT values as JS numbers for compatibility with the existing API/JWT IDs.
types.setTypeParser(20, value => Number(value));

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is missing. Add it to the project-root .env file.');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: Number(process.env.PG_POOL_MAX || 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000,
});

function toPostgres(sql) {
  let text = sql;
  // SQLite date helpers -> PostgreSQL expressions (timestamps are kept as TEXT to
  // preserve the existing SQLite schema/API representation).
  text = text.replace(/datetime\('now',\s*'\+(\d+) hours?'\)/gi, (_, n) =>
    `to_char((CURRENT_TIMESTAMP + (${n} * INTERVAL '1 hour')) AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`);
  text = text.replace(/datetime\('now',\s*'\+(\d+) days?'\)/gi, (_, n) =>
    `to_char((CURRENT_TIMESTAMP + (${n} * INTERVAL '1 day')) AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`);
  text = text.replace(/datetime\('now',\s*'-(\d+) days?'\)/gi, (_, n) =>
    `to_char((CURRENT_TIMESTAMP - (${n} * INTERVAL '1 day')) AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`);
  text = text.replace(/datetime\('now'\)/gi,
    "to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')");
  text = text.replace(/date\('now'\)/gi, "CURRENT_DATE::text");
  text = text.replace(/date\(created_at\)/gi, "(created_at::timestamp::date)::text");
  text = text.replace(/json_extract\(bp\.data,\s*'\$\.brandName'\)/gi, "(bp.data::jsonb ->> 'brandName')");
  text = text.replace(/INSERT\s+OR\s+IGNORE\s+INTO/gi, 'INSERT INTO');
  let index = 0;
  text = text.replace(/\?/g, () => `$${++index}`);
  if (/^\s*INSERT\s+INTO/i.test(text) && !/\bON\s+CONFLICT\b/i.test(text)) {
    // INSERT OR IGNORE statements are made idempotent; other INSERTs get an ID back.
    if (/saved_manufacturers/i.test(text)) text += ' ON CONFLICT DO NOTHING';
  }
  return text;
}

const db = {
  query(sql, params = []) { return pool.query(toPostgres(sql), params); },
  prepare(sql) {
    return {
      async get(...params) {
        const result = await db.query(sql, params);
        return result.rows[0];
      },
      async all(...params) {
        const result = await db.query(sql, params);
        return result.rows;
      },
      async run(...params) {
        let statement = sql;
        if (/^\s*INSERT\s+INTO/i.test(statement) && !/\bRETURNING\b/i.test(statement) && !/saved_manufacturers/i.test(statement)) {
          statement += ' RETURNING id';
        }
        const result = await db.query(statement, params);
        return { lastInsertRowid: result.rows[0]?.id ?? null, changes: result.rowCount };
      },
    };
  },
  pool,
  async close() { await pool.end(); },
};

module.exports = db;
