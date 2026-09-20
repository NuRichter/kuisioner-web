/**
 * Gerbang mutu struktur instrumen. Dijalankan tanpa menyalakan server:
 *
 *   npm run verify:content
 *
 * Memastikan pengelompokan butir yang paling rawan salah (Bagian I versus Bagian J)
 * dan arah logika penyaringan A9 memang seperti pada naskah, bukan seperti asumsi.
 */
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const content = JSON.parse(readFileSync(resolve(root, "shared/questionnaire-content.json"), "utf8"));

let failures = 0;
function check(label, actual, expected) {
  const actualText = JSON.stringify(actual);
  const expectedText = JSON.stringify(expected);
  const ok = actualText === expectedText;
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "GAGAL"}  ${label}${ok ? "" : `\n        diharapkan ${expectedText}\n        ditemukan  ${actualText}`}`);
}

const codesIn = (section) => content.likertItems.filter((item) => item.section === section).map((item) => item.code);
const questionA = (code) => content.sectionA.questions.find((question) => question.code === code);

check("Jumlah pernyataan Likert", content.likertItems.length, 53);
check("Bagian C", codesIn("C"), ["FC_EXP1", "FC_EXP2", "FC_EXP3", "FC_EXP4", "FC_TRW1", "FC_TRW2", "FC_TRW3", "FC_TRW4"]);
check("Bagian D", codesIn("D"), ["RAC_CAP1", "RAC_CAP2", "RAC_CAP3", "RAC_CAP4", "RAC_RSP1", "RAC_RSP2", "RAC_RSP3", "RAC_RSP4", "RAC_RSP5"]);
check("Bagian E memuat AC1 setelah TIP_INT2", codesIn("E"), ["TIP_COM1", "TIP_COM2", "TIP_COM3", "TIP_COM4", "TIP_INT1", "TIP_INT2", "AC1", "TIP_INT3", "TIP_INT4", "TIP_BEN1", "TIP_BEN2", "TIP_BEN3"]);
check("Bagian F", codesIn("F"), ["INT1", "INT2", "INT3"]);
check("Bagian G memuat AC2 setelah PR2", codesIn("G"), ["PR1", "PR2", "AC2", "PR3", "PR4", "PR5"]);
check("Bagian H", codesIn("H"), ["FC_GLOB", "RAC_GLOB"]);
check("Bagian I = PSR1-3 + AC3 + DIS1-3", codesIn("I"), ["PSR1", "PSR2", "PSR3", "AC3", "DIS1", "DIS2", "DIS3"]);
check("Bagian J = TRA1-3 saja", codesIn("J"), ["TRA1", "TRA2", "TRA3"]);
check("Bagian K", codesIn("K"), ["AIL1", "AIL2", "AIL3"]);

check("Nilai benar AC1", content.attentionChecks.AC1.correctValue, 2);
check("Nilai benar AC2", content.attentionChecks.AC2.correctValue, 4);
check("Nilai benar AC3", content.attentionChecks.AC3.correctValue, 1);

for (const code of ["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8"]) {
  check(`${code} gugur bila dijawab Tidak`, questionA(code).terminatesIf, "tidak");
}
check("A9 gugur bila dijawab Ya (logika terbalik)", questionA("A9").terminatesIf, "ya");
check("A10 multi-select minimal satu", [questionA("A10").type, questionA("A10").minSelected], ["multi", 1]);
check("A11 opsi Tidak menghentikan pengisian", questionA("A11").options.find((option) => option.value === "tidak").terminates, true);
check("A11 opsi Ya wajib mengisi nama figur", questionA("A11").options.find((option) => option.value === "ya").textFieldRequired, true);
check("A12 bukan kriteria terminasi", [questionA("A12").terminating, questionA("A12").terminatesIf ?? null], [false, null]);
check("A13 bukan kriteria terminasi", [questionA("A13").terminating, questionA("A13").terminatesIf ?? null], [false, null]);

check("Randomisasi hanya C dan D", content.randomization.randomizedSections, ["C", "D"]);
check("Variant A", content.randomization.variantA, ["C", "D", "E", "F", "G", "H", "I", "J", "K"]);
check("Variant B", content.randomization.variantB, ["D", "C", "E", "F", "G", "H", "I", "J", "K"]);

console.log(failures === 0 ? "\nSeluruh pemeriksaan struktur instrumen lolos." : `\n${failures} pemeriksaan gagal.`);
process.exit(failures === 0 ? 0 : 1);
