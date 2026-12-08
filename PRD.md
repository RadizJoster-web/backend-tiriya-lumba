# Backend Server PRD — PT Tirya Lumba REST API
## Dokumen Kebutuhan Produk & Arsitektur Teknis Server

> **Status:** Resmi — Versi 2.4  
> **Lingkungan:** Node.js, Express.js, TypeScript, Prisma ORM, TiDB Cloud (MySQL), Cloudflare R2  
> **Port Standar:** 5000 (Base URL: `/api`)

---

## 1. Arsitektur & Peran Layanan

Backend bertindak sebagai penyedia layanan terpusat untuk Landing Page (`client/landing-page`) dan Dasbor Manajemen (`client/dashboard`):
- Autentikasi JWT & profil aktif (`GET /api/auth/me`), serta otorisasi RBAC (`ADMIN`, `POOL_MANAGER`, `INSTRUCTOR`, `STUDENT`, `USER`).
- Manajemen transaksi atomik pendaftaran murid & pelatih.
- Logika alokasi pelatih & anti-bentrok:
  - **Reguler/Privat:** 1 slot mingguan (`locationId`, `dayOfWeek`, `sessionName`), Privat eksklusif 1-on-1, Reguler maks. 7 murid.
  - **Atlit/Prestasi:** Bulanan 2×/minggu (4 minggu = 8 pertemuan dalam `flexibleSchedules`), minimal mulai **Senin minggu depan** (WIB), kedua tanggal dalam 1 minggu yang sama (Senin–Minggu), boleh hari sama asalkan sesi berbeda. Pencarian pelatih (`/api/instructor/available`) mendukung `secondDayOfWeek` & `secondSessionName` serta kapasitas Atlit maks. 20 murid di kedua slot.
- Detail pelatih manajemen (`GET /api/instructor/management/:id`) menyertakan `startTime`, `endTime`, dan `totalStudents` per slot jadwal.
- Reschedule pelatih (`GET /api/instructors/reschedule/status`, `PUT` & `POST /api/instructors/reschedule`) mengembalikan `currentLocationIds`/`currentSlots` dan melindungi slot yang terisi murid aktif (termasuk `flexibleSchedules` Atlit).
- Presensi kelas (`GET /api/absensi/today`, `POST /api/absensi`) memvalidasi jendela jam sesi WIB dan menggugurkan pertemuan Atlit baik saat `Hadir` maupun `Tidak Hadir`.
- Upload berkas aman ke Cloudflare R2 Object Storage dengan verifikasi Magic Bytes (maks. 4.5 MB) & reverse proxy streaming `/api/files/:folder/:filename`.

---

## 2. Klasifikasi HTTP Cache-Control

1. **Tier 1 (Public Static Master Data - CDN Cache):** `GET /api/stats`, `/areas`, `/packages`, `/sessions`.
2. **Tier 2 (Real-Time High-Contention - No Store):** `GET /api/locations` & `/:id`, `/instructor/available`, `/instructors/reschedule/status`.
3. **Tier 3 (Operasional Privat - No Store):** `GET /api/auth/me`, `/register/me`, `/register`, `/siswa`, `/instructor/management`, `/attendances`, `/pool-managers`.
4. **Tier 4 (Agregasi Dasbor):** `GET /api/dashboard/summary` (`private, max-age=30`).
