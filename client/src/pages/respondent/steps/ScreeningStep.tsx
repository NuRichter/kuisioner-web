import { ChoiceField } from "../../../components/ChoiceField";
import { screeningQuestions, sectionA } from "../../../questionnaire/logic/instrument";
import type { AnswerMap, AnswerValue } from "../../../questionnaire/types/content";
import type { FieldIssue } from "../../../questionnaire/validation/pageValidation";

export function ScreeningStep({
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
      <h1 className="text-[1.625rem] sm:text-[1.875rem]">{sectionA.heading}</h1>
      <p className="mt-3 max-w-reading text-muted">{sectionA.intro}</p>
      <p className="note mt-4 max-w-reading text-[0.9375rem]">{sectionA.glossary}</p>

      <div className="mt-6 divide-y">
        {screeningQuestions.map((question, index) => (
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
