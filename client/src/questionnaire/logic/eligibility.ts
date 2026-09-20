import { ANSWER_KEYS, sectionA } from "./instrument";
import type { AnswerMap, AnswerValue } from "../types/content";

export interface EligibilityResult {
  eligible: boolean;
  failedAt?: string;
}

function asString(value: AnswerValue | undefined): string {
  return typeof value === "string" ? value : "";
}

function isBlank(value: AnswerValue | undefined): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/**
 * Kelayakan diturunkan dari field terminatesIf dan terminates pada JSON.
 * A9 tidak diperlakukan khusus di kode: arah terbaliknya sudah ada pada data
 * (terminatesIf bernilai "ya"), sehingga tidak ada peluang menyalin pola A1-A8.
 */
export function evaluateEligibility(answers: AnswerMap): EligibilityResult {
  if (asString(answers[ANSWER_KEYS.consent]) !== "setuju") {
    return { eligible: false, failedAt: ANSWER_KEYS.consent };
  }

  for (const question of sectionA.questions) {
    const value = answers[question.code];
    if (isBlank(value)) continue;

    if (question.terminatesIf && asString(value) === question.terminatesIf) {
      return { eligible: false, failedAt: question.code };
    }
    const chosen = question.options?.find((option) => option.value === asString(value));
    if (chosen?.terminates) {
      return { eligible: false, failedAt: question.code };
    }
  }

  return { eligible: true };
}
