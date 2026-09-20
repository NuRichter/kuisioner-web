import path from "path";
import dotenv from "dotenv";

dotenv.config();

const rootDir = path.resolve(__dirname, "..");

/**
 * DATABASE_URL adalah nama yang dipakai Neon, Supabase, dan integrasi Postgres
 * Vercel. POSTGRES_URL diterima juga karena sebagian integrasi hanya menyuntikkan
 * nama itu. Bila salah satunya ada, driver postgres dipilih otomatis sehingga
 * deploy serverless tidak memerlukan variable tambahan.
 */
const databaseUrl = process.env.DATABASE_URL ?? process.env.POSTGRES_URL ?? "";
const explicitDriver = process.env.DB_DRIVER;
const isServerless = Boolean(process.env.VERCEL);

/**
 * Pada serverless driver dikunci ke postgres meskipun DATABASE_URL kosong. Tanpa
 * penguncian itu, variable yang lupa diisi akan menurunkan driver ke sqlite diam-diam,
 * dan pemeriksaan assertDatabaseConfig di bawah tidak akan pernah melaporkan apa pun.
 * Kegagalan yang benar di sini adalah pesan yang menyebut nama variable-nya, bukan
 * basis data yang datanya menguap setiap instance didaur ulang.
 */
const driver: "sqlite" | "postgres" =
  explicitDriver === "postgres" || explicitDriver === "sqlite"
    ? explicitDriver
    : databaseUrl || isServerless
      ? "postgres"
      : "sqlite";

export const config = {
  port: Number(process.env.PORT ?? 3000),
  nodeEnv: process.env.NODE_ENV ?? "development",
  isProduction: (process.env.NODE_ENV ?? "development") === "production",
  /** Terisi otomatis pada Vercel. Dipakai untuk memaksa cookie secure di preview maupun produksi. */
  isServerless,
  driver,
  databaseUrl,
  databasePath: process.env.DATABASE_PATH ?? path.join(rootDir, "data", "kuisioner.sqlite"),
  adminUsername: process.env.ADMIN_USERNAME ?? "",
  adminPasswordHash: process.env.ADMIN_PASSWORD_HASH ?? "",
  jwtSecret: process.env.JWT_SECRET ?? "",
  jwtTtlSeconds: Number(process.env.JWT_TTL_SECONDS ?? 60 * 60 * 8),
  /** Direktori build klien yang disajikan Express pada mode produksi. */
  publicDir: process.env.PUBLIC_DIR ?? path.join(rootDir, "public"),
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
};

/** Cookie admin selalu secure di Vercel: seluruh deployment, termasuk preview, dilayani lewat HTTPS. */
export const useSecureCookie = config.isProduction || config.isServerless;

export function assertAdminConfig(): string[] {
  const missing: string[] = [];
  if (!config.adminUsername) missing.push("ADMIN_USERNAME");
  if (!config.adminPasswordHash) missing.push("ADMIN_PASSWORD_HASH");
  if (!config.jwtSecret || config.jwtSecret.length < 16) missing.push("JWT_SECRET");
  return missing;
}

export function assertDatabaseConfig(): string[] {
  if (config.driver === "postgres" && !config.databaseUrl) return ["DATABASE_URL"];
  return [];
}
