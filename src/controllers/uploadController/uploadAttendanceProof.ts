import { Request, Response, NextFunction } from 'express';
import { processAttendanceProofUpload } from '../../services/uploadService/uploadAttendanceProof';

export const uploadAttendanceProof = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = await processAttendanceProofUpload(req.files as any);
    return res.status(200).json({
      success: true,
      message: 'Upload foto bukti kehadiran berhasil.',
      data,
    });
  } catch (err) {
    next(err);
  }
};
