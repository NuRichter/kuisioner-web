import { likertScale } from "../questionnaire/logic/instrument";

export function ScaleLegend() {
  return (
    <div className="panel px-4 py-3">
      <p className="text-sm text-muted">{likertScale.instruction1}</p>
      <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem]">
        {Object.entries(likertScale.scale).map(([value, label]) => (
          <div key={value} className="flex items-baseline gap-1.5">
            <dt className="tabular font-medium" style={{ color: "var(--accent)" }}>
              {value}
            </dt>
            <dd className="text-muted">{label}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
