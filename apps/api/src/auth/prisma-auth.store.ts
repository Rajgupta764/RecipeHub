import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type RefreshTokenRecord,
  type RefreshTokenStore,
} from '@nestjs/authentication';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** A refresh response lost to a page unload/reload (F5, HMR, tab close) leaves
 *  the browser holding a spent cookie; replaying it would revoke the whole
 *  family and sign every tab out. Within this window a spent token may still
 *  rotate (OAuth reuse-interval); past it, reuse is theft and revokes as before.
 *  `REFRESH_REUSE_GRACE_MS=0` restores strict single-use (tests use this). */
const DEFAULT_REUSE_GRACE_MS = 30_000;

function reuseGraceMs(): number {
  const raw = process.env.REFRESH_REUSE_GRACE_MS;
  if (raw !== undefined && raw !== '') {
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return process.env.NODE_ENV === 'test' ? 0 : DEFAULT_REUSE_GRACE_MS;
}

/**
 * RefreshTokenStore on PostgreSQL via Prisma.
 *
 * Rules from @nestjs/authentication:
 * - markRefreshTokenUsed() is one conditional write (compare-and-set).
 * - Revocations and the expired-family sweep lock rows in id order first
 *   ($executeRaw ... ORDER BY id FOR UPDATE) so parallel refreshes cannot deadlock.
 * - Optional fields come back absent (undefined), never null.
 */
@Injectable()
export class PrismaAuthStore implements RefreshTokenStore {
  private readonly graceMs: number;

  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ refreshTokens: this });
    this.graceMs = reuseGraceMs();
  }

  private withinGrace(usedAt: Date): boolean {
    return this.graceMs > 0 && Date.now() - usedAt.getTime() < this.graceMs;
  }

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const row = await this.prisma.refreshToken.findUnique({ where: { id } });
    if (!row) return undefined;
    const record: RefreshTokenRecord = {
      id: row.id,
      familyId: row.familyId,
      userId: row.userId,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      familyExpiresAt: row.familyExpiresAt,
    };
    // Within the grace window present the token as unspent so TokenService
    // rotates it again (markRefreshTokenUsed grants the spend below) instead
    // of treating the replay as theft and revoking the family.
    if (row.usedAt && !this.withinGrace(row.usedAt)) record.usedAt = row.usedAt;
    if (row.claims !== null && row.claims !== undefined) {
      record.claims = row.claims as Record<string, unknown>;
    }
    return record;
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    await this.prisma.refreshToken.create({
      data: {
        id: record.id,
        familyId: record.familyId,
        userId: record.userId,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
        familyExpiresAt: record.familyExpiresAt,
        claims: (record.claims ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
    // Keep the table bounded: sweep families whose absolute lifetime has passed.
    await this.prisma.$executeRaw`
      DELETE FROM refresh_tokens
      WHERE id IN (
        SELECT id FROM refresh_tokens
        WHERE family_expires_at <= ${record.createdAt}
        ORDER BY id
        FOR UPDATE
      )`;
  }

  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    const updated = await this.prisma.refreshToken.updateMany({
      where: { id, usedAt: null },
      data: { usedAt: at },
    });
    if (updated.count === 1) return true;
    if (this.graceMs <= 0) return false;
    // Grace retry: the previous presentation was most likely a response the
    // browser never received (unload mid-refresh) — let it rotate again.
    // A replay older than the window matches nothing and still revokes.
    const grace = await this.prisma.refreshToken.updateMany({
      where: {
        id,
        usedAt: { gte: new Date(at.getTime() - this.graceMs) },
        revoked: false,
      },
      data: { usedAt: at },
    });
    return grace.count === 1;
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE refresh_tokens SET revoked = true
      WHERE id IN (
        SELECT id FROM refresh_tokens
        WHERE family_id = ${familyId}
        ORDER BY id
        FOR UPDATE
      )`;
  }

  async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    const row = await this.prisma.refreshToken.findFirst({
      where: { familyId, revoked: true },
      select: { id: true },
    });
    return row !== null;
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE refresh_tokens SET revoked = true
      WHERE id IN (
        SELECT id FROM refresh_tokens
        WHERE user_id = ${userId}
        ORDER BY id
        FOR UPDATE
      )`;
  }
}
