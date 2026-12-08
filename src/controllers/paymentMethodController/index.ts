import { Request, Response, NextFunction } from 'express';
import {
  createPaymentMethodService,
  deletePaymentMethodService,
  getAllPaymentMethodsService,
  getPublicPaymentMethodsService,
  updatePaymentMethodService,
} from '../../services/paymentMethodService';

export const getPublicPaymentMethods = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = await getPublicPaymentMethodsService();
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

export const getAllPaymentMethods = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = await getAllPaymentMethodsService();
    return res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

export const createPaymentMethod = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = await createPaymentMethodService(req.body);
    return res.status(201).json({
      success: true,
      message: 'Metode pembayaran berhasil ditambahkan.',
      data,
    });
  } catch (err) {
    next(err);
  }
};

export const updatePaymentMethod = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = await updatePaymentMethodService(req.params, req.body);
    return res.status(200).json({
      success: true,
      message: 'Metode pembayaran berhasil diperbarui.',
      data,
    });
  } catch (err) {
    next(err);
  }
};

export const deletePaymentMethod = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const data = await deletePaymentMethodService(req.params);
    return res.status(200).json({
      success: true,
      message: 'Metode pembayaran berhasil dihapus.',
      data,
    });
  } catch (err) {
    next(err);
  }
};
