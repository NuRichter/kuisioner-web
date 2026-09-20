import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AdminShell } from "./AdminShell";
import { Callout } from "../../components/Callout";
import { adminApi, type AdminResponseRecord } from "../../lib/api";
import {
  ANSWER_KEYS,
  consent,
  instrument,
  itemsForSection,
  likertScale,
  otherTextKey,
  sectionA,
  sectionB,
  sections,
} from "../../questionnaire/logic/instrument";
import type { AnswerMap, ChoiceQuestion, SectionId } from "../../questionnaire/types/content";

function readableAnswer(question: ChoiceQuestion, answers: AnswerMap): string {
  const value = answers[question.code];
  if (value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) return "—";

  if (Array.isArray(value)) {
    return value
      .map((entry) => question.options?.find((option) => option.value === entry)?.label ?? entry)
      .join(", ");
  }
  const option = question.options?.find((item) => item.value === String(value));
  return option?.label ?? String(value);
}

function Row({ code, text, value, extra }: { code: string; text: string; value: string; extra?: string }) {
  return (
    <div className="grid gap-1 border-b px-4 py-3 last:border-0 sm:grid-cols-[5.5rem_1fr_13rem] sm:gap-4">
      <span className="font-mono text-xs text-faint">{code}</span>
      <span className="text-[0.9375rem]">{text}</span>
      <span className="text-[0.9375rem] text-muted sm:text-right">
        {value}
        {extra ? <em className="block text-xs not-italic text-faint">{extra}</em> : null}
      </span>
    </div>
  );
}

export function AdminResponseDetail() {
  const { sessionId = "" } = useParams();
  const [record, setRecord] = useState<AdminResponseRecord | null>(null);
  const [order, setOrder] = useState<SectionId[]>(instrument.randomization.variantA);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi
      .response(sessionId)
      .then((result) => {
        setRecord(result.record);
        setOrder(result.sectionOrder);
      })
      .catch(() => setError("Respons tidak ditemukan."));
  }, [sessionId]);

  if (error) {
    return (
      <AdminShell title="Detail respons">
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
          <Callout tone="warn">{error}</Callout>
        </div>
      </AdminShell>
    );
  }

  if (!record) {
    return (
      <AdminShell title="Detail respons">
        <div className="mx-auto max-w-4xl px-4 py-10 text-muted sm:px-6">Memuat respons.</div>
      </AdminShell>
    );
  }

  const answers = record.answers;
  const referenceNote = sectionA.questions.find((question) => question.code === "A11")?.note ?? "";

  return (
    <AdminShell title="Detail respons">
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <Link to="/admin/dashboard" className="text-sm underline underline-offset-2">
          Kembali ke dashboard
        </Link>

        <h1 className="mt-4 font-mono text-lg">{record.sessionId}</h1>
        <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <div>
            <dt className="text-xs text-faint">Status</dt>
            <dd>{record.status}</dd>
          </div>
          <div>
            <dt className="text-xs text-faint">Variant</dt>
            <dd>
              {record.variant} — {order.join(" ")}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-faint">Attention check gagal</dt>
            <dd className="tabular">{record.attentionChecks.failedCount}</dd>
          </div>
          <div>
            <dt className="text-xs text-faint">Penandaan</dt>
            <dd>{record.exclusionFlag ? "Eksklusi" : record.reviewFlag ? "Perlu tinjauan longstring" : "Tidak ada"}</dd>
          </div>
        </dl>

        <section className="panel mt-8">
          <h2 className="border-b px-4 py-3 font-serif text-base">{consent.heading}</h2>
          <Row
            code={consent.id}
            text={consent.statement}
            value={consent.options.find((option) => option.value === answers[consent.id])?.label ?? "—"}
          />
        </section>

        <section className="panel mt-6">
          <h2 className="border-b px-4 py-3 font-serif text-base">{sectionA.heading}</h2>
          {sectionA.questions.map((question) => {
            const extraKey = otherTextKey(question.code);
            const extra = answers[extraKey] ? String(answers[extraKey]) : undefined;
            return (
              <Row
                key={question.code}
                code={question.code}
                text={question.text}
                value={readableAnswer(question, answers)}
                extra={extra ? (question.code === "A11" ? `Figur acuan: ${extra}` : extra) : undefined}
              />
            );
          })}
        </section>

        <section className="panel mt-6">
          <h2 className="border-b px-4 py-3 font-serif text-base">{sectionB.heading}</h2>
          {sectionB.questions.map((question) => {
            const extraKey = otherTextKey(question.code);
            const extra = answers[extraKey] ? String(answers[extraKey]) : undefined;
            return (
              <Row
                key={question.code}
                code={question.code}
                text={question.text}
                value={readableAnswer(question, answers)}
                extra={extra}
              />
            );
          })}
        </section>

        {order.map((sectionId) => (
          <section key={sectionId} className="panel mt-6">
            <h2 className="border-b px-4 py-3 font-serif text-base">{sections[sectionId].title}</h2>
            {itemsForSection(sectionId).map((item) => {
              const value = answers[item.code];
              const numeric = typeof value === "number" ? value : Number(value);
              const label = Number.isFinite(numeric) ? likertScale.scale[String(numeric)] : undefined;
              const isCheck = item.code.startsWith("AC");
              const passed = isCheck ? record.attentionChecks[item.code as "AC1" | "AC2" | "AC3"] : undefined;
              return (
                <Row
                  key={item.code}
                  code={item.code}
                  text={item.text}
                  value={label ? `${numeric} — ${label}` : "—"}
                  extra={isCheck ? (passed === undefined ? undefined : passed ? "Lolos" : "Tidak lolos") : undefined}
                />
              );
            })}
          </section>
        ))}

        <p className="note mt-6 max-w-reading text-xs">
          {referenceNote || `Isian ${ANSWER_KEYS.reference} hanya dipakai untuk menjaga konsistensi acuan responden.`}
        </p>
      </div>
    </AdminShell>
  );
}
