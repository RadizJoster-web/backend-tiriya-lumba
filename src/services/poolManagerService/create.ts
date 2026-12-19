import bcrypt from 'bcrypt';
import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/appError';
import { buildPhoneVariants, normalizePhone } from '../../utils/phoneHelper';
import {
  createPoolManagerSchema,
  userSelectWithoutPassword,
} from './poolManagerSchema';

export const createPoolManagerService = async (body: unknown) => {
  const validatedData = createPoolManagerSchema.parse(body);
  const normalizedPhone = normalizePhone(validatedData.phone);

  const existingPhone = await prisma.user.findFirst({
    where: {
      phone: { in: buildPhoneVariants(normalizedPhone) },
      role: { in: ['POOL_MANAGER', 'ADMIN'] },
    },
  });

  if (existingPhone) {
    throw new AppError(400, 'No. HP sudah terdaftar pada akun pengelola/admin lain.');
  }

  const locationExists = await prisma.location.findUnique({
    where: { id: validatedData.locationId },
  });

  if (!locationExists) {
    throw new AppError(404, 'Lokasi kolam renang tidak ditemukan.');
  }

  const hashedPassword = await bcrypt.hash(validatedData.password, 10);
  const generatedEmail = `pm.${normalizedPhone}.${Date.now()}@internal.tiryalumba.local`;

  return prisma.user.create({
    data: {
      fullName: validatedData.fullName,
      email: generatedEmail,
      password: hashedPassword,
      phone: normalizedPhone,
      profilePictureUrl: validatedData.profilePictureUrl || null,
      role: 'POOL_MANAGER',
      locationId: validatedData.locationId,
      isVerified: true,
      isActive: validatedData.isActive,
    },
    select: userSelectWithoutPassword,
  });
};
