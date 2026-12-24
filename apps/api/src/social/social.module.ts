import { Module } from '@nestjs/common';
import { ReviewsModule } from '../reviews/reviews.module.js';
import { AttemptsController } from './attempts.controller.js';
import { CommentsController } from './comments.controller.js';
import { FeedController } from './feed.controller.js';
import { NotificationsController } from './notifications.controller.js';
import { RecipesSocialController } from './recipes-social.controller.js';
import { ReportsController } from './reports.controller.js';
import { SocialService } from './social.service.js';
import { TestimonialsController } from './testimonials.controller.js';
import { TestimonialsService } from './testimonials.service.js';
import { UsersSocialController } from './users-social.controller.js';

/** Phase 5 — likes, favorites, ratings, comments, attempts, reports, feed, notifications. */
@Module({
  imports: [ReviewsModule],
  controllers: [
    RecipesSocialController,
    CommentsController,
    AttemptsController,
    UsersSocialController,
    FeedController,
    NotificationsController,
    ReportsController,
    TestimonialsController,
  ],
  providers: [SocialService, TestimonialsService],
  exports: [SocialService],
})
export class SocialModule {}
