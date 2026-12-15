import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public } from '@nestjs/authentication';
import type { User } from '../auth/auth-types.js';
import { SocialPageQueryDto } from './dto/social-page.query.js';
import { SocialService } from './social.service.js';

/** D4 saved list + DESIGN §5.6 profile Attempts tab. */
@ApiTags('users-social')
@ApiBearerAuth()
@Controller('users')
export class UsersSocialController {
  constructor(private readonly social: SocialService) {}

  @Get('me/favorites')
  myFavorites(@CurrentUser() user: User, @Query() query: SocialPageQueryDto) {
    return this.social.listFavorites(user.id, query.page, query.limit);
  }

  @Public()
  @Get(':username/attempts')
  userAttempts(@Param('username') username: string, @Query() query: SocialPageQueryDto) {
    return this.social.listUserAttempts(username, query.page, query.limit);
  }
}
