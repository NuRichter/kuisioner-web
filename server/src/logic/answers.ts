import { content, freeTextKeys, likertCodes, sectionAQuestions, sectionBQuestions } from "../content";
import type { AnswerMap, AnswerValue } from "../types/content";

const choiceCodes = [...sectionAQuestions, ...sectionBQuestions].map((question) => question.code);

/** Kunci jawaban yang diterima server. Kunci lain dibuang tanpa menggagalkan permintaan. */
export const allowedAnswerKeys = new Set<string>([
  content.consent.id,
  ...choiceCodes,
  ...likertCodes,
  ...Object.values(freeTextKeys),
]);

const MAX_TEXT_LENGTH = 300;

function sanitizeValue(value: unknown): AnswerValue | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") return value.slice(0, MAX_TEXT_LENGTH);
  if (Array.isArray(value)) {
    return value
      .filter((entry): entry is string => typeof entry === "string")
      .slice(0, 20)
      .map((entry) => entry.slice(0, MAX_TEXT_LENGTH));
  }
  return undefined;
}

export function sanitizeAnswers(input: unknown): AnswerMap {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const result: AnswerMap = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (!allowedAnswerKeys.has(key)) continue;
    const sanitized = sanitizeValue(value);
    if (sanitized !== undefined) result[key] = sanitized;
  }
  return result;
}
