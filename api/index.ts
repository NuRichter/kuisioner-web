import type { IncomingMessage, ServerResponse } from "http";
import { createApp } from "../server/src/app";
import { assertAdminConfig, assertDatabaseConfig, config } from "../server/src/config";
import { ensureSchema, getSql } from "../server/src/db/postgres";
import { PostgresResponseRepository } from "../server/src/repositories/PostgresResponseRepository";
import { PostgresLoginAttemptStore } from "../server/src/auth/loginAttempts";

/**
 * Entry point Vercel. Seluruh aplikasi Express menjadi satu Vercel Function.
 *
 * Tiga perbedaan terhadap server/src/index.ts, seluruhnya konsekuensi dari platform:
 *
 * 1. Tidak ada listen. Platform yang memanggil handler, bukan kita yang mengikat port.
 * 2. Tidak ada penyajian berkas statis. Hasil build klien dilayani CDN Vercel langsung
 *    dari client/dist, jadi express.static tidak akan pernah terpanggil dan memang
 *    diabaikan pada runtime ini.
 * 3. Driver dikunci ke Postgres. Sistem berkas function bersifat sementara dan tidak
 *    dibagi antar instance, sehingga SQLite akan kehilangan data setiap kali instance
 *    didaur ulang. Kontrak ResponseRepository yang membuat penukaran ini cukup di
 *    satu berkas.
 */

const app = createApp(new PostgresResponseRepository(), {
  loginAttempts: new PostgresLoginAttemptStore(),
  serveStatic: false,
});

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

/**
 * Health check dijawab sebelum gerbang skema, bukan sesudahnya.
 *
 * Endpoint ini ada untuk mendiagnosis konfigurasi yang salah. Bila ia ikut
 * dijatuhkan oleh basis data yang tidak dapat dihubungi, ia justru diam pada
 * satu-satunya saat ia dibutuhkan. Jadi ia selalu membalas 200 dan melaporkan
 * apa yang ditemukannya, termasuk kegagalan koneksi.
 */
async function health(): Promise<Record<string, unknown>> {
  const missingDatabase = assertDatabaseConfig();
  const missingAdmin = assertAdminConfig();

  let database = "not_configured";
  let databaseError: string | null = null;

  if (missingDatabase.length === 0) {
    try {
      await ensureSchema();
      await getSql()`SELECT 1`;
      database = "connected";
    } catch (error) {
      database = "error";
      databaseError = error instanceof Error ? error.message : String(error);
    }
  }

  return {
    status: database === "connected" ? "ok" : "degraded",
    driver: config.driver,
    database,
    databaseError,
    missingEnv: [...missingDatabase, ...missingAdmin],
    adminDashboard: missingAdmin.length === 0 ? "siap" : "terkunci, variable admin belum lengkap",
    time: new Date().toISOString(),
  };
}

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  // Rewrite pada vercel.json meneruskan path aslinya, jadi /api/sessions tetap utuh.
  // Baris ini hanya jaring pengaman bila rewrite diubah menjadi memotong prefix.
  if (req.url && !req.url.startsWith("/api")) {
    req.url = `/api${req.url}`;
  }

  const path = (req.url ?? "").split("?")[0];
  if (path === "/api/health") {
    health()
      .then((payload) => sendJson(res, 200, payload))
      .catch((error: Error) => sendJson(res, 200, { status: "degraded", error: error.message }));
    return;
  }

  const missing = assertDatabaseConfig();
  if (missing.length > 0) {
    sendJson(res, 500, {
      error: "database_not_configured",
      message:
        `Variable berikut belum diatur pada project Vercel: ${missing.join(", ")}. ` +
        "Sambungkan Postgres lewat Storage atau isi variable itu manual, lalu deploy ulang.",
    });
    return;
  }

  /**
   * Skema dibuat pada cold start pertama, bukan pada saat build, karena build Vercel
   * tidak selalu punya akses jaringan ke basis data produksi. ensureSchema menyimpan
   * promise-nya, jadi permintaan berikutnya pada instance yang sama tidak menambah
   * satu pun round trip.
   */
  ensureSchema()
    .then(() => {
      app(req as never, res as never);
    })
    .catch((error: Error) => {
      console.error(error);
      sendJson(res, 503, {
        error: "database_unavailable",
        message:
          "Basis data tidak dapat dihubungi: " +
          error.message +
          ". Periksa DATABASE_URL, pastikan memakai endpoint pooled dan menyertakan sslmode=require.",
      });
    });
}
