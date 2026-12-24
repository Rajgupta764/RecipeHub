import { BadRequestException } from '@nestjs/common';
import { memoryStorage } from 'multer';

export const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export const IMAGE_UPLOAD_OPTIONS = {
  storage: memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (
    _req: unknown,
    file: { mimetype: string },
    cb: (error: Error | null, acceptFile: boolean) => void,
  ) => {
    if (!ALLOWED_IMAGE_TYPES[file.mimetype]) {
      cb(new BadRequestException('Only jpeg, png or webp images are allowed'), false);
      return;
    }
    cb(null, true);
  },
};
