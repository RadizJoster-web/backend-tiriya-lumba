import { Router } from 'express';
import { authMiddleware, authorize } from '../middlewares/authMiddleware';
import { noCacheRealtime, privateOperational } from '../middlewares/cacheControl';
import {
  createPaymentMethod,
  deletePaymentMethod,
  getAllPaymentMethods,
  getPublicPaymentMethods,
  updatePaymentMethod,
} from '../controllers/paymentMethodController';

const router = Router();

// Publik (untuk form pendaftaran murid di Landing Page)
router.get('/', noCacheRealtime, getPublicPaymentMethods);

// Khusus Admin Pusat (Manajemen Pembayaran)
router.get('/manage', privateOperational, authMiddleware, authorize('ADMIN'), getAllPaymentMethods);
router.post('/', authMiddleware, authorize('ADMIN'), createPaymentMethod);
router.put('/:id', authMiddleware, authorize('ADMIN'), updatePaymentMethod);
router.delete('/:id', authMiddleware, authorize('ADMIN'), deletePaymentMethod);

export default router;
