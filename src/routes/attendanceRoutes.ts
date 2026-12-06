import { Router } from 'express';
import { authMiddleware, authorize } from '../middlewares/authMiddleware';
import { privateOperational } from '../middlewares/cacheControl';
import {
  getAttendanceTodayController,
  submitAttendanceController,
  getAttendanceHistoryController,
  getMyAttendanceHistoryController,
  getInstructorPrivateController,
  submitInstructorPrivateController,
} from '../controllers/attendanceController';

const router = Router();

// Tier 3: Riwayat absensi murid login
router.get('/my-history', privateOperational, authMiddleware, getMyAttendanceHistoryController);

// Tier 3: Daftar murid privat lokasi apartemen milik pelatih login & submit absen dengan foto
router.get(
  '/instructor-private',
  privateOperational,
  authMiddleware,
  authorize('INSTRUCTOR'),
  getInstructorPrivateController,
);
router.post(
  '/instructor-submit',
  authMiddleware,
  authorize('INSTRUCTOR'),
  submitInstructorPrivateController,
);

// Tier 3: Daftar murid dengan jadwal hari ini (Admin & Pool Manager Scoped)
router.get(
  '/today',
  privateOperational,
  authMiddleware,
  authorize('ADMIN', 'POOL_MANAGER'),
  getAttendanceTodayController,
);

// Tier 3: Riwayat absensi (Admin & Pool Manager Scoped)
router.get(
  '/',
  privateOperational,
  authMiddleware,
  authorize('ADMIN', 'POOL_MANAGER'),
  getAttendanceHistoryController,
);

// Endpoint submit pencatatan absensi
router.post(
  '/',
  authMiddleware,
  authorize('ADMIN', 'POOL_MANAGER'),
  submitAttendanceController,
);

export default router;
