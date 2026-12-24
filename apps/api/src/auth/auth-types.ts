import type { Role } from '../generated/prisma/client.js';

/** The authenticated user shape: never contains passwordHash. */
export interface User {
  id: string;
  name: string;
  username: string;
  email: string;
  bio: string | null;
  avatarUrl: string | null;
  interests: string[];
  role: Role;
  isBanned: boolean;
  banReason: string | null;
  bannedAt: Date | null;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: User;
  }
}

/** Safe for any response: everything except email (self views add it back). */
export interface PublicUser {
  id: string;
  name: string;
  username: string;
  bio: string | null;
  avatarUrl: string | null;
  interests: string[];
  role: Role;
  createdAt: Date;
}

export function toPublicUser(user: User): PublicUser {
  const { id, name, username, bio, avatarUrl, interests, role, createdAt } = user;
  return { id, name, username, bio, avatarUrl, interests, role, createdAt };
}

export function toSelfUser(user: User): User {
  return { ...user };
}
