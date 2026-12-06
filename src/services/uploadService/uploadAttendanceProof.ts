import { uploadToR2 } from '../../utils/r2Storage';

export interface MulterFilesMap {
  [fieldname: string]: Express.Multer.File[];
}

export const processAttendanceProofUpload = async (
  files?: MulterFilesMap | Express.Multer.File[],
) => {
  const map = files as MulterFilesMap | undefined;
  const imageFile = map?.proof?.[0] || map?.image?.[0];
  const proofImageUrl = imageFile
    ? await uploadToR2(imageFile, 'attendances')
    : null;
  return { proofImageUrl };
};
