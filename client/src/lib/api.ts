import type { AnswerMap, ResponseStatus, SectionId, Variant } from "../questionnaire/types/content";

export class ApiError extends Error {
  readonly status: number;
  readonly payload: unknown;

  constructor(status: number, message: string, payload: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api${path}`, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
    ...init,
  });

  const type = response.headers.get("content-type") ?? "";
  const payload = type.includes("application/json") ? await response.json() : null;

  if (!response.ok) {
    const message =
      (payload as { message?: string } | null)?.message ?? "Permintaan tidak dapat diselesaikan.";
    throw new ApiError(response.status, message, payload);
  }

  return payload as T;
}

export interface SessionCreated {
  sessionId: string;
  variant: Variant;
  sectionOrder: SectionId[];
}

export interface SessionState {
  sessionId: string;
  variant: Variant;
  status: ResponseStatus;
  terminatedAtQuestion?: string;
  selectedReference?: string;
  answers: AnswerMap;
  currentStep: number;
  updatedAt: string;
  submittedAt?: string;
  sectionOrder: SectionId[];
}

export interface DraftPatch {
  answers: AnswerMap;
  status?: Exclude<ResponseStatus, "completed">;
  terminatedAtQuestion?: string;
  selectedReference?: string;
  currentStep?: number;
}

export const api = {
  createSession: () => request<SessionCreated>("/sessions", { method: "POST" }),

  getSession: (sessionId: string) => request<SessionState>(`/sessions/${sessionId}`),

  saveDraft: (sessionId: string, patch: DraftPatch) =>
    request<{ saved: boolean; savedAt: string }>(`/sessions/${sessionId}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),

  submit: (sessionId: string, answers: AnswerMap, selectedReference?: string, currentStep?: number) =>
    request<{ status: "completed"; submittedAt: string }>(`/sessions/${sessionId}/submit`, {
      method: "POST",
      body: JSON.stringify({ answers, selectedReference, currentStep }),
    }),
};

export interface AdminStats {
  started: number;
  completed: number;
  terminated: number;
  inProgress: number;
  eligible: number;
  eligibilityRate: number;
  variantCounts: { A: number; B: number };
  attentionChecks: Record<"AC1" | "AC2" | "AC3", { passed: number; answered: number }>;
  exclusionCount: number;
  reviewCount: number;
  terminationByQuestion: { code: string; count: number }[];
}

export interface AdminResponseSummary {
  sessionId: string;
  variant: Variant;
  status: ResponseStatus;
  terminatedAtQuestion?: string;
  exclusionFlag: boolean;
  reviewFlag: boolean;
  failedAttentionChecks: number;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
}

export interface AdminResponseRecord extends AdminResponseSummary {
  answers: AnswerMap;
  selectedReference?: string;
  attentionChecks: { AC1?: boolean; AC2?: boolean; AC3?: boolean; failedCount: number };
  currentStep: number;
}

export const adminApi = {
  login: (username: string, password: string) =>
    request<{ username: string }>("/admin/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),

  logout: () => request<{ loggedOut: boolean }>("/admin/logout", { method: "POST" }),

  me: () => request<{ username: string }>("/admin/me"),

  stats: () => request<AdminStats>("/admin/stats"),

  responses: (filter: { status?: string; variant?: string; flag?: string }) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(filter)) if (value) query.set(key, value);
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return request<{ items: AdminResponseSummary[] }>(`/admin/responses${suffix}`);
  },

  response: (sessionId: string) =>
    request<{ record: AdminResponseRecord; sectionOrder: SectionId[] }>(`/admin/responses/${sessionId}`),

  exportUrl: (includeIncomplete: boolean) =>
    `/api/admin/export/xlsx${includeIncomplete ? "?includeIncomplete=true" : ""}`,
};
