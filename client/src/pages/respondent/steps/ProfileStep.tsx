import { ChoiceField } from "../../../components/ChoiceField";
import { sectionB } from "../../../questionnaire/logic/instrument";
import type { AnswerMap, AnswerValue } from "../../../questionnaire/types/content";
import type { FieldIssue } from "../../../questionnaire/validation/pageValidation";

export function ProfileStep({
  answers,
  issues,
  onChange,
}: {
  answers: AnswerMap;
  issues: FieldIssue[];
  onChange: (code: string, value: AnswerValue) => void;
}) {
  return (
    <div className="reveal">
      <h1 className="text-[1.625rem] sm:text-[1.875rem]">{sectionB.heading}</h1>
      <p className="mt-3 max-w-reading text-muted">
        Data ini dilaporkan secara agregat sebagai profil responden. Tidak ada nama, kontak, maupun data akun yang diminta.
      </p>

      <div className="mt-6 divide-y">
        {sectionB.questions.map((question, index) => (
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
    </div>
  );
}
