import type { SectionId } from "../types/content";

export type Step =
  | { kind: "consent" }
  | { kind: "screening" }
  | { kind: "basis" }
  | { kind: "profile" }
  | { kind: "section"; sectionId: SectionId };

export function buildSteps(order: SectionId[]): Step[] {
  return [
    { kind: "consent" },
    { kind: "screening" },
    { kind: "basis" },
    { kind: "profile" },
    ...order.map((sectionId) => ({ kind: "section", sectionId }) as Step),
  ];
}

/**
 * Label rel kemajuan. Bagian A ditampilkan sekali meskipun terdiri dari dua tahap,
 * sehingga responden melihat struktur naskah, bukan struktur implementasi.
 */
export function railLabel(step: Step): string {
  switch (step.kind) {
    case "consent":
      return "Info";
    case "screening":
    case "basis":
      return "A";
    case "profile":
      return "B";
    case "section":
      return step.sectionId;
  }
}

export function stepIndexForSection(steps: Step[], sectionId: string): number {
  if (sectionId === "A" || sectionId === "CONSENT") {
    return steps.findIndex((step) => (sectionId === "A" ? step.kind === "screening" : step.kind === "consent"));
  }
  if (sectionId === "B") return steps.findIndex((step) => step.kind === "profile");
  return steps.findIndex((step) => step.kind === "section" && step.sectionId === sectionId);
}
