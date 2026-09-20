import type { SaveState } from "../hooks/useQuestionnaire";

const labels: Record<SaveState, string> = {
  idle: "",
  saving: "Menyimpan",
  saved: "Tersimpan otomatis",
  error: "Belum tersimpan",
};

export function SaveIndicator({ state }: { state: SaveState }) {
  if (state === "idle") return null;
  const label = labels[state];
  return (
    <span className="flex items-center gap-2 text-xs text-faint" aria-live="polite">
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: state === "error" ? "var(--danger)" : "var(--accent)" }}
      />
      {label}
    </span>
  );
}
