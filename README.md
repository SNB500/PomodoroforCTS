# FokusKita CTS

Aplikasi Pomodoro ergonomis untuk membantu mengelola gejala Carpal Tunnel Syndrome (CTS). Frontend statis (React + TypeScript + Vite + Tailwind CSS), tanpa backend. Semua data disimpan di `localStorage` peramban.

## Fitur CTS

- **Timer Pomodoro terpusat** dengan angka besar `MM:SS` (tabular-nuks), label fase Kerja/Istirahat, dan progress bar.
- **Preset aktif**:
  - Light 15/5 (kerja 15 menit, istirahat 5 menit)
  - Medium 20/5 (default)
  - Heavy 15/7
- **Tombol Start / Pause / Reset / Done Break** yang jelas dan tidak terpotong.
- **Shortcut Space** untuk memulai/menjeda timer, diabaikan saat fokus di input tugas.
- **Pain Check-In** skala 1–5 dengan rekomendasi preset dan riwayat singkat.
- **Latiangan tangan CTS** (5 latihan): Wrist Extensors, Wrist Flexors, Tendon Glide, Thumb to Pinky, Finger Lift.
- **Quick Tasks**: tambah, centang selesai, hapus.
- **Statistics**: Sessions Completed dan Breaks Completed, tersimpan di `localStorage`.
- **Catatan non-medical**: panduan peregangan bukan pengganti saran medis profesional.

## Cara menjalankan

Sebelum menjalankan, pasang dependensi sekali:

```bash
npm install
```

### Development (dengan hot reload)

```bash
npm run dev
```

Buka alamat yang ditampilkan Vite (biasanya `http://localhost:5173`).

### Preview build produksi

```bash
npm run build
npm run preview
```

### Lint & Type check

```bash
npm run lint      # oxlint
npx tsc -b        # TypeScript
```

## Testing (test cases singkat)

Berikut daftar skenario pengujian manual yang relevan:

| # | Area | Skenario | Hasil yang diharapkan |
|---|------|----------|----------------------|
| 1 | Timer | Klik **Start** pada timer yang belum berjalan | Timer berjalan dan angka `MM:SS` menurun tiap detik |
| 2 | Timer | Klik **Pause** saat berjalan | Timer berhenti, angka tidak berubah |
| 3 | Timer | Klik **Reset** | Timer kembali ke durasi preset, fase Kerja, tidak berjalan |
| 4 | Shortcut Space | Tekan **Space** saat fokus di luar input tugas | Timer memulai/menjeda |
| 5 | Shortcut Space | Tekan **Space** saat fokus di input tugas ("Tambah tugas cepat...") | Karakter spasi diketik di input, timer **tidak** memulai/menjeda |
| 6 | Pergantian fase | Timer kerja habis | Otomatis pindah ke fase Istirahat dan mulai hitung mundur |
| 7 | Pergantian fase | Klik **Done Break** saat istirahat | Kembali ke fase Kerja, timer berhenti |
| 8 | Pain Check-In | Pilih skala 1–5 | Muncul rekomendasi preset dan catatan disimpan ke riwayat |
| 9 | Persistensi localStorage | Tambah tugas, refresh halaman | Tugas tetap tersimpan |
| 10 | Persistensi localStorage | Selesaikan beberapa sesi, refresh halaman | Statistik (Sessions/Breaks Completed) tetap tersimpan |

## Deploy statis (folder `dist/`)

Aplikasi ini menghasilkan situs statis di folder `dist/` setelah `npm run build`. Tidak memerlukan backend.

### Vercel

1. Push kode ke repositori GitHub/GitLab.
2. Impor repositori di [Vercel](https://vercel.com).
3. Framework preset: **Vite**. Build command: `npm run build`. Output directory: `dist`.
4. Klik **Deploy**.

### Netlify

1. Push kode ke repositori GitHub/GitLab.
2. Hubungkan repositori di [Netlify](https://netlify.com).
3. Build command: `npm run build`. Publish directory: `dist`.
4. Klik **Deploy Site**.

### Alternatif (manual)

Upload isi folder `dist/` ke penyedia hosting statis apa pun (GitHub Pages, Cloudflare Pages, Firebase Hosting, dll.).

> **Catatan medis**: FokusKita CTS adalah alat bantu pomodoro ergonomis. Panduan peregangan tangan di aplikasi ini **bukan pengganti saran medis profesional**. Konsultasikan dengan dokter atau terapis tangan untuk diagnosis dan perawatan CTS yang tepat.
