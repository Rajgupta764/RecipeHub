import { IsString, Matches } from 'class-validator';

export class TokenDto {
  @IsString()
  @Matches(/^[a-f0-9]{64}$/i, { message: 'token must be a valid verification token' })
  token!: string;
}
