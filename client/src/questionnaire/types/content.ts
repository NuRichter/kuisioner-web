/**
 * Tipe untuk questionnaire-content.json.
 *
 * Berkas ini adalah sumber tunggal. Salinannya di client/ dan server/ dihasilkan
 * oleh scripts/sync-content.mjs pada setiap predev dan prebuild. Jangan mengedit
 * salinannya, edit berkas ini.
 */

export type SectionId = "C" | "D" | "E" | "F" | "G" | "H" | "I" | "J" | "K";
export type ItemGroup = "D" | "A" | "D+A" | "S";
export type Variant = "A" | "B";

export interface OptionDef {
  value: string;
  label: string;
  terminates?: boolean;
  hasTextField?: boolean;
  textFieldLabel?: string;
  textFieldRequired?: boolean;
}

export interface ChoiceQuestion {
  code: string;
  type: "single" | "multi" | "text" | "number";
  group: ItemGroup;
  required: boolean;
  text: string;
  subheading?: string;
  options?: OptionDef[];
  terminatesIf?: string;
  terminating?: boolean;
  minSelected?: number;
  note?: string;
  savesReferenceAs?: string;
}

export interface LikertItem {
  code: string;
  section: SectionId;
  text: string;
  group: ItemGroup;
  type: "likert";
}

export interface SectionMeta {
  title: string;
  instruction: string;
  referenceLabel: string;
  note?: string;
}

export interface AttentionCheckMeta {
  section: SectionId;
  positionAfter: string;
  positionBefore: string;
  correctValue: number;
  correctLabel: string;
}

export interface QuestionnaireContent {
  meta: {
    title: string;
    instrumentVersion: string;
    totalLikertStatements: number;
    estimatedDurationMinutes: string;
    researchContact: string;
  };
  informationPage: {
    purpose: string;
    duration: string;
    voluntary: string;
    privacy: string;
    noRightWrong: string;
    contactNote: string;
  };
  consent: {
    id: string;
    heading: string;
    statement: string;
    type: "single";
    required: boolean;
    options: OptionDef[];
  };
  sectionA: {
    id: "A";
    heading: string;
    intro: string;
    glossary: string;
    eligibilityNote: string;
    questions: ChoiceQuestion[];
  };
  sectionB: {
    id: "B";
    heading: string;
    note?: string;
    questions: ChoiceQuestion[];
  };
  likertScale: {
    instruction1: string;
    instruction2: string;
    scale: Record<string, string>;
  };
  sections: Record<SectionId, SectionMeta>;
  likertItems: LikertItem[];
  attentionChecks: Record<"AC1" | "AC2" | "AC3", AttentionCheckMeta>;
  attentionCheckRule: Record<string, string>;
  randomization: {
    randomizedSections: string[];
    fixedOrderSections: string[];
    variantA: SectionId[];
    variantB: SectionId[];
    assignOncePerSession: boolean;
  };
  finalPage: { text: string };
  objectReferenceLabels: Record<string, string>;
}

export type AnswerValue = string | number | string[];
export type AnswerMap = Record<string, AnswerValue>;

export interface AttentionCheckResult {
  AC1?: boolean;
  AC2?: boolean;
  AC3?: boolean;
  failedCount: number;
}

export type ResponseStatus = "in_progress" | "terminated" | "completed";

export interface ResponseRecord {
  sessionId: string;
  variant: Variant;
  status: ResponseStatus;
  terminatedAtQuestion?: string;
  selectedReference?: string;
  answers: AnswerMap;
  attentionChecks: AttentionCheckResult;
  exclusionFlag: boolean;
  reviewFlag: boolean;
  currentStep: number;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
}

export interface ResponseSummary {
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

export interface ResponseFilter {
  status?: ResponseStatus;
  variant?: Variant;
  flag?: "exclusion" | "review" | "clean";
}

export interface AggregateStats {
  started: number;
  completed: number;
  terminated: number;
  inProgress: number;
  eligible: number;
  eligibilityRate: number;
  variantCounts: { A: number; B: number };
  attentionChecks: {
    AC1: { passed: number; answered: number };
    AC2: { passed: number; answered: number };
    AC3: { passed: number; answered: number };
  };
  exclusionCount: number;
  reviewCount: number;
  terminationByQuestion: { code: string; count: number }[];
}

export interface SectionValidationError {
  section: string;
  sectionTitle: string;
  codes: string[];
  message: string;
}
