import { Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { AskKitchenDto } from './dto/ask-kitchen.dto.js';
import { KitchenAssistantService } from './kitchen-assistant.service.js';

@ApiTags('ai')
@Public()
@Controller('ai')
export class KitchenAssistantController {
  constructor(private readonly assistant: KitchenAssistantService) {}

  /** Free-text pantry → blended-scored picks + chef tip (FEATURES C6). */
  @Post('kitchen')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  ask(@Body() dto: AskKitchenDto) {
    return this.assistant.assist(dto);
  }
}
