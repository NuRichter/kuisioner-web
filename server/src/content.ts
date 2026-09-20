import rawContent from "./content/questionnaire-content.json";
import type {
  AttentionCheckMeta,
  ChoiceQuestion,
  LikertItem,
  QuestionnaireContent,
  SectionId,
} from "./types/content";

/**
 * Satu-satunya sumber kebenaran instrumen. Tidak ada teks butir yang diketik ulang
 * di mana pun pada server: kolom ekspor, codebook, dan validasi seluruhnya
 * diturunkan dari berkas ini.
 */
export const content = rawContent as unknown as QuestionnaireContent;

export const sectionAQuestions: ChoiceQuestion[] = content.sectionA.questions;
export const sectionBQuestions: ChoiceQuestion[] = content.sectionB.questions;
export const likertItems: LikertItem[] = content.likertItems;
export const likertCodes: string[] = likertItems.map((item) => item.code);

export const attentionCheckCodes = ["AC1", "AC2", "AC3"] as const;
export type AttentionCheckCode = (typeof attentionCheckCodes)[number];

export const attentionChecks: Record<AttentionCheckCode, AttentionCheckMeta> = content.attentionChecks;

export const sectionOrder: Record<"A" | "B", SectionId[]> = {
  A: content.randomization.variantA,
  B: content.randomization.variantB,
};

export function likertItemsForSection(sectionId: SectionId): LikertItem[] {
  return likertItems.filter((item) => item.section === sectionId);
}

/** Kode butir pilihan yang menyimpan teks bebas, mis. A10 opsi "lainnya". */
export const freeTextKeys = {
  A10Other: "A10_lainnya_teks",
  A11Reference: "A11_referensi",
  B4Other: "B4_lainnya_teks",
  B5Other: "B5_lainnya_teks",
} as const;

export function otherTextKeyFor(code: string): string {
  if (code === "A11") return freeTextKeys.A11Reference;
  return `${code}_lainnya_teks`;
}

export function questionByCode(code: string): ChoiceQuestion | undefined {
  return [...sectionAQuestions, ...sectionBQuestions].find((q) => q.code === code);
}
