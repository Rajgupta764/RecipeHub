import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { User } from '../auth/auth-types.js';

const USER_FIELDS = {
  id: true,
  name: true,
  username: true,
  email: true,
  bio: true,
  avatarUrl: true,
  interests: true,
  role: true,
  isBanned: true,
  banReason: true,
  bannedAt: true,
  emailVerifiedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<User | null> {
    const row = await this.prisma.user.findUnique({ where: { id }, select: USER_FIELDS });
    return row && !row.isBanned ? row : null;
  }

  async findByUsername(username: string): Promise<User | null> {
    const row = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: USER_FIELDS,
    });
    return row;
  }

  /** Everything a login needs; the hash never leaves this method's caller unmasked. */
  async findCredentials(identifier: string): Promise<{ user: User; passwordHash: string } | null> {
    const id = identifier.trim().toLowerCase();
    const row = await this.prisma.user.findFirst({
      where: { OR: [{ email: id }, { username: id }] },
      select: { ...USER_FIELDS, passwordHash: true },
    });
    if (!row) return null;
    const { passwordHash, ...user } = row;
    return { user, passwordHash };
  }

  async create(data: {
    name: string;
    username: string;
    email: string;
    passwordHash: string;
  }): Promise<User> {
    return this.prisma.user.create({ data, select: USER_FIELDS });
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.prisma.user.update({ where: { id }, data: { passwordHash } });
  }

  async updateProfile(
    id: string,
    data: { name?: string; bio?: string | null; interests?: string[]; avatarUrl?: string },
  ): Promise<User | null> {
    const row = await this.prisma.user.update({ where: { id }, data, select: USER_FIELDS });
    return row;
  }
}
