import { otherTextKey } from "../questionnaire/logic/instrument";
import { PROVINCES } from "../lib/provinces";
import type { AnswerMap, AnswerValue, ChoiceQuestion } from "../questionnaire/types/content";

interface Props {
  question: ChoiceQuestion;
  index?: number;
  answers: AnswerMap;
  issue?: string;
  onChange: (code: string, value: AnswerValue) => void;
}

function CheckMark() {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true" className="h-2.5 w-2.5">
      <path d="M1.5 6.4 4.4 9.2 10.5 2.8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
    </svg>
  );
}

function Dot() {
  return <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />;
}

export function ChoiceField({ question, index, answers, issue, onChange }: Props) {
  const value = answers[question.code];
  const textKey = otherTextKey(question.code);
  const labelId = `label-${question.code}`;

  const selectedValues = Array.isArray(value) ? value : [];
  const singleValue = typeof value === "string" ? value : "";

  const activeOption = question.options?.find((option) => option.value === singleValue);
  const showSingleText = Boolean(activeOption?.hasTextField);
  const multiOther = question.options?.find((option) => option.hasTextField);
  const showMultiText = Boolean(multiOther && selectedValues.includes(multiOther.value));

  function toggleMulti(optionValue: string) {
    const next = selectedValues.includes(optionValue)
      ? selectedValues.filter((entry) => entry !== optionValue)
      : [...selectedValues, optionValue];
    onChange(question.code, next);
  }

  return (
    <div id={`q-${question.code}`} tabIndex={-1} className={`py-5 outline-none ${issue ? "unanswered" : ""}`}>
      {question.subheading ? (
        <p className="mb-2 font-serif text-base font-medium">{question.subheading}</p>
      ) : null}

      <div className="flex gap-3">
        {index ? (
          <span aria-hidden="true" className="tabular pt-[0.15rem] text-sm text-faint">
            {index}
          </span>
        ) : null}
        <p id={labelId} className="statement max-w-reading">
          {question.text}
        </p>
      </div>

      {issue ? (
        <p className="mt-2 text-xs" style={{ color: "var(--warn)" }} role="alert">
          {issue}
        </p>
      ) : null}

      {question.type === "text" ? (
        <div className="mt-3 max-w-md">
          <input
            className="field"
            type="text"
            aria-labelledby={labelId}
            list={question.code === "B2" ? "daftar-provinsi" : undefined}
            value={typeof value === "string" ? value : ""}
            onChange={(event) => onChange(question.code, event.target.value)}
          />
          {question.code === "B2" ? (
            <datalist id="daftar-provinsi">
              {PROVINCES.map((province) => (
                <option key={province} value={province} />
              ))}
            </datalist>
          ) : null}
        </div>
      ) : null}

      {question.type === "number" ? (
        <div className="mt-3 max-w-[10rem]">
          <input
            className="field tabular"
            type="number"
            inputMode="numeric"
            min={1900}
            max={new Date().getFullYear()}
            aria-labelledby={labelId}
            value={value === undefined || value === null ? "" : String(value)}
            onChange={(event) => onChange(question.code, event.target.value === "" ? "" : Number(event.target.value))}
          />
        </div>
      ) : null}

      {question.type === "single" && question.options ? (
        <div role="radiogroup" aria-labelledby={labelId} className="mt-3 grid gap-2 sm:max-w-2xl">
          {question.options.map((option) => {
            const selected = singleValue === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChange(question.code, option.value)}
                className="option"
              >
                <span className="marker marker-round">{selected ? <Dot /> : null}</span>
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {question.type === "multi" && question.options ? (
        <div className="mt-3 grid gap-2 sm:max-w-2xl">
          {question.options.map((option) => {
            const selected = selectedValues.includes(option.value);
            return (
              <button
                key={option.value}
                type="button"
                role="checkbox"
                aria-checked={selected}
                onClick={() => toggleMulti(option.value)}
                className="option"
              >
                <span className="marker">{selected ? <CheckMark /> : null}</span>
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {(showSingleText || showMultiText) && (
        <div className="mt-3 max-w-md">
          <label className="block text-sm text-muted" htmlFor={`text-${question.code}`}>
            {activeOption?.textFieldLabel ?? "Tuliskan keterangan"}
          </label>
          <input
            id={`text-${question.code}`}
            className="field mt-1"
            type="text"
            value={typeof answers[textKey] === "string" ? String(answers[textKey]) : ""}
            onChange={(event) => onChange(textKey, event.target.value)}
          />
        </div>
      )}
    </div>
  );
}
