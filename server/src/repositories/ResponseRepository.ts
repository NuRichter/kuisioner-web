import type {
  AggregateStats,
  ResponseFilter,
  ResponseRecord,
  ResponseSummary,
  Variant,
} from "../types/content";

/**
 * Seluruh akses data melewati kontrak ini. Mengganti SQLite dengan Postgres atau
 * layanan lain cukup dengan menulis implementasi baru, tanpa menyentuh rute
 * maupun UI kuisioner.
 */
export interface ResponseRepository {
  createSession(): Promise<{ sessionId: string; variant: Variant }>;
  saveDraft(sessionId: string, patch: Partial<ResponseRecord>): Promise<void>;
  restoreDraft(sessionId: string): Promise<ResponseRecord | null>;
  submitResponse(sessionId: string, final: Partial<ResponseRecord>): Promise<void>;
  listResponses(filter?: ResponseFilter): Promise<ResponseSummary[]>;
  getResponseById(id: string): Promise<ResponseRecord | null>;
  getStats(): Promise<AggregateStats>;
  listFullResponses(filter?: ResponseFilter): Promise<ResponseRecord[]>;
}
