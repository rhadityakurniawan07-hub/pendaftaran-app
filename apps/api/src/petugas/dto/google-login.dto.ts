import { IsNotEmpty, IsString } from 'class-validator';

export class GoogleLoginDto {
  /** ID token (JWT) dari Google Identity Services. */
  @IsString()
  @IsNotEmpty()
  credential: string;
}
