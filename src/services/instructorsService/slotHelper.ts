export const MAX_REGULAR_CAPACITY = 7;
export const MAX_ATLIT_CAPACITY = 20;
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
  firstMeetDate: Date | null;
  firstMeetSession?: string | null;
  flexibleSchedules?: unknown;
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
  regularCount: number;
  totalCount: number;
}

function bookingMatchesSlot(
  b: StudentBookingItem,
  dayOfWeek: string,
  sessionName?: string,
): boolean {
  const targetDay = dayOfWeek.trim().toLowerCase();
  const targetSession = (sessionName ?? '').trim().toLowerCase();

  if (Array.isArray(b.flexibleSchedules) && b.flexibleSchedules.length > 0) {
    return b.flexibleSchedules.some((raw) => {
      if (!raw || typeof raw !== 'object') return false;
      const item = raw as { date?: unknown; sessionName?: unknown };
      if (typeof item.date !== 'string') return false;
      const d = new Date(`${item.date.slice(0, 10)}T00:00:00+07:00`);
      const dDay = DAYS_ID[d.getDay()]?.trim().toLowerCase();
      if (dDay !== targetDay) return false;
      if (!targetSession) return true;
      return String(item.sessionName ?? '').trim().toLowerCase() === targetSession;
    });
  }

  if (!b.firstMeetDate) return false;
  const bDate = new Date(b.firstMeetDate);
  const bDay = DAYS_ID[bDate.getDay()]?.trim().toLowerCase();
  if (bDay !== targetDay) return false;
  if (!targetSession) return true;
  return (b.firstMeetSession ?? '').trim().toLowerCase() === targetSession;
}

export function calculateInstructorSlots(
  activeBookings: StudentBookingItem[],
  packageTypeMap: Map<string, string>,
  dayOfWeek: string,
  sessionName?: string,
) {
  const slotInfoByInstructor = new Map<string, InstructorSlotStats>();

  for (const b of activeBookings) {
    if (!b.instructorId) continue;
    if (!bookingMatchesSlot(b, dayOfWeek, sessionName)) continue;

    if (b.status === 'APPROVED') {
      const activeSessions = b.user?.studentProfile?.activeSessions ?? 0;
      if (activeSessions <= 0) continue;
    }

    const currentSlot = slotInfoByInstructor.get(b.instructorId) || {
      hasPrivat: false,
      regularCount: 0,
      totalCount: 0,
    };

    const pkgType = b.packageId
      ? packageTypeMap.get(b.packageId) ?? 'REGULER'
      : 'REGULER';

    if (pkgType.includes('PRIVAT')) {
      currentSlot.hasPrivat = true;
    } else {
      currentSlot.regularCount += 1;
    }

    currentSlot.totalCount += 1;
    slotInfoByInstructor.set(b.instructorId, currentSlot);
  }

  return slotInfoByInstructor;
}
