import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import type { AccountTokenType } from '../generated/prisma/client.js';
import { MailService } from '../mail/mail.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;
const EMAIL_CHANGE_TTL_MS = 60 * 60 * 1000;

function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  /** Best-effort: registration never fails just because email could not be sent. */
  async sendVerification(user: { id: string; email: string }): Promise<void> {
    try {
      const raw = await this.issueToken(user.id, 'EMAIL_VERIFICATION', VERIFICATION_TTL_MS);
      await this.mail.sendEmailVerification(user.email, raw);
    } catch (error) {
      this.logger.error(`Could not send verification email: ${String(error)}`);
    }
  }

  /** Always resolves the same way so callers cannot probe registered emails. */
  async requestVerification(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: { id: true, email: true, emailVerifiedAt: true, isBanned: true },
    });
    if (!user || user.isBanned || user.emailVerifiedAt) return;
    await this.sendVerification(user);
  }

  async verifyEmail(rawToken: string): Promise<{ emailVerifiedAt: Date }> {
    const token = await this.findUsableToken(rawToken, 'EMAIL_VERIFICATION');
    const now = new Date();
    const verifiedAt = await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.accountToken.updateMany({
        where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (consumed.count !== 1) {
        throw new BadRequestException('Invalid or expired verification link');
      }
      await tx.accountToken.updateMany({
        where: { userId: token.userId, type: 'EMAIL_VERIFICATION', usedAt: null },
        data: { usedAt: now },
      });
      const user = await tx.user.findUnique({
        where: { id: token.userId },
        select: { emailVerifiedAt: true },
      });
      if (!user) throw new BadRequestException('Invalid or expired verification link');
      if (user.emailVerifiedAt) return user.emailVerifiedAt;
      const updated = await tx.user.update({
        where: { id: token.userId },
        data: { emailVerifiedAt: now },
        select: { emailVerifiedAt: true },
      });
      return updated.emailVerifiedAt ?? now;
    });
    return { emailVerifiedAt: verifiedAt };
  }

  /** Always resolves the same way so callers cannot probe registered emails. */
  async requestPasswordReset(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: { id: true, email: true, isBanned: true },
    });
    if (!user || user.isBanned) return;
    try {
      const raw = await this.issueToken(user.id, 'PASSWORD_RESET', RESET_TTL_MS);
      await this.mail.sendPasswordReset(user.email, raw);
    } catch (error) {
      this.logger.error(`Could not send password reset email: ${String(error)}`);
    }
  }

  async resetPassword(rawToken: string, newPassword: string): Promise<string> {
    const token = await this.findUsableToken(rawToken, 'PASSWORD_RESET');
    const passwordHash = await this.passwordHasher.hash(newPassword);
    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      const consumed = await tx.accountToken.updateMany({
        where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (consumed.count !== 1) {
        throw new BadRequestException('Invalid or expired reset link');
      }
      await tx.user.update({
        where: { id: token.userId },
        data: { passwordHash },
      });
      await tx.accountToken.updateMany({
        where: { userId: token.userId, type: 'PASSWORD_RESET', usedAt: null },
        data: { usedAt: now },
      });
      // Sign out every existing session after a password change.
      await tx.refreshToken.updateMany({
        where: { userId: token.userId, revoked: false },
        data: { revoked: true },
      });
      return token.userId;
    });
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    });
    if (!user) throw new BadRequestException('Account not found');
    const valid = await this.passwordHasher.verify(currentPassword, user.passwordHash);
    if (!valid) throw new BadRequestException('Current password is incorrect');
    const passwordHash = await this.passwordHasher.hash(newPassword);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { passwordHash } });
      await tx.accountToken.updateMany({
        where: { userId, type: 'PASSWORD_RESET', usedAt: null },
        data: { usedAt: now },
      });
      await tx.refreshToken.updateMany({
        where: { userId, revoked: false },
        data: { revoked: true },
      });
    });
  }

  async requestEmailChange(
    userId: string,
    currentPassword: string,
    newEmail: string,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, passwordHash: true },
    });
    if (!user) throw new BadRequestException('Account not found');
    const valid = await this.passwordHasher.verify(currentPassword, user.passwordHash);
    if (!valid) throw new BadRequestException('Current password is incorrect');

    const target = newEmail.trim().toLowerCase();
    if (target === user.email.toLowerCase()) {
      throw new BadRequestException('New email must be different from your current email');
    }
    const existing = await this.prisma.user.findUnique({
      where: { email: target },
      select: { id: true },
    });
    if (existing) throw new ConflictException('Email already registered');

    const raw = await this.issueToken(userId, 'EMAIL_CHANGE', EMAIL_CHANGE_TTL_MS, target);
    const sent = await this.mail.sendEmailChange(target, raw);
    if (!sent) {
      throw new ServiceUnavailableException(
        'Could not send verification email right now. Please try again later.',
      );
    }
  }

  async confirmEmailChange(
    rawToken: string,
  ): Promise<{ email: string; emailVerifiedAt: Date }> {
    const token = await this.findUsableToken(rawToken, 'EMAIL_CHANGE');
    if (!token.newEmail) {
      throw new BadRequestException('Invalid or expired email change link');
    }
    const email = token.newEmail;
    const now = new Date();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const consumed = await tx.accountToken.updateMany({
          where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
          data: { usedAt: now },
        });
        if (consumed.count !== 1) {
          throw new BadRequestException('Invalid or expired email change link');
        }
        const existing = await tx.user.findUnique({
          where: { email },
          select: { id: true },
        });
        if (existing && existing.id !== token.userId) {
          throw new ConflictException('Email already registered');
        }
        const updated = await tx.user.update({
          where: { id: token.userId },
          data: { email, emailVerifiedAt: now },
          select: { email: true, emailVerifiedAt: true },
        });
        await tx.accountToken.updateMany({
          where: {
            userId: token.userId,
            type: { in: ['EMAIL_CHANGE', 'EMAIL_VERIFICATION'] },
            usedAt: null,
          },
          data: { usedAt: now },
        });
        return {
          email: updated.email,
          emailVerifiedAt: updated.emailVerifiedAt ?? now,
        };
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Email already registered');
      }
      throw error;
    }
  }

  private async issueToken(
    userId: string,
    type: AccountTokenType,
    ttlMs: number,
    newEmail?: string,
  ): Promise<string> {
    const raw = randomBytes(32).toString('hex');
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.accountToken.updateMany({
        where: { userId, type, usedAt: null },
        data: { usedAt: now },
      }),
      this.prisma.accountToken.deleteMany({
        where: { expiresAt: { lt: now } },
      }),
      this.prisma.accountToken.create({
        data: {
          userId,
          type,
          tokenHash: hashToken(raw),
          newEmail,
          expiresAt: new Date(now.getTime() + ttlMs),
        },
      }),
    ]);
    return raw;
  }

  private async findUsableToken(rawToken: string, type: AccountTokenType) {
    const token = await this.prisma.accountToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
      select: {
        id: true,
        userId: true,
        type: true,
        newEmail: true,
        usedAt: true,
        expiresAt: true,
      },
    });
    if (
      !token ||
      token.type !== type ||
      token.usedAt !== null ||
      token.expiresAt.getTime() <= Date.now()
    ) {
      throw new BadRequestException(
        type === 'PASSWORD_RESET'
          ? 'Invalid or expired reset link'
          : type === 'EMAIL_CHANGE'
            ? 'Invalid or expired email change link'
            : 'Invalid or expired verification link',
      );
    }
    return token;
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
