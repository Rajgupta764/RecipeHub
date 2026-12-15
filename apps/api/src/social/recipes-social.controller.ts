import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { diskStorage } from 'multer';
import type { Express } from 'express';
import type { User } from '../auth/auth-types.js';
import { CreateCommentDto } from './dto/create-comment.dto.js';
import { RateRecipeDto } from './dto/rate-recipe.dto.js';
import { SocialPageQueryDto } from './dto/social-page.query.js';
import { SocialService } from './social.service.js';

const ATTEMPTS_DIR = join(process.cwd(), 'uploads', 'attempts');
mkdirSync(ATTEMPTS_DIR, { recursive: true });

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

/**
 * Social actions under a recipe: like, favorite, rating, comments, attempts.
 * Lives in its own controller so `RecipesController`'s `:idOrSlug` route is untouched.
 */
@ApiTags('recipes-social')
@ApiBearerAuth()
@Controller('recipes')
export class RecipesSocialController {
  constructor(private readonly social: SocialService) {}

  // ------------------------------------------------------------------ likes
  @Post(':id/like')
  @HttpCode(200)
  like(@CurrentUser() user: User, @Param('id') id: string) {
    return this.social.like(user.id, id);
  }

  @Delete(':id/like')
  @HttpCode(200)
  unlike(@CurrentUser() user: User, @Param('id') id: string) {
    return this.social.unlike(user.id, id);
  }

  // ------------------------------------------------------------- favorites
  @Post(':id/favorite')
  @HttpCode(200)
  favorite(@CurrentUser() user: User, @Param('id') id: string) {
    return this.social.favorite(user.id, id);
  }

  @Delete(':id/favorite')
  @HttpCode(200)
  unfavorite(@CurrentUser() user: User, @Param('id') id: string) {
    return this.social.unfavorite(user.id, id);
  }

  // ---------------------------------------------------------------- ratings
  @Post(':id/ratings')
  @HttpCode(200)
  rate(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: RateRecipeDto) {
    return this.social.rate(user.id, id, dto);
  }

  // --------------------------------------------------------------- comments
  @Post(':id/comments')
  createComment(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: CreateCommentDto,
  ) {
    return this.social.createComment(user.id, id, dto);
  }

  @Authenticate({ optional: true })
  @Get(':id/comments')
  listComments(
    @Param('id') id: string,
    @Query() query: SocialPageQueryDto,
    @CurrentUser() viewer: User | null,
  ) {
    return this.social.listComments(id, query.page, query.limit, viewer?.id);
  }

  // --------------------------------------------------------------- attempts
  /** D6 — multipart photo (≤5 MB, jpeg/png/webp) + optional note. */
  @Post(':id/attempts')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: ATTEMPTS_DIR,
        filename: (_req, file, cb) => {
          const ext = ALLOWED_IMAGE_TYPES[file.mimetype];
          cb(null, `${randomUUID()}${ext}`);
        },
      }),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        if (!ALLOWED_IMAGE_TYPES[file.mimetype]) {
          cb(new BadRequestException('Only jpeg, png or webp images are allowed'), false);
          return;
        }
        cb(null, true);
      },
    }),
  )
  async createAttempt(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('note') note?: string,
  ) {
    if (!file) throw new BadRequestException('File is required');
    if (note !== undefined && note.length > 500) {
      unlinkQuietly(join(ATTEMPTS_DIR, file.filename));
      throw new BadRequestException('Note must be 500 characters or fewer');
    }
    const imageUrl = `/uploads/attempts/${file.filename}`;
    try {
      return await this.social.createAttempt(user.id, id, imageUrl, note || undefined);
    } catch (error) {
      unlinkQuietly(join(ATTEMPTS_DIR, file.filename));
      throw error;
    }
  }

  @Authenticate({ optional: true })
  @Get(':id/attempts')
  listAttempts(
    @Param('id') id: string,
    @Query() query: SocialPageQueryDto,
    @CurrentUser() viewer: User | null,
  ) {
    return this.social.listAttempts(id, query.page, query.limit, viewer?.id);
  }
}

function unlinkQuietly(path: string): void {
  if (existsSync(path)) {
    try {
      unlinkSync(path);
    } catch {
      // best effort: a stale file is harmless
    }
  }
}
