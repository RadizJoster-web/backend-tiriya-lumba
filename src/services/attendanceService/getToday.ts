import { prisma } from '../../config/prisma';
import { getWibNow } from './attendanceHelper';
import {
  addClassStudent,
  dayNameFromDate,
  finalizeClassSchedules,
  type ClassScheduleGroup,
} from './classScheduleHelper';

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

  const [
    studentSchedules,
    studentRegs,
    locations,
    instructors,
    sessionTimes,
    existingAtts,
  ] = await Promise.all([
    prisma.schedule.findMany({
      where: {
        studentId: { not: null },
        ...(locationId ? { locationId } : {}),
      },
      include: {
        instructor: { select: { id: true, fullName: true } },
        location: { select: { id: true, name: true } },
      },
    }),
    prisma.registration.findMany({
      where: {
        type: { in: ['NEW_STUDENT', 'RENEWAL'] },
        status: 'APPROVED',
        instructorId: { not: null },
        locationId: { not: null },
        ...(locationId ? { locationId } : {}),
      },
      include: {
        user: { select: { id: true, fullName: true, studentProfile: true } },
      },
    }),
    prisma.location.findMany({ select: { id: true, name: true } }),
    prisma.user.findMany({
      where: { role: 'INSTRUCTOR' },
      select: { id: true, fullName: true },
    }),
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
  const instructorMap = new Map(instructors.map((i) => [i.id, i.fullName]));
  const statusMap = new Map(
    existingAtts.map((a) => [`${a.role}|${a.name}`, a.status]),
  );

  // Map student userId -> name from approved registrations/profiles
  const studentNameMap = new Map<string, string>();
  for (const reg of studentRegs) {
    if (!reg.user) continue;
    const name = reg.user.studentProfile?.fullName || reg.user.fullName;
    if (name) studentNameMap.set(reg.user.id, name);
  }

  const classMap = new Map<string, ClassScheduleGroup>();

  for (const s of studentSchedules) {
    if (!s.studentId || !s.instructor) continue;
    const studentName = studentNameMap.get(s.studentId);
    if (!studentName) continue;
    addClassStudent(classMap, {
      locationId: s.locationId,
      lokasi: s.location?.name ?? 'Kolam',
      hari: s.dayOfWeek,
      sesi: s.sessionName,
      instructorId: s.instructor.id,
      instructorName: s.instructor.fullName,
      studentId: s.studentId,
      studentName,
      sessionTimes,
      wibNow,
      statusMap,
    });
  }

  for (const reg of studentRegs) {
    if (!reg.user || !reg.locationId || !reg.instructorId || !reg.firstMeetDate)
      continue;
    const studentName = reg.user.studentProfile?.fullName || reg.user.fullName;
    const instructorName = instructorMap.get(reg.instructorId);
    const locName = locationMap.get(reg.locationId);
    if (!studentName || !instructorName || !locName) continue;

    addClassStudent(classMap, {
      locationId: reg.locationId,
      lokasi: locName,
      hari: dayNameFromDate(reg.firstMeetDate),
      sesi: reg.firstMeetSession ?? 'Sesi 1',
      instructorId: reg.instructorId,
      instructorName,
      studentId: reg.user.id,
      studentName,
      sessionTimes,
      wibNow,
      statusMap,
    });
  }

  const classes = finalizeClassSchedules(classMap);

  return {
    today: wibNow.todayName,
    date: wibNow.todayDateStr,
    currentTime: wibNow.currentTimeStr,
    totalItems: classes.length,
    activeCount: classes.filter((c) => c.canAttend).length,
    data: classes,
  };
};
