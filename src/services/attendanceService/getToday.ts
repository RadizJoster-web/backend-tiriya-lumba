import { prisma } from '../../config/prisma';
import {
  DAY_ORDER,
  DAYS_ID,
  evaluateSessionWindow,
  extractSessionName,
  getWibNow,
} from './attendanceHelper';

export interface CurrentUserPayload {
  role?: string;
  locationId?: string | null;
}

export const getAttendanceTodayService = async (
  currentUser: CurrentUserPayload,
  queryLocationId?: string,
) => {
  const wibNow = getWibNow();
  const locationId =
    currentUser.role === 'POOL_MANAGER'
      ? currentUser.locationId ?? undefined
      : queryLocationId;

  const [allSchedules, studentRegs, locations, sessionTimes, existingAtts] =
    await Promise.all([
      prisma.schedule.findMany({
        where: { ...(locationId ? { locationId } : {}) },
        include: {
          instructor: { select: { id: true, fullName: true } },
          location: { select: { id: true, name: true } },
        },
      }),
      prisma.registration.findMany({
        where: {
          type: 'NEW_STUDENT',
          status: 'APPROVED',
          ...(locationId ? { locationId } : {}),
        },
        include: {
          user: { select: { fullName: true, studentProfile: true } },
        },
      }),
      prisma.location.findMany({ select: { id: true, name: true } }),
      prisma.sessionTime.findMany({
        select: {
          dayOfWeek: true,
          sessionName: true,
          startTime: true,
          endTime: true,
          locationId: true,
        },
      }),
      prisma.attendance.findMany({
        where: {
          date: {
            gte: new Date(`${wibNow.todayDateStr}T00:00:00.000+07:00`),
            lte: new Date(`${wibNow.todayDateStr}T23:59:59.999+07:00`),
          },
        },
        select: { role: true, name: true, status: true },
      }),
    ]);

  const locationMap = new Map(locations.map((l) => [l.id, l.name]));
  const statusMap = new Map(
    existingAtts.map((a) => [`${a.role}|${a.name}`, a.status]),
  );

  const people: Array<Record<string, unknown>> = [];
  const addedKeys = new Set<string>();

  for (const s of allSchedules) {
    if (s.studentId !== null || !s.instructor) continue;
    const pureSess = extractSessionName(s.sessionName);
    const locName = s.location?.name ?? 'Kolam';
    const key = `Pelatih|${s.instructor.fullName}|${locName}|${s.dayOfWeek}|${pureSess}`;
    if (addedKeys.has(key)) continue;
    addedKeys.add(key);

    const win = evaluateSessionWindow(
      s.dayOfWeek,
      pureSess,
      s.locationId,
      sessionTimes,
      wibNow,
    );
    people.push({
      peran: 'Pelatih',
      nama: s.instructor.fullName,
      lokasi: locName,
      hari: s.dayOfWeek,
      sesi: pureSess,
      ...win,
      status: statusMap.get(`Pelatih|${s.instructor.fullName}`) ?? 'Tidak Hadir',
    });
  }

  for (const reg of studentRegs) {
    const name = reg.user?.studentProfile?.fullName || reg.user?.fullName;
    if (!name || !reg.firstMeetDate) continue;
    const meetDay = DAYS_ID[new Date(reg.firstMeetDate).getDay()] ?? 'Senin';
    const pureSess = extractSessionName(reg.firstMeetSession);
    const locName = reg.locationId ? locationMap.get(reg.locationId) ?? '-' : '-';
    const key = `Murid|${name}|${locName}|${meetDay}|${pureSess}`;
    if (addedKeys.has(key)) continue;
    addedKeys.add(key);

    const win = evaluateSessionWindow(
      meetDay,
      pureSess,
      reg.locationId,
      sessionTimes,
      wibNow,
    );
    people.push({
      peran: 'Murid',
      nama: name,
      lokasi: locName,
      hari: meetDay,
      sesi: pureSess,
      ...win,
      status: statusMap.get(`Murid|${name}`) ?? 'Tidak Hadir',
    });
  }

  people.sort((a, b) => {
    if (a.canAttend !== b.canAttend) return a.canAttend ? -1 : 1;
    const todayDiff =
      (a.hari === wibNow.todayName ? 0 : 1) -
      (b.hari === wibNow.todayName ? 0 : 1);
    if (todayDiff !== 0) return todayDiff;
    const dayDiff =
      (DAY_ORDER[String(a.hari)] ?? 99) - (DAY_ORDER[String(b.hari)] ?? 99);
    if (dayDiff !== 0) return dayDiff;
    return String(a.startTime ?? '').localeCompare(String(b.startTime ?? ''));
  });

  return {
    today: wibNow.todayName,
    date: wibNow.todayDateStr,
    currentTime: wibNow.currentTimeStr,
    totalItems: people.length,
    activeCount: people.filter((p) => p.canAttend).length,
    data: people,
  };
};
