import { Router } from 'express';
import { authMiddleware } from '../middlewares/authMiddleware';
import { authRateLimit } from '../middlewares/rateLimiter';

import { register } from '../controllers/authController/register';
import { verifyOtp } from '../controllers/authController/verifyOtp';
import { login } from '../controllers/authController/login';
import { logout } from '../controllers/authController/logout';
import { forgotPassword } from '../controllers/authController/forgotPassword';
import { resetPassword } from '../controllers/authController/resetPassword';
import { getMe } from '../controllers/authController/me';

const router = Router();

router.post('/register', authRateLimit, register);
router.post('/verify-otp', authRateLimit, verifyOtp);
router.post('/login', authRateLimit, login);
router.post('/logout', logout);
router.post('/forgot-password', authRateLimit, forgotPassword);
router.post('/reset-password', authRateLimit, resetPassword);
router.get('/me', authMiddleware, getMe);

export default router;
