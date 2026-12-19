import { NextFunction, Request, Response } from 'express';
import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/appError';

export const getMe = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      throw new AppError(401, 'Sesi autentikasi tidak ditemukan.');
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        profilePictureUrl: true,
        location: { select: { name: true } },
      },
    });

    if (!user) {
      throw new AppError(404, 'Data pengguna tidak ditemukan.');
    }

    return res.status(200).json({
      success: true,
      data: {
        userId: user.id,
        nama: user.fullName,
        email: user.email,
        phone: user.phone ?? undefined,
        role: user.role,
        lokasi: user.location?.name ?? undefined,
        avatarUrl: user.profilePictureUrl ?? undefined,
      },
    });
  } catch (err) {
    next(err);
  }
};
