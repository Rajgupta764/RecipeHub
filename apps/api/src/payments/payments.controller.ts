import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import type { User } from '../auth/auth-types.js';
import { VerifyPaymentDto } from './dto/verify-payment.dto.js';
import { PaymentsService } from './payments.service.js';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Public()
  @Get('config')
  config() {
    return this.payments.config();
  }

  @ApiBearerAuth()
  @Post('orders/:orderId/initiate')
  initiate(@CurrentUser() user: User, @Param('orderId') orderId: string) {
    return this.payments.initiate(user, orderId);
  }

  @ApiBearerAuth()
  @Post('orders/:orderId/verify')
  verify(
    @CurrentUser() user: User,
    @Param('orderId') orderId: string,
    @Body() body: VerifyPaymentDto,
  ) {
    return this.payments.verify(user, orderId, body);
  }

  @Public()
  @HttpCode(200)
  @Post('webhook')
  webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-razorpay-signature') signature?: string,
  ) {
    return this.payments.webhook(signature, req.rawBody);
  }
}
