const { DatabaseSync } = require("node:sqlite");
const path = require("path");

const db = new DatabaseSync(
    path.join(__dirname, "manfa.db"),
    { readOnly: true }
);

try {
    const tables = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
        AND name NOT LIKE 'sqlite_%'
    `).all();

    console.log("\n===== MANUFA DATABASE TABLES =====\n");

    for (const table of tables) {
        const count = db.prepare(
            `SELECT COUNT(*) AS total FROM "${table.name}"`
        ).get();

        console.log(`${table.name}: ${count.total} records`);
    }

} catch (error) {
    console.error("Inspection failed:", error.message);
} finally {
    db.close();
}