import bcrypt from 'bcrypt';
import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/appError';
import { buildPhoneVariants, normalizePhone } from '../../utils/phoneHelper';
import {
  paramIdSchema,
  updatePoolManagerSchema,
  userSelectWithoutPassword,
} from './poolManagerSchema';

export const updatePoolManagerService = async (
  params: unknown,
  body: unknown,
) => {
  const { id } = paramIdSchema.parse(params);
  const validatedData = updatePoolManagerSchema.parse(body);

  const currentManager = await prisma.user.findFirst({
    where: { id, role: 'POOL_MANAGER' },
  });

  if (!currentManager) {
    throw new AppError(404, 'Pengelola kolam renang tidak ditemukan.');
  }

  const updatePayload: Record<string, unknown> = {};

  if (validatedData.phone !== undefined) {
    const normalizedPhone = normalizePhone(validatedData.phone);
    const duplicatePhone = await prisma.user.findFirst({
      where: {
        id: { not: id },
        phone: { in: buildPhoneVariants(normalizedPhone) },
        role: { in: ['POOL_MANAGER', 'ADMIN'] },
      },
    });
    if (duplicatePhone) {
      throw new AppError(400, 'No. HP sudah digunakan oleh akun pengelola/admin lain.');
    }
    updatePayload.phone = normalizedPhone;
  }

  if (validatedData.locationId) {
    const locationExists = await prisma.location.findUnique({
      where: { id: validatedData.locationId },
    });
    if (!locationExists) {
      throw new AppError(404, 'Lokasi kolam renang tujuan tidak ditemukan.');
    }
    updatePayload.locationId = validatedData.locationId;
  }

  if (validatedData.fullName !== undefined) updatePayload.fullName = validatedData.fullName;
  if (validatedData.profilePictureUrl !== undefined) {
    updatePayload.profilePictureUrl = validatedData.profilePictureUrl || null;
  }
  if (validatedData.isActive !== undefined) updatePayload.isActive = validatedData.isActive;

  if (validatedData.password) {
    updatePayload.password = await bcrypt.hash(validatedData.password, 10);
  }

  return prisma.user.update({
    where: { id },
    data: updatePayload,
    select: userSelectWithoutPassword,
  });
};
