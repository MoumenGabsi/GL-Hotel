import { describe, expect, it } from 'vitest';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';

describe('Auth DTO validation', () => {
  it('rejects invalid registration payload', async () => {
    const dto = plainToInstance(RegisterDto, {
      nom: '',
      email: 'not-an-email',
      telephone: '',
      motDePasse: 'short',
    });
    const errors = await validate(dto);
    const props = errors.map((e) => e.property);
    expect(props).toContain('nom');
    expect(props).toContain('email');
    expect(props).toContain('telephone');
    expect(props).toContain('motDePasse');
  });

  it('accepts a valid registration payload', async () => {
    const dto = plainToInstance(RegisterDto, {
      nom: 'Jean Dupont',
      email: 'jean@example.com',
      telephone: '0600000000',
      motDePasse: 'motdepasse123',
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('rejects invalid login payload', async () => {
    const dto = plainToInstance(LoginDto, { email: 'nope', motDePasse: '' });
    const errors = await validate(dto);
    expect(errors.map((e) => e.property)).toEqual(
      expect.arrayContaining(['email', 'motDePasse']),
    );
  });

  it('rejects short reset password', async () => {
    const dto = plainToInstance(ResetPasswordDto, {
      token: 'abc',
      nouveauMotDePasse: 'short',
    });
    const errors = await validate(dto);
    expect(errors.map((e) => e.property)).toContain('nouveauMotDePasse');
  });
});
