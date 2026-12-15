import { existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { Controller, Delete, HttpCode, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { User } from '../auth/auth-types.js';
import { SocialService } from './social.service.js';

/** D6 — attempt author deletes their own attempt (photo file removed too). */
@ApiTags('attempts')
@ApiBearerAuth()
@Controller('attempts')
export class AttemptsController {
  constructor(private readonly social: SocialService) {}

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    const { imageUrl } = await this.social.deleteAttempt(user.id, id);
    if (imageUrl?.startsWith('/uploads/attempts/')) {
      const path = join(process.cwd(), imageUrl);
      if (existsSync(path)) {
        try {
          unlinkSync(path);
        } catch {
          // best effort: a stale file is harmless
        }
      }
    }
  }
}
