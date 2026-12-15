import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { User } from '../auth/auth-types.js';
import { SocialPageQueryDto } from './dto/social-page.query.js';
import { SocialService } from './social.service.js';

/** D5 — recipes from followed cooks, newest first. */
@ApiTags('feed')
@ApiBearerAuth()
@Controller('feed')
export class FeedController {
  constructor(private readonly social: SocialService) {}

  @Get('following')
  following(@CurrentUser() user: User, @Query() query: SocialPageQueryDto) {
    return this.social.followingFeed(user.id, query.page, query.limit);
  }
}
