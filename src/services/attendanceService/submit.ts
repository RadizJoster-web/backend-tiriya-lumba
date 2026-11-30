import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/appError';
import {
  AttendanceRowInput,
  CurrentUserPayload,
  processAttendanceRecord,
} from './submitRowHelper';
import { evaluateSessionWindow, getWibNow } from './attendanceHelper';
import { runTransactionWithRetry } from '../../utils/prismaTransaction';

export { AttendanceRowInput, CurrentUserPayload };

interface SubmittableRow extends AttendanceRowInput {
  hari?: string;
  sesi?: string;
}

export const submitAttendanceService = async (
  body: unknown,
  currentUser?: CurrentUserPayload,
) => {
  const rows = (Array.isArray(body) ? body : [body]) as SubmittableRow[];

  if (!rows || rows.length === 0 || !rows[0]) {
    throw new AppError(400, 'Data absensi kosong.');
  }

  let managerLocationName: string | undefined;
  if (currentUser?.role === 'POOL_MANAGER') {
    if (!currentUser.locationId) {
      throw new AppError(
        403,
        'Akses ditolak: Akun manajer tidak terikat ke lokasi kolam.',
      );
    }

    const loc = await prisma.location.findUnique({
      where: { id: currentUser.locationId },
      select: { name: true },
    });

    if (!loc) {
      throw new AppError(404, 'Lokasi kolam pengelola tidak ditemukan.');
    }
    managerLocationName = loc.name;
  }

  const wibNow = getWibNow();
  const [sessionTimes, allLocations] = await Promise.all([
    prisma.sessionTime.findMany({
      select: {
        dayOfWeek: true,
        sessionName: true,
        startTime: true,
        endTime: true,
        locationId: true,
      },
    }),
    prisma.location.findMany({ select: { id: true, name: true } }),
  ]);

  const locIdByName = new Map(allLocations.map((l) => [l.name, l.id]));
  const activeRows = rows.filter((r) => {
    if (!r.hari || !r.sesi) return false;
    const locId = locIdByName.get(managerLocationName || r.lokasi || '') ?? null;
    const win = evaluateSessionWindow(r.hari, r.sesi, locId, sessionTimes, wibNow);
    return win.canAttend;
  });

  if (activeRows.length === 0) {
    throw new AppError(
      400,
      'Belum waktunya absen. Presensi hanya dapat dilakukan saat hari dan jam sesi kelas sedang berlangsung.',
    );
  }

  const now = new Date();
  const startOfToday = new Date(`${wibNow.todayDateStr}T00:00:00.000+07:00`);
  const endOfToday = new Date(`${wibNow.todayDateStr}T23:59:59.999+07:00`);

  await runTransactionWithRetry(async (tx) => {
    for (const row of activeRows) {
      await processAttendanceRecord(
        tx,
        row,
        currentUser,
        managerLocationName,
        now,
        startOfToday,
        endOfToday,
      );
    }
  });

  return true;
};
