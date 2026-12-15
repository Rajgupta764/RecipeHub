import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

/** D2 — POST /recipes/:id/comments. */
export class CreateCommentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  @IsNotEmpty()
  body!: string;

  @IsOptional()
  @IsUUID()
  parentId?: string;
}

/** D2 — PATCH /comments/:id (owner edit). */
export class UpdateCommentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  @IsNotEmpty()
  body!: string;
}
