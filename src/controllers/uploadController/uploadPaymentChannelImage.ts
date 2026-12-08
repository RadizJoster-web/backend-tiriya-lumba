import { Request, Response, NextFunction } from 'express';
import { processPaymentChannelImageUpload } from '../../services/uploadService/uploadPaymentChannelImage';

export const uploadPaymentChannelImage = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = await processPaymentChannelImageUpload(req.files as any);
    return res.status(200).json({
      success: true,
      message: 'Upload gambar QRIS berhasil.',
      data,
    });
  } catch (err) {
    next(err);
  }
};
