import { prisma } from '../../config/prisma';
import {
  calculateInstructorSlots,
  InstructorSlotStats,
  MAX_REGULAR_CAPACITY,
} from './slotHelper';
import { getAvailableInstructorsQuerySchema } from './instructorSchema';

const EMPTY_SLOT: InstructorSlotStats = {
  hasPrivat: false,
  hasCrossPoolClash: false,
  regularCount: 0,
  totalCount: 0,
};

function isSlotAvailable(slot: InstructorSlotStats, isPrivat: boolean): boolean {
  if (slot.hasCrossPoolClash) return false;
  if (isPrivat) return slot.totalCount === 0;
  if (slot.hasPrivat) return false;
  return slot.regularCount < MAX_REGULAR_CAPACITY;
}

export const getAvailableInstructorsService = async (query: unknown) => {
  const { locationId, dayOfWeek, sessionName, packageType } =
    getAvailableInstructorsQuerySchema.parse(query);

  const [instructors, packages, sessionTimes] = await Promise.all([
    prisma.user.findMany({
      where: {
        role: 'INSTRUCTOR',
        isActive: true,
        instructorProfile: { locations: { some: { id: locationId } } },
        schedules: { some: { locationId, dayOfWeek, sessionName } },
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
    prisma.sessionTime.findMany({
      select: {
        locationId: true,
        dayOfWeek: true,
        sessionName: true,
        startTime: true,
        endTime: true,
      },
    }),
  ]);

  if (instructors.length === 0) return [];

  const packageTypeMap = new Map(packages.map((p) => [p.id, p.type.trim().toUpperCase()]));

  const activeStudentBookings = await prisma.registration.findMany({
    where: {
      status: { in: ['PENDING', 'APPROVED'] },
      type: 'NEW_STUDENT',
      instructorId: { in: instructors.map((i) => i.id) },
    },
    select: {
      instructorId: true,
      locationId: true,
      firstMeetDate: true,
      firstMeetSession: true,
      packageId: true,
      status: true,
      user: { select: { studentProfile: { select: { activeSessions: true } } } },
    },
  });

  const slotMap = calculateInstructorSlots(
    activeStudentBookings,
    packageTypeMap,
    dayOfWeek,
    sessionName,
    locationId,
    sessionTimes,
  );
  const isPrivat = (packageType || '').trim().toUpperCase().includes('PRIVAT');

  return instructors
    .filter((inst) => isSlotAvailable(slotMap.get(inst.id) ?? EMPTY_SLOT, isPrivat))
    .map((inst) => {
      const slot = slotMap.get(inst.id) ?? EMPTY_SLOT;
      const currentSlots = slot.hasPrivat ? 1 : slot.regularCount;
      const remainingSlots = slot.hasPrivat ? 0 : Math.max(0, MAX_REGULAR_CAPACITY - slot.regularCount);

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
        maxCapacity: MAX_REGULAR_CAPACITY,
      };
    });
};
