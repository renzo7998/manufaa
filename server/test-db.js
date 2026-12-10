require("dotenv").config();

const { Pool } = require("pg");

console.log("DATABASE_URL exists:", !!process.env.DATABASE_URL);

if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is missing from .env");
    process.exit(1);
}

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: false
    }
});

async function testConnection() {
    try {
        const result = await pool.query("SELECT NOW()");

        console.log("MANUFA PostgreSQL connection successful!");
        console.log(result.rows[0]);

    } catch (error) {
        console.error("Database connection failed:");
        console.error(error);

    } finally {
        await pool.end();
    }
}

testConnection();