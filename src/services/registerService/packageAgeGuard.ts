import { AppError } from '../../utils/appError';

export const MIN_STUDENT_AGE = 4;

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
