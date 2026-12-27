import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { BadGatewayException, BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ALLOWED_IMAGE_TYPES } from './image-upload.js';

export type ImageFolder = 'avatars' | 'covers' | 'attempts' | 'kitchens' | 'dishes';

interface UploadFile {
  buffer: Buffer;
  mimetype: string;
}

interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);

  private cloudinaryConfig(): CloudinaryConfig | null {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
    if (!cloudName || !apiKey || !apiSecret) return null;
    return { cloudName, apiKey, apiSecret };
  }

  /** Uses Cloudinary when configured; otherwise persists under local /uploads. */
  async saveImage(file: UploadFile, folder: ImageFolder, prefix: string): Promise<string> {
    if (!file?.buffer?.length) throw new BadRequestException('File is required');
    const ext = ALLOWED_IMAGE_TYPES[file.mimetype];
    if (!ext) throw new BadRequestException('Only jpeg, png or webp images are allowed');
    const cloud = this.cloudinaryConfig();
    if (cloud) return this.uploadToCloudinary(file, folder, prefix, ext, cloud);
    return this.saveLocal(file, folder, prefix, ext);
  }

  private saveLocal(
    file: UploadFile,
    folder: ImageFolder,
    prefix: string,
    ext: string,
  ): string {
    const dir = resolve(process.cwd(), 'uploads', folder);
    mkdirSync(dir, { recursive: true });
    const filename = `${prefix}-${randomUUID()}${ext}`;
    writeFileSync(resolve(dir, filename), file.buffer);
    return `/uploads/${folder}/${filename}`;
  }

  private async uploadToCloudinary(
    file: UploadFile,
    folder: ImageFolder,
    prefix: string,
    ext: string,
    cloud: CloudinaryConfig,
  ): Promise<string> {
    const timestamp = Math.floor(Date.now() / 1000);
    const cloudFolder = `recipehub/${folder}`;
    const publicId = `${prefix}-${randomUUID()}`;
    const signature = this.sign(
      { folder: cloudFolder, public_id: publicId, timestamp },
      cloud.apiSecret,
    );

    const form = new FormData();
    form.append(
      'file',
      new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }),
      `${publicId}${ext}`,
    );
    form.append('api_key', cloud.apiKey);
    form.append('timestamp', String(timestamp));
    form.append('folder', cloudFolder);
    form.append('public_id', publicId);
    form.append('signature', signature);

    let response: Response;
    try {
      response = await fetch(`https://api.cloudinary.com/v1_1/${cloud.cloudName}/image/upload`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      this.logger.error(`Cloudinary upload request failed: ${String(error)}`);
      throw new BadGatewayException('Image upload failed');
    }
    const payload = (await response.json().catch(() => ({}))) as {
      secure_url?: string;
      error?: { message?: string };
    };
    if (!response.ok || !payload.secure_url) {
      this.logger.error(
        `Cloudinary upload rejected (${response.status}): ${payload.error?.message ?? 'unknown error'}`,
      );
      throw new BadGatewayException('Image upload failed');
    }
    return payload.secure_url;
  }

  /** Best-effort cleanup for both local uploads and our Cloudinary assets. */
  async removeImage(url: string | null | undefined): Promise<void> {
    if (!url) return;
    const localPath = this.localUploadPath(url);
    if (localPath) {
      this.removeLocal(localPath);
      return;
    }
    const cloud = this.cloudinaryConfig();
    if (!cloud) return;
    const publicId = this.cloudinaryPublicId(url, cloud.cloudName);
    if (!publicId) return;

    try {
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = this.sign({ public_id: publicId, timestamp }, cloud.apiSecret);
      const body = new URLSearchParams({
        api_key: cloud.apiKey,
        timestamp: String(timestamp),
        public_id: publicId,
        signature,
      });
      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${cloud.cloudName}/image/destroy`,
        {
          method: 'POST',
          body,
          signal: AbortSignal.timeout(10_000),
        },
      );
      if (!response.ok) {
        this.logger.warn(`Cloudinary delete returned ${response.status} for ${publicId}`);
      }
    } catch (error) {
      this.logger.warn(`Cloudinary delete failed for ${publicId}: ${String(error)}`);
    }
  }

  private localUploadPath(url: string): string | null {
    if (url.startsWith('/uploads/')) return url;
    try {
      const parsed = new URL(url);
      return parsed.pathname.startsWith('/uploads/') ? parsed.pathname : null;
    } catch {
      return null;
    }
  }

  private removeLocal(url: string): void {
    const uploadsRoot = resolve(process.cwd(), 'uploads');
    const filePath = resolve(process.cwd(), url.replace(/^\/+/, ''));
    if (!filePath.startsWith(`${uploadsRoot}${sep}`)) return;
    if (!existsSync(filePath)) return;
    try {
      unlinkSync(filePath);
    } catch {
      // best effort: a stale file is harmless
    }
  }

  private cloudinaryPublicId(url: string, cloudName: string): string | null {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return null;
    }
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'res.cloudinary.com') return null;
    const prefix = `/${cloudName}/image/upload/`;
    if (!parsed.pathname.startsWith(prefix)) return null;
    const withoutVersion = parsed.pathname.slice(prefix.length).replace(/^v\d+\//, '');
    if (!withoutVersion.startsWith('recipehub/')) return null;
    const extension = extname(withoutVersion);
    return extension ? withoutVersion.slice(0, -extension.length) : withoutVersion;
  }

  private sign(params: Record<string, string | number>, apiSecret: string): string {
    const payload = Object.keys(params)
      .sort()
      .map((key) => `${key}=${params[key]}`)
      .join('&');
    return createHash('sha1').update(`${payload}${apiSecret}`).digest('hex');
  }
}
