import { prisma } from '../../config/prisma';
import {
  calculateInstructorSlots,
  MAX_REGULAR_CAPACITY,
} from './slotHelper';
import { getAvailableInstructorsQuerySchema } from './instructorSchema';

export const getAvailableInstructorsService = async (query: unknown) => {
  const {
    locationId,
    areaId,
    isCustomLocation,
    dayOfWeek,
    sessionName,
    packageType,
  } = getAvailableInstructorsQuerySchema.parse(query);

  let targetLocIds: string[] = locationId ? [locationId] : [];
  if (isCustomLocation && areaId) {
    const areaLocs = await prisma.location.findMany({
      where: { areaId },
      select: { id: true },
    });
    targetLocIds = areaLocs.map((l) => l.id);
  }

  if (targetLocIds.length === 0) return [];

  const [instructors, packages] = await Promise.all([
    prisma.user.findMany({
      where: {
        role: 'INSTRUCTOR',
        isActive: true,
        instructorProfile: {
          locations: { some: { id: { in: targetLocIds } } },
        },
        schedules: {
          some: {
            locationId: { in: targetLocIds },
            dayOfWeek,
            sessionName,
          },
        },
      },
      select: {
        id: true,
        fullName: true,
        profilePictureUrl: true,
        instructorProfile: {
          select: { experience: true, license: true, shortBio: true },
        },
      },
    }),
    prisma.package.findMany({ select: { id: true, type: true } }),
  ]);

  if (instructors.length === 0) return [];

  const packageTypeMap = new Map(
    packages.map((p) => [p.id, p.type.trim().toUpperCase()]),
  );

  const activeStudentBookings = await prisma.registration.findMany({
    where: {
      ...(isCustomLocation ? {} : { locationId }),
      firstMeetSession: sessionName,
      status: { in: ['PENDING', 'APPROVED'] },
      type: 'NEW_STUDENT',
      instructorId: { in: instructors.map((i) => i.id) },
    },
    select: {
      instructorId: true,
      firstMeetDate: true,
      packageId: true,
      status: true,
      user: {
        select: { studentProfile: { select: { activeSessions: true } } },
      },
    },
  });

  const slotInfoByInstructor = calculateInstructorSlots(
    activeStudentBookings,
    packageTypeMap,
    dayOfWeek,
  );

  const normalizedRequestedPkg = (packageType || '').trim().toUpperCase();
  const isRequestingPrivat =
    Boolean(isCustomLocation) || normalizedRequestedPkg.includes('PRIVAT');

  return instructors
    .filter((instructor) => {
      const slot = slotInfoByInstructor.get(instructor.id) || {
        hasPrivat: false,
        regularCount: 0,
        totalCount: 0,
      };
      if (isRequestingPrivat) return slot.totalCount === 0;
      return !slot.hasPrivat && slot.regularCount < MAX_REGULAR_CAPACITY;
    })
    .map((inst) => ({
      instructorId: inst.id,
      fullName: inst.fullName,
      profilePictureUrl: inst.profilePictureUrl,
      experience: inst.instructorProfile?.experience || null,
      license: inst.instructorProfile?.license || null,
      shortBio: inst.instructorProfile?.shortBio || null,
      remainingQuota: isRequestingPrivat
        ? 1
        : MAX_REGULAR_CAPACITY -
          (slotInfoByInstructor.get(inst.id)?.regularCount || 0),
    }));
};
