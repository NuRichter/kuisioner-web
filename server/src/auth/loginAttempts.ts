import { getSql } from "../db/postgres";

export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_MAX_ATTEMPTS = 5;

export interface BlockState {
  blocked: boolean;
  retryInSeconds: number;
}

/**
 * Pembatas percobaan login dipisahkan dari middleware karena umur penyimpanannya
 * berbeda antar target deploy. Satu proses Node yang berumur panjang cukup dengan
 * Map di memori. Pada serverless, tiap invocation dapat mendarat di instance
 * berbeda, sehingga hitungan di memori nyaris tidak membatasi apa pun dan harus
 * dipindahkan ke basis data.
 */
export interface LoginAttemptStore {
  check(key: string): Promise<BlockState>;
  registerFailure(key: string): Promise<void>;
  clear(key: string): Promise<void>;
}

interface Attempt {
  count: number;
  firstAt: number;
}

export class MemoryLoginAttemptStore implements LoginAttemptStore {
  private readonly attempts = new Map<string, Attempt>();

  async check(key: string): Promise<BlockState> {
    const now = Date.now();
    const entry = this.attempts.get(key);

    if (entry && now - entry.firstAt > LOGIN_WINDOW_MS) {
      this.attempts.delete(key);
      return { blocked: false, retryInSeconds: 0 };
    }
    if (entry && entry.count >= LOGIN_MAX_ATTEMPTS) {
      return { blocked: true, retryInSeconds: Math.ceil((LOGIN_WINDOW_MS - (now - entry.firstAt)) / 1000) };
    }
    return { blocked: false, retryInSeconds: 0 };
  }

  async registerFailure(key: string): Promise<void> {
    const entry = this.attempts.get(key);
    if (entry) entry.count += 1;
    else this.attempts.set(key, { count: 1, firstAt: Date.now() });
  }

  async clear(key: string): Promise<void> {
    this.attempts.delete(key);
  }
}

export class PostgresLoginAttemptStore implements LoginAttemptStore {
  async check(key: string): Promise<BlockState> {
    const sql = getSql();
    const rows = await sql<{ count: number; remaining_seconds: number }[]>`
      SELECT count,
             CEIL(EXTRACT(EPOCH FROM (first_at + (${LOGIN_WINDOW_MS / 1000}::double precision * interval '1 second') - now())))::int
               AS remaining_seconds
        FROM admin_login_attempts
       WHERE ip = ${key}
         AND first_at > now() - (${LOGIN_WINDOW_MS / 1000}::double precision * interval '1 second')
    `;

    const row = rows[0];
    if (!row || row.count < LOGIN_MAX_ATTEMPTS) return { blocked: false, retryInSeconds: 0 };
    return { blocked: true, retryInSeconds: Math.max(row.remaining_seconds, 1) };
  }

  async registerFailure(key: string): Promise<void> {
    const sql = getSql();
    const windowSeconds = LOGIN_WINDOW_MS / 1000;
    await sql`
      INSERT INTO admin_login_attempts (ip, count, first_at)
           VALUES (${key}, 1, now())
      ON CONFLICT (ip) DO UPDATE
              SET count = CASE
                            WHEN admin_login_attempts.first_at
                                 < now() - (${windowSeconds}::double precision * interval '1 second') THEN 1
                            ELSE admin_login_attempts.count + 1
                          END,
                  first_at = CASE
                               WHEN admin_login_attempts.first_at
                                    < now() - (${windowSeconds}::double precision * interval '1 second') THEN now()
                               ELSE admin_login_attempts.first_at
                             END
    `;
  }

  async clear(key: string): Promise<void> {
    const sql = getSql();
    await sql`DELETE FROM admin_login_attempts WHERE ip = ${key}`;
  }
}
