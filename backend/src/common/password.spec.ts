import { hashPassword, verifyPassword } from './password.js';

describe('password', () => {
  it('accepts the right password only, and never stores it', async () => {
    const stored = await hashPassword('correct horse');
    expect(stored).not.toContain('correct horse');
    expect(await verifyPassword('correct horse', stored)).toBe(true);
    expect(await verifyPassword('wrong horse', stored)).toBe(false);
  });

  it('salts: the same password gives different hashes', async () => {
    expect(await hashPassword('same')).not.toBe(await hashPassword('same'));
  });

  it.each(['', 'plain', 'scrypt$$', 'scrypt$c2FsdA==$c2hvcnQ='])(
    'rejects a malformed hash: %j',
    async (stored) => {
      expect(await verifyPassword('any', stored)).toBe(false);
    },
  );
});
