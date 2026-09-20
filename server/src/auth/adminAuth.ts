import type { NextFunction, Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { config } from "../config";
import type { LoginAttemptStore } from "./loginAttempts";

export const ADMIN_COOKIE = "kuisioner_admin";

interface AdminTokenPayload {
  sub: string;
  role: "admin";
}

export function signAdminToken(username: string): string {
  return jwt.sign({ sub: username, role: "admin" } satisfies AdminTokenPayload, config.jwtSecret, {
    expiresIn: config.jwtTtlSeconds,
  });
}

export async function verifyAdminCredentials(username: string, password: string): Promise<boolean> {
  if (!config.adminUsername || !config.adminPasswordHash) return false;
  if (username !== config.adminUsername) {
    // Tetap jalankan bcrypt agar waktu respons tidak membocorkan benar atau salahnya nama pengguna.
    await bcrypt.compare(password, "$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidin");
    return false;
  }
  return bcrypt.compare(password, config.adminPasswordHash);
}

export function adminAuth(req: Request, res: Response, next: NextFunction): void {
  const token = (req.cookies?.[ADMIN_COOKIE] as string | undefined) ?? "";
  if (!token) {
    res.status(401).json({ error: "unauthorized", message: "Sesi admin tidak ditemukan." });
    return;
  }
  try {
    const payload = jwt.verify(token, config.jwtSecret) as AdminTokenPayload;
    if (payload.role !== "admin") throw new Error("role tidak sah");
    res.locals.adminUser = payload.sub;
    next();
  } catch {
    res.status(401).json({ error: "unauthorized", message: "Sesi admin tidak berlaku lagi." });
  }
}

/**
 * Pembatas per alamat IP. Penyimpanannya disuntikkan, bukan ditanam di modul ini,
 * karena Map di memori hanya berlaku untuk satu proses. Pada serverless tiap
 * invocation dapat mendarat di instance berbeda, sehingga hitungan harus bersama.
 */
export function createLoginRateLimit(store: LoginAttemptStore) {
  return function loginRateLimit(req: Request, res: Response, next: NextFunction): void {
    store
      .check(clientKey(req))
      .then((state) => {
        if (!state.blocked) {
          next();
          return;
        }
        res.status(429).json({
          error: "too_many_attempts",
          message: `Terlalu banyak percobaan masuk. Coba lagi dalam ${Math.ceil(state.retryInSeconds / 60)} menit.`,
        });
      })
      .catch(next);
  };
}

export function clientKey(req: Request): string {
  return req.ip ?? "unknown";
}
