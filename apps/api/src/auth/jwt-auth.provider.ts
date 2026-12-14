import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import type { User } from './auth-types.js';
import { UsersRepository } from '../users/users.repository.js';

/** Verifies `Authorization: Bearer <accessToken>` and loads the user on every request. */
@Injectable()
export class JwtAuth extends JwtBearerProvider<User> {
  constructor(
    private readonly users: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    super({ realm: 'recipehub' });
    registry.registerProvider(this);
  }

  validate({ sub }: JwtClaims): Promise<User | null> | User | null {
    return sub ? this.users.findById(sub) : null;
  }
}
