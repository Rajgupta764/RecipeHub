import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { User } from '../auth/auth-types.js';
import { SocialService } from './social.service.js';

/** DoD — recent likes/comments/ratings/attempts/follows on the viewer's recipes. */
@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly social: SocialService) {}

  @Get()
  list(@CurrentUser() user: User) {
    return this.social.notifications(user.id);
  }
}
