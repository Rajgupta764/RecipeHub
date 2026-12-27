import { Body, Controller, HttpCode, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import { ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { Authenticate, CurrentUser, Public, TokenService } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { toSelfUser, type User } from './auth-types.js';
import { AccountService } from './account.service.js';
import { CredentialsService } from './credentials.service.js';
import { ChangeEmailDto } from './dto/change-email.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { EmailDto } from './dto/email.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { TokenDto } from './dto/token.dto.js';

export const REFRESH_COOKIE = 'recipehub_refresh';
const REFRESH_COOKIE_PATH = '/api/v1/auth';
const REFRESH_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days

function refreshCookieBase() {
  const configured = process.env.COOKIE_SAME_SITE?.trim().toLowerCase();
  const sameSite: 'lax' | 'strict' | 'none' =
    configured === 'lax' || configured === 'none' || configured === 'strict'
      ? configured
      : 'strict';
  return {
    httpOnly: true,
    sameSite,
    // SameSite=None requires Secure in browsers; production is HTTPS anyway.
    secure: sameSite === 'none' || process.env.NODE_ENV === 'production',
    path: REFRESH_COOKIE_PATH,
  } as const;
}

@ApiTags('auth')
@Public()
@Throttle({ default: { limit: 10, ttl: 60_000 } })
@Controller('auth')
export class AuthController {
  constructor(
    private readonly credentials: CredentialsService,
    private readonly account: AccountService,
    private readonly tokens: TokenService,
  ) {}

  @Post('register')
  @HttpCode(201)
  @ApiOkResponse({ description: 'Account created; access token in body, refresh cookie set' })
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ accessToken: string; user: User }> {
    const user = await this.credentials.register(dto);
    await this.account.sendVerification(user);
    const { accessToken, refreshToken } = await this.tokens.issue(user.id, {
      method: 'password',
    });
    this.setRefreshCookie(res, refreshToken);
    return { accessToken, user: toSelfUser(user) };
  }

  @Post('login')
  @HttpCode(200)
  @ApiUnauthorizedResponse({ description: 'Invalid credentials' })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ accessToken: string; user: User }> {
    const user = await this.credentials.verify(dto.emailOrUsername, dto.password);
    if (!user) throw new UnauthorizedException('Invalid credentials');
    const { accessToken, refreshToken } = await this.tokens.issue(user.id, {
      method: 'password',
    });
    this.setRefreshCookie(res, refreshToken);
    return { accessToken, user: toSelfUser(user) };
  }

  @Post('verify-email/request')
  @HttpCode(202)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOkResponse({ description: 'Verification email sent if the account exists and is unverified' })
  async requestVerification(@Body() dto: EmailDto): Promise<{ ok: true }> {
    await this.account.requestVerification(dto.email);
    return { ok: true };
  }

  @Post('verify-email/confirm')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOkResponse({ description: 'Email address verified' })
  async verifyEmail(@Body() dto: TokenDto): Promise<{ verified: true; emailVerifiedAt: Date }> {
    const { emailVerifiedAt } = await this.account.verifyEmail(dto.token);
    return { verified: true, emailVerifiedAt };
  }

  @Post('forgot-password')
  @HttpCode(202)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOkResponse({ description: 'Reset email sent if the account exists' })
  async forgotPassword(@Body() dto: EmailDto): Promise<{ ok: true }> {
    await this.account.requestPasswordReset(dto.email);
    return { ok: true };
  }

  @Post('reset-password')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOkResponse({ description: 'Password reset; all refresh sessions revoked' })
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ ok: true }> {
    const userId = await this.account.resetPassword(dto.token, dto.password);
    await this.tokens.revokeAll(userId);
    res.clearCookie(REFRESH_COOKIE, refreshCookieBase());
    return { ok: true };
  }

  @Post('change-password')
  @HttpCode(200)
  @Authenticate()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOkResponse({ description: 'Password changed; other sessions revoked, current session renewed' })
  async changePassword(
    @CurrentUser() user: User,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ accessToken: string }> {
    await this.account.changePassword(user.id, dto.currentPassword, dto.newPassword);
    await this.tokens.revokeAll(user.id);
    const { accessToken, refreshToken } = await this.tokens.issue(user.id, {
      method: 'password',
    });
    this.setRefreshCookie(res, refreshToken);
    return { accessToken };
  }

  @Post('change-email/request')
  @HttpCode(202)
  @Authenticate()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOkResponse({ description: 'Verification link sent to the new email address' })
  async requestEmailChange(
    @CurrentUser() user: User,
    @Body() dto: ChangeEmailDto,
  ): Promise<{ ok: true }> {
    await this.account.requestEmailChange(user.id, dto.currentPassword, dto.newEmail);
    return { ok: true };
  }

  @Post('change-email/confirm')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOkResponse({ description: 'Email address changed and verified' })
  async confirmEmailChange(
    @Body() dto: TokenDto,
  ): Promise<{ changed: true; email: string; emailVerifiedAt: Date }> {
    const result = await this.account.confirmEmailChange(dto.token);
    return { changed: true, ...result };
  }

  @Post('refresh')
  @HttpCode(200)
  // Cookie-gated (not credential-gated) and hit by every tab/page load, so it
  // gets more headroom than login/register; login stays at the class limit.
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOkResponse({ description: 'New access token; refresh cookie rotated' })
  @ApiUnauthorizedResponse({ description: 'Missing, expired or reused refresh token' })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ accessToken: string }> {
    const token = req.cookies?.[REFRESH_COOKIE];
    if (!token) throw new UnauthorizedException('Missing refresh token');
    // Unknown, expired or reused → RefreshTokenError, answered as 401.
    const { accessToken, refreshToken } = await this.tokens.refresh(token);
    this.setRefreshCookie(res, refreshToken);
    return { accessToken };
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const token = req.cookies?.[REFRESH_COOKIE];
    // Unknown tokens resolve false (RFC 7009): same answer either way.
    if (token) await this.tokens.revoke(token);
    res.clearCookie(REFRESH_COOKIE, refreshCookieBase());
  }

  private setRefreshCookie(res: Response, refreshToken: string): void {
    res.cookie(REFRESH_COOKIE, refreshToken, { ...refreshCookieBase(), maxAge: REFRESH_MAX_AGE });
  }
}
