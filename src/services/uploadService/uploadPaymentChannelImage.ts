import { uploadToR2 } from '../../utils/r2Storage';
import type { MulterFilesMap } from './uploadLocationImage';

export const processPaymentChannelImageUpload = async (
  files?: MulterFilesMap | Express.Multer.File[],
) => {
  const map = files as MulterFilesMap | undefined;
  const imageFile = map?.image?.[0] || map?.qrImage?.[0];
  const qrImageUrl = imageFile
    ? await uploadToR2(imageFile, 'payment-channels')
    : null;
  return { qrImageUrl };
};
