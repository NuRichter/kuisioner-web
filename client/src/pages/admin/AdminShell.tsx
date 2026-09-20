import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { adminApi } from "../../lib/api";
import { useTheme } from "../../hooks/useTheme";

export function AdminShell({ title, children }: { title: string; children: ReactNode }) {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();

  async function logout() {
    try {
      await adminApi.logout();
    } finally {
      navigate("/admin/login", { replace: true });
    }
  }

  return (
    <div className="flex min-h-screen flex-col" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
      <header className="sticky top-0 z-30 border-b bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="truncate font-serif text-[0.9375rem] font-medium">{title}</p>
            <p className="truncate text-xs text-faint">Panel peneliti — data agregat instrumen</p>
          </div>
          <div className="flex flex-none items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="border px-2.5 py-1.5 text-xs text-muted hover:text-ink"
              aria-label={theme === "light" ? "Gunakan tampilan gelap" : "Gunakan tampilan terang"}
            >
              {theme === "light" ? "Gelap" : "Terang"}
            </button>
            <button type="button" onClick={() => void logout()} className="border px-2.5 py-1.5 text-xs text-muted hover:text-ink">
              Keluar
            </button>
          </div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
