import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/appError';
import { DAYS_ID } from './studentCapacityGuard';

function getWibNow(): { dateStr: string; minutes: number } {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  const dateStr = `${parts.year}-${parts.month}-${parts.day}`;
  const hours = Number(parts.hour) % 24;
  const minutes = hours * 60 + Number(parts.minute);
  return { dateStr, minutes };
}

function parseStartMinutes(timeStr?: string | null): number | null {
  if (!timeStr) return null;
  const match = timeStr.trim().match(/^(\d{1,2})[:.](\d{2})/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export async function validateFirstMeetSessionTime(params: {
  firstMeetDate: string;
  firstMeetSession: string;
  locationId?: string | null;
  areaId?: string | null;
}) {
  const targetDateStr = params.firstMeetDate.slice(0, 10);
  const wib = getWibNow();

  if (targetDateStr < wib.dateStr) {
    throw new AppError(400, 'Tanggal mulai les pertama tidak boleh sebelum hari ini.');
  }
  if (targetDateStr !== wib.dateStr) return;

  const meetDate = new Date(`${targetDateStr}T00:00:00+07:00`);
  const dayOfWeek = DAYS_ID[meetDate.getDay()] || 'Senin';

  let locIds: string[] = params.locationId ? [params.locationId] : [];
  if (!params.locationId && params.areaId) {
    const locs = await prisma.location.findMany({
      where: { areaId: params.areaId },
      select: { id: true },
    });
    locIds = locs.map((l) => l.id);
  }

  const sessionRecord =
    (locIds.length > 0
      ? await prisma.sessionTime.findFirst({
          where: { dayOfWeek, sessionName: params.firstMeetSession, locationId: { in: locIds } },
        })
      : null) ??
    (await prisma.sessionTime.findFirst({
      where: { dayOfWeek, sessionName: params.firstMeetSession, locationId: null },
    }));

  const startMinutes = parseStartMinutes(sessionRecord?.startTime);
  if (startMinutes !== null && wib.minutes >= startMinutes) {
    throw new AppError(
      400,
      `Sesi ${params.firstMeetSession} (${sessionRecord?.startTime}) pada hari ini sudah terlewat. Silakan pilih sesi lain atau tanggal mulai les mulai besok.`,
    );
  }
}
