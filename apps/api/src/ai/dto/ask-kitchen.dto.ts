import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

/** POST /ai/kitchen body (FEATURES C6). */
export class AskKitchenDto {
  /** Free text: "2 potatoes, 1 onion, some rice — 30 minutes, veg". */
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  text: string;

  /** Total-time ceiling in minutes, when the caller already knows it. */
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(600)
  maxTimeMin?: number;

  /** Restrict picks to vegetarian recipes. */
  @IsOptional()
  @IsBoolean()
  veg?: boolean;
}
