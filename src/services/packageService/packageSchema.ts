import { z } from 'zod';

export const createPackageSchema = z.object({
  locationId: z.string().min(1, { message: 'Kolam tidak boleh kosong' }),
  type: z.enum(['Reguler', 'Privat'], {
    message: 'Tipe paket hanya mendukung Reguler atau Privat',
  }),
  ageCategory: z.enum(['ALL', 'ANAK', 'DEWASA']).default('ALL').optional(),
  price: z.number().min(1, { message: 'Harga tidak boleh kosong' }),
  registrationFee: z
    .number()
    .min(0, { message: 'Biaya pendaftaran tidak boleh negatif' })
    .default(100000)
    .optional(),
  sessionCount: z
    .number()
    .int({ message: 'Jumlah sesi harus berupa bilangan bulat' })
    .min(1, { message: 'Minimal 1 pertemuan' })
    .max(16, { message: 'Maksimal 16 pertemuan' })
    .default(4)
    .optional(),
  description: z.string().trim().max(500).optional().nullable(),
});

export const packageIdParamSchema = z.object({
  id: z.string().uuid({ message: 'Format ID lokasi tidak valid' }),
});

export const updatePackageSchema = createPackageSchema.partial();

export type CreatePackageInput = z.infer<typeof createPackageSchema>;
export type UpdatePackageInput = z.infer<typeof updatePackageSchema>;
