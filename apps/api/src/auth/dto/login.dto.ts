import { IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @IsString()
  @MaxLength(255)
  emailOrUsername!: string;

  @IsString()
  @MaxLength(128)
  password!: string;
}
