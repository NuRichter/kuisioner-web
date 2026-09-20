/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class", '[data-theme="dark"]'],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "var(--paper)",
        surface: "var(--surface)",
        raised: "var(--raised)",
        ink: "var(--ink)",
        muted: "var(--muted)",
        faint: "var(--faint)",
        line: "var(--line)",
        "line-strong": "var(--line-strong)",
        accent: "var(--accent)",
        "accent-ink": "var(--accent-ink)",
        "accent-wash": "var(--accent-wash)",
        warn: "var(--warn)",
        "warn-wash": "var(--warn-wash)",
        danger: "var(--danger)",
      },
      fontFamily: {
        serif: ["Spectral", "Georgia", "Cambria", "serif"],
        sans: ["'IBM Plex Sans'", "'Segoe UI'", "Helvetica", "sans-serif"],
        mono: ["'IBM Plex Mono'", "ui-monospace", "monospace"],
      },
      borderRadius: {
        none: "0",
        sm: "3px",
        DEFAULT: "4px",
        md: "5px",
        lg: "7px",
      },
      maxWidth: {
        reading: "68ch",
      },
    },
  },
  plugins: [],
};
