import { ConflictException } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CredentialsService } from './credentials.service.js';
import type { UsersRepository } from '../users/users.repository.js';
import type { RegisterDto } from './dto/register.dto.js';

const dto: RegisterDto = {
  name: 'Alice',
  username: 'alice',
  email: 'alice@example.com',
  password: 'passw0rd123',
};

describe('CredentialsService', () => {
  let repo: {
    create: ReturnType<typeof vi.fn>;
    findCredentials: ReturnType<typeof vi.fn>;
    updatePasswordHash: ReturnType<typeof vi.fn>;
  };
  let hasher: {
    hash: ReturnType<typeof vi.fn>;
    verify: ReturnType<typeof vi.fn>;
    needsRehash: ReturnType<typeof vi.fn>;
  };
  let service: CredentialsService;

  beforeEach(() => {
    repo = { create: vi.fn(), findCredentials: vi.fn(), updatePasswordHash: vi.fn() };
    hasher = { hash: vi.fn(), verify: vi.fn(), needsRehash: vi.fn() };
    service = new CredentialsService(
      repo as unknown as UsersRepository,
      hasher as unknown as PasswordHasher,
    );
  });

  describe('register', () => {
    it('hashes the password and creates the user', async () => {
      const user = { id: 'u1', username: 'alice' };
      hasher.hash.mockResolvedValue('scrypt$hash');
      repo.create.mockResolvedValue(user);

      const result = await service.register(dto);

      expect(hasher.hash).toHaveBeenCalledWith('passw0rd123');
      expect(repo.create).toHaveBeenCalledWith({
        name: 'Alice',
        username: 'alice',
        email: 'alice@example.com',
        passwordHash: 'scrypt$hash',
      });
      expect(result).toBe(user);
    });

    it('maps a unique violation on email to 409', async () => {
      hasher.hash.mockResolvedValue('h');
      repo.create.mockRejectedValue({ code: 'P2002', meta: { target: ['email'] } });

      await expect(service.register(dto)).rejects.toThrow(ConflictException);
      await expect(service.register(dto)).rejects.toThrow('Email already registered');
    });

    it('maps a unique violation on username to 409', async () => {
      hasher.hash.mockResolvedValue('h');
      repo.create.mockRejectedValue({ code: 'P2002', meta: { target: ['username'] } });

      await expect(service.register(dto)).rejects.toThrow('Username already taken');
    });

    it('rethrows errors that are not unique violations', async () => {
      hasher.hash.mockResolvedValue('h');
      repo.create.mockRejectedValue(new Error('db down'));

      await expect(service.register(dto)).rejects.toThrow('db down');
    });
  });

  describe('verify', () => {
    it('returns null for an unknown identifier without leaking timing', async () => {
      repo.findCredentials.mockResolvedValue(null);
      hasher.verify.mockResolvedValue(false);

      const result = await service.verify('nobody@example.com', 'whatever1');

      // verify() still ran against a dummy hash: same work as a wrong password.
      expect(hasher.verify).toHaveBeenCalledWith('whatever1', undefined);
      expect(result).toBeNull();
    });

    it('returns null for a wrong password', async () => {
      repo.findCredentials.mockResolvedValue({
        user: { id: 'u1' },
        passwordHash: 'stored-hash',
      });
      hasher.verify.mockResolvedValue(false);

      expect(await service.verify('alice', 'wrongpass1')).toBeNull();
      expect(repo.updatePasswordHash).not.toHaveBeenCalled();
    });

    it('returns the user and upgrades the hash when cost changed', async () => {
      const user = { id: 'u1', username: 'alice' };
      repo.findCredentials.mockResolvedValue({ user, passwordHash: 'old-hash' });
      hasher.verify.mockResolvedValue(true);
      hasher.needsRehash.mockReturnValue(true);
      hasher.hash.mockResolvedValue('new-hash');

      const result = await service.verify('alice', 'passw0rd123');

      expect(result).toBe(user);
      expect(repo.updatePasswordHash).toHaveBeenCalledWith('u1', 'new-hash');
    });
  });
});
