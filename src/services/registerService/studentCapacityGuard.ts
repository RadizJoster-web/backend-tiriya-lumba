import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/appError';

export const DAYS_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];
export const MAX_REGULAR_CAPACITY = 7;
export const MAX_ATLIT_CAPACITY = 20;

export interface CapacityGuardParams {
  userId: string;
  instructorId: string;
  instructorName: string;
  locationId: string;
  firstMeetDate: string;
  firstMeetSession: string;
  packageType: string;
}

export async function validateStudentCapacityAndClash(
  params: CapacityGuardParams,
) {
  const meetDate = new Date(params.firstMeetDate);
  const dayOfWeek = DAYS_ID[meetDate.getDay()] || 'Senin';

  // 1. Verifikasi deklarasi jadwal pelatih
  const declaredSchedule = await prisma.schedule.findFirst({
    where: {
      instructorId: params.instructorId,
      locationId: params.locationId,
      dayOfWeek,
      sessionName: params.firstMeetSession,
    },
  });

  if (!declaredSchedule) {
    throw new AppError(
      400,
      `Pelatih ${params.instructorName} tidak memiliki jadwal mengajar pada hari ${dayOfWeek} (${params.firstMeetSession}) di lokasi yang dipilih.`,
    );
  }

  const isNewRegistrationPrivat = params.packageType
    .trim()
    .toUpperCase()
    .includes('PRIVAT');

  const packages = await prisma.package.findMany({
    select: { id: true, type: true },
  });
  const packageTypeMap = new Map(
    packages.map((p) => [p.id, p.type.trim().toUpperCase()]),
  );

  const existingBookings = await prisma.registration.findMany({
    where: {
      instructorId: params.instructorId,
      locationId: params.locationId,
      status: { in: ['PENDING', 'APPROVED'] },
      type: 'NEW_STUDENT',
      userId: { not: params.userId },
    },
    select: {
      id: true,
      firstMeetDate: true,
      firstMeetSession: true,
      flexibleSchedules: true,
      packageId: true,
      status: true,
      user: {
        select: {
          studentProfile: {
            select: { activeSessions: true },
          },
        },
      },
    },
  });

  const targetSession = params.firstMeetSession.trim().toLowerCase();
  const sameDayBookings = existingBookings.filter((b) => {
    const activeSessions = b.user?.studentProfile?.activeSessions ?? 0;
    if (b.status === 'APPROVED' && activeSessions <= 0) return false;
    if (Array.isArray(b.flexibleSchedules) && b.flexibleSchedules.length > 0) {
      return b.flexibleSchedules.some((raw) => {
        if (!raw || typeof raw !== 'object') return false;
        const item = raw as { date?: unknown; sessionName?: unknown };
        if (typeof item.date !== 'string') return false;
        const d = new Date(`${item.date.slice(0, 10)}T00:00:00+07:00`);
        return (
          DAYS_ID[d.getDay()] === dayOfWeek &&
          String(item.sessionName ?? '').trim().toLowerCase() === targetSession
        );
      });
    }
    if (!b.firstMeetDate) return false;
    const bDate = new Date(b.firstMeetDate);
    return (
      DAYS_ID[bDate.getDay()] === dayOfWeek &&
      (b.firstMeetSession ?? '').trim().toLowerCase() === targetSession
    );
  });

  const hasExistingPrivat = sameDayBookings.some((b) =>
    (packageTypeMap.get(b.packageId ?? '') || '').includes('PRIVAT'),
  );

  if (isNewRegistrationPrivat) {
    if (sameDayBookings.length > 0) {
      throw new AppError(
        400,
        `Kelas Privat memerlukan sesi eksklusif 1-on-1. Pelatih ${params.instructorName} sudah memiliki murid pada hari ${dayOfWeek} (${params.firstMeetSession}). Silakan pilih sesi atau pelatih lain.`,
      );
    }
  } else {
    if (hasExistingPrivat) {
      throw new AppError(
        400,
        `Sesi hari ${dayOfWeek} (${params.firstMeetSession}) bersama pelatih ${params.instructorName} telah dipesan sebagai Kelas Privat (eksklusif) dan tidak dapat digabung dengan kelas Reguler/Atlit.`,
      );
    }

    const normPkg = params.packageType.trim().toUpperCase();
    const isAtlit = normPkg.includes('ATLIT') || normPkg.includes('PRESTASI');
    const maxCap = isAtlit ? MAX_ATLIT_CAPACITY : MAX_REGULAR_CAPACITY;

    if (sameDayBookings.length >= maxCap) {
      throw new AppError(
        400,
        `Kapasitas kelas ${isAtlit ? 'atlit/prestasi' : 'reguler'} pelatih ${params.instructorName} pada hari ${dayOfWeek} (${params.firstMeetSession}) sudah penuh (${sameDayBookings.length}/${maxCap} murid). Silakan pilih sesi atau pelatih lain.`,
      );
    }
  }

  return true;
}
