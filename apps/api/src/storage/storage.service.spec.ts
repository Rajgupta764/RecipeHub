import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StorageService } from './storage.service.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

describe('StorageService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('saves to local uploads and removes the file when Cloudinary is not configured', async () => {
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', '');
    vi.stubEnv('CLOUDINARY_API_KEY', '');
    vi.stubEnv('CLOUDINARY_API_SECRET', '');
    const storage = new StorageService();

    const url = await storage.saveImage({ buffer: PNG, mimetype: 'image/png' }, 'covers', 'test');

    expect(url).toMatch(/^\/uploads\/covers\/test-.+\.png$/);
    const filePath = resolve(process.cwd(), url.replace(/^\/+/, ''));
    expect(existsSync(filePath)).toBe(true);

    await storage.removeImage(url);
    expect(existsSync(filePath)).toBe(false);
  });

  it('removes local files referenced by an absolute API URL', async () => {
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', '');
    vi.stubEnv('CLOUDINARY_API_KEY', '');
    vi.stubEnv('CLOUDINARY_API_SECRET', '');
    const storage = new StorageService();

    const url = await storage.saveImage({ buffer: PNG, mimetype: 'image/png' }, 'avatars', 'abs');
    const filePath = resolve(process.cwd(), url.replace(/^\/+/, ''));

    await storage.removeImage(`https://recipehub-api.example.com${url}`);
    expect(existsSync(filePath)).toBe(false);
  });

  it('rejects empty or unsupported image uploads', async () => {
    const storage = new StorageService();
    await expect(
      storage.saveImage({ buffer: Buffer.alloc(0), mimetype: 'image/png' }, 'covers', 'x'),
    ).rejects.toThrow('File is required');
    await expect(
      storage.saveImage({ buffer: PNG, mimetype: 'image/gif' }, 'covers', 'x'),
    ).rejects.toThrow('Only jpeg, png or webp images are allowed');
  });

  it('uploads to Cloudinary when credentials are configured and deletes our assets', async () => {
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'demo');
    vi.stubEnv('CLOUDINARY_API_KEY', 'key');
    vi.stubEnv('CLOUDINARY_API_SECRET', 'secret');
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/recipehub/covers/cover-abc.png',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ result: 'ok' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    const storage = new StorageService();

    const url = await storage.saveImage(
      { buffer: PNG, mimetype: 'image/png' },
      'covers',
      'cover',
    );
    expect(url).toBe(
      'https://res.cloudinary.com/demo/image/upload/v1/recipehub/covers/cover-abc.png',
    );
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'https://api.cloudinary.com/v1_1/demo/image/upload',
    );

    await storage.removeImage(url);
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      'https://api.cloudinary.com/v1_1/demo/image/destroy',
    );
    const destroyBody = fetchMock.mock.calls[1]?.[1]?.body as URLSearchParams;
    expect(destroyBody.get('public_id')).toBe('recipehub/covers/cover-abc');
    expect(destroyBody.get('signature')).toMatch(/^[a-f0-9]{40}$/);
  });

  it('throws a bad gateway error when Cloudinary rejects an upload', async () => {
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'demo');
    vi.stubEnv('CLOUDINARY_API_KEY', 'key');
    vi.stubEnv('CLOUDINARY_API_SECRET', 'secret');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'nope' } }), { status: 401 }),
    );
    const storage = new StorageService();
    await expect(
      storage.saveImage({ buffer: PNG, mimetype: 'image/png' }, 'avatars', 'avatar'),
    ).rejects.toThrow('Image upload failed');
  });

  it('never deletes arbitrary external URLs or paths outside uploads', async () => {
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'demo');
    vi.stubEnv('CLOUDINARY_API_KEY', 'key');
    vi.stubEnv('CLOUDINARY_API_SECRET', 'secret');
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    const storage = new StorageService();

    await storage.removeImage('https://example.com/photo.jpg');
    await storage.removeImage('/uploads/../package.json');

    expect(fetchMock).not.toHaveBeenCalled();
    expect(existsSync(resolve(process.cwd(), 'package.json'))).toBe(true);
  });
});
