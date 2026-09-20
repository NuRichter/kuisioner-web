import { useRef } from "react";
import { likertScale } from "../questionnaire/logic/instrument";

const VALUES = [1, 2, 3, 4, 5];

/**
 * Satu butir Likert. Pada layar lebar tampil sebagai rel skala lima titik dengan
 * tanda ukur, pada layar sempit berubah menjadi daftar vertikal dengan target
 * sentuh penuh. Attention check memakai komponen yang sama tanpa penanda visual
 * apa pun agar tidak terbaca sebagai butir verifikasi.
 */
export function LikertRow({
  code,
  order,
  text,
  value,
  unanswered,
  onChange,
}: {
  code: string;
  order: number;
  text: string;
  value: number | null;
  unanswered: boolean;
  onChange: (value: number) => void;
}) {
  const groupRef = useRef<HTMLDivElement>(null);
  const labelId = `label-${code}`;

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const current = value ?? 0;
    let next: number | null = null;

    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = current >= 5 ? 1 : current + 1;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = current <= 1 ? 5 : current - 1;
    if (event.key === "Home") next = 1;
    if (event.key === "End") next = 5;
    if (next === null) return;

    event.preventDefault();
    onChange(next);
    const buttons = groupRef.current?.querySelectorAll<HTMLButtonElement>("button[role='radio']");
    buttons?.[next - 1]?.focus();
  }

  return (
    <div
      id={`q-${code}`}
      tabIndex={-1}
      className={`py-5 outline-none ${unanswered ? "unanswered" : ""}`}
      data-code={code}
    >
      <div className="flex gap-3">
        <span aria-hidden="true" className="tabular pt-[0.15rem] text-sm text-faint">
          {order}
        </span>
        <p id={labelId} className="statement max-w-reading">
          {text}
        </p>
      </div>

      {unanswered ? (
        <p className="mt-2 pl-7 text-xs" style={{ color: "var(--warn)" }}>
          Belum dijawab
        </p>
      ) : null}

      <div
        ref={groupRef}
        role="radiogroup"
        aria-labelledby={labelId}
        onKeyDown={handleKeyDown}
        className="scale-rail mt-3 grid-cols-1 sm:grid-cols-5 sm:pl-0"
      >
        {VALUES.map((scaleValue, index) => {
          const selected = value === scaleValue;
          return (
            <button
              key={scaleValue}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected || (value === null && index === 0) ? 0 : -1}
              onClick={() => onChange(scaleValue)}
              className="scale-step flex-row justify-start gap-3 border-l-0 border-t px-4 first:border-t-0 sm:flex-col sm:justify-center sm:gap-1.5 sm:border-l sm:border-t-0 sm:px-2 sm:first:border-l-0"
            >
              <span aria-hidden="true" className="scale-tick hidden sm:block" />
              <span className="scale-value">{scaleValue}</span>
              <span className="text-left text-[0.8125rem] leading-tight sm:text-center sm:text-[0.6875rem]">
                {likertScale.scale[String(scaleValue)]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
