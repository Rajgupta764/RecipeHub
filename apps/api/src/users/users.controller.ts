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
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Authenticate, CurrentUser, Public } from '@nestjs/authentication';
import { diskStorage } from 'multer';
import type { Express } from 'express';
import type { User } from '../auth/auth-types.js';
import { RecipesService } from '../recipes/recipes.service.js';
import { ListRecipesQueryDto } from '../recipes/dto/list-recipes.query.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UsersService } from './users.service.js';

const AVATARS_DIR = join(process.cwd(), 'uploads', 'avatars');
mkdirSync(AVATARS_DIR, { recursive: true });

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly recipes: RecipesService,
  ) {}

  // "me" routes first: ":username" would otherwise swallow them.
  @Get('me')
  getMe(@CurrentUser() user: User) {
    return this.users.getMe(user.id);
  }

  @Patch('me')
  updateMe(@CurrentUser() user: User, @Body() dto: UpdateUserDto) {
    return this.users.updateMe(user.id, dto);
  }

  /** B7 — owner's recipes; `includePrivate=true` adds their private ones. */
  @Get('me/recipes')
  myRecipes(@CurrentUser() user: User, @Query() query: ListRecipesQueryDto) {
    return this.recipes.myRecipes(user.id, query.includePrivate ?? false, query);
  }

  /** Home "Popular home cooks" (DESIGN §5.1) — viewer-aware so follow buttons init correctly. */
  @Authenticate({ optional: true })
  @Get('popular')
  popular(@CurrentUser() viewer: User | null) {
    return this.users.popular(viewer);
  }

  @Post('me/avatar')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: AVATARS_DIR,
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
  async uploadAvatar(
    @CurrentUser() user: User,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<{ avatarUrl: string }> {
    if (!file) throw new BadRequestException('File is required');
    const avatarUrl = `/uploads/avatars/${file.filename}`;
    const previous = user.avatarUrl;
    const result = await this.users.setAvatar(user.id, avatarUrl);
    if (previous?.startsWith('/uploads/avatars/')) {
      const oldPath = join(process.cwd(), previous);
      if (existsSync(oldPath)) {
        try {
          unlinkSync(oldPath);
        } catch {
          // best effort: a stale file is harmless
        }
      }
    }
    return result;
  }

  /** DESIGN §5.6 — a cook's public recipes (profile tab). */
  @Public()
  @Get(':username/recipes')
  async userRecipes(@Param('username') username: string, @Query() query: ListRecipesQueryDto) {
    const profile = await this.users.getProfile(username, null);
    return this.recipes.list(query, { authorId: profile.id });
  }

  /** Owner view adds email; anonymous or another viewer gets the public shape. */
  @Authenticate({ optional: true })
  @Get(':username')
  getProfile(@Param('username') username: string, @CurrentUser() viewer: User | null) {
    return this.users.getProfile(username, viewer);
  }

  @Post(':id/follow')
  @HttpCode(200)
  follow(@CurrentUser() user: User, @Param('id') id: string) {
    return this.users.follow(user.id, id);
  }

  @Delete(':id/follow')
  @HttpCode(200)
  unfollow(@CurrentUser() user: User, @Param('id') id: string) {
    return this.users.unfollow(user.id, id);
  }
}
