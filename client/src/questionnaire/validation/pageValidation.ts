import { basisQuestions, itemsForSection, otherTextKey, screeningQuestions, sectionB } from "../logic/instrument";
import type { AnswerMap, AnswerValue, ChoiceQuestion, SectionId } from "../types/content";

export interface FieldIssue {
  code: string;
  message: string;
}

function isBlank(value: AnswerValue | undefined): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

export function validateChoiceQuestions(questions: ChoiceQuestion[], answers: AnswerMap): FieldIssue[] {
  const issues: FieldIssue[] = [];

  for (const question of questions) {
    const value = answers[question.code];

    if (question.type === "multi") {
      const selected = Array.isArray(value) ? value : [];
      if (selected.length < (question.minSelected ?? 1)) {
        issues.push({ code: question.code, message: "Pilih sekurang-kurangnya satu kanal." });
        continue;
      }
      const other = question.options?.find((option) => option.hasTextField);
      if (other && selected.includes(other.value) && isBlank(answers[otherTextKey(question.code)])) {
        issues.push({ code: question.code, message: "Tuliskan kanal resmi Bareksa lainnya yang Anda maksud." });
      }
      continue;
    }

    if (isBlank(value)) {
      issues.push({ code: question.code, message: "Belum dijawab." });
      continue;
    }

    if (question.type === "number") {
      const numeric = Number(value);
      const year = new Date().getFullYear();
      if (!Number.isFinite(numeric) || numeric < 1900 || numeric > year) {
        issues.push({ code: question.code, message: `Isi tahun antara 1900 dan ${year}.` });
      }
      continue;
    }

    const chosen = question.options?.find((option) => option.value === String(value));
    if (chosen?.hasTextField && chosen.textFieldRequired !== false && isBlank(answers[otherTextKey(question.code)])) {
      issues.push({
        code: question.code,
        message:
          question.code === "A11"
            ? "Tuliskan nama atau akun figur acuan Anda."
            : "Lengkapi keterangan untuk pilihan yang Anda tandai.",
      });
    }
  }

  return issues;
}

export function validateScreening(answers: AnswerMap): FieldIssue[] {
  return validateChoiceQuestions(screeningQuestions, answers);
}

export function validateBasis(answers: AnswerMap): FieldIssue[] {
  return validateChoiceQuestions(basisQuestions, answers);
}

export function validateProfile(answers: AnswerMap): FieldIssue[] {
  return validateChoiceQuestions(sectionB.questions, answers);
}

export function validateSection(sectionId: SectionId, answers: AnswerMap): FieldIssue[] {
  return itemsForSection(sectionId)
    .filter((item) => {
      const value = answers[item.code];
      const numeric = Number(value);
      return isBlank(value) || !Number.isInteger(numeric) || numeric < 1 || numeric > 5;
    })
    .map((item) => ({ code: item.code, message: "Belum dijawab." }));
}
