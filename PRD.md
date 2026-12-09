# Backend Server PRD — PT Tirya Lumba REST API
## Dokumen Kebutuhan Produk & Arsitektur Teknis Server

> **Status:** Resmi — Versi 2.6  
> **Lingkungan:** Node.js, Express.js, TypeScript, Prisma ORM, TiDB Cloud (MySQL), Cloudflare R2  
> **Port Standar:** 5000 (Base URL: `/api`)

---

## 1. Arsitektur & Peran Layanan

Backend bertindak sebagai penyedia layanan terpusat untuk Landing Page (`client/landing-page`) dan Dasbor Manajemen (`client/dashboard`):
- **Autentikasi & RBAC:** JWT login & profil aktif (`GET /api/auth/me`), otorisasi peran `ADMIN`, `POOL_MANAGER`, `INSTRUCTOR`, `STUDENT`, `USER`.
- **Paket & Pendaftaran Murid:**
  - Mendukung tipe paket **`Reguler`** dan **`Privat`** saja (`packageSchema.ts`).
  - Validasi minimal usia murid **4 tahun** dan kategori usia (`ALL`, `ANAK < 15`, `DEWASA >= 15`) di `packageAgeGuard.ts`.
  - Logika alokasi pelatih & mutual exclusion (`Reguler` maks. 7 murid vs `Privat` eksklusif 1-on-1).
- **Manajemen Metode Pembayaran (`PaymentChannel`):**
  - `GET /api/payment-methods` (publik, aktif saja) & CRUD `/api/payment-methods/manage` (khusus `ADMIN`).
  - Upload gambar QRIS ke R2 folder `payment-channels/` via `POST /api/upload-file/payment-channel`.
  - Pendaftaran murid (`Registration`) memvalidasi dan menyimpan `paymentChannelId` & `paymentChannelName` sesuai kategori aktif (`DIGITAL` / `BANK_TRANSFER`).
- **Manajemen Pelatih & Reschedule:**
  - `GET /api/instructor/management/:id` menyertakan `startTime`, `endTime`, dan `totalStudents` per slot jadwal.
  - `GET /api/instructors/reschedule/status` mengembalikan `currentLocationIds`/`currentSlots`; update via `PUT`/`POST /api/instructors/reschedule`.
- **Presensi Kelas (`/api/absensi/today` & `/api/absensi`):** Pengurangan `activeSessions` hanya saat murid berstatus **Hadir**.
- **Caching 4-Tier & R2:** Tier 1 (master statis), Tier 2 (`locations`, `instructor/available`, `reschedule/status`, `payment-methods`), Tier 3 (operasional privat), Tier 4 (`dashboard/summary`).
