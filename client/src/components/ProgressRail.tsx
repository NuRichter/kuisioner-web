import { railLabel, type Step } from "../questionnaire/logic/steps";

/**
 * Rel kemajuan memakai huruf bagian yang sebenarnya dipakai naskah, bukan persentase.
 * Bagian A tampil sekali meskipun dibagi dua tahap pengisian.
 */
export function ProgressRail({ steps, stepIndex }: { steps: Step[]; stepIndex: number }) {
  const segments: { label: string; indices: number[] }[] = [];
  steps.forEach((step, index) => {
    const label = railLabel(step);
    const last = segments[segments.length - 1];
    if (last && last.label === label) last.indices.push(index);
    else segments.push({ label, indices: [index] });
  });

  const activeSegment = segments.findIndex((segment) => segment.indices.includes(stepIndex));
  const currentLabel = segments[activeSegment]?.label ?? "";

  return (
    <nav aria-label="Kemajuan pengisian" className="w-full">
      <ol className="flex items-end gap-1">
        {segments.map((segment, index) => {
          const done = index < activeSegment;
          const active = index === activeSegment;
          return (
            <li key={segment.label} className="flex-1">
              <span className="sr-only">
                {active ? "Bagian berjalan: " : done ? "Selesai: " : "Belum diisi: "}
                {segment.label}
              </span>
              <span
                aria-hidden="true"
                className="block text-[0.6875rem] tabular"
                style={{ color: active ? "var(--accent)" : done ? "var(--muted)" : "var(--faint)" }}
              >
                {segment.label}
              </span>
              <span
                aria-hidden="true"
                className="mt-1 block h-[3px] w-full"
                style={{
                  backgroundColor: active ? "var(--accent)" : done ? "var(--line-strong)" : "var(--line)",
                }}
              />
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-xs text-faint">
        Tahap {activeSegment + 1} dari {segments.length}
        {currentLabel && currentLabel !== "Info" ? ` — Bagian ${currentLabel}` : ""}
      </p>
    </nav>
  );
}
