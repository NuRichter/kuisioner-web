/**
 * Uji ujung ke ujung terhadap server yang sedang berjalan.
 *
 *   BASE_URL=http://localhost:3000 ADMIN_USERNAME=irma ADMIN_PASSWORD=... npm run smoke
 *
 * Menguji logika penyaringan (termasuk arah terbalik A9), validasi A10 dan A11,
 * validasi kelengkapan di server, proteksi rute admin, dan struktur ekspor Excel.
 */
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const ExcelJS = require(resolve(root, "server/node_modules/exceljs"));

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const ADMIN_USERNAME = process.env.ADMIN_USERNAME ?? "irma";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "";

const content = JSON.parse(readFileSync(resolve(root, "shared/questionnaire-content.json"), "utf8"));

let failures = 0;
function check(label, condition, detail = "") {
  if (!condition) failures += 1;
  console.log(`${condition ? "PASS" : "GAGAL"}  ${label}${condition || !detail ? "" : `\n        ${detail}`}`);
}

function baseAnswers(overrides = {}) {
  const answers = { CONSENT: "setuju" };
  for (const question of content.sectionA.questions) {
    if (/^A[1-8]$/.test(question.code)) answers[question.code] = "ya";
  }
  answers.A9 = "tidak";
  answers.A10 = ["aplikasi_bareksa", "situs_artikel"];
  answers.A11 = "ya";
  answers.A11_referensi = "@akun.contoh";
  answers.A12 = "1bln";
  answers.A13 = "3_5kali";
  answers.B1 = 2001;
  answers.B2 = "Jawa Timur";
  answers.B3 = "perempuan";
  answers.B4 = "sarjana";
  answers.B5 = "bekerja";
  answers.B6 = "belum_pernah";
  for (const item of content.likertItems) {
    answers[item.code] = content.attentionChecks[item.code]?.correctValue ?? 4;
  }
  return { ...answers, ...overrides };
}

async function api(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
  });
  const contentType = response.headers.get("content-type") ?? "";
  const body = contentType.includes("application/json") ? await response.json() : null;
  return { status: response.status, body, response };
}

async function newSession() {
  const { body } = await api("/api/sessions", { method: "POST" });
  return body;
}

console.log(`\nMenguji ${BASE}\n`);

// 1. Sesi dan variant
const sessionOne = await newSession();
check("POST /api/sessions mengembalikan sessionId dan variant", Boolean(sessionOne?.sessionId) && ["A", "B"].includes(sessionOne?.variant));
check(
  "Urutan bagian sesuai variant",
  JSON.stringify(sessionOne.sectionOrder) ===
    JSON.stringify(sessionOne.variant === "A" ? content.randomization.variantA : content.randomization.variantB),
);

// 2. Penyaringan A1-A8
for (const code of ["A1", "A4", "A8"]) {
  const session = await newSession();
  const answers = baseAnswers({ [code]: "tidak" });
  const result = await api(`/api/sessions/${session.sessionId}`, {
    method: "PATCH",
    body: JSON.stringify({ answers, status: "terminated", terminatedAtQuestion: code }),
  });
  check(`${code} = Tidak diterima sebagai terminasi`, result.status === 200, JSON.stringify(result.body));
  const restored = await api(`/api/sessions/${session.sessionId}`);
  check(`${code} tersimpan berstatus terminated`, restored.body.status === "terminated");
}

// 3. A9 logika terbalik
const reversedSession = await newSession();
const reversedTerminate = await api(`/api/sessions/${reversedSession.sessionId}`, {
  method: "PATCH",
  body: JSON.stringify({ answers: baseAnswers({ A9: "ya" }), status: "terminated", terminatedAtQuestion: "A9" }),
});
check("A9 = Ya diterima sebagai terminasi", reversedTerminate.status === 200, JSON.stringify(reversedTerminate.body));

const reversedEligible = await newSession();
const wrongTermination = await api(`/api/sessions/${reversedEligible.sessionId}`, {
  method: "PATCH",
  body: JSON.stringify({ answers: baseAnswers({ A9: "tidak" }), status: "terminated", terminatedAtQuestion: "A9" }),
});
check("A9 = Tidak ditolak sebagai terminasi", wrongTermination.status === 400, JSON.stringify(wrongTermination.body));

// 4. A11 Tidak menghentikan pengisian
const a11Session = await newSession();
const a11Terminate = await api(`/api/sessions/${a11Session.sessionId}`, {
  method: "PATCH",
  body: JSON.stringify({ answers: baseAnswers({ A11: "tidak", A11_referensi: "" }), status: "terminated", terminatedAtQuestion: "A11" }),
});
check("A11 = Tidak diterima sebagai terminasi", a11Terminate.status === 200, JSON.stringify(a11Terminate.body));

// 5. Validasi submit
const invalidCases = [
  ["A10 kosong", { A10: [] }, "A"],
  ["A10 lainnya tanpa teks", { A10: ["lainnya"] }, "A"],
  ["A11 Ya tanpa nama figur", { A11_referensi: "" }, "A"],
  ["Butir Likert Bagian E kosong", { TIP_COM1: "" }, "E"],
  ["Persetujuan belum diberikan", { CONSENT: "tidak_setuju" }, "CONSENT"],
];
for (const [label, overrides, expectedSection] of invalidCases) {
  const session = await newSession();
  const result = await api(`/api/sessions/${session.sessionId}/submit`, {
    method: "POST",
    body: JSON.stringify({ answers: baseAnswers(overrides) }),
  });
  const sections = (result.body?.errors ?? []).map((error) => error.section);
  check(`Submit ditolak: ${label}`, result.status === 422 && sections.includes(expectedSection), JSON.stringify(result.body));
}

// 6. Submit lengkap
const goodSession = await newSession();
const goodSubmit = await api(`/api/sessions/${goodSession.sessionId}/submit`, {
  method: "POST",
  body: JSON.stringify({ answers: baseAnswers(), selectedReference: "@akun.contoh" }),
});
check("Submit lengkap diterima", goodSubmit.status === 200 && goodSubmit.body.status === "completed", JSON.stringify(goodSubmit.body));

const doubleSubmit = await api(`/api/sessions/${goodSession.sessionId}/submit`, {
  method: "POST",
  body: JSON.stringify({ answers: baseAnswers() }),
});
check("Submit ganda ditolak", doubleSubmit.status === 409);

// 7. Attention check gagal dua kali menandai eksklusi
const flaggedSession = await newSession();
await api(`/api/sessions/${flaggedSession.sessionId}/submit`, {
  method: "POST",
  body: JSON.stringify({ answers: baseAnswers({ AC1: 5, AC2: 1 }) }),
});

// 8. Rute admin
const noAuth = await api("/api/admin/stats");
check("Rute admin menolak akses tanpa JWT", noAuth.status === 401);

const badLogin = await api("/api/admin/login", {
  method: "POST",
  body: JSON.stringify({ username: ADMIN_USERNAME, password: "kata-sandi-salah" }),
});
check("Login gagal dengan kredensial salah", badLogin.status === 401);

if (!ADMIN_PASSWORD) {
  console.log("\nADMIN_PASSWORD tidak diisi, pengujian dashboard dan ekspor dilewati.");
} else {
  const login = await fetch(`${BASE}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: ADMIN_USERNAME, password: ADMIN_PASSWORD }),
  });
  check("Login berhasil dengan kredensial benar", login.status === 200);
  const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];

  const stats = await api("/api/admin/stats", { headers: { Cookie: cookie } });
  check("Statistik dapat diakses setelah login", stats.status === 200 && stats.body.started > 0, JSON.stringify(stats.body));
  check("Sesi tereksklusi tercatat", stats.body.exclusionCount >= 1, JSON.stringify(stats.body?.attentionChecks));

  const list = await api("/api/admin/responses?status=completed", { headers: { Cookie: cookie } });
  check("Daftar respons completed terfilter", list.status === 200 && list.body.items.every((item) => item.status === "completed"));

  const exportResponse = await fetch(`${BASE}/api/admin/export/xlsx`, { headers: { Cookie: cookie } });
  check("Ekspor Excel dapat diunduh", exportResponse.status === 200);
  const buffer = Buffer.from(await exportResponse.arrayBuffer());
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const names = workbook.worksheets.map((sheet) => sheet.name);
  check("Workbook memuat tiga sheet", JSON.stringify(names) === JSON.stringify(["Responses", "Codebook", "Summary"]), JSON.stringify(names));

  const responses = workbook.getWorksheet("Responses");
  const completedCount = stats.body.completed;
  check(
    "Jumlah baris Responses sama dengan jumlah sesi completed",
    responses.rowCount - 1 === completedCount,
    `baris=${responses.rowCount - 1} completed=${completedCount}`,
  );

  const headers = responses.getRow(1).values.slice(1);
  const likertOrder = content.likertItems.map((item) => item.code);
  const headerLikert = headers.filter((header) => likertOrder.includes(header));
  check("Urutan kolom Likert mengikuti JSON", JSON.stringify(headerLikert) === JSON.stringify(likertOrder));
  check("Kolom A11_referensi tersedia", headers.includes("A11_referensi"));
  check("Kolom A10_lainnya_teks tersedia", headers.includes("A10_lainnya_teks"));

  const codebook = workbook.getWorksheet("Codebook");
  check("Codebook memuat seluruh butir Likert", codebook.rowCount - 1 >= content.likertItems.length);

  const withIncomplete = await fetch(`${BASE}/api/admin/export/xlsx?includeIncomplete=true`, { headers: { Cookie: cookie } });
  const bufferAll = Buffer.from(await withIncomplete.arrayBuffer());
  const workbookAll = new ExcelJS.Workbook();
  await workbookAll.xlsx.load(bufferAll);
  check(
    "Opsi sertakan sesi belum selesai menambah baris",
    workbookAll.getWorksheet("Responses").rowCount > responses.rowCount,
  );

  const logout = await api("/api/admin/logout", { method: "POST", headers: { Cookie: cookie } });
  check("Logout mengembalikan 200", logout.status === 200);
}

console.log(failures === 0 ? "\nSeluruh uji ujung ke ujung lolos." : `\n${failures} uji gagal.`);
process.exit(failures === 0 ? 0 : 1);
