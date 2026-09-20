import type { Writable } from "stream";
import ExcelJS from "exceljs";
import {
  attentionCheckCodes,
  content,
  freeTextKeys,
  likertItems,
  sectionAQuestions,
  sectionBQuestions,
} from "../content";
import type { AggregateStats, AnswerMap, ChoiceQuestion, ResponseRecord } from "../types/content";

/**
 * Seluruh kolom dan seluruh isi codebook dibangkitkan dari questionnaire-content.json.
 * Tidak ada label maupun teks butir yang diketik ulang di berkas ini, sehingga ekspor
 * selalu sinkron dengan instrumen yang benar-benar dideploy.
 */

const choiceQuestions: ChoiceQuestion[] = [...sectionAQuestions, ...sectionBQuestions];

function labelFor(question: ChoiceQuestion, value: unknown): string {
  if (value === undefined || value === null || value === "") return "";
  if (Array.isArray(value)) {
    return value
      .map((entry) => question.options?.find((option) => option.value === entry)?.label ?? String(entry))
      .join(", ");
  }
  const option = question.options?.find((item) => item.value === String(value));
  return option?.label ?? String(value);
}

function textAnswer(answers: AnswerMap, key: string): string {
  const value = answers[key];
  return value === undefined || value === null ? "" : String(value);
}

interface ColumnDef {
  header: string;
  key: string;
  width: number;
  value: (record: ResponseRecord) => string | number | boolean | null;
}

function buildColumns(): ColumnDef[] {
  const columns: ColumnDef[] = [
    { header: "sessionId", key: "sessionId", width: 38, value: (r) => r.sessionId },
    { header: "status", key: "status", width: 14, value: (r) => r.status },
    {
      header: "terminatedAtQuestion",
      key: "terminatedAtQuestion",
      width: 20,
      value: (r) => r.terminatedAtQuestion ?? "",
    },
    { header: "variant", key: "variant", width: 9, value: (r) => r.variant },
    { header: "createdAt", key: "createdAt", width: 24, value: (r) => r.createdAt },
    { header: "submittedAt", key: "submittedAt", width: 24, value: (r) => r.submittedAt ?? "" },
    { header: "exclusionFlag", key: "exclusionFlag", width: 14, value: (r) => (r.exclusionFlag ? 1 : 0) },
    { header: "reviewFlag", key: "reviewFlag", width: 12, value: (r) => (r.reviewFlag ? 1 : 0) },
  ];

  for (const code of attentionCheckCodes) {
    columns.push({
      header: `${code}_pass`,
      key: `${code}_pass`,
      width: 10,
      value: (record) => {
        const passed = record.attentionChecks[code];
        return passed === undefined ? "" : passed ? 1 : 0;
      },
    });
  }

  for (const question of choiceQuestions) {
    columns.push({
      header: question.code,
      key: question.code,
      width: question.type === "multi" ? 46 : 18,
      value: (record) =>
        question.type === "text" || question.type === "number"
          ? textAnswer(record.answers, question.code)
          : labelFor(question, record.answers[question.code]),
    });

    const hasFreeText = question.options?.some((option) => option.hasTextField);
    if (hasFreeText) {
      const key = question.code === "A11" ? freeTextKeys.A11Reference : `${question.code}_lainnya_teks`;
      columns.push({
        header: key,
        key,
        width: 28,
        value: (record) => textAnswer(record.answers, key),
      });
    }
  }

  // Urutan kolom Likert mengikuti urutan likertItems pada JSON, attention check tetap
  // berada pada posisi aslinya agar longstring index dapat dihitung dari urutan mentah.
  for (const item of likertItems) {
    columns.push({
      header: item.code,
      key: item.code,
      width: 12,
      value: (record) => {
        const value = record.answers[item.code];
        return value === undefined || value === "" ? "" : Number(value);
      },
    });
  }

  return columns;
}

function styleHeader(row: ExcelJS.Row): void {
  row.font = { bold: true, size: 11 };
  row.alignment = { vertical: "middle" };
  row.height = 20;
}

export async function streamResponsesWorkbook(
  records: ResponseRecord[],
  stats: AggregateStats,
  stream: Writable,
): Promise<void> {
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream, useStyles: true });
  workbook.creator = "Instrumen Riset IGS Indonesia";
  workbook.created = new Date();

  const columns = buildColumns();

  const responsesSheet = workbook.addWorksheet("Responses", {
    views: [{ state: "frozen", xSplit: 1, ySplit: 1 }],
  });
  responsesSheet.columns = columns.map((column) => ({
    header: column.header,
    key: column.key,
    width: column.width,
  }));
  styleHeader(responsesSheet.getRow(1));
  responsesSheet.getRow(1).commit();

  for (const record of records) {
    const row: Record<string, string | number | boolean | null> = {};
    for (const column of columns) row[column.key] = column.value(record);
    responsesSheet.addRow(row).commit();
  }
  responsesSheet.commit();

  const codebook = workbook.addWorksheet("Codebook");
  codebook.columns = [
    { header: "code", key: "code", width: 22 },
    { header: "section", key: "section", width: 12 },
    { header: "text", key: "text", width: 110 },
    { header: "group", key: "group", width: 10 },
    { header: "type", key: "type", width: 14 },
  ];
  styleHeader(codebook.getRow(1));
  codebook.getRow(1).commit();

  codebook
    .addRow({
      code: content.consent.id,
      section: "Persetujuan",
      text: content.consent.statement,
      group: "S",
      type: "single",
    })
    .commit();

  for (const question of choiceQuestions) {
    const section = sectionAQuestions.includes(question) ? "A" : "B";
    codebook
      .addRow({
        code: question.code,
        section,
        text: question.text,
        group: question.group,
        type: question.type,
      })
      .commit();

    const freeTextOption = question.options?.find((option) => option.hasTextField);
    if (freeTextOption) {
      const key = question.code === "A11" ? freeTextKeys.A11Reference : `${question.code}_lainnya_teks`;
      codebook
        .addRow({
          code: key,
          section,
          text: `Teks bebas untuk pilihan "${freeTextOption.label}" pada ${question.code}.`,
          group: question.group,
          type: "text",
        })
        .commit();
    }
  }

  for (const item of likertItems) {
    codebook
      .addRow({
        code: item.code,
        section: item.section,
        text: item.text,
        group: item.group,
        type: item.type,
      })
      .commit();
  }
  codebook.commit();

  const summary = workbook.addWorksheet("Summary");
  summary.columns = [
    { header: "Metrik", key: "metric", width: 46 },
    { header: "Nilai", key: "value", width: 18 },
  ];
  styleHeader(summary.getRow(1));
  summary.getRow(1).commit();

  const rate = (value: number) => `${(value * 100).toFixed(1)}%`;
  const acRate = (code: (typeof attentionCheckCodes)[number]) => {
    const entry = stats.attentionChecks[code];
    return entry.answered > 0 ? rate(entry.passed / entry.answered) : "0.0%";
  };

  const summaryRows: [string, string | number][] = [
    ["Sesi dimulai", stats.started],
    ["Sesi selesai", stats.completed],
    ["Sesi terminasi", stats.terminated],
    ["Sesi masih berjalan", stats.inProgress],
    ["Memenuhi kriteria kelayakan", stats.eligible],
    ["Tingkat kelayakan", rate(stats.eligibilityRate)],
    ["Variant A", stats.variantCounts.A],
    ["Variant B", stats.variantCounts.B],
    ["Attention check AC1 lolos", acRate("AC1")],
    ["Attention check AC2 lolos", acRate("AC2")],
    ["Attention check AC3 lolos", acRate("AC3")],
    ["Ditandai eksklusi (gagal 2 atau lebih attention check)", stats.exclusionCount],
    ["Ditandai tinjauan longstring (gagal 1 attention check)", stats.reviewCount],
    ["Baris pada sheet Responses", records.length],
    ["Waktu ekspor", new Date().toISOString()],
  ];
  for (const [metric, value] of summaryRows) summary.addRow({ metric, value }).commit();

  if (stats.terminationByQuestion.length > 0) {
    summary.addRow({ metric: "", value: "" }).commit();
    const header = summary.addRow({ metric: "Terminasi menurut butir penyaring", value: "Jumlah" });
    header.font = { bold: true };
    header.commit();
    for (const entry of stats.terminationByQuestion) {
      summary.addRow({ metric: entry.code, value: entry.count }).commit();
    }
  }
  summary.commit();

  await workbook.commit();
}
