/**
 * Membuat bcrypt hash untuk ADMIN_PASSWORD_HASH.
 *
 *   npm run admin:hash -- "kata-sandi-baru"
 *
 * Salin keluarannya ke berkas .env. Kata sandi tidak pernah disimpan, hanya hash-nya.
 */
import bcrypt from "bcryptjs";

const password = process.argv[2];

if (!password) {
  console.error('Penggunaan: npm run admin:hash -- "kata-sandi-baru"');
  process.exit(1);
}

if (password.length < 10) {
  console.error("Kata sandi terlalu pendek. Gunakan sekurang-kurangnya 10 karakter.");
  process.exit(1);
}

const hash = bcrypt.hashSync(password, 12);
console.log("\nTambahkan baris berikut ke .env:\n");
console.log(`ADMIN_PASSWORD_HASH=${hash}\n`);
