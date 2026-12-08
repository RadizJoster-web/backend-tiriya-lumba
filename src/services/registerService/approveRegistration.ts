import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/appError';
import { CurrentUserPayload } from './get';
import { revalidateVercelTags } from '../../utils/revalidateWebhook';
import { validateStudentCapacityAndClash } from './studentCapacityGuard';
import { ATLIT_TOTAL_SESSIONS, isAtlitPackageType } from './atlitPackageGuard';
import { runTransactionWithRetry } from '../../utils/prismaTransaction';

export const approveRegistrationService = async (
  id: string,
  currentUser: CurrentUserPayload,
) => {
  const registration = await prisma.registration.findUnique({
    where: { id },
    include: { user: true },
  });

  if (!registration) throw new AppError(404, 'Data pendaftaran tidak ditemukan.');
  if (registration.status !== 'PENDING') {
    throw new AppError(400, `Pendaftaran sudah dalam status ${registration.status}.`);
  }
  if (
    currentUser.role === 'POOL_MANAGER' &&
    currentUser.locationId &&
    registration.locationId !== currentUser.locationId
  ) {
    throw new AppError(403, 'Akses ditolak. Anda hanya dapat menyetujui pendaftaran di lokasi kolam Anda.');
  }

  if (registration.type === 'NEW_STUDENT') {
    if (
      !registration.instructorId || !registration.locationId ||
      !registration.firstMeetDate || !registration.firstMeetSession || !registration.packageId
    ) {
      throw new AppError(400, 'Data pendaftaran murid tidak lengkap untuk diverifikasi.');
    }

    const [pkg, instructor] = await Promise.all([
      prisma.package.findUnique({ where: { id: registration.packageId } }),
      prisma.user.findFirst({
        where: { id: registration.instructorId, role: 'INSTRUCTOR' },
      }),
    ]);

    if (!pkg) throw new AppError(404, 'Paket tidak ditemukan.');
    if (!instructor) throw new AppError(404, 'Instruktur tidak ditemukan.');

    const flexList = Array.isArray(registration.flexibleSchedules)
      ? (registration.flexibleSchedules as Array<{ date?: string; sessionName?: string }>)
      : [];
    const slotsToCheck =
      isAtlitPackageType(pkg.type) && flexList.length >= 2 && flexList[0]?.date && flexList[1]?.date
        ? [
            { date: flexList[0].date.slice(0, 10), sessionName: flexList[0].sessionName || registration.firstMeetSession },
            { date: flexList[1].date.slice(0, 10), sessionName: flexList[1].sessionName || registration.firstMeetSession },
          ]
        : [
            {
              date: registration.firstMeetDate.toISOString().slice(0, 10),
              sessionName: registration.firstMeetSession,
            },
          ];

    for (const slot of slotsToCheck) {
      await validateStudentCapacityAndClash({
        userId: registration.userId,
        instructorId: registration.instructorId,
        instructorName: instructor.fullName,
        locationId: registration.locationId,
        firstMeetDate: slot.date,
        firstMeetSession: slot.sessionName,
        packageType: pkg.type,
      });
    }
  }

  await runTransactionWithRetry(async (tx) => {
    await tx.registration.update({
      where: { id },
      data: {
        status: 'APPROVED',
        rejectionReason: null,
      },
    });

    if (registration.type === 'NEW_INSTRUCTOR') {
      await tx.user.update({
        where: { id: registration.userId },
        data: {
          role: 'INSTRUCTOR',
          isActive: true,
        },
      });
    } else if (registration.type === 'NEW_STUDENT') {
      await tx.user.update({
        where: { id: registration.userId },
        data: {
          role: 'STUDENT',
          isActive: true,
        },
      });

      let sessionCountToAdd = 4;
      if (registration.packageId) {
        const pkg = await tx.package.findUnique({
          where: { id: registration.packageId },
          select: { sessionCount: true, type: true },
        });
        if (isAtlitPackageType(pkg?.type)) {
          sessionCountToAdd = ATLIT_TOTAL_SESSIONS;
        } else if (pkg?.sessionCount && pkg.sessionCount > 0) {
          sessionCountToAdd = pkg.sessionCount;
        }
      }

      const studentProfile = await tx.studentProfile.findUnique({
        where: { userId: registration.userId },
      });

      if (studentProfile) {
        await tx.studentProfile.update({
          where: { userId: registration.userId },
          data: {
            activeSessions: (studentProfile.activeSessions || 0) + sessionCountToAdd,
          },
        });
      }
    }
  });

  // Purge CDN cache stats di latar belakang karena jumlah murid/guru bertambah
  await revalidateVercelTags(['stats']);

  return {
    registrationId: registration.id,
    type: registration.type,
    status: 'APPROVED',
  };
};
