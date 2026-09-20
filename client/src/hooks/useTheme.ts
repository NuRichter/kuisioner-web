import { useCallback, useEffect, useState } from "react";
import { loadTheme, saveTheme } from "../lib/storage";

export type Theme = "light" | "dark";

function preferredTheme(): Theme {
  const stored = loadTheme();
  if (stored) return stored;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function useTheme(): { theme: Theme; toggleTheme: () => void } {
  const [theme, setTheme] = useState<Theme>(() => preferredTheme());

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next: Theme = current === "light" ? "dark" : "light";
      saveTheme(next);
      return next;
    });
  }, []);

  return { theme, toggleTheme };
}
