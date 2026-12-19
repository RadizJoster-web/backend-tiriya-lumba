import { z } from 'zod';

export const createPoolManagerSchema = z.object({
  fullName: z
    .string({ message: 'Nama lengkap wajib diisi' })
    .trim()
    .min(2, { message: 'Nama lengkap minimal 2 karakter' }),
  password: z
    .string({ message: 'Password wajib diisi' })
    .min(6, { message: 'Password minimal 6 karakter' }),
  phone: z
    .string({ message: 'No. HP wajib diisi' })
    .trim()
    .min(8, { message: 'No. HP minimal 8 digit' })
    .max(16, { message: 'No. HP maksimal 16 digit' }),
  locationId: z
    .string({ message: 'Lokasi kolam wajib diisi' })
    .uuid({ message: 'Format Location ID harus berupa UUID' }),
  profilePictureUrl: z.string().max(500).optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

export const updatePoolManagerSchema = createPoolManagerSchema.partial();

export const paramIdSchema = z.object({
  id: z.string().uuid({ message: 'Format ID Pool Manager tidak valid' }),
});

export const userSelectWithoutPassword = {
  id: true,
  fullName: true,
  phone: true,
  profilePictureUrl: true,
  role: true,
  isVerified: true,
  isActive: true,
  locationId: true,
  location: {
    select: {
      name: true,
      area: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  },
};

export type CreatePoolManagerInput = z.infer<typeof createPoolManagerSchema>;
export type UpdatePoolManagerInput = z.infer<typeof updatePoolManagerSchema>;
