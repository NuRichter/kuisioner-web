/**
 * Uji antarmuka alur responden di dalam jsdom.
 *
 *   npm run test:ui
 *
 * Alur dijalankan seperti responden sungguhan: klik persetujuan, isi penyaringan,
 * isi seluruh bagian Likert, lalu kirim. Server dipalsukan sehingga uji ini murni
 * memeriksa mesin state klien, validasi halaman, urutan bagian, dan posisi
 * attention check.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const { JSDOM } = require(resolve(root, "client/node_modules/jsdom"));
const esbuild = require(resolve(root, "client/node_modules/esbuild"));

const bundle = await esbuild.build({
  entryPoints: [resolve(root, "client/harness/entry.tsx")],
  bundle: true,
  write: false,
  format: "iife",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"development"' },
  logLevel: "warning",
});

const appCode = bundle.outputFiles[0].text;
const content = JSON.parse(readFileSync(resolve(root, "shared/questionnaire-content.json"), "utf8"));

let failures = 0;
function check(label, ok, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "GAGAL"}  ${label}${ok || !detail ? "" : `\n        ${detail}`}`);
}

function makeFetch(state, restore = null) {
  return async (url, init = {}) => {
    const method = (init.method ?? "GET").toUpperCase();
    const path = String(url);
    const json = (status, body) => ({
      ok: status < 400,
      status,
      headers: { get: () => "application/json" },
      json: async () => body,
    });
    if (path === "/api/sessions" && method === "POST") {
      return json(201, { sessionId: "test-session", variant: "A", sectionOrder: content.randomization.variantA });
    }
    if (path.startsWith("/api/sessions/") && path.endsWith("/submit")) {
      state.submitted = JSON.parse(init.body);
      return json(200, { status: "completed", submittedAt: new Date().toISOString() });
    }
    if (path.startsWith("/api/sessions/") && method === "PATCH") {
      state.patches.push(JSON.parse(init.body));
      return json(200, { saved: true, savedAt: new Date().toISOString() });
    }
    if (path.startsWith("/api/sessions/") && method === "GET") {
      return restore ? json(200, restore) : json(404, { message: "not found" });
    }
    return json(404, { message: "unknown" });
  };
}

async function boot(options = {}) {
  const state = { patches: [], submitted: null };
  const dom = new JSDOM(`<!doctype html><html><body><div id="root"></div></body></html>`, {
    url: options.url ?? "http://localhost/",
    runScripts: "dangerously",
    pretendToBeVisual: true,
  });
  const { window } = dom;
  if (options.breakStorage) {
    // Mensimulasikan peramban yang memblokir penyimpanan lokal sepenuhnya.
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new Error("penyimpanan lokal diblokir");
      },
    });
  }
  window.fetch = makeFetch(state, options.restore ?? null);
  window.scrollTo = () => {};
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.Element.prototype.scrollIntoView = () => {};
  const script = window.document.createElement("script");
  script.textContent = appCode;
  window.document.body.appendChild(script);
  await tick(window, 120);
  return { window, state };
}

function tick(window, ms = 30) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function text(window) {
  // Hanya isi #root: textContent body ikut memuat kode bundel yang disuntikkan.
  return window.document.getElementById("root")?.textContent ?? "";
}

function clickByText(window, selector, label) {
  const nodes = [...window.document.querySelectorAll(selector)];
  const node = nodes.find((element) => (element.textContent ?? "").trim() === label);
  if (!node) throw new Error(`tidak menemukan ${selector} berteks "${label}"`);
  node.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  return node;
}

function answerQuestion(window, code, label) {
  const container = window.document.getElementById(`q-${code}`);
  if (!container) throw new Error(`butir ${code} tidak dirender`);
  const options = [...container.querySelectorAll("button[role='radio'], button[role='checkbox']")];
  const option = options.find((element) => (element.textContent ?? "").includes(label));
  if (!option) throw new Error(`opsi "${label}" pada ${code} tidak ditemukan`);
  option.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
}

function setInput(window, selector, value) {
  const input = window.document.querySelector(selector);
  if (!input) throw new Error(`input ${selector} tidak ditemukan`);
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
  setter.call(input, value);
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
}

async function primary(window, ms = 160) {
  await tick(window, 25);
  const buttons = [...window.document.querySelectorAll("button.btn-primary")];
  const button = buttons[buttons.length - 1];
  button.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  await tick(window, ms);
}

// ---------------------------------------------------------------- skenario 1
// A9 dijawab Ya harus menghentikan pengisian meskipun A1 sampai A8 lolos.
{
  const { window } = await boot();
  check("Halaman informasi tampil", text(window).includes("Persetujuan Berpartisipasi"));
  clickByText(window, "button[role='radio']", "Setuju dan bersedia melanjutkan");
  await primary(window);
  check("Bagian A tampil setelah persetujuan", text(window).includes("Bagian A. Pertanyaan Penyaring"));

  await primary(window);
  check("Validasi menahan halaman kosong", text(window).includes("Masih ada 9 pertanyaan yang belum dijawab."), text(window).slice(0, 200));

  for (const code of ["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8"]) answerQuestion(window, code, "Ya");
  answerQuestion(window, "A9", "Ya");
  await primary(window, 200);
  check("A9 = Ya menghentikan pengisian", text(window).includes("Pengisian tidak dapat dilanjutkan"), text(window).slice(0, 200));
  window.close();
}

// ---------------------------------------------------------------- skenario 2
// Alur penuh sampai pengiriman jawaban.
{
  const { window, state } = await boot();
  clickByText(window, "button[role='radio']", "Setuju dan bersedia melanjutkan");
  await primary(window);

  for (const code of ["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8"]) answerQuestion(window, code, "Ya");
  answerQuestion(window, "A9", "Tidak");
  await primary(window, 200);
  check("A1-A8 Ya dan A9 Tidak lolos ke tahap berikutnya", text(window).includes("Konfirmasi Basis Penilaian"), text(window).slice(0, 200));

  // A10: pilih opsi lainnya tanpa teks lalu pastikan validasi menahan
  answerQuestion(window, "A10", "Kanal resmi Bareksa lainnya");
  answerQuestion(window, "A11", "Ya");
  answerQuestion(window, "A12", "Dalam 1 bulan terakhir");
  answerQuestion(window, "A13", "3 sampai 5 kali");
  await primary(window, 160);
  check(
    "A10 lainnya tanpa teks ditahan validasi",
    text(window).includes("Tuliskan kanal resmi Bareksa lainnya yang Anda maksud."),
    text(window).slice(0, 300),
  );
  check("A11 Ya tanpa nama figur ditahan validasi", text(window).includes("Tuliskan nama atau akun figur acuan Anda."));

  setInput(window, "#text-A10", "Kanal uji");
  setInput(window, "#text-A11", "@akun.uji");
  await primary(window, 200);
  check("Bagian B tampil", text(window).includes("Bagian B. Karakteristik Responden"), text(window).slice(0, 200));

  setInput(window, "#q-B1 input", "2001");
  setInput(window, "#q-B2 input", "Jawa Timur");
  answerQuestion(window, "B3", "Perempuan");
  answerQuestion(window, "B4", "Sarjana");
  answerQuestion(window, "B5", "Bekerja");
  answerQuestion(window, "B6", "Belum pernah berinvestasi melalui platform lain");
  await primary(window, 200);

  const seen = [];
  for (let index = 0; index < 9; index += 1) {
    const heading = window.document.querySelector("h1")?.textContent ?? "";
    seen.push(heading);
    const rows = [...window.document.querySelectorAll("div[data-code]")];
    if (index === 0) check("Bagian C memuat 8 butir", rows.length === 8, `${rows.length}`);
    if (heading.startsWith("Bagian I")) check("Bagian I memuat 7 butir", rows.length === 7, `${rows.length}`);
    if (heading.startsWith("Bagian J")) check("Bagian J memuat 3 butir", rows.length === 3, `${rows.length}`);
    if (heading.startsWith("Bagian I")) {
      const codes = rows.map((row) => row.getAttribute("data-code"));
      check(
        "Urutan Bagian I persis PSR1-3, AC3, DIS1-3",
        JSON.stringify(codes) === JSON.stringify(["PSR1", "PSR2", "PSR3", "AC3", "DIS1", "DIS2", "DIS3"]),
        JSON.stringify(codes),
      );
    }
    if (heading.startsWith("Bagian E")) {
      const codes = rows.map((row) => row.getAttribute("data-code"));
      check("AC1 berada tepat setelah TIP_INT2", codes[6] === "AC1" && codes[5] === "TIP_INT2", JSON.stringify(codes));
    }

    if (index === 0) {
      await primary(window, 160);
      check("Bagian Likert kosong ditahan validasi", text(window).includes("Masih ada 8 pertanyaan yang belum dijawab."));
    }

    for (const row of rows) {
      const code = row.getAttribute("data-code");
      const target = content.attentionChecks[code]?.correctValue ?? 4;
      const buttons = [...row.querySelectorAll("button[role='radio']")];
      buttons[target - 1].dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    }
    await primary(window, 200);
  }

  check(
    "Urutan bagian mengikuti variant A",
    seen.map((heading) => heading.slice(7, 8)).join("") === "CDEFGHIJK",
    seen.map((heading) => heading.slice(0, 9)).join(" | "),
  );
  check("Halaman selesai tampil", text(window).includes("Pengisian selesai"), text(window).slice(0, 200));
  check("Payload submit memuat 53 butir Likert", Object.keys(state.submitted?.answers ?? {}).filter((key) => content.likertItems.some((item) => item.code === key)).length === 53);
  check("Figur acuan ikut terkirim", state.submitted?.selectedReference === "@akun.uji", JSON.stringify(state.submitted?.selectedReference));
  check("Autosave memanggil PATCH", state.patches.length > 0, `${state.patches.length} panggilan`);
  window.close();
}

// ---------------------------------------------------------------- skenario 3
// Pemulihan sesi lewat parameter alamat ketika localStorage tidak tersedia.
{
  const answers = { CONSENT: "setuju", A1: "ya", A2: "ya", A3: "ya", A4: "ya", A5: "ya", A6: "ya", A7: "ya", A8: "ya", A9: "tidak", A10: ["aplikasi_bareksa"], A11: "ya", A11_referensi: "@akun.uji", A12: "1bln", A13: "3_5kali" };
  const { window } = await boot({
    url: "http://localhost/?s=sesi-tersimpan",
    breakStorage: true,
    restore: {
      sessionId: "sesi-tersimpan",
      variant: "B",
      status: "in_progress",
      selectedReference: "@akun.uji",
      answers,
      currentStep: 3,
      updatedAt: new Date().toISOString(),
      sectionOrder: content.randomization.variantB,
    },
  });
  await tick(window, 150);
  check("Sesi dipulihkan dari server tanpa localStorage", text(window).includes("Anda memiliki pengisian yang belum selesai."), text(window).slice(0, 160));

  clickByText(window, "button.btn-primary", "Lanjutkan pengisian");
  await tick(window, 150);
  check("Pengisian dilanjutkan pada langkah terakhir", text(window).includes("Bagian B. Karakteristik Responden"), text(window).slice(0, 160));
  check(
    "Peringatan penyimpanan lokal tampil",
    text(window).includes("Penyimpanan otomatis sementara tidak tersedia."),
  );

  const railLabels = [...window.document.querySelectorAll("nav ol li span[aria-hidden='true']")].map((node) => node.textContent).filter((label) => label && label.length <= 4);
  check("Rel kemajuan mengikuti variant B", railLabels.join("").startsWith("InfoABDC"), railLabels.join(" "));
  window.close();
}

console.log(failures === 0 ? "\nSeluruh uji antarmuka lolos." : `\n${failures} uji antarmuka gagal.`);
process.exit(failures === 0 ? 0 : 1);
