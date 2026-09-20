/**
 * Membuat skema Postgres dari terminal. Tidak wajib dijalankan: function Vercel
 * memanggil ensureSchema() sendiri pada cold start pertama. Script ini berguna
 * untuk memverifikasi connection string sebelum deploy, dan untuk menyiapkan
 * basis data lokal yang dipakai smoke test.
 *
 *   DATABASE_URL="postgresql://..." npm --prefix server run db:push
 */
import { closePostgres, ensureSchema, getSql } from "../src/db/postgres";
import { assertDatabaseConfig, config } from "../src/config";

async function main(): Promise<void> {
  const missing = assertDatabaseConfig();
  if (missing.length > 0) {
    console.error(`[fatal] Variable berikut wajib diisi: ${missing.join(", ")}.`);
    process.exit(1);
  }

  const host = new URL(config.databaseUrl.replace(/^postgres(ql)?:\/\//, "https://")).host;
  console.log(`db-push: menyambung ke ${host}`);

  await ensureSchema();

  const sql = getSql();
  const tables = await sql<{ table_name: string }[]>`
    SELECT table_name
      FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_name IN ('responses', 'admin_login_attempts')
     ORDER BY table_name
  `;
  for (const table of tables) console.log(`db-push: tabel ${table.table_name} siap`);

  const [{ count }] = await sql<{ count: string }[]>`SELECT COUNT(*)::text AS count FROM responses`;
  console.log(`db-push: ${count} baris pada tabel responses`);

  await closePostgres();
}

main().catch(async (error) => {
  console.error(error);
  await closePostgres().catch(() => {});
  process.exit(1);
});
