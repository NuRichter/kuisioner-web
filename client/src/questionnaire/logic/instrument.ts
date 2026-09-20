import rawContent from "../content/questionnaire-content.json";
import type { ChoiceQuestion, LikertItem, QuestionnaireContent, SectionId } from "../types/content";

/** questionnaire-content.json diimpor apa adanya. Tidak ada teks butir yang ditulis ulang di UI. */
export const instrument = rawContent as unknown as QuestionnaireContent;

export const consent = instrument.consent;
export const sectionA = instrument.sectionA;
export const sectionB = instrument.sectionB;
export const likertItems: LikertItem[] = instrument.likertItems;
export const likertScale = instrument.likertScale;
export const sections = instrument.sections;
export const attentionCheckCodes = ["AC1", "AC2", "AC3"] as const;

/** A1 sampai A9 dan A11: butir yang dapat menghentikan pengisian. */
const BASIS_CODES = ["A10", "A11", "A12", "A13"];

export const screeningQuestions: ChoiceQuestion[] = sectionA.questions.filter(
  (question) => !BASIS_CODES.includes(question.code),
);

/** A10 sampai A13: konfirmasi basis penilaian dan figur acuan. */
export const basisQuestions: ChoiceQuestion[] = sectionA.questions.filter((question) =>
  BASIS_CODES.includes(question.code),
);

export const ANSWER_KEYS = {
  consent: consent.id,
  reference: "A11_referensi",
} as const;

export function otherTextKey(code: string): string {
  return code === "A11" ? ANSWER_KEYS.reference : `${code}_lainnya_teks`;
}

export function itemsForSection(sectionId: SectionId): LikertItem[] {
  return likertItems.filter((item) => item.section === sectionId);
}

export function sectionTitle(sectionId: SectionId): string {
  return sections[sectionId].title;
}

export function referenceLabelFor(sectionId: SectionId): string | null {
  const key = sections[sectionId].referenceLabel;
  return instrument.objectReferenceLabels[key] ?? null;
}
