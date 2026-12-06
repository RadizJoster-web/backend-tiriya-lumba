import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/appError';
import { runTransactionWithRetry } from '../../utils/prismaTransaction';
import { DAYS_ID, getWibNow } from './attendanceHelper';

export const getInstructorPrivateStudentsService = async (instructorId: string) => {
  const wibNow = getWibNow();
  const [regs, todayAtts] = await Promise.all([
    prisma.registration.findMany({
      where: {
        instructorId,
        isCustomLocation: true,
        status: 'APPROVED',
        type: { in: ['NEW_STUDENT', 'RENEWAL'] },
      },
      include: {
        user: { select: { id: true, fullName: true, phone: true, studentProfile: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.attendance.findMany({
      where: {
        instructorId,
        date: {
          gte: new Date(`${wibNow.todayDateStr}T00:00:00.000+07:00`),
          lte: new Date(`${wibNow.todayDateStr}T23:59:59.999+07:00`),
        },
      },
    }),
  ]);

  const attMap = new Map(todayAtts.map((a) => [`${a.role}|${a.name}`, a]));

  return regs
    .filter((r) => (r.user?.studentProfile?.activeSessions ?? 0) > 0)
    .map((r) => {
      const studentName = r.user?.studentProfile?.fullName || r.user?.fullName || 'Murid';
      const todayRec = attMap.get(`Murid|${studentName}`);
      const meetDay = r.firstMeetDate ? DAYS_ID[new Date(r.firstMeetDate).getDay()] : '-';
      return {
        registrationId: r.id,
        studentUserId: r.userId,
        studentName,
        phone: r.user?.phone ?? '-',
        customLocationName: r.customLocationName ?? 'Lokasi Apartemen',
        dayOfWeek: meetDay,
        sessionName: r.firstMeetSession ?? 'Sesi 1',
        activeSessions: r.user?.studentProfile?.activeSessions ?? 0,
        todayAttended: todayRec?.status === 'Hadir',
        todayProofUrl: todayRec?.proofImageUrl ?? null,
      };
    });
};

export const submitInstructorPrivateAttendanceService = async (
  instructorId: string,
  body: unknown,
) => {
  const payload = body as {
    studentUserId?: string;
    proofImageUrl?: string;
    status?: string;
  };

  if (!payload?.studentUserId) {
    throw new AppError(400, 'ID murid wajib disertakan.');
  }
  if (!payload?.proofImageUrl?.trim()) {
    throw new AppError(400, 'Foto bukti lokasi apartemen wajib diunggah.');
  }

  const status = payload.status === 'Tidak Hadir' ? 'Tidak Hadir' : 'Hadir';
  const wibNow = getWibNow();

  const [reg, instructor] = await Promise.all([
    prisma.registration.findFirst({
      where: {
        userId: payload.studentUserId,
        instructorId,
        isCustomLocation: true,
        status: 'APPROVED',
      },
      include: {
        user: { select: { fullName: true, studentProfile: true } },
      },
    }),
    prisma.user.findUnique({ where: { id: instructorId }, select: { fullName: true } }),
  ]);

  if (!reg || !reg.user?.studentProfile) {
    throw new AppError(404, 'Data murid privat lokasi apartemen tidak ditemukan untuk Anda.');
  }

  const studentProfile = reg.user.studentProfile;
  const studentName = studentProfile.fullName || reg.user.fullName;
  const locationLabel = `Lokasi Privat: ${reg.customLocationName || 'Lokasi Mandiri'}`;
  const now = new Date();
  const startOfToday = new Date(`${wibNow.todayDateStr}T00:00:00.000+07:00`);
  const endOfToday = new Date(`${wibNow.todayDateStr}T23:59:59.999+07:00`);

  await runTransactionWithRetry(async (tx) => {
    const existing = await tx.attendance.findFirst({
      where: {
        studentProfileId: studentProfile.id,
        date: { gte: startOfToday, lte: endOfToday },
      },
    });

    if (existing) {
      throw new AppError(400, `Absensi hari ini untuk ${studentName} sudah tercatat.`);
    }

    if (status === 'Hadir' && studentProfile.activeSessions > 0) {
      await tx.studentProfile.update({
        where: { id: studentProfile.id },
        data: { activeSessions: { decrement: 1 } },
      });
    }

    await tx.attendance.create({
      data: {
        studentProfileId: studentProfile.id,
        instructorId,
        role: 'Murid',
        name: studentName,
        locationName: locationLabel,
        status,
        proofImageUrl: payload.proofImageUrl,
        date: now,
      },
    });

    await tx.attendance.create({
      data: {
        instructorId,
        role: 'Pelatih',
        name: instructor?.fullName || 'Pelatih',
        locationName: locationLabel,
        status,
        proofImageUrl: payload.proofImageUrl,
        date: now,
      },
    });
  });

  return { studentName, status, proofImageUrl: payload.proofImageUrl };
};
