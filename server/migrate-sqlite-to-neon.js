require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const { Pool } = require("pg");

const sqlitePath = path.join(__dirname, "manfa.db");
const schemaPath = path.join(__dirname, "postgres-schema.sql");
const tables = [
  "users", "manufacturer_profiles", "brand_profiles", "products",
  "conversations", "messages", "saved_manufacturers", "email_tokens",
  "verification_submissions", "quote_requests", "notifications", "reviews"
];

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing. Check the .env file in the project root.");
  if (!fs.existsSync(sqlitePath)) throw new Error(`SQLite source database not found: ${sqlitePath}`);

  const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000
  });

  try {
    const integrity = sqlite.prepare("PRAGMA integrity_check").get();
    if (!integrity || integrity.integrity_check !== "ok") throw new Error("SQLite integrity check failed; migration stopped.");

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(fs.readFileSync(schemaPath, "utf8"));

      const sourceCounts = {};
      for (const table of tables) {
        const exists = sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table);
        if (!exists) throw new Error(`Expected SQLite table is missing: ${table}`);
        const columns = sqlite.prepare(`PRAGMA table_info("${table}")`).all().map(c => c.name);
        const rows = sqlite.prepare(`SELECT * FROM "${table}"`).all();
        sourceCounts[table] = rows.length;
        for (const row of rows) {
          const values = columns.map(column => row[column]);
          const placeholders = values.map((_, i) => `$${i + 1}`).join(", ");
          const sql = `INSERT INTO "${table}" (${columns.map(c => `"${c}"`).join(", ")}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`;
          await client.query(sql, values);
        }
      }

      // Align PostgreSQL identity sequences with the preserved SQLite IDs.
      for (const table of tables) {
        if (table === "saved_manufacturers") continue;
        await client.query(`SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), COALESCE((SELECT MAX(id) FROM "${table}"), 1), (SELECT COUNT(*) > 0 FROM "${table}"))`);
      }

      const targetCounts = {};
      for (const table of tables) {
        const result = await client.query(`SELECT COUNT(*)::int AS count FROM "${table}"`);
        targetCounts[table] = result.rows[0].count;
        if (targetCounts[table] !== sourceCounts[table]) {
          throw new Error(`Count mismatch in ${table}: SQLite=${sourceCounts[table]}, Neon=${targetCounts[table]}. Transaction will be rolled back. Use an empty Neon database for the first migration.`);
        }
      }

      await client.query("COMMIT");
      console.log("\nMANUFA SQLite → Neon migration completed successfully.\n");
      for (const table of tables) console.log(`${table}: ${sourceCounts[table]} → ${targetCounts[table]}`);
      console.log("\nIDs and password hashes were preserved. Keep your SQLite database as a backup.");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } finally {
    sqlite.close();
    await pool.end();
  }
}

main().catch(error => {
  console.error("\nMigration did not complete:");
  console.error(error.message);
  process.exitCode = 1;
});
