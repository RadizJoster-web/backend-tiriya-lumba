import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/appError';
import { paymentChannelIdSchema, paymentChannelPayloadSchema } from './schema';

export const getPublicPaymentMethodsService = async () => {
  return prisma.paymentChannel.findMany({
    where: { isActive: true },
    orderBy: [{ category: 'asc' }, { createdAt: 'asc' }],
  });
};

export const getAllPaymentMethodsService = async () => {
  return prisma.paymentChannel.findMany({
    orderBy: [{ category: 'asc' }, { createdAt: 'desc' }],
  });
};

export const createPaymentMethodService = async (body: unknown) => {
  const data = paymentChannelPayloadSchema.parse(body);
  return prisma.paymentChannel.create({
    data: {
      category: data.category,
      name: data.name,
      accountNumber: data.accountNumber || null,
      accountHolder: data.accountHolder || null,
      qrImageUrl: data.qrImageUrl || null,
      instructions: data.instructions || null,
      isActive: data.isActive ?? true,
    },
  });
};

export const updatePaymentMethodService = async (params: unknown, body: unknown) => {
  const { id } = paymentChannelIdSchema.parse(params);
  const existing = await prisma.paymentChannel.findUnique({ where: { id } });
  if (!existing) throw new AppError(404, 'Metode pembayaran tidak ditemukan.');

  const data = paymentChannelPayloadSchema.parse(body);
  return prisma.paymentChannel.update({
    where: { id },
    data: {
      category: data.category,
      name: data.name,
      accountNumber: data.accountNumber || null,
      accountHolder: data.accountHolder || null,
      qrImageUrl: data.qrImageUrl || null,
      instructions: data.instructions || null,
      ...(typeof data.isActive === 'boolean' ? { isActive: data.isActive } : {}),
    },
  });
};

export const deletePaymentMethodService = async (params: unknown) => {
  const { id } = paymentChannelIdSchema.parse(params);
  const existing = await prisma.paymentChannel.findUnique({ where: { id } });
  if (!existing) throw new AppError(404, 'Metode pembayaran tidak ditemukan.');

  await prisma.paymentChannel.delete({ where: { id } });
  return { id };
};
