import postgres from "postgres";
import { config } from "../config";

/**
 * Skema Postgres. Bentuknya sengaja dijaga sedekat mungkin dengan schema.sql versi
 * SQLite: satu tabel responses dengan kolom answers dan attention_checks berisi JSON,
 * sehingga logika repository kedua driver tetap dapat dibaca berdampingan.
 *
 * Dua perbedaan yang disengaja. Pertama, flag memakai BOOLEAN, bukan INTEGER 0 dan 1.
 * Kedua, kolom waktu memakai TIMESTAMPTZ, bukan TEXT, sehingga ORDER BY created_at
 * tidak lagi memerlukan pembungkus datetime() seperti pada SQLite. Nilainya tetap
 * dipertukarkan sebagai string ISO 8601 di lapisan repository.
 *
 * Tabel admin_login_attempts tidak ada pada versi SQLite. Pada satu proses berumur
 * panjang pembatas login cukup di memori; pada serverless hitungannya harus bersama.
 */
const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS responses (
  session_id             TEXT PRIMARY KEY,
  variant                TEXT NOT NULL CHECK (variant IN ('A', 'B')),
  status                 TEXT NOT NULL CHECK (status IN ('in_progress', 'terminated', 'completed')),
  terminated_at_question TEXT,
  selected_reference     TEXT,
  answers                TEXT NOT NULL DEFAULT '{}',
  attention_checks       TEXT NOT NULL DEFAULT '{"failedCount":0}',
  exclusion_flag         BOOLEAN NOT NULL DEFAULT FALSE,
  review_flag            BOOLEAN NOT NULL DEFAULT FALSE,
  current_step           INTEGER NOT NULL DEFAULT 0,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  submitted_at           TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_responses_status    ON responses (status);
CREATE INDEX IF NOT EXISTS idx_responses_variant   ON responses (variant);
CREATE INDEX IF NOT EXISTS idx_responses_submitted ON responses (submitted_at);
CREATE INDEX IF NOT EXISTS idx_responses_created   ON responses (created_at DESC);

CREATE TABLE IF NOT EXISTS admin_login_attempts (
  ip       TEXT PRIMARY KEY,
  count    INTEGER NOT NULL DEFAULT 0,
  first_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

let client: postgres.Sql | null = null;

export function getSql(): postgres.Sql {
  if (client) return client;

  if (!config.databaseUrl) {
    throw Object.assign(
      new Error(
        "DATABASE_URL belum diatur. Driver postgres memerlukan connection string Postgres yang valid.",
      ),
      { statusCode: 500 },
    );
  }

  const hasSslParam = /[?&]sslmode=/.test(config.databaseUrl);

  client = postgres(config.databaseUrl, {
    /**
     * Satu koneksi per instance function. Menaikkan angka ini tidak mempercepat
     * apa pun karena satu invocation hanya menjalankan satu permintaan pada satu
     * waktu, sementara tiap koneksi menahan slot pada sisi basis data.
     */
    max: 1,
    idle_timeout: 20,
    connect_timeout: 10,
    /**
     * Wajib false bila koneksi melewati pooler mode transaksi, misalnya pgBouncer
     * pada Supabase atau endpoint pooled pada Neon: prepared statement bernama
     * tidak bertahan lintas transaksi di mode itu dan akan gagal secara acak.
     */
    prepare: false,
    ssl: hasSslParam ? undefined : "require",
    onnotice: () => {},
  });

  return client;
}

let schemaReady: Promise<void> | null = null;

/**
 * Dijalankan sekali per instance function. Seluruh pernyataan idempoten, jadi
 * aman dipanggil berulang dan tidak memerlukan alat migrasi terpisah untuk
 * instrumen sekecil ini.
 */
export function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = getSql()
      .unsafe(SCHEMA_SQL)
      .then(() => undefined)
      .catch((error) => {
        schemaReady = null; // agar cold start berikutnya mencoba lagi
        throw error;
      });
  }
  return schemaReady;
}

export async function closePostgres(): Promise<void> {
  if (!client) return;
  await client.end({ timeout: 5 });
  client = null;
  schemaReady = null;
}
