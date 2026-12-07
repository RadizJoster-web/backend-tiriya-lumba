import {
  DAY_ORDER,
  DAYS_ID,
  evaluateSessionWindow,
  extractSessionName,
  type SessionTimeRef,
  type WibNowInfo,
} from './attendanceHelper';

export interface ClassMemberItem {
  id: string;
  nama: string;
  peran: 'Pelatih' | 'Murid';
  status: 'Hadir' | 'Tidak Hadir';
  isAtlit?: boolean;
}

export interface ClassScheduleGroup {
  id: string;
  locationId: string;
  lokasi: string;
  hari: string;
  sesi: string;
  startTime: string | null;
  endTime: string | null;
  dayOffset: number;
  canAttend: boolean;
  scheduleStatus: string;
  statusLabel: string;
  instructor: ClassMemberItem;
  students: ClassMemberItem[];
  _studentIds: Set<string>;
}

export function getDayOffset(dayName: string, todayName: string): number {
  const target = DAY_ORDER[dayName] ?? 99;
  const today = DAY_ORDER[todayName] ?? 1;
  if (target === 99) return 99;
  return (target - today + 7) % 7;
}

export function addClassStudent(
  classMap: Map<string, ClassScheduleGroup>,
  params: {
    locationId: string;
    lokasi: string;
    hari: string;
    sesi: string;
    instructorId: string;
    instructorName: string;
    studentId: string;
    studentName: string;
    isAtlit?: boolean;
    sessionTimes: SessionTimeRef[];
    wibNow: WibNowInfo;
    statusMap: Map<string, string>;
  },
) {
  const pureSess = extractSessionName(params.sesi);
  const key = `${params.locationId}|${params.hari}|${pureSess}|${params.instructorId}`;
  let group = classMap.get(key);

  if (!group) {
    const win = evaluateSessionWindow(
      params.hari,
      pureSess,
      params.locationId,
      params.sessionTimes,
      params.wibNow,
    );
    const instStatus =
      params.statusMap.get(`Pelatih|${params.instructorName}`) === 'Hadir'
        ? 'Hadir'
        : 'Tidak Hadir';

    group = {
      id: key,
      locationId: params.locationId,
      lokasi: params.lokasi,
      hari: params.hari,
      sesi: pureSess,
      startTime: win.startTime,
      endTime: win.endTime,
      dayOffset: getDayOffset(params.hari, params.wibNow.todayName),
      canAttend: win.canAttend,
      scheduleStatus: win.scheduleStatus,
      statusLabel: win.statusLabel,
      instructor: {
        id: params.instructorId,
        nama: params.instructorName,
        peran: 'Pelatih',
        status: instStatus,
      },
      students: [],
      _studentIds: new Set<string>(),
    };
    classMap.set(key, group);
  }

  if (!group._studentIds.has(params.studentId)) {
    group._studentIds.add(params.studentId);
    const studStatus =
      params.statusMap.get(`Murid|${params.studentName}`) === 'Hadir'
        ? 'Hadir'
        : 'Tidak Hadir';
    group.students.push({
      id: params.studentId,
      nama: params.studentName,
      peran: 'Murid',
      status: studStatus,
      isAtlit: Boolean(params.isAtlit),
    });
  }
}

export function finalizeClassSchedules(
  classMap: Map<string, ClassScheduleGroup>,
) {
  return Array.from(classMap.values())
    .filter((c) => c.students.length > 0)
    .map(({ _studentIds, ...rest }) => rest)
    .sort((a, b) => {
      if (a.canAttend !== b.canAttend) return a.canAttend ? -1 : 1;
      if (a.dayOffset !== b.dayOffset) return a.dayOffset - b.dayOffset;
      const timeDiff = (a.startTime ?? '99:99').localeCompare(
        b.startTime ?? '99:99',
      );
      if (timeDiff !== 0) return timeDiff;
      return a.lokasi.localeCompare(b.lokasi, 'id');
    });
}

export function dayNameFromDate(dateValue: Date | string): string {
  return DAYS_ID[new Date(dateValue).getDay()] ?? 'Senin';
}
