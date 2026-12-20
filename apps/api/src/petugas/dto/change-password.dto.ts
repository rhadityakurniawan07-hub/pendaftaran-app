import { IsString, Length, Matches } from 'class-validator';

export class ChangePetugasPasswordDto {
  /** Kredensial lama wajib diisi ulang, bukan hanya cookie — yang mencuri cookie tidak bisa langsung takeover. */
  @IsString()
  @Length(1, 128)
  currentPassword: string;

  @IsString()
  @Length(8, 128, { message: 'Kata sandi baru minimal 8 karakter' })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, {
    message: 'Kata sandi baru harus mengandung huruf dan angka',
  })
  newPassword: string;

  @IsString()
  newPasswordConfirm: string;
}
