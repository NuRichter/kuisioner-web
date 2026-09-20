import { consent, instrument } from "../../../questionnaire/logic/instrument";
import type { AnswerMap, AnswerValue } from "../../../questionnaire/types/content";

const infoOrder: { key: keyof typeof instrument.informationPage; label: string }[] = [
  { key: "purpose", label: "Tujuan penelitian" },
  { key: "duration", label: "Waktu pengisian" },
  { key: "voluntary", label: "Kesukarelaan" },
  { key: "privacy", label: "Kerahasiaan data" },
  { key: "noRightWrong", label: "Cara menjawab" },
  { key: "contactNote", label: "Kontak peneliti" },
];

export function ConsentStep({
  answers,
  issue,
  onChange,
}: {
  answers: AnswerMap;
  issue?: string;
  onChange: (code: string, value: AnswerValue) => void;
}) {
  const value = typeof answers[consent.id] === "string" ? String(answers[consent.id]) : "";

  return (
    <div className="reveal">
      <p className="text-sm text-muted">{instrument.meta.instrumentVersion}</p>
      <h1 className="mt-2 text-[1.75rem] sm:text-[2.125rem]">{instrument.meta.title}</h1>
      <p className="mt-3 max-w-reading text-muted">
        Informasi untuk responden. Bacalah bagian ini sebelum memutuskan untuk berpartisipasi.
      </p>

      <dl className="mt-8 divide-y">
        {infoOrder.map(({ key, label }) => (
          <div key={key} className="grid gap-1 py-4 sm:grid-cols-[10rem_1fr] sm:gap-6">
            <dt className="text-sm text-faint">{label}</dt>
            <dd className="statement max-w-reading">{instrument.informationPage[key]}</dd>
          </div>
        ))}
      </dl>

      <section className="panel mt-8 p-5" aria-labelledby="consent-heading">
        <h2 id="consent-heading" className="text-xl">
          {consent.heading}
        </h2>
        <p className="statement mt-2 max-w-reading">{consent.statement}</p>

        {issue ? (
          <p className="mt-3 text-xs" style={{ color: "var(--warn)" }} role="alert">
            {issue}
          </p>
        ) : null}

        <div role="radiogroup" aria-labelledby="consent-heading" className="mt-4 grid gap-2 sm:max-w-xl">
          {consent.options.map((option) => {
            const selected = value === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChange(consent.id, option.value)}
                className="option"
              >
                <span className="marker marker-round">
                  {selected ? <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" /> : null}
                </span>
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
