import { prisma } from '../../config/prisma';
import {
  calculateInstructorSlots,
  InstructorSlotStats,
  MAX_ATLIT_CAPACITY,
  MAX_REGULAR_CAPACITY,
} from './slotHelper';
import { getAvailableInstructorsQuerySchema } from './instructorSchema';

const EMPTY_SLOT: InstructorSlotStats = { hasPrivat: false, regularCount: 0, totalCount: 0 };

function isSlotAvailable(slot: InstructorSlotStats, isPrivat: boolean, maxCapacity: number): boolean {
  if (isPrivat) return slot.totalCount === 0;
  if (slot.hasPrivat) return false;
  return slot.regularCount < maxCapacity;
}

export const getAvailableInstructorsService = async (query: unknown) => {
  const {
    locationId,
    dayOfWeek,
    sessionName,
    secondDayOfWeek,
    secondSessionName,
    packageType,
  } = getAvailableInstructorsQuerySchema.parse(query);

  const hasSecondSlot = Boolean(secondDayOfWeek?.trim() && secondSessionName?.trim());
  const scheduleConditions = [
    { schedules: { some: { locationId, dayOfWeek, sessionName } } },
    ...(hasSecondSlot
      ? [
          {
            schedules: {
              some: {
                locationId,
                dayOfWeek: secondDayOfWeek!.trim(),
                sessionName: secondSessionName!.trim(),
              },
            },
          },
        ]
      : []),
  ];

  const [instructors, packages] = await Promise.all([
    prisma.user.findMany({
      where: {
        role: 'INSTRUCTOR',
        isActive: true,
        instructorProfile: { locations: { some: { id: locationId } } },
        AND: scheduleConditions,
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
      locationId,
      status: { in: ['PENDING', 'APPROVED'] },
      type: 'NEW_STUDENT',
      instructorId: { in: instructors.map((i) => i.id) },
    },
    select: {
      instructorId: true,
      firstMeetDate: true,
      firstMeetSession: true,
      flexibleSchedules: true,
      packageId: true,
      status: true,
      user: { select: { studentProfile: { select: { activeSessions: true } } } },
    },
  });

  const slotMap1 = calculateInstructorSlots(
    activeStudentBookings,
    packageTypeMap,
    dayOfWeek,
    sessionName,
  );
  const slotMap2 = hasSecondSlot
    ? calculateInstructorSlots(
        activeStudentBookings,
        packageTypeMap,
        secondDayOfWeek!.trim(),
        secondSessionName!.trim(),
      )
    : null;

  const normPkg = (packageType || '').trim().toUpperCase();
  const isPrivat = normPkg.includes('PRIVAT');
  const isAtlit = normPkg.includes('ATLIT') || normPkg.includes('PRESTASI') || hasSecondSlot;
  const maxCapacity = isAtlit ? MAX_ATLIT_CAPACITY : MAX_REGULAR_CAPACITY;

  return instructors
    .filter((inst) => {
      const s1 = slotMap1.get(inst.id) ?? EMPTY_SLOT;
      if (!isSlotAvailable(s1, isPrivat, maxCapacity)) return false;
      if (slotMap2) {
        const s2 = slotMap2.get(inst.id) ?? EMPTY_SLOT;
        if (!isSlotAvailable(s2, isPrivat, maxCapacity)) return false;
      }
      return true;
    })
    .map((inst) => {
      const s1 = slotMap1.get(inst.id) ?? EMPTY_SLOT;
      const s2 = slotMap2 ? (slotMap2.get(inst.id) ?? EMPTY_SLOT) : EMPTY_SLOT;
      const currentSlots = Math.max(
        s1.hasPrivat ? 1 : s1.regularCount,
        slotMap2 ? (s2.hasPrivat ? 1 : s2.regularCount) : 0,
      );
      const remainingSlots = Math.max(0, maxCapacity - currentSlots);

      return {
        id: inst.id,
        instructorId: inst.id,
        fullName: inst.fullName,
        profilePictureUrl: inst.profilePictureUrl,
        experience: inst.instructorProfile?.experience || '-',
        license: inst.instructorProfile?.license || '-',
        shortBio: inst.instructorProfile?.shortBio || '',
        currentSlots,
        remainingSlots,
        currentStudentCount: currentSlots,
        maxCapacity,
      };
    });
};
