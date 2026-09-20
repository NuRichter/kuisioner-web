import {
  attentionCheckCodes,
  attentionChecks,
  content,
  freeTextKeys,
  likertItems,
  otherTextKeyFor,
  sectionAQuestions,
  sectionBQuestions,
} from "../content";
import type {
  AnswerMap,
  AnswerValue,
  AttentionCheckResult,
  ChoiceQuestion,
  SectionValidationError,
} from "../types/content";

export interface EligibilityResult {
  consentValid: boolean;
  eligible: boolean;
  /** Kode butir pertama yang menggugurkan kelayakan, mis. "A9". */
  failedAt?: string;
}

function isBlank(value: AnswerValue | undefined): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim().length === 0;
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

function asString(value: AnswerValue | undefined): string {
  return typeof value === "string" ? value : "";
}

function asArray(value: AnswerValue | undefined): string[] {
  return Array.isArray(value) ? value : [];
}

/**
 * Kelayakan dihitung dari field terminatesIf pada JSON, bukan dari daftar kode
 * yang ditulis tangan. A9 karena itu otomatis terbaca sebagai logika terbalik
 * (terminatesIf = "ya") tanpa pengecualian khusus di kode.
 */
export function evaluateEligibility(answers: AnswerMap): EligibilityResult {
  const consentValid = asString(answers[content.consent.id]) === "setuju";
  if (!consentValid) {
    return { consentValid: false, eligible: false, failedAt: content.consent.id };
  }

  for (const question of sectionAQuestions) {
    const value = answers[question.code];
    if (isBlank(value)) continue;

    if (question.terminatesIf && asString(value) === question.terminatesIf) {
      return { consentValid, eligible: false, failedAt: question.code };
    }

    const chosen = question.options?.find((option) => option.value === asString(value));
    if (chosen?.terminates) {
      return { consentValid, eligible: false, failedAt: question.code };
    }
  }

  return { consentValid, eligible: true };
}

/** Seluruh kriteria penyaringan sudah dijawab dan tidak ada yang menggugurkan. */
export function screeningComplete(answers: AnswerMap): boolean {
  const screeningCodes = sectionAQuestions
    .filter((question) => question.terminatesIf || question.options?.some((option) => option.terminates))
    .map((question) => question.code);
  return screeningCodes.every((code) => !isBlank(answers[code]));
}

export function scoreAttentionChecks(answers: AnswerMap): AttentionCheckResult {
  const result: AttentionCheckResult = { failedCount: 0 };
  for (const code of attentionCheckCodes) {
    const value = answers[code];
    if (isBlank(value)) continue;
    const passed = Number(value) === attentionChecks[code].correctValue;
    result[code] = passed;
    if (!passed) result.failedCount += 1;
  }
  return result;
}

export function deriveFlags(result: AttentionCheckResult): { exclusionFlag: boolean; reviewFlag: boolean } {
  return {
    exclusionFlag: result.failedCount >= 2,
    reviewFlag: result.failedCount === 1,
  };
}

function validateChoiceQuestion(question: ChoiceQuestion, answers: AnswerMap): string | null {
  const value = answers[question.code];

  if (question.type === "multi") {
    const selected = asArray(value);
    const minimum = question.minSelected ?? 1;
    if (selected.length < minimum) return `${question.code} belum dipilih`;
    const otherOption = question.options?.find((option) => option.hasTextField);
    if (otherOption && selected.includes(otherOption.value) && isBlank(answers[otherTextKeyFor(question.code)])) {
      return `${question.code} memerlukan keterangan untuk pilihan lainnya`;
    }
    return null;
  }

  if (isBlank(value)) return `${question.code} belum dijawab`;

  if (question.type === "number") {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return `${question.code} bukan angka yang sah`;
    if (question.code === "B1" && (numeric < 1900 || numeric > new Date().getFullYear())) {
      return "B1 bukan tahun yang sah";
    }
    return null;
  }

  if (question.type === "single" && question.options) {
    const chosen = question.options.find((option) => option.value === asString(value));
    if (!chosen) return `${question.code} berisi nilai yang tidak dikenal`;
    if (chosen.hasTextField && chosen.textFieldRequired !== false && isBlank(answers[otherTextKeyFor(question.code)])) {
      return `${question.code} memerlukan keterangan tambahan`;
    }
  }

  return null;
}

export interface CompletionValidation {
  valid: boolean;
  errors: SectionValidationError[];
}

/**
 * Validasi lengkap sebelum sesi ditandai completed. Dijalankan di server dan tidak
 * bergantung pada hasil validasi klien.
 */
export function validateCompletion(answers: AnswerMap): CompletionValidation {
  const errors: SectionValidationError[] = [];

  const eligibility = evaluateEligibility(answers);
  if (!eligibility.consentValid) {
    errors.push({
      section: "CONSENT",
      sectionTitle: content.consent.heading,
      codes: [content.consent.id],
      message: "Persetujuan berpartisipasi belum diberikan.",
    });
  } else if (!eligibility.eligible) {
    errors.push({
      section: "A",
      sectionTitle: content.sectionA.heading,
      codes: eligibility.failedAt ? [eligibility.failedAt] : [],
      message: "Jawaban penyaringan tidak memenuhi kriteria kelayakan.",
    });
  }

  const sectionAErrors: string[] = [];
  for (const question of sectionAQuestions) {
    const error = validateChoiceQuestion(question, answers);
    if (error) sectionAErrors.push(question.code);
  }
  if (sectionAErrors.length > 0) {
    errors.push({
      section: "A",
      sectionTitle: content.sectionA.heading,
      codes: sectionAErrors,
      message: `${sectionAErrors.length} pertanyaan pada Bagian A belum lengkap.`,
    });
  }

  const sectionBErrors: string[] = [];
  for (const question of sectionBQuestions) {
    const error = validateChoiceQuestion(question, answers);
    if (error) sectionBErrors.push(question.code);
  }
  if (sectionBErrors.length > 0) {
    errors.push({
      section: "B",
      sectionTitle: content.sectionB.heading,
      codes: sectionBErrors,
      message: `${sectionBErrors.length} pertanyaan pada Bagian B belum lengkap.`,
    });
  }

  const missingBySection = new Map<string, string[]>();
  for (const item of likertItems) {
    const value = answers[item.code];
    const numeric = Number(value);
    const filled = !isBlank(value) && Number.isInteger(numeric) && numeric >= 1 && numeric <= 5;
    if (!filled) {
      const bucket = missingBySection.get(item.section) ?? [];
      bucket.push(item.code);
      missingBySection.set(item.section, bucket);
    }
  }
  for (const [sectionId, codes] of missingBySection) {
    errors.push({
      section: sectionId,
      sectionTitle: content.sections[sectionId as keyof typeof content.sections].title,
      codes,
      message: `${codes.length} pernyataan pada bagian ini belum dijawab.`,
    });
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Konsistensi state: jawaban hilir tidak boleh tersimpan bila penyaringan gagal,
 * dan referensi A11 wajib sinkron dengan kolom selected_reference.
 */
export function validateStateConsistency(
  answers: AnswerMap,
  selectedReference: string | undefined,
): SectionValidationError[] {
  const errors: SectionValidationError[] = [];
  const eligibility = evaluateEligibility(answers);
  const downstreamCodes = [...sectionBQuestions.map((question) => question.code), ...likertItems.map((item) => item.code)];
  const hasDownstream = downstreamCodes.some((code) => !isBlank(answers[code]));

  if (!eligibility.eligible && hasDownstream) {
    errors.push({
      section: "A",
      sectionTitle: content.sectionA.heading,
      codes: eligibility.failedAt ? [eligibility.failedAt] : [],
      message: "Jawaban penyaringan berubah sehingga data bagian berikutnya tidak lagi sahih.",
    });
  }

  const reference = asString(answers[freeTextKeys.A11Reference]).trim();
  if (asString(answers.A11) === "ya" && reference && selectedReference && reference !== selectedReference.trim()) {
    errors.push({
      section: "A",
      sectionTitle: content.sectionA.heading,
      codes: ["A11"],
      message: "Figur acuan pada A11 tidak konsisten dengan acuan yang tersimpan pada sesi.",
    });
  }

  return errors;
}
