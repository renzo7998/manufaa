# MANUFA SQLite → Neon migration status

The SQLite-to-Neon data migration has already been run by the project owner. The reported counts matched for all 12 tables, and existing IDs and password hashes were preserved. Do not rerun `npm run migrate:neon`.

This project version converts the Express backend from synchronous `node:sqlite` calls to asynchronous `pg` queries. The local SQLite database is retained as a backup and is not opened by the application runtime.

## Important
- Keep the original `server/manfa.db` and any backup copy.
- Keep `.env` private and in the project root.
- The API uses the pre-existing Neon schema; it does not recreate tables on startup.
- Run `npm run check`, `node server/test-db.js`, then `npm start`.
- Test both existing accounts and all core features before deploying.
- Static syntax validation is not a substitute for a live Neon integration test.
