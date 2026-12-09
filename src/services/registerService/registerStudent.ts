import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/appError';
import { registerStudentSchema } from './registerSchema';
import { validateStudentCapacityAndClash } from './studentCapacityGuard';
import { validateFirstMeetSessionTime } from './sessionTimeGuard';
import { validatePackageAgeCategory } from './packageAgeGuard';
import { runTransactionWithRetry } from '../../utils/prismaTransaction';

export const registerStudentService = async (userId: string, body: unknown) => {
  const data = registerStudentSchema.parse(body);

  const [existingUser, location, packageData, instructor] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      include: {
        studentProfile: true,
        registrations: {
          where: { type: 'NEW_STUDENT' },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    }),
    prisma.location.findUnique({ where: { id: data.locationId } }),
    prisma.package.findUnique({ where: { id: data.packageId } }),
    prisma.user.findFirst({ where: { id: data.instructorId, role: 'INSTRUCTOR' } }),
  ]);

  if (!existingUser) throw new AppError(404, 'Pengguna tidak ditemukan.');
  if (existingUser.role === 'STUDENT' && (existingUser.studentProfile?.activeSessions ?? 0) > 0) {
    throw new AppError(400, 'Email sudah terdaftar sebagai murid aktif dengan sisa pertemuan yang masih berjalan.');
  }

  const latestStudentReg = existingUser.registrations?.[0];
  if (latestStudentReg && latestStudentReg.status === 'PENDING') {
    throw new AppError(400, 'Pendaftaran Anda sedang diproses dan menunggu verifikasi admin.');
  }

  if (!location) throw new AppError(404, 'Lokasi tidak ditemukan');
  if (!packageData) throw new AppError(404, 'Paket tidak ditemukan');
  if (!instructor) throw new AppError(404, 'Instruktur tidak ditemukan');

  validatePackageAgeCategory(data.birthDate, packageData.ageCategory);

  await validateFirstMeetSessionTime({
    firstMeetDate: data.firstMeetDate,
    firstMeetSession: data.firstMeetSession,
    locationId: data.locationId,
  });

  await validateStudentCapacityAndClash({
    userId,
    instructorId: data.instructorId,
    instructorName: instructor.fullName,
    locationId: data.locationId,
    firstMeetDate: data.firstMeetDate,
    firstMeetSession: data.firstMeetSession,
    packageType: packageData.type,
  });

  let paymentChannelId: string | null = null;
  let paymentChannelName: string | null = null;
  if (data.paymentMethod !== 'CASH') {
    const category = data.paymentMethod === 'QRIS' ? 'DIGITAL' : 'BANK_TRANSFER';
    const channels = await prisma.paymentChannel.findMany({
      where: { category, isActive: true },
      select: { id: true, name: true },
    });
    if (channels.length > 0 && !data.paymentChannelId) {
      throw new AppError(400, 'Silakan pilih media pembayaran terlebih dahulu.');
    }
    if (data.paymentChannelId) {
      const matched = channels.find((c) => c.id === data.paymentChannelId);
      if (!matched) {
        throw new AppError(400, 'Media pembayaran tidak valid atau sudah tidak aktif.');
      }
      paymentChannelId = matched.id;
      paymentChannelName = matched.name;
    }
  }

  const result = await runTransactionWithRetry(async (tx) => {
    const updatedUser = await tx.user.update({
      where: { id: userId },
      data: {
        fullName: data.fullName,
        phone: data.phone,
        profilePictureUrl: data.profilePictureUrl || undefined,
      },
    });

    const studentProfile = await tx.studentProfile.upsert({
      where: { userId },
      create: {
        userId,
        fullName: data.fullName,
        birthPlace: data.birthPlace,
        birthDate: new Date(data.birthDate),
        gender: data.gender,
        address: data.address,
        schoolOrOffice: data.schoolOrOffice,
        tshirtSize: data.tshirtSize,
        activeSessions: 0,
      },
      update: {
        fullName: data.fullName,
        birthPlace: data.birthPlace,
        birthDate: new Date(data.birthDate),
        gender: data.gender,
        address: data.address,
        schoolOrOffice: data.schoolOrOffice,
        tshirtSize: data.tshirtSize,
      },
    });

    const registration = await tx.registration.create({
      data: {
        userId,
        type: 'NEW_STUDENT',
        status: 'PENDING',
        rejectionReason: null,
        packageId: data.packageId,
        locationId: data.locationId,
        instructorId: data.instructorId,
        firstMeetDate: new Date(data.firstMeetDate),
        firstMeetSession: data.firstMeetSession,
        flexibleSchedules: Prisma.JsonNull,
        paymentMethod: data.paymentMethod,
        paymentChannelId,
        paymentChannelName,
        paymentProofUrl: data.paymentProofUrl,
      },
    });

    return { user: updatedUser, studentProfile, registration };
  });

  return {
    registrationId: result.registration.id,
    fullName: result.studentProfile.fullName,
    status: result.registration.status,
  };
};
