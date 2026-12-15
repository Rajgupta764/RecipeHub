import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { User } from '../auth/auth-types.js';
import { CreateReportDto } from './dto/create-report.dto.js';
import { SocialService } from './social.service.js';

/** D8 — one PENDING report per user per target; reporter is never disclosed. */
@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly social: SocialService) {}

  @Post()
  @HttpCode(201)
  report(@CurrentUser() user: User, @Body() dto: CreateReportDto) {
    return this.social.createReport(user.id, dto);
  }
}
