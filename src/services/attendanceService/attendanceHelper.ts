export const DAYS_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export const DAY_ORDER: Record<string, number> = {
  Senin: 1,
  Selasa: 2,
  Rabu: 3,
  Kamis: 4,
  Jumat: 5,
  Sabtu: 6,
  Minggu: 7,
};

export interface WibNowInfo {
  todayName: string;
  todayDateStr: string;
  currentMinutes: number;
  currentTimeStr: string;
}

export interface SessionTimeRef {
  dayOfWeek: string;
  sessionName: string;
  startTime: string;
  endTime: string;
  locationId: string | null;
}

export function getWibNow(): WibNowInfo {
  const wibStr = new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' });
  const wib = new Date(wibStr);
  const year = wib.getFullYear();
  const month = String(wib.getMonth() + 1).padStart(2, '0');
  const day = String(wib.getDate()).padStart(2, '0');
  const hh = String(wib.getHours()).padStart(2, '0');
  const mm = String(wib.getMinutes()).padStart(2, '0');

  return {
    todayName: DAYS_ID[wib.getDay()] ?? 'Senin',
    todayDateStr: `${year}-${month}-${day}`,
    currentMinutes: wib.getHours() * 60 + wib.getMinutes(),
    currentTimeStr: `${hh}:${mm}`,
  };
}

export function parseMinutes(hhmm: string): number {
  const parts = hhmm.split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (parts.length < 2 || Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

export function extractSessionName(raw?: string | null): string {
  if (!raw) return 'Sesi 1';
  const parts = raw.split(' - ');
  return (parts.length > 1 ? (parts[parts.length - 1] ?? raw) : raw).trim();
}

export function evaluateSessionWindow(
  dayOfWeek: string,
  sessionName: string,
  locationId: string | null | undefined,
  sessionTimes: SessionTimeRef[],
  wibNow: WibNowInfo,
) {
  const pureSession = extractSessionName(sessionName);
  const normDay = dayOfWeek.trim().toLowerCase();
  const normSess = pureSession.toLowerCase();

  const matched =
    sessionTimes.find(
      (st) =>
        st.locationId === (locationId ?? null) &&
        st.dayOfWeek.trim().toLowerCase() === normDay &&
        st.sessionName.trim().toLowerCase() === normSess,
    ) ||
    sessionTimes.find(
      (st) =>
        st.locationId === null &&
        st.dayOfWeek.trim().toLowerCase() === normDay &&
        st.sessionName.trim().toLowerCase() === normSess,
    ) ||
    sessionTimes.find(
      (st) =>
        st.locationId === (locationId ?? null) &&
        st.sessionName.trim().toLowerCase() === normSess,
    );

  const startTime = matched?.startTime ?? null;
  const endTime = matched?.endTime ?? null;

  if (dayOfWeek.trim().toLowerCase() !== wibNow.todayName.toLowerCase()) {
    return {
      startTime,
      endTime,
      canAttend: false,
      scheduleStatus: 'NOT_TODAY' as const,
      statusLabel: 'Belum Waktunya',
    };
  }

  if (!matched) {
    return {
      startTime: null,
      endTime: null,
      canAttend: false,
      scheduleStatus: 'NO_SESSION_TIME' as const,
      statusLabel: 'Jam Sesi Belum Diatur',
    };
  }

  const startMin = parseMinutes(matched.startTime);
  const endMin = parseMinutes(matched.endTime);

  if (wibNow.currentMinutes < startMin) {
    return {
      startTime,
      endTime,
      canAttend: false,
      scheduleStatus: 'BEFORE_SESSION' as const,
      statusLabel: `Belum Dimulai (${matched.startTime})`,
    };
  }

  if (wibNow.currentMinutes > endMin) {
    return {
      startTime,
      endTime,
      canAttend: false,
      scheduleStatus: 'AFTER_SESSION' as const,
      statusLabel: `Sesi Berakhir (${matched.endTime})`,
    };
  }

  return {
    startTime,
    endTime,
    canAttend: true,
    scheduleStatus: 'ACTIVE' as const,
    statusLabel: 'Sedang Berlangsung',
  };
}
