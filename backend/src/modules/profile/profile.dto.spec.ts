import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';

describe('Profile DTO validation', () => {
  const validProfile = {
    nom: 'Jean Dupont',
    email: 'jean@example.com',
    telephone: '+216 20 000 000',
  };

  it('accepts a valid profile payload and trims text fields', async () => {
    const dto = plainToInstance(UpdateProfileDto, {
      nom: '  Jean Dupont  ',
      email: '  jean@example.com  ',
      telephone: '  +216 20 000 000  ',
    });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto).toMatchObject(validProfile);
  });

  it.each([
    { nom: '   ' },
    { nom: 'x'.repeat(121) },
    { email: 'pas-un-email' },
    { telephone: '' },
    { telephone: 'x'.repeat(31) },
  ])('rejects an invalid profile payload: %j', async (wrong) => {
    const dto = plainToInstance(UpdateProfileDto, {
      ...validProfile,
      ...wrong,
    });
    expect((await validate(dto)).map((e) => e.property)).toContain(
      Object.keys(wrong)[0],
    );
  });

  it('accepts a valid password change payload', async () => {
    const dto = plainToInstance(ChangePasswordDto, {
      ancienMotDePasse: 'ancien-mdp-123',
      nouveauMotDePasse: 'nouveau-mdp-456',
    });
    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejects a missing current password and a short new password', async () => {
    const dto = plainToInstance(ChangePasswordDto, {
      ancienMotDePasse: '',
      nouveauMotDePasse: 'court',
    });
    expect((await validate(dto)).map((e) => e.property)).toEqual(
      expect.arrayContaining(['ancienMotDePasse', 'nouveauMotDePasse']),
    );
  });
});
