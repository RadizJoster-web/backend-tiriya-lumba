import bcrypt from 'bcrypt';
import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/appError';
import { generateAccessToken } from '../../utils/jwt';
import { buildPhoneVariants } from '../../utils/phoneHelper';
import { loginSchema } from './authSchema';

const LOGIN_SELECT = {
  id: true,
  email: true,
  phone: true,
  fullName: true,
  role: true,
  password: true,
  isVerified: true,
  isActive: true,
  locationId: true,
  location: { select: { id: true, name: true } },
  profilePictureUrl: true,
} as const;

export const loginService = async (body: unknown) => {
  const { email: identifier, password } = loginSchema.parse(body);
  const isEmailLogin = identifier.includes('@');
  const invalidCredMsg = isEmailLogin
    ? 'Email atau password yang Anda masukkan salah.'
    : 'No. HP atau password yang Anda masukkan salah.';

  let user = null;
  if (isEmailLogin) {
    user = await prisma.user.findUnique({
      where: { email: identifier },
      select: LOGIN_SELECT,
    });
  } else {
    const candidates = await prisma.user.findMany({
      where: { phone: { in: buildPhoneVariants(identifier) } },
      select: LOGIN_SELECT,
    });
    user =
      candidates.find((c) => c.role === 'POOL_MANAGER' || c.role === 'ADMIN') ??
      candidates[0] ??
      null;
  }

  if (!user) {
    throw new AppError(401, invalidCredMsg);
  }

  if (!user.isVerified) {
    throw new AppError(
      403,
      'Akun Anda belum diverifikasi. Silakan verifikasi kode OTP terlebih dahulu.',
    );
  }

  if (!user.isActive) {
    throw new AppError(
      403,
      'Akun Anda telah dinonaktifkan. Silakan hubungi admin.',
    );
  }

  const isPasswordValid = await bcrypt.compare(password, user.password);
  if (!isPasswordValid) {
    throw new AppError(401, invalidCredMsg);
  }

  const tokenPayload = {
    userId: user.id,
    email: user.email,
    role: user.role,
    ...(user.role === 'POOL_MANAGER' ? { locationId: user.locationId } : {}),
  };

  const accessToken = generateAccessToken(tokenPayload);

  const userResponse = {
    userId: user.id,
    email: user.email,
    phone: user.phone ?? null,
    fullName: user.fullName,
    role: user.role,
    profilePictureUrl: user.profilePictureUrl ?? null,
    ...(user.role === 'POOL_MANAGER'
      ? {
          locationId: user.locationId,
          locationName: user.location?.name ?? null,
        }
      : {}),
  };

  return {
    accessToken,
    user: userResponse,
  };
};
