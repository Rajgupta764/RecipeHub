import { ConflictException, Injectable } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import type { User } from './auth-types.js';
import { RegisterDto } from './dto/register.dto.js';
import { UsersRepository } from '../users/users.repository.js';

@Injectable()
export class CredentialsService {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async register(dto: RegisterDto): Promise<User> {
    try {
      return await this.users.create({
        name: dto.name.trim(),
        username: dto.username,
        email: dto.email,
        passwordHash: await this.passwordHasher.hash(dto.password),
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        const field = String((err as { meta?: { target?: string[] } }).meta?.target?.[0] ?? '');
        throw new ConflictException(
          field === 'username'
            ? 'Username already taken'
            : field === 'email'
              ? 'Email already registered'
              : 'Email or username already exists',
        );
      }
      throw err;
    }
  }

  /**
   * The user, or null when the identifier or password is wrong.
   * verify() checks a dummy hash when there is no account, so an unknown
   * identifier and a wrong password take the same time and answer alike.
   */
  async verify(emailOrUsername: string, password: string): Promise<User | null> {
    const found = await this.users.findCredentials(emailOrUsername);
    const valid = await this.passwordHasher.verify(password, found?.passwordHash);
    if (!valid || !found || found.user.isBanned) return null;
    if (this.passwordHasher.needsRehash(found.passwordHash)) {
      await this.users.updatePasswordHash(
        found.user.id,
        await this.passwordHasher.hash(password),
      );
    }
    return found.user;
  }
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 'P2002'
  );
}
