import {
  isTimeOverlap,
  resolveSessionRange,
  SessionTimeEntry,
} from '../../utils/sessionOverlapHelper';

export const MAX_REGULAR_CAPACITY = 7;
export const DAYS_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export interface StudentBookingItem {
  instructorId: string | null;
  locationId?: string | null;
  firstMeetDate: Date | null;
  firstMeetSession?: string | null;
  packageId: string | null;
  status: string;
  user: {
    studentProfile: {
      activeSessions: number;
    } | null;
  } | null;
}

export interface InstructorSlotStats {
  hasPrivat: boolean;
  hasCrossPoolClash: boolean;
  regularCount: number;
  totalCount: number;
}

export function calculateInstructorSlots(
  activeBookings: StudentBookingItem[],
  packageTypeMap: Map<string, string>,
  dayOfWeek: string,
  sessionName: string,
  targetLocationId: string,
  sessionTimes: SessionTimeEntry[],
) {
  const slotInfoByInstructor = new Map<string, InstructorSlotStats>();
  const targetDay = dayOfWeek.trim().toLowerCase();
  const targetSession = sessionName.trim().toLowerCase();
  const targetRange = resolveSessionRange(
    sessionTimes,
    targetLocationId,
    dayOfWeek,
    sessionName,
  );

  for (const b of activeBookings) {
    if (!b.instructorId || !b.firstMeetDate) continue;
    const bDay = DAYS_ID[new Date(b.firstMeetDate).getDay()]?.trim().toLowerCase();
    if (bDay !== targetDay) continue;

    if (b.status === 'APPROVED') {
      const activeSessions = b.user?.studentProfile?.activeSessions ?? 0;
      if (activeSessions <= 0) continue;
    }

    const currentSlot = slotInfoByInstructor.get(b.instructorId) || {
      hasPrivat: false,
      hasCrossPoolClash: false,
      regularCount: 0,
      totalCount: 0,
    };

    const bSess = (b.firstMeetSession ?? '').trim().toLowerCase();
    const isSamePoolAndSession =
      b.locationId === targetLocationId && bSess === targetSession;

    if (isSamePoolAndSession) {
      const pkgType = b.packageId
        ? packageTypeMap.get(b.packageId) ?? 'REGULER'
        : 'REGULER';

      if (pkgType.includes('PRIVAT')) {
        currentSlot.hasPrivat = true;
      } else {
        currentSlot.regularCount += 1;
      }
      currentSlot.totalCount += 1;
    } else {
      const bookingRange = resolveSessionRange(
        sessionTimes,
        b.locationId,
        dayOfWeek,
        b.firstMeetSession,
      );
      if (isTimeOverlap(targetRange, bookingRange, sessionName, b.firstMeetSession)) {
        currentSlot.hasCrossPoolClash = true;
      }
    }

    slotInfoByInstructor.set(b.instructorId, currentSlot);
  }

  return slotInfoByInstructor;
}
