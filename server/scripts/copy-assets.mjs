// tsc tidak menyalin berkas non-TypeScript. Skema SQL dan konten instrumen disalin
// ke dist agar hasil build dapat dijalankan sendiri.
import { cpSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pairs = [
  ["src/db/schema.sql", "dist/db/schema.sql"],
  ["src/content/questionnaire-content.json", "dist/content/questionnaire-content.json"],
];

for (const [from, to] of pairs) {
  mkdirSync(dirname(resolve(root, to)), { recursive: true });
  cpSync(resolve(root, from), resolve(root, to));
  console.log(`copy-assets: ${to}`);
}
