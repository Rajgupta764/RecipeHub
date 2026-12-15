import { Body, Controller, Delete, HttpCode, Param, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { User } from '../auth/auth-types.js';
import { UpdateCommentDto } from './dto/create-comment.dto.js';
import { SocialService } from './social.service.js';

/** D2 — owner edit/delete; deletion is a soft tombstone. */
@ApiTags('comments')
@ApiBearerAuth()
@Controller('comments')
export class CommentsController {
  constructor(private readonly social: SocialService) {}

  @Patch(':id')
  update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: UpdateCommentDto,
  ) {
    return this.social.updateComment(user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() user: User, @Param('id') id: string): Promise<void> {
    await this.social.deleteComment(user.id, id);
  }
}
