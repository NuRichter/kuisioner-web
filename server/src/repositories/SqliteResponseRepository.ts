import { randomUUID } from "crypto";
import type { Database } from "better-sqlite3";
import { getDatabase } from "../db/client";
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

interface ResponseRow {
  session_id: string;
  variant: string;
  status: string;
  terminated_at_question: string | null;
  selected_reference: string | null;
  answers: string;
  attention_checks: string;
  exclusion_flag: number;
  review_flag: number;
  current_step: number;
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
}

function parseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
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
    exclusionFlag: row.exclusion_flag === 1,
    reviewFlag: row.review_flag === 1,
    currentStep: row.current_step,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    submittedAt: row.submitted_at ?? undefined,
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

export class SqliteResponseRepository implements ResponseRepository {
  private readonly db: Database;

  constructor(db: Database = getDatabase()) {
    this.db = db;
  }

  /**
   * Variant diseimbangkan, bukan dilempar koin murni: pada sampel ratusan responden
   * pengacakan murni dapat menghasilkan selisih jumlah yang cukup besar antar variant,
   * dan selisih itu masuk ke laporan sebagai ketidakseimbangan desain.
   */
  async createSession(): Promise<{ sessionId: string; variant: Variant }> {
    const counts = this.db
      .prepare("SELECT variant, COUNT(*) AS total FROM responses GROUP BY variant")
      .all() as { variant: string; total: number }[];
    const countA = counts.find((row) => row.variant === "A")?.total ?? 0;
    const countB = counts.find((row) => row.variant === "B")?.total ?? 0;

    let variant: Variant;
    if (countA < countB) variant = "A";
    else if (countB < countA) variant = "B";
    else variant = Math.random() < 0.5 ? "A" : "B";

    const sessionId = randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO responses (session_id, variant, status, answers, attention_checks, current_step, created_at, updated_at)
         VALUES (?, ?, 'in_progress', '{}', '{"failedCount":0}', 0, ?, ?)`,
      )
      .run(sessionId, variant, now, now);

    return { sessionId, variant };
  }

  async saveDraft(sessionId: string, patch: Partial<ResponseRecord>): Promise<void> {
    const existing = this.db
      .prepare("SELECT * FROM responses WHERE session_id = ?")
      .get(sessionId) as ResponseRow | undefined;
    if (!existing) throw Object.assign(new Error("Sesi tidak ditemukan"), { statusCode: 404 });
    if (existing.status === "completed") {
      throw Object.assign(new Error("Sesi sudah diselesaikan"), { statusCode: 409 });
    }

    const current = toRecord(existing);
    const answers = patch.answers ?? current.answers;
    const status = patch.status ?? current.status;

    this.db
      .prepare(
        `UPDATE responses
            SET answers = ?,
                status = ?,
                terminated_at_question = ?,
                selected_reference = ?,
                attention_checks = ?,
                exclusion_flag = ?,
                review_flag = ?,
                current_step = ?,
                updated_at = ?
          WHERE session_id = ?`,
      )
      .run(
        JSON.stringify(answers),
        status,
        patch.terminatedAtQuestion ?? current.terminatedAtQuestion ?? null,
        patch.selectedReference ?? current.selectedReference ?? null,
        JSON.stringify(patch.attentionChecks ?? current.attentionChecks),
        (patch.exclusionFlag ?? current.exclusionFlag) ? 1 : 0,
        (patch.reviewFlag ?? current.reviewFlag) ? 1 : 0,
        patch.currentStep ?? current.currentStep,
        new Date().toISOString(),
        sessionId,
      );
  }

  async restoreDraft(sessionId: string): Promise<ResponseRecord | null> {
    const row = this.db.prepare("SELECT * FROM responses WHERE session_id = ?").get(sessionId) as
      | ResponseRow
      | undefined;
    return row ? toRecord(row) : null;
  }

  async submitResponse(sessionId: string, final: Partial<ResponseRecord>): Promise<void> {
    const now = new Date().toISOString();
    const result = this.db
      .prepare(
        `UPDATE responses
            SET answers = ?,
                status = 'completed',
                selected_reference = ?,
                attention_checks = ?,
                exclusion_flag = ?,
                review_flag = ?,
                current_step = ?,
                updated_at = ?,
                submitted_at = ?
          WHERE session_id = ? AND status <> 'completed'`,
      )
      .run(
        JSON.stringify(final.answers ?? {}),
        final.selectedReference ?? null,
        JSON.stringify(final.attentionChecks ?? { failedCount: 0 }),
        final.exclusionFlag ? 1 : 0,
        final.reviewFlag ? 1 : 0,
        final.currentStep ?? 0,
        now,
        now,
        sessionId,
      );

    if (result.changes === 0) {
      throw Object.assign(new Error("Sesi tidak ditemukan atau sudah diselesaikan"), { statusCode: 409 });
    }
  }

  private queryRecords(filter: ResponseFilter = {}): ResponseRecord[] {
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (filter.status) {
      clauses.push("status = ?");
      params.push(filter.status);
    }
    if (filter.variant) {
      clauses.push("variant = ?");
      params.push(filter.variant);
    }
    if (filter.flag === "exclusion") clauses.push("exclusion_flag = 1");
    if (filter.flag === "review") clauses.push("review_flag = 1");
    if (filter.flag === "clean") clauses.push("exclusion_flag = 0 AND review_flag = 0");

    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = this.db
      .prepare(`SELECT * FROM responses ${where} ORDER BY datetime(created_at) DESC`)
      .all(...params) as ResponseRow[];
    return rows.map(toRecord);
  }

  async listResponses(filter: ResponseFilter = {}): Promise<ResponseSummary[]> {
    return this.queryRecords(filter).map(toSummary);
  }

  async listFullResponses(filter: ResponseFilter = {}): Promise<ResponseRecord[]> {
    return this.queryRecords(filter);
  }

  async getResponseById(id: string): Promise<ResponseRecord | null> {
    return this.restoreDraft(id);
  }

  async getStats(): Promise<AggregateStats> {
    const records = this.queryRecords();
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
