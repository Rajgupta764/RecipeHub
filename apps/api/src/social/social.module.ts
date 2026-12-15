import { Module } from '@nestjs/common';
import { AttemptsController } from './attempts.controller.js';
import { CommentsController } from './comments.controller.js';
import { FeedController } from './feed.controller.js';
import { NotificationsController } from './notifications.controller.js';
import { RecipesSocialController } from './recipes-social.controller.js';
import { ReportsController } from './reports.controller.js';
import { SocialService } from './social.service.js';
import { UsersSocialController } from './users-social.controller.js';

/** Phase 5 — likes, favorites, ratings, comments, attempts, reports, feed, notifications. */
@Module({
  controllers: [
    RecipesSocialController,
    CommentsController,
    AttemptsController,
    UsersSocialController,
    FeedController,
    NotificationsController,
    ReportsController,
  ],
  providers: [SocialService],
  exports: [SocialService],
})
export class SocialModule {}
