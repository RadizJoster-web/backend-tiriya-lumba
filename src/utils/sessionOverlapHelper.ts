export interface SessionTimeEntry {
  locationId: string | null;
  dayOfWeek: string;
  sessionName: string;
  startTime: string;
  endTime: string;
}

export interface TimeRangeMinutes {
  startMin: number;
  endMin: number;
  label: string;
}

export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.trim().split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

export function resolveSessionRange(
  sessionTimes: SessionTimeEntry[],
  locationId: string | null | undefined,
  dayOfWeek: string,
  sessionName: string | null | undefined,
): TimeRangeMinutes | null {
  if (!sessionName) return null;
  const normDay = dayOfWeek.trim().toLowerCase();
  const normSess = sessionName.trim().toLowerCase();
  const targetLoc = locationId ?? null;

  const matched =
    sessionTimes.find(
      (st) =>
        st.locationId === targetLoc &&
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
        st.locationId === targetLoc &&
        st.sessionName.trim().toLowerCase() === normSess,
    );

  if (!matched) return null;
  const startMin = parseTimeToMinutes(matched.startTime);
  const endMin = parseTimeToMinutes(matched.endTime);
  if (startMin < 0 || endMin < 0) return null;

  return {
    startMin,
    endMin,
    label: `${matched.startTime}–${matched.endTime}`,
  };
}

export function isTimeOverlap(
  a: TimeRangeMinutes | null,
  b: TimeRangeMinutes | null,
  sessionA?: string | null,
  sessionB?: string | null,
): boolean {
  if (a && b) {
    return a.startMin < b.endMin && a.endMin > b.startMin;
  }
  const sA = (sessionA ?? '').trim().toLowerCase();
  const sB = (sessionB ?? '').trim().toLowerCase();
  return Boolean(sA && sB && sA === sB);
}
