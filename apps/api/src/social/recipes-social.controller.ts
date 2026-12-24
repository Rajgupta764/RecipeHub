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
import type { Express } from 'express';
import type { User } from '../auth/auth-types.js';
import { IMAGE_UPLOAD_OPTIONS } from '../storage/image-upload.js';
import { StorageService } from '../storage/storage.service.js';
import { CreateCommentDto } from './dto/create-comment.dto.js';
import { RateRecipeDto } from './dto/rate-recipe.dto.js';
import { SocialPageQueryDto } from './dto/social-page.query.js';
import { SocialService } from './social.service.js';

/**
 * Social actions under a recipe: like, favorite, rating, comments, attempts.
 * Lives in its own controller so `RecipesController`'s `:idOrSlug` route is untouched.
 */
@ApiTags('recipes-social')
@ApiBearerAuth()
@Controller('recipes')
export class RecipesSocialController {
  constructor(
    private readonly social: SocialService,
    private readonly storage: StorageService,
  ) {}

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
  @UseInterceptors(FileInterceptor('file', IMAGE_UPLOAD_OPTIONS))
  async createAttempt(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('note') note?: string,
  ) {
    if (!file) throw new BadRequestException('File is required');
    if (note !== undefined && note.length > 500) {
      throw new BadRequestException('Note must be 500 characters or fewer');
    }
    const imageUrl = await this.storage.saveImage(file, 'attempts', 'attempt');
    try {
      return await this.social.createAttempt(user.id, id, imageUrl, note || undefined);
    } catch (error) {
      await this.storage.removeImage(imageUrl);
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
