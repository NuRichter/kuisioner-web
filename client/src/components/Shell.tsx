import type { ReactNode } from "react";
import { instrument } from "../questionnaire/logic/instrument";
import { useTheme } from "../hooks/useTheme";

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="border px-2.5 py-1.5 text-xs text-muted transition-colors hover:text-ink"
      aria-label={theme === "light" ? "Gunakan tampilan gelap" : "Gunakan tampilan terang"}
    >
      {theme === "light" ? "Gelap" : "Terang"}
    </button>
  );
}

export function Shell({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
      <header className="sticky top-0 z-30 border-b" style={{ backgroundColor: "var(--surface)" }}>
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="truncate font-serif text-[0.9375rem] font-medium">Kuesioner Penelitian</p>
            <p className="truncate text-xs text-faint">{instrument.meta.title}</p>
          </div>
          <div className="flex flex-none items-center gap-3">
            {aside}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t" style={{ backgroundColor: "var(--surface)" }}>
        <div className="mx-auto max-w-5xl px-4 py-5 text-xs text-faint sm:px-6">
          <p>Instrumen Riset oleh IGS Indonesia</p>
          <p className="mt-1">
            {instrument.meta.instrumentVersion} — {instrument.meta.researchContact}
          </p>
        </div>
      </footer>
    </div>
  );
}
