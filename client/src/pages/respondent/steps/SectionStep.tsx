import { LikertRow } from "../../../components/LikertRow";
import { ScaleLegend } from "../../../components/ScaleLegend";
import { instrument, itemsForSection, likertScale, sections } from "../../../questionnaire/logic/instrument";
import type { AnswerMap, SectionId } from "../../../questionnaire/types/content";
import type { FieldIssue } from "../../../questionnaire/validation/pageValidation";

/**
 * Label objek yang sedang dinilai selalu tampil di kepala bagian. Finfluencer,
 * robo advisor, dan platform bukan sinonim, dan responden harus melihat objek mana
 * yang berlaku tanpa perlu membaca ulang petunjuk.
 */
function objectLabel(sectionId: SectionId, reference: string | null): string {
  const key = sections[sectionId].referenceLabel;
  if (key === "finfluencer") {
    const base = instrument.objectReferenceLabels.finfluencer;
    return reference ? `${base}: ${reference}` : base;
  }
  if (key === "mixed") return "Kedua sumber yang telah Anda nilai";
  if (key === "general") return "Pemahaman umum, tidak khusus Bareksa";
  return instrument.objectReferenceLabels[key] ?? "";
}

export function SectionStep({
  sectionId,
  answers,
  issues,
  reference,
  onChange,
}: {
  sectionId: SectionId;
  answers: AnswerMap;
  issues: FieldIssue[];
  reference: string | null;
  onChange: (code: string, value: number) => void;
}) {
  const meta = sections[sectionId];
  const items = itemsForSection(sectionId);

  return (
    <div className="reveal">
      <p className="text-sm" style={{ color: "var(--accent)" }}>
        {objectLabel(sectionId, reference)}
      </p>
      <h1 className="mt-1 text-[1.625rem] sm:text-[1.875rem]">{meta.title}</h1>
      <p className="mt-3 max-w-reading text-muted">{meta.instruction}</p>
      <p className="mt-2 max-w-reading text-sm text-faint">{likertScale.instruction2}</p>

      <div className="sticky top-[4.25rem] z-20 mt-5">
        <ScaleLegend />
      </div>

      <div className="mt-2 divide-y">
        {items.map((item, index) => (
          <LikertRow
            key={item.code}
            code={item.code}
            order={index + 1}
            text={item.text}
            value={typeof answers[item.code] === "number" ? Number(answers[item.code]) : null}
            unanswered={issues.some((issue) => issue.code === item.code)}
            onChange={(value) => onChange(item.code, value)}
          />
        ))}
      </div>
    </div>
  );
}
