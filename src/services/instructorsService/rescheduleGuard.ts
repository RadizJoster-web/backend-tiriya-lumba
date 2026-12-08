import { AppError } from '../../utils/appError';
import { DAYS_ID } from './getRescheduleStatus';

export interface ScheduleWithLocation {
  id: string;
  locationId: string;
  dayOfWeek: string;
  sessionName: string;
  studentId: string | null;
  location?: { name: string } | null;
}

export interface ActiveRegistration {
  locationId: string | null;
  firstMeetDate: Date | null;
  firstMeetSession: string | null;
  flexibleSchedules?: unknown;
}

export interface NewScheduleItem {
  locationId: string;
  dayOfWeek: string;
  sessionName: string;
}

export function registrationMatchesSlot(
  reg: ActiveRegistration,
  slot: { locationId: string; dayOfWeek: string; sessionName: string },
): boolean {
  if (reg.locationId !== slot.locationId) return false;
  const normDay = slot.dayOfWeek.trim().toLowerCase();
  const normSess = slot.sessionName.trim().toLowerCase();

  if (Array.isArray(reg.flexibleSchedules) && reg.flexibleSchedules.length > 0) {
    return reg.flexibleSchedules.some((raw) => {
      if (!raw || typeof raw !== 'object') return false;
      const item = raw as { date?: unknown; sessionName?: unknown };
      if (typeof item.date !== 'string') return false;
      const d = new Date(`${item.date.slice(0, 10)}T00:00:00+07:00`);
      return (
        DAYS_ID[d.getDay()]?.trim().toLowerCase() === normDay &&
        String(item.sessionName ?? '').trim().toLowerCase() === normSess
      );
    });
  }

  if (!reg.firstMeetDate) return false;
  const d = new Date(reg.firstMeetDate);
  const dayName = DAYS_ID[d.getDay()];
  return (
    reg.firstMeetSession?.trim().toLowerCase() === normSess &&
    dayName?.trim().toLowerCase() === normDay
  );
}

export function findActiveStudentSchedules(
  schedules: ScheduleWithLocation[],
  activeRegistrations: ActiveRegistration[],
): ScheduleWithLocation[] {
  return schedules.filter((s) => {
    if (s.studentId !== null) return true;
    return activeRegistrations.some((reg) => registrationMatchesSlot(reg, s));
  });
}

export function validateRetainedSchedules(
  activeStudentSchedules: ScheduleWithLocation[],
  newSchedules: NewScheduleItem[],
): void {
  for (const active of activeStudentSchedules) {
    const isRetained = newSchedules.some(
      (ns) =>
        ns.locationId === active.locationId &&
        ns.dayOfWeek.trim().toLowerCase() === active.dayOfWeek.trim().toLowerCase() &&
        ns.sessionName.trim().toLowerCase() === active.sessionName.trim().toLowerCase(),
    );

    if (!isRetained) {
      throw new AppError(
        400,
        `Tidak dapat menghapus sesi ${active.dayOfWeek} (${active.sessionName}) di ${active.location?.name ?? 'Kolam'} karena ada murid aktif yang sedang dijadwalkan pada sesi tersebut.`,
      );
    }
  }
}
