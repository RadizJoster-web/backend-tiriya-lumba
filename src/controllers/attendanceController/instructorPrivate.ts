import { Request, Response, NextFunction } from 'express';
import {
  getInstructorPrivateStudentsService,
  submitInstructorPrivateAttendanceService,
} from '../../services/attendanceService/instructorPrivateAttendance';

export const getInstructorPrivateController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = await getInstructorPrivateStudentsService(req.user!.userId);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

export const submitInstructorPrivateController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = await submitInstructorPrivateAttendanceService(
      req.user!.userId,
      req.body,
    );
    res.status(201).json({
      success: true,
      message: 'Absensi murid privat berhasil dicatat.',
      data,
    });
  } catch (err) {
    next(err);
  }
};
