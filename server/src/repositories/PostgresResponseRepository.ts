import { randomUUID } from "crypto";
import { getSql } from "../db/postgres";
import { evaluateEligibility } from "../logic/validation";
import type {
  AggregateStats,
  AnswerMap,
  AttentionCheckResult,
  ResponseFilter,
  ResponseRecord,
  ResponseStatus,
  ResponseSummary,
  Variant,
} from "../types/content";
import type { ResponseRepository } from "./ResponseRepository";
import { attentionCheckCodes, attentionChecks } from "../content";

/**
 * Implementasi kedua dari kontrak ResponseRepository, untuk target deploy yang
 * sistem berkasnya sementara dan prosesnya tidak berumur panjang. Rute, validasi,
 * ekspor, dan UI kuisioner tidak berubah satu baris pun: seluruh perbedaan antara
 * SQLite dan Postgres berhenti di berkas ini.
 */

interface ResponseRow {
  session_id: string;
  variant: string;
  status: string;
  terminated_at_question: string | null;
  selected_reference: string | null;
  answers: string;
  attention_checks: string;
  exclusion_flag: boolean;
  review_flag: boolean;
  current_step: number;
  created_at: Date;
  updated_at: Date;
  submitted_at: Date | null;
}

function parseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function toRecord(row: ResponseRow): ResponseRecord {
  return {
    sessionId: row.session_id,
    variant: row.variant as Variant,
    status: row.status as ResponseStatus,
    terminatedAtQuestion: row.terminated_at_question ?? undefined,
    selectedReference: row.selected_reference ?? undefined,
    answers: parseJson<AnswerMap>(row.answers, {}),
    attentionChecks: parseJson<AttentionCheckResult>(row.attention_checks, { failedCount: 0 }),
    exclusionFlag: row.exclusion_flag === true,
    reviewFlag: row.review_flag === true,
    currentStep: row.current_step,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    submittedAt: row.submitted_at ? iso(row.submitted_at) : undefined,
  };
}

function toSummary(record: ResponseRecord): ResponseSummary {
  return {
    sessionId: record.sessionId,
    variant: record.variant,
    status: record.status,
    terminatedAtQuestion: record.terminatedAtQuestion,
    exclusionFlag: record.exclusionFlag,
    reviewFlag: record.reviewFlag,
    failedAttentionChecks: record.attentionChecks.failedCount,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    submittedAt: record.submittedAt,
  };
}

export class PostgresResponseRepository implements ResponseRepository {
  /**
   * Variant diseimbangkan, bukan dilempar koin murni: pada sampel ratusan responden
   * pengacakan murni dapat menghasilkan selisih jumlah yang cukup besar antar variant,
   * dan selisih itu masuk ke laporan sebagai ketidakseimbangan desain.
   *
   * Berbeda dari versi SQLite yang berjalan pada satu proses, di sini penghitungan
   * dan penyisipan digabung menjadi satu pernyataan. Dua invocation yang datang
   * bersamaan pada instance berbeda tidak lagi dapat membaca hitungan yang sama
   * lalu sama-sama memilih variant yang tertinggal.
   */
  async createSession(): Promise<{ sessionId: string; variant: Variant }> {
    const sql = getSql();
    const sessionId = randomUUID();

    const rows = await sql<{ session_id: string; variant: string }[]>`
      INSERT INTO responses (session_id, variant, status, answers, attention_checks, current_step, created_at, updated_at)
      SELECT ${sessionId},
             CASE
               WHEN COALESCE(SUM(CASE WHEN variant = 'A' THEN 1 ELSE 0 END), 0)
                  < COALESCE(SUM(CASE WHEN variant = 'B' THEN 1 ELSE 0 END), 0) THEN 'A'
               WHEN COALESCE(SUM(CASE WHEN variant = 'B' THEN 1 ELSE 0 END), 0)
                  < COALESCE(SUM(CASE WHEN variant = 'A' THEN 1 ELSE 0 END), 0) THEN 'B'
               ELSE CASE WHEN random() < 0.5 THEN 'A' ELSE 'B' END
             END,
             'in_progress', '{}', '{"failedCount":0}', 0, now(), now()
        FROM responses
      RETURNING session_id, variant
    `;

    const row = rows[0];
    if (!row) throw Object.assign(new Error("Sesi gagal dibuat"), { statusCode: 500 });
    return { sessionId: row.session_id, variant: row.variant as Variant };
  }

  async saveDraft(sessionId: string, patch: Partial<ResponseRecord>): Promise<void> {
    const sql = getSql();

    // COALESCE menjaga semantik patch yang sama persis dengan versi SQLite:
    // nilai baru bila dikirim, nilai lama bila tidak. Casting eksplisit dipakai
    // supaya Postgres tidak perlu menebak tipe parameter yang bernilai null.
    const rows = await sql<{ session_id: string }[]>`
      UPDATE responses
         SET answers                = COALESCE(${patch.answers ? JSON.stringify(patch.answers) : null}::text, answers),
             status                 = COALESCE(${patch.status ?? null}::text, status),
             terminated_at_question = COALESCE(${patch.terminatedAtQuestion ?? null}::text, terminated_at_question),
             selected_reference     = COALESCE(${patch.selectedReference ?? null}::text, selected_reference),
             attention_checks       = COALESCE(${patch.attentionChecks ? JSON.stringify(patch.attentionChecks) : null}::text, attention_checks),
             exclusion_flag         = COALESCE(${patch.exclusionFlag ?? null}::boolean, exclusion_flag),
             review_flag            = COALESCE(${patch.reviewFlag ?? null}::boolean, review_flag),
             current_step           = COALESCE(${patch.currentStep ?? null}::integer, current_step),
             updated_at             = now()
       WHERE session_id = ${sessionId}
         AND status <> 'completed'
      RETURNING session_id
    `;

    if (rows.length > 0) return;

    // Membedakan sesi yang tidak ada dari sesi yang sudah final, sama seperti SQLite.
    const existing = await sql<{ status: string }[]>`
      SELECT status FROM responses WHERE session_id = ${sessionId}
    `;
    if (existing.length === 0) throw Object.assign(new Error("Sesi tidak ditemukan"), { statusCode: 404 });
    throw Object.assign(new Error("Sesi sudah diselesaikan"), { statusCode: 409 });
  }

  async restoreDraft(sessionId: string): Promise<ResponseRecord | null> {
    const sql = getSql();
    const rows = await sql<ResponseRow[]>`SELECT * FROM responses WHERE session_id = ${sessionId}`;
    return rows[0] ? toRecord(rows[0]) : null;
  }

  async submitResponse(sessionId: string, final: Partial<ResponseRecord>): Promise<void> {
    const sql = getSql();

    const rows = await sql<{ session_id: string }[]>`
      UPDATE responses
         SET answers            = ${JSON.stringify(final.answers ?? {})},
             status             = 'completed',
             selected_reference = ${final.selectedReference ?? null},
             attention_checks   = ${JSON.stringify(final.attentionChecks ?? { failedCount: 0 })},
             exclusion_flag     = ${final.exclusionFlag === true},
             review_flag        = ${final.reviewFlag === true},
             current_step       = ${final.currentStep ?? 0},
             updated_at         = now(),
             submitted_at       = now()
       WHERE session_id = ${sessionId}
         AND status <> 'completed'
      RETURNING session_id
    `;

    if (rows.length === 0) {
      throw Object.assign(new Error("Sesi tidak ditemukan atau sudah diselesaikan"), { statusCode: 409 });
    }
  }

  private async queryRecords(filter: ResponseFilter = {}): Promise<ResponseRecord[]> {
    const sql = getSql();
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (filter.status) {
      params.push(filter.status);
      clauses.push(`status = $${params.length}`);
    }
    if (filter.variant) {
      params.push(filter.variant);
      clauses.push(`variant = $${params.length}`);
    }
    if (filter.flag === "exclusion") clauses.push("exclusion_flag = TRUE");
    if (filter.flag === "review") clauses.push("review_flag = TRUE");
    if (filter.flag === "clean") clauses.push("exclusion_flag = FALSE AND review_flag = FALSE");

    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = (await sql.unsafe(
      `SELECT * FROM responses ${where} ORDER BY created_at DESC`,
      params as never[],
    )) as unknown as ResponseRow[];

    return rows.map(toRecord);
  }

  async listResponses(filter: ResponseFilter = {}): Promise<ResponseSummary[]> {
    return (await this.queryRecords(filter)).map(toSummary);
  }

  async listFullResponses(filter: ResponseFilter = {}): Promise<ResponseRecord[]> {
    return this.queryRecords(filter);
  }

  async getResponseById(id: string): Promise<ResponseRecord | null> {
    return this.restoreDraft(id);
  }

  async getStats(): Promise<AggregateStats> {
    // Agregasi dihitung di JavaScript, persis seperti versi SQLite. Untuk ratusan
    // baris biayanya tidak terasa, dan yang lebih penting angkanya tidak dapat
    // menyimpang antara dua driver karena rumusnya memang satu.
    const records = await this.queryRecords();
    const started = records.length;
    const completed = records.filter((record) => record.status === "completed").length;
    const terminated = records.filter((record) => record.status === "terminated").length;
    const inProgress = records.filter((record) => record.status === "in_progress").length;

    const screened = records.filter((record) => record.status !== "in_progress");
    const eligible = screened.filter((record) => evaluateEligibility(record.answers).eligible).length;

    const attention = {
      AC1: { passed: 0, answered: 0 },
      AC2: { passed: 0, answered: 0 },
      AC3: { passed: 0, answered: 0 },
    };
    for (const record of records) {
      for (const code of attentionCheckCodes) {
        const value = record.answers[code];
        if (value === undefined || value === null || value === "") continue;
        attention[code].answered += 1;
        if (Number(value) === attentionChecks[code].correctValue) attention[code].passed += 1;
      }
    }

    const terminationTally = new Map<string, number>();
    for (const record of records) {
      if (record.status !== "terminated" || !record.terminatedAtQuestion) continue;
      terminationTally.set(record.terminatedAtQuestion, (terminationTally.get(record.terminatedAtQuestion) ?? 0) + 1);
    }

    return {
      started,
      completed,
      terminated,
      inProgress,
      eligible,
      eligibilityRate: screened.length > 0 ? eligible / screened.length : 0,
      variantCounts: {
        A: records.filter((record) => record.variant === "A").length,
        B: records.filter((record) => record.variant === "B").length,
      },
      attentionChecks: attention,
      exclusionCount: records.filter((record) => record.exclusionFlag).length,
      reviewCount: records.filter((record) => record.reviewFlag).length,
      terminationByQuestion: [...terminationTally.entries()]
        .map(([code, count]) => ({ code, count }))
        .sort((a, b) => b.count - a.count),
    };
  }
}
