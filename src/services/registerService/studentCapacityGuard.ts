import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/appError';
import {
  isTimeOverlap,
  resolveSessionRange,
} from '../../utils/sessionOverlapHelper';

export const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const MAX_REGULAR_CAPACITY = 7;

export interface CapacityGuardParams {
  userId: string;
  instructorId: string;
  instructorName: string;
  locationId: string;
  firstMeetDate: string;
  firstMeetSession: string;
  packageType: string;
}

export async function validateStudentCapacityAndClash(params: CapacityGuardParams) {
  const meetDate = new Date(params.firstMeetDate);
  const dayOfWeek = DAYS_ID[meetDate.getDay()] || 'Senin';

  const [declaredSchedule, packages, sessionTimes, existingBookings] = await Promise.all([
    prisma.schedule.findFirst({
      where: {
        instructorId: params.instructorId,
        locationId: params.locationId,
        dayOfWeek,
        sessionName: params.firstMeetSession,
      },
    }),
    prisma.package.findMany({ select: { id: true, type: true } }),
    prisma.sessionTime.findMany({
      select: { locationId: true, dayOfWeek: true, sessionName: true, startTime: true, endTime: true },
    }),
    prisma.registration.findMany({
      where: {
        instructorId: params.instructorId,
        status: { in: ['PENDING', 'APPROVED'] },
        type: 'NEW_STUDENT',
        userId: { not: params.userId },
      },
      select: {
        id: true,
        locationId: true,
        firstMeetDate: true,
        firstMeetSession: true,
        packageId: true,
        status: true,
        user: { select: { studentProfile: { select: { activeSessions: true } } } },
      },
    }),
  ]);

  if (!declaredSchedule) {
    throw new AppError(
      400,
      `Pelatih ${params.instructorName} tidak memiliki jadwal mengajar pada hari ${dayOfWeek} (${params.firstMeetSession}) di lokasi yang dipilih.`,
    );
  }

  const sameDayBookings = existingBookings.filter((b) => {
    if (!b.firstMeetDate) return false;
    const bDay = DAYS_ID[new Date(b.firstMeetDate).getDay()];
    if (!bDay || bDay !== dayOfWeek) return false;
    const activeSessions = b.user?.studentProfile?.activeSessions ?? 0;
    if (b.status === 'APPROVED' && activeSessions <= 0) return false;
    return true;
  });

  const targetSessNorm = params.firstMeetSession.trim().toLowerCase();
  const targetRange = resolveSessionRange(
    sessionTimes,
    params.locationId,
    dayOfWeek,
    params.firstMeetSession,
  );

  for (const b of sameDayBookings) {
    const bSessNorm = (b.firstMeetSession ?? '').trim().toLowerCase();
    const isSameSlot = b.locationId === params.locationId && bSessNorm === targetSessNorm;
    if (isSameSlot) continue;

    const bookingRange = resolveSessionRange(
      sessionTimes,
      b.locationId,
      dayOfWeek,
      b.firstMeetSession,
    );
    if (isTimeOverlap(targetRange, bookingRange, params.firstMeetSession, b.firstMeetSession)) {
      const timeNote = bookingRange ? ` (${bookingRange.label} WIB)` : '';
      const poolNote = b.locationId !== params.locationId ? ' di kolam lain' : ' pada sesi lain';
      throw new AppError(
        400,
        `Pelatih ${params.instructorName} sudah memiliki jadwal mengajar dengan murid${poolNote} pada hari ${dayOfWeek}${timeNote}. Silakan pilih sesi atau pelatih lain.`,
      );
    }
  }

  const sameSlotBookings = sameDayBookings.filter(
    (b) => b.locationId === params.locationId && (b.firstMeetSession ?? '').trim().toLowerCase() === targetSessNorm,
  );

  const isNewRegistrationPrivat = params.packageType.trim().toUpperCase().includes('PRIVAT');
  const packageTypeMap = new Map(packages.map((p) => [p.id, p.type.trim().toUpperCase()]));
  const hasExistingPrivat = sameSlotBookings.some((b) =>
    (packageTypeMap.get(b.packageId ?? '') || '').includes('PRIVAT'),
  );

  if (isNewRegistrationPrivat) {
    if (sameSlotBookings.length > 0) {
      throw new AppError(
        400,
        `Kelas Privat memerlukan sesi eksklusif 1-on-1. Pelatih ${params.instructorName} sudah memiliki murid pada hari ${dayOfWeek} (${params.firstMeetSession}). Silakan pilih sesi atau pelatih lain.`,
      );
    }
  } else {
    if (hasExistingPrivat) {
      throw new AppError(
        400,
        `Sesi hari ${dayOfWeek} (${params.firstMeetSession}) bersama pelatih ${params.instructorName} telah dipesan sebagai Kelas Privat (eksklusif) dan tidak dapat digabung dengan kelas Reguler.`,
      );
    }
    if (sameSlotBookings.length >= MAX_REGULAR_CAPACITY) {
      throw new AppError(
        400,
        `Kapasitas kelas reguler pelatih ${params.instructorName} pada hari ${dayOfWeek} (${params.firstMeetSession}) sudah penuh (${sameSlotBookings.length}/${MAX_REGULAR_CAPACITY} murid). Silakan pilih sesi atau pelatih lain.`,
      );
    }
  }

  return true;
}
