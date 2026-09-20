import { ChoiceField } from "../../../components/ChoiceField";
import { basisQuestions, sectionA } from "../../../questionnaire/logic/instrument";
import type { AnswerMap, AnswerValue } from "../../../questionnaire/types/content";
import type { FieldIssue } from "../../../questionnaire/validation/pageValidation";

export function BasisStep({
  answers,
  issues,
  onChange,
}: {
  answers: AnswerMap;
  issues: FieldIssue[];
  onChange: (code: string, value: AnswerValue) => void;
}) {
  const a11 = basisQuestions.find((question) => question.code === "A11");

  return (
    <div className="reveal">
      <h1 className="text-[1.625rem] sm:text-[1.875rem]">{sectionA.heading}</h1>
      <p className="mt-3 max-w-reading text-muted">
        Tahap kedua Bagian A. Jawaban di sini menentukan figur acuan yang Anda pakai sepanjang pengisian.
      </p>

      <div className="mt-6 divide-y">
        {basisQuestions.map((question, index) => (
          <ChoiceField
            key={question.code}
            question={question}
            index={index + 1}
            answers={answers}
            issue={issues.find((issue) => issue.code === question.code)?.message}
            onChange={onChange}
          />
        ))}
      </div>

      {a11?.note ? <p className="note mt-6 max-w-reading text-[0.875rem]">{a11.note}</p> : null}
    </div>
  );
}
