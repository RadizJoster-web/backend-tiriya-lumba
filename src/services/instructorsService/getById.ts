import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/appError';
import { paramIdSchema } from './instructorSchema';
import { CurrentUserPayload } from './get';
import { DAYS_ID } from './slotHelper';

export const getInstructorByIdForManagementService = async (
  params: unknown,
  currentUser: CurrentUserPayload,
) => {
  const { id } = paramIdSchema.parse(params);

  const whereCondition: any = { id, role: 'INSTRUCTOR' };

  if (currentUser.role === 'POOL_MANAGER') {
    if (!currentUser.locationId) {
      throw new AppError(
        400,
        'Akun Pool Manager Anda tidak terikat dengan lokasi kolam manapun.',
      );
    }
    whereCondition.OR = [
      { instructorProfile: { locations: { some: { id: currentUser.locationId } } } },
      { schedules: { some: { locationId: currentUser.locationId } } },
    ];
  }

  const [instructor, sessionTimes, activeStudentRegs] = await Promise.all([
    prisma.user.findFirst({
      where: whereCondition,
      select: {
        id: true,
        fullName: true,
        phone: true,
        email: true,
        role: true,
        isVerified: true,
        profilePictureUrl: true,
        locationId: true,
        isActive: true,
        instructorProfile: {
          select: {
            id: true,
            userId: true,
            shortBio: true,
            birthDate: true,
            license: true,
            experience: true,
            lastRescheduledAt: true,
            locations: { select: { id: true, name: true, category: true } },
          },
        },
        schedules: {
          select: {
            id: true,
            dayOfWeek: true,
            sessionName: true,
            locationId: true,
            location: { select: { id: true, name: true } },
          },
        },
        registrations: {
          where: { type: 'NEW_INSTRUCTOR' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { id: true, status: true, cvUrl: true, createdAt: true },
        },
      },
    }),
    prisma.sessionTime.findMany({
      select: { locationId: true, dayOfWeek: true, sessionName: true, startTime: true, endTime: true },
    }),
    prisma.registration.findMany({
      where: {
        instructorId: id,
        status: 'APPROVED',
        type: 'NEW_STUDENT',
        user: { studentProfile: { activeSessions: { gt: 0 } } },
      },
      select: {
        userId: true,
        locationId: true,
        firstMeetDate: true,
        firstMeetSession: true,
        flexibleSchedules: true,
      },
    }),
  ]);

  if (!instructor) {
    throw new AppError(404, 'Data pelatih tidak ditemukan atau Anda tidak memiliki hak akses.');
  }

  const enrichedSchedules = instructor.schedules.map((s) => {
    const normDay = s.dayOfWeek.trim().toLowerCase();
    const normSess = s.sessionName.trim().toLowerCase();
    const st =
      sessionTimes.find((t) => t.locationId === s.locationId && t.dayOfWeek.trim().toLowerCase() === normDay && t.sessionName.trim().toLowerCase() === normSess) ||
      sessionTimes.find((t) => t.locationId === null && t.dayOfWeek.trim().toLowerCase() === normDay && t.sessionName.trim().toLowerCase() === normSess);

    const matchedStudents = new Set<string>();
    for (const reg of activeStudentRegs) {
      if (reg.locationId !== s.locationId) continue;
      if (Array.isArray(reg.flexibleSchedules) && reg.flexibleSchedules.length > 0) {
        const hit = reg.flexibleSchedules.some((raw) => {
          if (!raw || typeof raw !== 'object') return false;
          const item = raw as { date?: unknown; sessionName?: unknown };
          if (typeof item.date !== 'string') return false;
          const d = new Date(`${item.date.slice(0, 10)}T00:00:00+07:00`);
          return DAYS_ID[d.getDay()]?.toLowerCase() === normDay && String(item.sessionName ?? '').trim().toLowerCase() === normSess;
        });
        if (hit) matchedStudents.add(reg.userId);
      } else if (reg.firstMeetDate) {
        const bDay = DAYS_ID[new Date(reg.firstMeetDate).getDay()]?.toLowerCase();
        if (bDay === normDay && (reg.firstMeetSession ?? '').trim().toLowerCase() === normSess) {
          matchedStudents.add(reg.userId);
        }
      }
    }

    return {
      ...s,
      startTime: st?.startTime ?? null,
      endTime: st?.endTime ?? null,
      totalStudents: matchedStudents.size,
    };
  });

  return { ...instructor, schedules: enrichedSchedules };
};
