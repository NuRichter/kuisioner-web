import path from "path";
import fs from "fs";
import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { config } from "./config";
import type { ResponseRepository } from "./repositories/ResponseRepository";
import type { LoginAttemptStore } from "./auth/loginAttempts";
import { MemoryLoginAttemptStore } from "./auth/loginAttempts";
import { createPublicRouter } from "./routes/public";
import { createAdminRouter } from "./routes/admin";

export interface CreateAppOptions {
  /**
   * Penyimpanan percobaan login admin. Pada satu proses yang berumur panjang
   * (Docker, VPS) penyimpanan di memori sudah cukup. Pada platform serverless
   * setiap instance punya memori sendiri, sehingga pembatas harus dipindahkan
   * ke basis data agar hitungannya berlaku lintas instance.
   */
  loginAttempts?: LoginAttemptStore;
  /**
   * Menyajikan hasil build klien dari proses Express yang sama. Dimatikan pada
   * Vercel karena berkas statis dilayani CDN, bukan function.
   */
  serveStatic?: boolean;
}

/**
 * Seluruh perakitan aplikasi ada di sini, tanpa satu pun pemanggilan listen.
 * Entry point yang berbeda, yaitu server lokal dan function Vercel, memakai
 * fungsi yang sama sehingga tidak ada dua versi middleware yang bisa berbeda diam-diam.
 */
export function createApp(repository: ResponseRepository, options: CreateAppOptions = {}): express.Express {
  const loginAttempts = options.loginAttempts ?? new MemoryLoginAttemptStore();
  const serveStatic = options.serveStatic ?? true;

  const app = express();

  app.set("trust proxy", 1);
  app.use(
    helmet({
      contentSecurityPolicy: false, // build Vite memuat font Google, CSP diatur di reverse proxy atau vercel.json
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use(express.json({ limit: "512kb" }));
  app.use(cookieParser());

  // Pada mode pengembangan klien Vite berjalan di port terpisah.
  if (!config.isProduction) {
    app.use((req, res, next) => {
      const origin = req.headers.origin;
      if (origin && (origin === config.corsOrigin || origin.startsWith("http://localhost"))) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Access-Control-Allow-Credentials", "true");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type");
        res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,OPTIONS");
      }
      if (req.method === "OPTIONS") {
        res.sendStatus(204);
        return;
      }
      next();
    });
  }

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", driver: config.driver, time: new Date().toISOString() });
  });

  app.use("/api", createPublicRouter(repository));
  app.use("/api/admin", createAdminRouter(repository, loginAttempts));

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "not_found", message: "Endpoint tidak dikenal." });
  });

  // Build klien disajikan dari proses yang sama: satu unit deploy.
  if (serveStatic && fs.existsSync(config.publicDir)) {
    app.use(express.static(config.publicDir, { index: false, maxAge: "1h" }));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(config.publicDir, "index.html"));
    });
  }

  /**
   * Express menelan error yang tidak tertangani dan merender halaman 500 miliknya
   * sendiri. Pada function serverless perilaku itu menyisakan instance dalam
   * keadaan tidak terdefinisi, jadi seluruh error dipaksa melewati handler ini.
   */
  app.use(
    (
      error: Error & { statusCode?: number },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      const status = error.statusCode ?? 500;
      if (status >= 500) console.error(error);
      if (res.headersSent) {
        res.end();
        return;
      }
      res.status(status).json({ error: "server_error", message: error.message });
    },
  );

  return app;
}
