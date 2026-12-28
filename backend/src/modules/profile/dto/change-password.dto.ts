import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  ancienMotDePasse!: string;

  @IsString()
  @MinLength(8, {
    message: 'Password must be at least 8 characters.',
  })
  @MaxLength(128)
  nouveauMotDePasse!: string;
}
