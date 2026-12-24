import { Body, Controller, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { User } from '../auth/auth-types.js';
import { CreateDishReviewDto } from './dto/create-dish-review.dto.js';
import { ReplyDishReviewDto } from './dto/reply-dish-review.dto.js';
import { ReviewsService } from './reviews.service.js';

/** Delivery-gated dish reviews (FR-9.17). */
@ApiTags('reviews')
@ApiBearerAuth()
@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  /** Customer — review one dish from their own delivered order. */
  @Post('orders/:orderId/reviews')
  create(
    @CurrentUser() user: User,
    @Param('orderId') orderId: string,
    @Body() body: CreateDishReviewDto,
  ) {
    return this.reviews.create(user, orderId, body);
  }

  /** Kitchen owner — reply publicly to a visible review of their dish. */
  @Patch('reviews/:reviewId/reply')
  reply(
    @CurrentUser() user: User,
    @Param('reviewId') reviewId: string,
    @Body() body: ReplyDishReviewDto,
  ) {
    return this.reviews.reply(user, reviewId, body);
  }
}
