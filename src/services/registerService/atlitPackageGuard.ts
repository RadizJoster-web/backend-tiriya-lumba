import { AppError } from '../../utils/appError';
import { validateFirstMeetSessionTime } from './sessionTimeGuard';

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

export function validatePackageAgeCategory(birthDateStr: string, ageCategory?: string | null) {
  const cat = (ageCategory ?? 'ALL').toUpperCase();
  if (cat === 'ALL') return;
  const age = calculateAgeYears(birthDateStr);
  if (cat === 'ANAK' && age >= 15) {
    throw new AppError(400, 'Paket ini khusus kategori Anak (usia di bawah 15 tahun).');
  }
  if (cat === 'DEWASA' && age < 15) {
    throw new AppError(400, 'Paket ini khusus kategori Dewasa (usia 15 tahun ke atas).');
  }
}

export async function validateAndNormalizeAtlitSchedules(params: {
  packageType: string;
  sessionCount: number;
  locationId: string;
  flexibleSchedules?: FlexibleScheduleSlot[] | null;
}): Promise<FlexibleScheduleSlot[] | null> {
  if (!isAtlitPackageType(params.packageType)) return null;

  const requiredCount = params.sessionCount || 4;
  const slots = params.flexibleSchedules ?? [];
  if (slots.length !== requiredCount) {
    throw new AppError(
      400,
      `Kelas ${params.packageType} wajib mengisi tepat ${requiredCount} jadwal pertemuan fleksibel.`,
    );
  }

  const seen = new Set<string>();
  const normalized: FlexibleScheduleSlot[] = [];

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const date = (slot?.date ?? '').slice(0, 10);
    const sessionName = (slot?.sessionName ?? '').trim();
    if (!date || !sessionName) {
      throw new AppError(400, `Jadwal pertemuan ke-${i + 1} belum lengkap.`);
    }
    const key = `${date}|${sessionName}`;
    if (seen.has(key)) {
      throw new AppError(400, `Jadwal pertemuan ke-${i + 1} (${date} • ${sessionName}) tidak boleh duplikat.`);
    }
    seen.add(key);

    await validateFirstMeetSessionTime({
      firstMeetDate: date,
      firstMeetSession: sessionName,
      locationId: params.locationId,
    });

    normalized.push({ date, sessionName });
  }

  return normalized.sort((a, b) => a.date.localeCompare(b.date) || a.sessionName.localeCompare(b.sessionName));
}
