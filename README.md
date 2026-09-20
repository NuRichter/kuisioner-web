# Kuisioner Web — Instrumen Riset

Aplikasi kuesioner daring untuk penelitian **Kredibilitas Sumber Manusia dan Sistem Cerdas dalam Ekosistem Investasi Digital**. Instrumen Versi 3 final, 53 pernyataan Likert, tiga *attention check*, penyaringan kelayakan 11 butir, dan randomisasi urutan dua bagian.

Aplikasi terdiri dari dua bagian. Alur responden terbuka tanpa registrasi. Dashboard peneliti terpisah, terlindungi *JWT*, dan tidak pernah ditautkan dari halaman responden.

---

## 1. Arsitektur

```
kuisioner-web/
├── shared/questionnaire-content.json   sumber kebenaran tunggal instrumen
├── shared/questionnaire-types.ts       tipe untuk berkas di atas
├── scripts/                            sinkronisasi konten dan tiga gerbang mutu
├── client/                             React 18 + TypeScript + Vite + Tailwind
├── server/                             Node 20 + Express, dua driver basis data
│   ├── src/index.ts                    entry point proses berumur panjang
│   └── src/app.ts                      perakitan Express, dipakai kedua entry point
├── api/index.ts                        entry point Vercel, satu Vercel Function
└── vercel.json                         build klien, routing API, SPA fallback
```

**Satu sumber kebenaran.** Seluruh teks butir, kode, opsi, urutan bagian, posisi *attention check*, dan aturan terminasi berasal dari `shared/questionnaire-content.json`. Berkas itu disalin otomatis ke `client/src/questionnaire/content/` dan `server/src/content/` pada setiap `predev` dan `prebuild` lewat `scripts/sync-content.mjs`. Tidak ada satu pun teks butir yang diketik ulang di kode, termasuk pada *codebook* hasil ekspor. Untuk mengubah instrumen, ubah berkas di `shared/` lalu jalankan ulang build.

**Kenapa SQLite.** Dashboard lintas responden dan ekspor agregat memerlukan penyimpanan di sisi server, sehingga localStorage saja tidak cukup secara prinsip. Di sisi lain instrumen ini menargetkan ratusan responden dalam periode pengumpulan data terbatas, bukan lalu lintas publik berkelanjutan. SQLite adalah berkas, bukan layanan terpisah yang perlu di-*provision*, dikonfigurasi kredensialnya, dan dijaga *uptime*-nya, sehingga satu kelas kegagalan *deployment* yang paling umum pada proyek akademik hilang sepenuhnya. Express menyajikan build klien dan REST API dari proses yang sama, jadi satu unit *deploy* sudah cukup.

**Jalur migrasi, dan bukti bahwa jalur itu nyata.** Seluruh akses data melewati interface `ResponseRepository` di `server/src/repositories/ResponseRepository.ts`. Jalur itu sudah ditempuh sekali: `PostgresResponseRepository` ada berdampingan dengan `SqliteResponseRepository` sebagai implementasi kedua dari kontrak yang sama. Rute, validasi, ekspor Excel, dashboard, dan UI kuisioner tidak berubah satu baris pun. Seluruh perbedaan antara kedua basis data berhenti di satu berkas.

Driver dipilih otomatis. Bila `DATABASE_URL` terbaca, aplikasi memakai Postgres. Bila tidak, aplikasi memakai SQLite. `DB_DRIVER` dapat dipakai untuk memaksa salah satunya. Tidak ada baris yang perlu diedit untuk berpindah.

---

## 2. Menjalankan secara lokal

```bash
npm install                 # hanya untuk concurrently di root
npm run install:all         # memasang dependensi client dan server
cp .env.example .env        # isi ADMIN_USERNAME, ADMIN_PASSWORD_HASH, JWT_SECRET
npm run dev                 # Vite di 5173, Express di 3000
```

Saat pengembangan, Vite memproksikan `/api` ke Express, jadi buka `http://localhost:5173`.

Build produksi:

```bash
npm run build               # build client lalu server
npm start                   # menjalankan server/dist/index.js
```

Pada mode produksi Express menyajikan hasil build klien. Salin `client/dist` ke `server/public`, atau arahkan variable `PUBLIC_DIR` ke lokasi build klien. Pada image Docker langkah ini sudah otomatis.

Untuk menguji jalur Postgres di mesin sendiri sebelum *deploy*, cukup isi `DATABASE_URL` lalu jalankan server seperti biasa.

```bash
export DATABASE_URL="postgresql://user:password@host:5432/kuisioner?sslmode=disable"
npm run db:push          # membuat skema dan memverifikasi connection string
npm run build && npm start
```

`db:push` tidak wajib. Skema dibuat sendiri pada permintaan pertama. Perintah itu berguna untuk memastikan *connection string* benar sebelum menyerahkannya ke platform.

---

## 3. Kredensial admin

Satu akun admin, dikonfigurasi lewat *environment variable*. Tidak ada sistem manajemen pengguna karena kasus penggunaannya satu peneliti atau tim kecil.

```bash
npm run admin:hash -- "kata-sandi-baru"
```

Perintah itu mencetak baris `ADMIN_PASSWORD_HASH=$2b$...` yang disalin ke `.env`. Kata sandi asli tidak pernah disimpan, hanya *hash* bcrypt-nya. Buat `JWT_SECRET` dengan:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Setelah login berhasil, *JWT* disimpan pada cookie `httpOnly`, `secure`, `sameSite=strict`, bukan di localStorage, sehingga tidak terekspos ke *XSS*. Percobaan login dibatasi 5 kali per 15 menit per alamat IP.

Halaman admin berada di `/admin/login`. Alamat itu tidak ditautkan dari mana pun pada alur responden.

---

## 4. Logika kuisioner

### 4.1 Penyaringan

| Butir | Aturan |
|---|---|
| A1 sampai A8 | Lolos hanya bila dijawab **Ya**. Satu saja **Tidak** menghentikan pengisian. |
| A9 | **Logika terbalik.** Lolos hanya bila dijawab **Tidak**. Dijawab **Ya** menghentikan pengisian. |
| A10 | *Multi-select*, minimal satu opsi. Opsi terakhir wajib diisi teks bila dipilih. Tidak menggugurkan kelayakan. |
| A11 | **Ya** wajib mengisi nama atau akun figur. **Tidak** menghentikan pengisian. |
| A12, A13 | Wajib dijawab, tetapi bukan kriteria terminasi. Tidak ada logika tersembunyi yang memblokir responden berdasarkan jawaban ini. |

Arah logika tidak ditulis sebagai daftar kode di dalam program. Keduanya dibaca dari field `terminatesIf` dan `terminates` pada JSON, sehingga A9 otomatis terbaca terbalik tanpa pengecualian khusus. Ini menutup jalan kesalahan yang paling sering terjadi, yaitu menyalin pola "Ya sama dengan lolos" dari A1 sampai A8.

Bagian A dipecah menjadi dua tahap dalam satu bagian yang sama, A1 sampai A9 lalu A10 sampai A13. Alasannya, terminasi harus terjadi begitu kriteria gagal, sementara satu halaman utuh memaksa responden mengisi A10 sampai A13 lebih dulu sebelum tahu dirinya sudah gugur. Rel kemajuan tetap menampilkan Bagian A sekali.

### 4.2 Figur acuan

Nama atau akun dari A11 disimpan sebagai `selectedReference` pada sesi dan ditampilkan sebagai label objek pada kepala Bagian C dan Bagian I. Bila responden kembali dan mengubah figur acuan setelah kedua bagian itu terisi sebagian, muncul dialog peringatan eksplisit bahwa jawaban di bagian tersebut akan dikosongkan. Tidak ada perubahan diam-diam.

Bila jawaban A1 sampai A9 diubah sehingga kelayakan menjadi gagal, seluruh data hilir, yaitu Bagian B ke atas, dibuang dan responden diarahkan ke layar terminasi. Data hilir yang basi tidak ditinggalkan di basis data.

### 4.3 Randomisasi

Hanya Bagian C dan D yang diacak antar sesi. Bagian E sampai K selalu dalam urutan tetap.

- Variant A: `C D E F G H I J K`
- Variant B: `D C E F G H I J K`

Variant ditetapkan satu kali saat sesi dibuat di server dan bertahan lintas *refresh* melalui `sessionId`. Penetapannya diseimbangkan, bukan lemparan koin murni, karena pada sampel ratusan responden pengacakan murni dapat menghasilkan selisih jumlah antar variant yang cukup besar untuk dilaporkan sebagai ketidakseimbangan desain.

### 4.4 Attention check

AC1, AC2, dan AC3 berada **di dalam** Bagian E, G, dan I, tepat pada posisi yang ditentukan `attentionChecks` pada JSON, bukan dikumpulkan di akhir bagian. Ketiganya dirender sebagai butir Likert biasa tanpa penanda visual apa pun.

| Kode | Bagian | Posisi | Nilai benar |
|---|---|---|---|
| AC1 | E | setelah TIP_INT2 | 2, Tidak Setuju |
| AC2 | G | setelah PR2 | 4, Setuju |
| AC3 | I | setelah PSR3 | 1, Sangat Tidak Setuju |

Gagal 2 atau lebih menandai `exclusionFlag`. Gagal tepat 1 menandai `reviewFlag` untuk tinjauan *longstring*. Penilaian dihitung ulang di server, bukan diterima dari klien.

### 4.5 Susunan Bagian I dan Bagian J

Ini titik yang paling mudah salah bila implementasi mengandalkan asumsi lama.

- **Bagian I** (Hubungan dengan Figur Acuan) memuat tujuh butir: `PSR1, PSR2, PSR3, AC3, DIS1, DIS2, DIS3`. Seluruhnya menilai finfluencer.
- **Bagian J** (Kepercayaan terhadap Sistem Rekomendasi) memuat tiga butir saja: `TRA1, TRA2, TRA3`. Seluruhnya menilai robo advisor.

`npm run verify:content` memeriksa hal ini secara eksplisit.

---

## 5. Autosave dan resume

Penyimpanan bersifat hibrida. `sessionId` disimpan di localStorage dan pada parameter alamat `?s=`, sedangkan isi jawaban disimpan di server melalui `PATCH /api/sessions/:sessionId` yang dipanggil *debounce* 1,2 detik setelah tiap perubahan.

- Indikator "Tersimpan otomatis" tampil halus di kepala halaman.
- Responden yang kembali dengan sesi belum selesai melihat pilihan "Lanjutkan pengisian" atau "Mulai dari awal". Tidak ada reset otomatis.
- Bila localStorage dimatikan, aplikasi tetap berfungsi penuh. Parameter `?s=` pada alamat membuat *reload* tetap memulihkan state dari server. Parameter itu hanya berisi UUID acak, bukan identitas.
- Bila pengiriman gagal, pesan "Jawaban Anda belum berhasil dikirim." muncul bersama tombol coba lagi, dan data lokal tidak dihapus.

---

## 6. Model data

Satu tabel `responses` dengan kolom `answers` dan `attention_checks` berisi JSON. Untuk skala ratusan baris ini lebih sederhana dan lebih cepat dibaca daripada tabel per butir, tanpa kehilangan kemampuan ekspor kolom lebar.

Bentuknya sama pada kedua driver, dengan tiga perbedaan yang disengaja pada Postgres. Flag memakai `BOOLEAN`, bukan `INTEGER` 0 dan 1. Kolom waktu memakai `TIMESTAMPTZ`, bukan `TEXT`, sehingga `ORDER BY created_at` tidak lagi memerlukan pembungkus `datetime()`. Nilainya tetap dipertukarkan sebagai string ISO 8601 di lapisan repository, jadi bentuk `ResponseRecord` identik. Ditambah satu tabel `admin_login_attempts` yang tidak ada pada versi SQLite, karena pembatas login di memori tidak berlaku lintas instance.

Agregasi pada `getStats` sengaja dihitung di JavaScript pada kedua driver, bukan diserahkan ke SQL. Untuk ratusan baris biayanya tidak terasa, dan yang lebih penting angkanya tidak dapat menyimpang antara dua implementasi karena rumusnya memang satu.

```ts
type ResponseRecord = {
  sessionId: string;
  variant: "A" | "B";
  status: "in_progress" | "terminated" | "completed";
  terminatedAtQuestion?: string;
  selectedReference?: string;
  answers: Record<string, string | number | string[]>;
  attentionChecks: { AC1?: boolean; AC2?: boolean; AC3?: boolean; failedCount: number };
  exclusionFlag: boolean;   // failedCount >= 2
  reviewFlag: boolean;      // failedCount === 1
  currentStep: number;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
};
```

### API publik, tanpa autentikasi

| Method | Path | Fungsi |
|---|---|---|
| POST | `/api/sessions` | Membuat sesi, menetapkan variant, mengembalikan `sessionId` |
| GET | `/api/sessions/:sessionId` | Memulihkan draf untuk skenario resume |
| PATCH | `/api/sessions/:sessionId` | Autosave draf dan pencatatan terminasi |
| POST | `/api/sessions/:sessionId/submit` | Finalisasi dengan validasi lengkap di server |

Terminasi yang dikirim klien diverifikasi ulang di server. Bila jawaban yang dikirim ternyata masih memenuhi kriteria kelayakan, permintaan ditolak.

Sebelum sesi ditandai `completed`, server memeriksa persetujuan, kelayakan, kelengkapan seluruh butir A sampai K, aturan A10 dan A11, terekamnya ketiga *attention check*, dan konsistensi state. Kegagalan dibalas 422 berisi daftar error per bagian, bukan pesan generik, sehingga klien dapat menampilkan daftar bagian yang belum lengkap dengan tautan langsung ke butirnya.

### API admin, terlindungi JWT

`POST /api/admin/login`, `POST /api/admin/logout`, `GET /api/admin/me`, `GET /api/admin/stats`, `GET /api/admin/responses`, `GET /api/admin/responses/:sessionId`, `GET /api/admin/export/xlsx`.

---

## 7. Ekspor Excel

Tombol unduh ada di dashboard, dengan pilihan menyertakan sesi terminasi dan belum selesai. Secara standar hanya sesi `completed` yang diekspor. Berkas dihasilkan secara *streaming* oleh `exceljs` dan memuat tiga sheet.

**`Responses`**, format lebar, satu baris per sesi.
Kolom metadata: `sessionId`, `status`, `terminatedAtQuestion`, `variant`, `createdAt`, `submittedAt`, `exclusionFlag`, `reviewFlag`, `AC1_pass`, `AC2_pass`, `AC3_pass`. Menyusul satu kolom per butir non-Likert, yaitu `A1` sampai `A9`, `A10` berisi gabungan label opsi terpilih dipisah koma, `A10_lainnya_teks`, `A11`, `A11_referensi`, `A12`, `A13`, `B1` sampai `B6`, serta `B4_lainnya_teks` dan `B5_lainnya_teks` agar isian bebas pada kedua butir itu tidak hilang. Terakhir satu kolom per butir Likert **urut persis seperti `likertItems` pada JSON**, bernilai 1 sampai 5. Kolom AC1, AC2, dan AC3 tetap berada pada posisi aslinya di dalam urutan itu supaya *longstring index* masih dapat dihitung dari urutan respons kronologis mentah.

**`Codebook`**, satu baris per kode butir berisi `code`, `section`, `text`, `group` (D, A, D+A, S), dan `type`. Dibangkitkan langsung dari JSON, jadi selalu sinkron dengan instrumen yang benar-benar dideploy.

**`Summary`**, angka corong dan tingkat lolos *attention check* yang sama dengan kartu ringkasan dashboard, dalam bentuk tabel yang siap ditempel ke laporan.

---

## 8. Dashboard peneliti

- Kartu corong kelayakan: sesi dimulai, selesai, terminasi, sedang berjalan, dan tingkat kelayakan.
- Distribusi variant A dan B.
- Tingkat lolos AC1, AC2, AC3, jumlah `exclusionFlag`, dan jumlah `reviewFlag`.
- Progres menuju target sampel. Angka target diisi manual oleh peneliti dan disimpan di peramban peneliti saja, tidak di-*hardcode*, karena target berbeda antar naskah.
- Terminasi menurut butir penyaring, berguna untuk melaporkan data *screening*.
- Tabel respons dengan filter status, variant, dan penandaan. Klik baris untuk melihat seluruh jawaban satu responden dalam format terstruktur per bagian, bukan JSON mentah.

Nama figur dari A11 terlihat oleh admin karena memang diperlukan untuk memeriksa kelayakan. Dashboard mencantumkan catatan bahwa data itu dianalisis agregat dan tidak dilaporkan per individu, diambil langsung dari catatan pada butir A11 di JSON.

---

## 9. Gerbang mutu

Tiga perintah, seluruhnya berjalan tanpa peramban.

```bash
npm run verify:content   # struktur instrumen: 30 pemeriksaan
npm run test:ui          # alur responden di jsdom: 23 pemeriksaan
npm run smoke            # API ujung ke ujung terhadap server yang berjalan
```

`verify:content` memeriksa jumlah 53 pernyataan, isi setiap bagian, susunan Bagian I versus Bagian J, posisi dan nilai benar ketiga *attention check*, arah terbalik A9, serta daftar variant randomisasi.

`test:ui` menjalankan alur responden sungguhan di dalam jsdom: menolak halaman kosong, menghentikan pengisian saat A9 dijawab Ya, menahan A10 opsi lainnya tanpa teks, menahan A11 Ya tanpa nama figur, memeriksa Bagian C memuat 8 butir, Bagian I memuat 7 butir dengan urutan `PSR1 PSR2 PSR3 AC3 DIS1 DIS2 DIS3`, Bagian J memuat 3 butir, AC1 tepat setelah TIP_INT2, urutan sembilan bagian sesuai variant, sampai halaman selesai dan payload berisi 53 butir Likert. Skenario terakhir mematikan localStorage sepenuhnya lalu memulihkan sesi dari server melalui parameter `?s=`, termasuk memastikan rel kemajuan mengikuti urutan variant B.

`smoke` menembak server yang sedang berjalan. Jalankan server lebih dulu, lalu:

```bash
BASE_URL=http://localhost:3000 ADMIN_USERNAME=irma ADMIN_PASSWORD="kata-sandi" npm run smoke
```

Uji itu mencakup terminasi A1 sampai A8, arah terbalik A9 pada dua arah, penolakan terminasi palsu, lima kasus validasi submit, penolakan submit ganda, proteksi rute admin tanpa JWT, login salah dan benar, serta struktur ekspor Excel termasuk kecocokan jumlah baris dengan jumlah sesi `completed` dan urutan kolom Likert.

`smoke` tidak terikat pada satu target. Arahkan `BASE_URL` ke alamat produksi untuk menguji hasil *deploy* yang sungguhan, baik di balik Nginx maupun di Vercel. Ketiga puluh tiga pemeriksaannya berlaku sama terhadap driver SQLite dan Postgres, jadi perintah yang sama sekaligus menjadi uji kesetaraan antara dua implementasi repository.

---

## 10. Deployment

### 10.1 Docker, jalur utama

```bash
cp .env.example .env        # isi kredensial admin
docker compose up -d --build
```

Selesai. Tidak perlu basis data terpisah. Volume `kuisioner-data` menjaga berkas SQLite tetap ada lintas *restart* container.

Image memakai basis Debian slim, bukan Alpine, karena `better-sqlite3` adalah modul *native*. Prebuild resminya disediakan untuk glibc, sedangkan musl selalu memaksa kompilasi ulang dari *source*.

### 10.2 Berdampingan dengan igsindonesia.org

Container mengikat port 3000 hanya ke localhost. Tambahkan blok reverse proxy pada Nginx di host yang sama.

```nginx
server {
    listen 443 ssl http2;
    server_name kuisioner.igsindonesia.org;

    ssl_certificate     /etc/letsencrypt/live/kuisioner.igsindonesia.org/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/kuisioner.igsindonesia.org/privkey.pem;

    location / {
        proxy_pass         http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
    }
}
```

Server sudah memakai `trust proxy`, jadi pembatasan percobaan login membaca alamat IP asli dari header di atas. Bila dipasang pada *subpath*, bukan subdomain, sesuaikan `base` pada `client/vite.config.ts`.

### 10.3 Vercel

Jalur ini dipakai bila tidak ada VPS yang dikelola sendiri. Satu hal harus dipahami lebih dulu karena menentukan seluruh sisanya.

**SQLite tidak dapat dipakai di Vercel.** Sistem berkas *Vercel Function* bersifat sementara dan tidak dibagi antar instance. Berkas SQLite akan hilang setiap kali instance didaur ulang, dan dua responden yang mendarat di instance berbeda akan menulis ke berkas yang berbeda pula. Karena itu `api/index.ts` mengunci driver ke Postgres, bukan menyediakannya sebagai opsi. Basis data terkelola adalah harga yang dibayar untuk tidak mengurus server.

#### Langkah

1. **Sambungkan Postgres.** Pada dashboard Vercel, buka Storage, lalu pilih Neon atau Supabase dari Marketplace. Integrasi itu menyuntikkan `DATABASE_URL` ke *project* secara otomatis. Bila memakai basis data di luar Marketplace, isi `DATABASE_URL` manual. Pakai *endpoint* berjenis *pooled* dan sertakan `sslmode=require` pada URL.

2. **Isi tiga variable admin.** Project Settings, lalu Environment Variables. Terapkan ke *Production* dan *Preview*. Seluruhnya dijelaskan di `.env.vercel.example`.

   ```bash
   npm run admin:hash -- "kata-sandi-baru"     # cetak ADMIN_PASSWORD_HASH
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"   # JWT_SECRET
   ```

   Kata sandi asli tidak pernah dikirim ke Vercel, hanya *hash* bcrypt-nya.

3. **Import repositori lalu deploy.** `vercel.json` sudah memuat seluruh konfigurasi build, jadi pengaturan bawaan pada UI tidak perlu diubah. Tidak ada *framework preset* yang perlu dipilih.

Skema basis data dibuat sendiri pada *cold start* pertama lewat `ensureSchema()`, bukan pada saat build, karena build Vercel tidak selalu punya akses jaringan ke basis data produksi. Seluruh pernyataannya idempoten. Tidak ada alat migrasi terpisah yang perlu dipasang untuk instrumen sekecil ini.

#### Verifikasi setelah deploy

```bash
curl -s https://NAMA-PROJECT.vercel.app/api/health
# {"status":"ok","driver":"postgres","time":"..."}
```

Bila `driver` berbunyi `sqlite`, `DATABASE_URL` belum terbaca dan data tidak akan bertahan. Perbaiki variable itu lalu *deploy* ulang. Setelah itu jalankan `smoke` terhadap alamat produksi:

```bash
BASE_URL=https://NAMA-PROJECT.vercel.app ADMIN_USERNAME=irma ADMIN_PASSWORD="kata-sandi" npm run smoke
```

Uji itu menembak instance sungguhan dan mencakup terminasi penyaringan, validasi submit, proteksi rute admin, sampai struktur ekspor Excel. Jalankan sekali sebelum tautan disebar ke responden.

#### Yang berubah karena platformnya

Tiga hal disesuaikan, seluruhnya konsekuensi dari model eksekusi serverless, bukan perubahan desain instrumen.

| Aspek | Docker | Vercel |
|---|---|---|
| Berkas statis | `express.static` dari proses yang sama | CDN Vercel langsung dari `client/dist`, `express.static` diabaikan |
| Penetapan variant | hitung lalu sisipkan, dua pernyataan | satu pernyataan `INSERT ... SELECT` yang menghitung dan menyisipkan sekaligus |
| Pembatas percobaan login | `Map` di memori proses | tabel `admin_login_attempts` |

Dua yang terakhir bukan penyempurnaan opsional. Pada satu proses, menghitung jumlah variant lalu menyisipkan baris berikutnya aman. Pada serverless, dua *invocation* yang datang bersamaan di instance berbeda dapat membaca hitungan yang sama lalu sama-sama memilih variant yang tertinggal, dan selisih itu akan dilaporkan sebagai ketidakseimbangan desain. Demikian pula pembatas login: hitungan di memori nyaris tidak membatasi apa pun bila setiap percobaan mendarat di instance berbeda.

#### Batas yang perlu diketahui

- **Cold start.** Permintaan pertama setelah periode sepi menanggung waktu inisialisasi function ditambah satu *round trip* pembuatan skema. Permintaan berikutnya pada instance yang sama tidak menanggung keduanya. Untuk pengumpulan data kuesioner efeknya tidak terasa.
- **Durasi maksimum 60 detik** per permintaan, diatur pada `vercel.json`. Ekspor Excel untuk ratusan responden selesai jauh di bawah angka itu.
- **Ukuran respons.** Ekspor dihasilkan secara *streaming* oleh `exceljs`. Berkas untuk ratusan responden berada pada orde ratusan kilobyte.
- **Pilih endpoint pooled.** Setiap instance function memegang koneksinya sendiri. Endpoint *pooled* yang mencegah kehabisan slot pada basis data. Driver sudah dikonfigurasi dengan `max: 1` dan `prepare: false` supaya aman di balik *pooler* mode transaksi seperti pgBouncer.

#### Kembali ke Docker

Tidak ada yang mengunci. `server/src/index.ts`, `Dockerfile`, dan `docker-compose.yml` tetap utuh dan tetap memakai SQLite bila `DATABASE_URL` kosong. Berkas `api/index.ts` dan `vercel.json` diabaikan sepenuhnya di luar Vercel.

### 10.4 Tanpa Docker

Untuk platform yang membangun langsung dari *source* seperti Railway atau Render.

```bash
npm run install:all
npm run build
cp -r client/dist server/public
NODE_ENV=production npm start
```

### 10.5 Environment variable

Dua berkas contoh, dipisah karena himpunannya memang berbeda.

`.env.example` untuk Docker dan VPS: `PORT`, `NODE_ENV`, `DATABASE_PATH`, `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, `JWT_SECRET`, `JWT_TTL_SECONDS`, `CORS_ORIGIN`.

`.env.vercel.example` untuk Vercel: `DATABASE_URL` wajib, lalu `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, `JWT_SECRET`. Empat variable itu saja. `PORT`, `DATABASE_PATH`, `PUBLIC_DIR`, dan `CORS_ORIGIN` tidak berlaku di sana: port diatur platform, sistem berkas function bersifat sementara, berkas statis dilayani CDN, dan klien memanggil API pada *origin* yang sama.

Alur responden tidak memerlukan satu pun variable admin. Bila kredensial admin belum diisi, aplikasi tetap berjalan penuh dan mencatat peringatan, sedangkan dashboard tidak dapat dimasuki. Bila `DATABASE_URL` kosong pada Vercel, endpoint API membalas 500 dengan menyebutkan variable yang kurang, bukan gagal diam-diam dengan basis data yang datanya hilang.

---

## 11. Privasi

Alur responden tidak meminta nama, nomor telepon, alamat surel, nomor rekening, maupun data akun Bareksa. Tidak ada login, registrasi, autentikasi pihak ketiga, cookie sesi, atau identifier analitik. Satu-satunya penanda adalah UUID acak sesi yang tidak dapat dikaitkan dengan identitas siapa pun. Alur admin adalah pengecualian yang disengaja dan terpisah total.

---

## 12. Catatan desain

Arah visualnya adalah instrumen ukur, bukan halaman pemasaran. Latar memakai kertas grafik tipis, tipografinya memasangkan Spectral untuk judul bagian dan pernyataan dengan IBM Plex Sans untuk antarmuka serta IBM Plex Mono khusus data di panel peneliti. Satu warna aksen petrol dipakai konsisten lewat *CSS variable*, dan tema gelap memiliki karakter sendiri, bukan pembalikan warna tema terang.

Keberanian desain dibelanjakan pada satu tempat, yaitu rel skala Likert dengan tanda ukur. Pada layar lebar skala tampil sebagai lima titik horizontal, pada layar sempit berubah menjadi daftar vertikal dengan target sentuh penuh, bukan lima lingkaran kecil berdempetan. Setiap butir adalah `radiogroup` yang dapat dikemudikan dengan tombol panah, Home, dan End. Fokus terlihat, pesan error terasosiasi ke butirnya, penanda pilihan tidak mengandalkan warna saja, dan `prefers-reduced-motion` dihormati.
