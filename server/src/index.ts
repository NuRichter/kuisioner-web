import { assertAdminConfig, assertDatabaseConfig, config } from "./config";
import { createApp } from "./app";
import type { ResponseRepository } from "./repositories/ResponseRepository";
import type { LoginAttemptStore } from "./auth/loginAttempts";
import { MemoryLoginAttemptStore, PostgresLoginAttemptStore } from "./auth/loginAttempts";

/**
 * Entry point untuk proses yang berumur panjang: pengembangan lokal, Docker, VPS.
 * Target serverless memakai api/index.ts di akar repositori, yang merakit aplikasi
 * yang sama lewat createApp tanpa listen dan tanpa penyajian berkas statis.
 *
 * better-sqlite3 sengaja dimuat lewat require yang tertunda, bukan import di kepala
 * berkas. Modul itu native, dan pada bundler serverless import statis akan menariknya
 * ke dalam bundle meskipun driver yang dipakai adalah Postgres.
 */
async function createRepository(): Promise<{ repository: ResponseRepository; loginAttempts: LoginAttemptStore }> {
  if (config.driver === "postgres") {
    const { ensureSchema } = await import("./db/postgres");
    const { PostgresResponseRepository } = await import("./repositories/PostgresResponseRepository");
    await ensureSchema();
    return { repository: new PostgresResponseRepository(), loginAttempts: new PostgresLoginAttemptStore() };
  }

  const { getDatabase } = await import("./db/client");
  const { SqliteResponseRepository } = await import("./repositories/SqliteResponseRepository");
  getDatabase();
  return { repository: new SqliteResponseRepository(), loginAttempts: new MemoryLoginAttemptStore() };
}

async function main(): Promise<void> {
  const missingDatabase = assertDatabaseConfig();
  if (missingDatabase.length > 0) {
    console.error(`[fatal] Variable berikut wajib diisi untuk driver postgres: ${missingDatabase.join(", ")}.`);
    process.exit(1);
  }

  const { repository, loginAttempts } = await createRepository();
  const app = createApp(repository, { loginAttempts, serveStatic: true });

  const missingAdmin = assertAdminConfig();
  if (missingAdmin.length > 0) {
    console.warn(
      `[peringatan] Variable berikut belum diatur sehingga dashboard admin tidak dapat digunakan: ${missingAdmin.join(", ")}. ` +
        "Alur responden tetap berjalan normal.",
    );
  }

  app.listen(config.port, () => {
    console.log(`Kuisioner server berjalan pada port ${config.port} (${config.nodeEnv})`);
    console.log(
      config.driver === "postgres"
        ? "Basis data: Postgres lewat DATABASE_URL"
        : `Basis data: SQLite pada ${config.databasePath}`,
    );
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
