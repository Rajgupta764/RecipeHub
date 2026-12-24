import { Controller, Delete, HttpCode, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { User } from '../auth/auth-types.js';
import { StorageService } from '../storage/storage.service.js';
import { SocialService } from './social.service.js';

/** D6 — attempt author deletes their own attempt (photo file removed too). */
@ApiTags('attempts')
@ApiBearerAuth()
@Controller('attempts')
export class AttemptsController {
  constructor(
    private readonly social: SocialService,
    private readonly storage: StorageService,
  ) {}

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    const { imageUrl } = await this.social.deleteAttempt(user.id, id);
    await this.storage.removeImage(imageUrl);
  }
}
