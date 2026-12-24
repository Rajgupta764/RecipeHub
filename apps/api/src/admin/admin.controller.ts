import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { User } from '../auth/auth-types.js';
import { KitchensService } from '../kitchens/kitchens.service.js';
import { OrdersService } from '../orders/orders.service.js';
import { ReviewsService } from '../reviews/reviews.service.js';
import { AdminGuard } from './admin.guard.js';
import { AdminService } from './admin.service.js';
import { BanUserDto } from './dto/ban-user.dto.js';
import { ModerateDishReviewDto } from '../reviews/dto/moderate-dish-review.dto.js';
import { ReviewKitchenDto } from './dto/review-kitchen.dto.js';
import { UpdateReportStatusDto } from './dto/update-report-status.dto.js';
import { UpdateUserRoleDto } from './dto/update-user-role.dto.js';

/** Platform admin panel API: stats, moderation, users, kitchens and all orders. */
@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(AdminGuard)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly kitchens: KitchensService,
    private readonly orders: OrdersService,
    private readonly admin: AdminService,
    private readonly reviews: ReviewsService,
  ) {}

  @Get('stats')
  stats() {
    return this.admin.stats();
  }

  @Get('users')
  users() {
    return this.admin.listUsers();
  }

  @Patch('users/:id/role')
  setRole(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: UpdateUserRoleDto,
  ) {
    return this.admin.setRole(user, id, body.role);
  }

  @Patch('users/:id/ban')
  setBanned(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: BanUserDto,
  ) {
    return this.admin.setBanned(user, id, body);
  }

  @Get('kitchens')
  kitchensList() {
    return this.kitchens.adminList();
  }

  @Patch('kitchens/:id/review')
  reviewKitchen(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: ReviewKitchenDto,
  ) {
    return this.kitchens.reviewKitchen(user, id, body);
  }

  @Get('orders')
  ordersList(@CurrentUser() user: User) {
    return this.orders.listAllForAdmin(user);
  }

  @Get('reports')
  reportsList() {
    return this.admin.listReports();
  }

  @Patch('reports/:id')
  updateReport(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: UpdateReportStatusDto,
  ) {
    return this.admin.setReportStatus(user, id, body.status);
  }

  @Get('dish-reviews')
  dishReviews() {
    return this.reviews.adminOverview();
  }

  @Patch('dish-reviews/:id')
  moderateDishReview(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: ModerateDishReviewDto,
  ) {
    return this.reviews.moderate(user, id, body);
  }
}
