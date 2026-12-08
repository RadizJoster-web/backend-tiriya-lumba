import { z } from 'zod';

const basePaymentChannelSchema = z.object({
  category: z.enum(['DIGITAL', 'BANK_TRANSFER'], {
    message: 'Kategori harus DIGITAL atau BANK_TRANSFER',
  }),
  name: z
    .string({ message: 'Nama media pembayaran wajib diisi' })
    .trim()
    .min(2, 'Nama minimal 2 karakter')
    .max(80, 'Nama maksimal 80 karakter'),
  accountNumber: z.string().trim().max(80).optional().nullable(),
  accountHolder: z.string().trim().max(100).optional().nullable(),
  qrImageUrl: z.string().trim().max(255).optional().nullable(),
  instructions: z.string().trim().max(500).optional().nullable(),
  isActive: z.boolean().optional(),
});

export const paymentChannelPayloadSchema = basePaymentChannelSchema.superRefine(
  (data, ctx) => {
    if (data.category === 'BANK_TRANSFER') {
      if (!data.accountNumber) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['accountNumber'],
          message: 'Nomor rekening wajib diisi untuk Transfer Bank.',
        });
      }
      if (!data.accountHolder) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['accountHolder'],
          message: 'Nama pemilik rekening wajib diisi untuk Transfer Bank.',
        });
      }
    } else if (data.category === 'DIGITAL') {
      if (!data.qrImageUrl && !data.accountNumber) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['qrImageUrl'],
          message: 'Uang Digital wajib menyertakan gambar QRIS atau nomor akun e-wallet.',
        });
      }
    }
  },
);

export const paymentChannelIdSchema = z.object({
  id: z.string().uuid({ message: 'Format ID tidak valid' }),
});
