import { AppError } from '../../utils/appError';
import { validateFirstMeetSessionTime } from './sessionTimeGuard';

export const ATLIT_WEEKLY_MEETINGS = 2;
export const ATLIT_WEEKS_PER_MONTH = 4;
export const ATLIT_TOTAL_SESSIONS = ATLIT_WEEKLY_MEETINGS * ATLIT_WEEKS_PER_MONTH;

export interface FlexibleScheduleSlot {
  date: string;
  sessionName: string;
}

export function isAtlitPackageType(type?: string | null): boolean {
  const norm = (type ?? '').trim().toLowerCase();
  return norm.includes('atlit') || norm.includes('prestasi');
}

export function calculateAgeYears(birthDateStr: string): number {
  const dob = new Date(birthDateStr);
  if (Number.isNaN(dob.getTime())) return 0;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age -= 1;
  return Math.max(0, age);
}

export const MIN_STUDENT_AGE = 4;

export function validatePackageAgeCategory(birthDateStr: string, ageCategory?: string | null) {
  const age = calculateAgeYears(birthDateStr);
  if (age < MIN_STUDENT_AGE) {
    throw new AppError(
      400,
      `Usia minimal pendaftaran murid adalah ${MIN_STUDENT_AGE} tahun (sudah dapat berbicara dan diajak komunikasi).`,
    );
  }
  const cat = (ageCategory ?? 'ALL').toUpperCase();
  if (cat === 'ALL') return;
  if (cat === 'ANAK' && age >= 15) {
    throw new AppError(400, 'Paket ini khusus kategori Anak (usia di bawah 15 tahun).');
  }
  if (cat === 'DEWASA' && age < 15) {
    throw new AppError(400, 'Paket ini khusus kategori Dewasa (usia 15 tahun ke atas).');
  }
}

function addDaysUtc(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function getNextMondayWibStr(): string {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const todayWib = fmt.format(new Date());
  const d = new Date(`${todayWib}T00:00:00Z`);
  const dow = d.getUTCDay(); // 0=Minggu, 1=Senin..6=Sabtu
  const daysUntilNextMonday = dow === 0 ? 1 : 8 - dow;
  return addDaysUtc(todayWib, daysUntilNextMonday);
}

export function getWeekBoundsStr(dateStr: string): { weekStart: string; weekEnd: string } {
  const d = new Date(`${dateStr}T00:00:00Z`);
  const dow = d.getUTCDay();
  const offsetToMonday = dow === 0 ? -6 : 1 - dow;
  const weekStart = addDaysUtc(dateStr, offsetToMonday);
  const weekEnd = addDaysUtc(weekStart, 6);
  return { weekStart, weekEnd };
}

export async function validateAndNormalizeAtlitSchedules(params: {
  packageType: string;
  sessionCount: number;
  locationId: string;
  flexibleSchedules?: FlexibleScheduleSlot[] | null;
}): Promise<FlexibleScheduleSlot[] | null> {
  if (!isAtlitPackageType(params.packageType)) return null;

  const rawSlots = params.flexibleSchedules ?? [];
  if (rawSlots.length !== ATLIT_WEEKLY_MEETINGS) {
    throw new AppError(
      400,
      'Kelas Atlit wajib memilih tepat 2 jadwal pertemuan per minggu (berlaku 4 minggu = 8 sesi).',
    );
  }

  const nextMonday = getNextMondayWibStr();
  const baseSlots: FlexibleScheduleSlot[] = [];

  for (let i = 0; i < rawSlots.length; i++) {
    const date = (rawSlots[i]?.date ?? '').slice(0, 10);
    const sessionName = (rawSlots[i]?.sessionName ?? '').trim();
    if (!date || !sessionName) {
      throw new AppError(400, `Jadwal pertemuan ke-${i + 1} belum lengkap.`);
    }
    if (date < nextMonday) {
      throw new AppError(
        400,
        `Tanggal pertemuan ke-${i + 1} tidak boleh di minggu ini. Jadwal Kelas Atlit minimal dimulai minggu depan (${nextMonday}).`,
      );
    }

    await validateFirstMeetSessionTime({
      firstMeetDate: date,
      firstMeetSession: sessionName,
      locationId: params.locationId,
    });

    baseSlots.push({ date, sessionName });
  }

  const [firstSlot, secondSlot] = baseSlots;
  if (!firstSlot || !secondSlot) {
    throw new AppError(400, 'Kelas Atlit wajib memilih 2 jadwal pertemuan per minggu.');
  }

  if (firstSlot.date === secondSlot.date && firstSlot.sessionName === secondSlot.sessionName) {
    throw new AppError(
      400,
      'Jika memilih tanggal yang sama, sesi Pertemuan 1 dan Pertemuan 2 harus berbeda.',
    );
  }

  const { weekStart, weekEnd } = getWeekBoundsStr(firstSlot.date);
  if (secondSlot.date < weekStart || secondSlot.date > weekEnd) {
    throw new AppError(
      400,
      'Pertemuan 1 dan Pertemuan 2 harus berada dalam 1 minggu yang sama (Senin–Minggu).',
    );
  }

  baseSlots.sort((a, b) => a.date.localeCompare(b.date) || a.sessionName.localeCompare(b.sessionName));

  const expanded: FlexibleScheduleSlot[] = [];
  for (let week = 0; week < ATLIT_WEEKS_PER_MONTH; week++) {
    for (const slot of baseSlots) {
      expanded.push({
        date: addDaysUtc(slot.date, week * 7),
        sessionName: slot.sessionName,
      });
    }
  }

  return expanded.sort((a, b) => a.date.localeCompare(b.date) || a.sessionName.localeCompare(b.sessionName));
}
