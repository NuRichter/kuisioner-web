import type { ReactNode } from "react";

type Tone = "neutral" | "warn" | "danger";

const toneStyles: Record<Tone, string> = {
  neutral: "border-line-strong bg-raised text-ink",
  warn: "border-warn bg-warn-wash text-ink",
  danger: "border-danger bg-surface text-ink",
};

export function Callout({
  tone = "neutral",
  title,
  children,
}: {
  tone?: Tone;
  title?: string;
  children: ReactNode;
}) {
  return (
    <div className={`border-l-2 px-4 py-3 text-[0.9375rem] ${toneStyles[tone]}`} role={tone === "neutral" ? undefined : "alert"}>
      {title ? <p className="font-medium">{title}</p> : null}
      <div className={title ? "mt-1 text-muted" : "text-muted"}>{children}</div>
    </div>
  );
}
