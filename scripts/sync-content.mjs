// Menyalin sumber kebenaran tunggal (shared/questionnaire-content.json) ke kedua workspace.
// Dijalankan otomatis pada predev dan prebuild sehingga klien dan server tidak pernah
// memakai versi instrumen yang berbeda.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const jobs = [
  {
    source: resolve(root, "shared/questionnaire-content.json"),
    targets: [
      resolve(root, "client/src/questionnaire/content/questionnaire-content.json"),
      resolve(root, "server/src/content/questionnaire-content.json"),
    ],
    parseJson: true,
  },
  {
    source: resolve(root, "shared/questionnaire-types.ts"),
    targets: [
      resolve(root, "client/src/questionnaire/types/content.ts"),
      resolve(root, "server/src/types/content.ts"),
    ],
    parseJson: false,
  },
];

for (const job of jobs) {
  const raw = readFileSync(job.source, "utf8");
  if (job.parseJson) JSON.parse(raw); // gagal cepat bila sumber rusak
  for (const target of job.targets) {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, raw);
    console.log(`sync-content: ${target.replace(root + "/", "")}`);
  }
}
