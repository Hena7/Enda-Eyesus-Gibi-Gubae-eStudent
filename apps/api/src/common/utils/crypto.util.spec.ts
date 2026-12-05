import {
  generateActivationCode,
  hashPassword,
  hashSecretToken,
  normalizeIdentifier,
  verifyPassword,
} from './crypto.util';

describe('crypto.util', () => {
  it('hashes and verifies passwords with Argon2id', async () => {
    const hash = await hashPassword('GibiGubae2026');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'GibiGubae2026')).toBe(true);
    expect(await verifyPassword(hash, 'WrongPassword1')).toBe(false);
  });

  it('produces deterministic 64-char HMAC digests and unambiguous activation codes', () => {
    const digestA = hashSecretToken('CODE123', 'pepper-secret');
    const digestB = hashSecretToken('CODE123', 'pepper-secret');
    const digestC = hashSecretToken('CODE124', 'pepper-secret');

    expect(digestA).toHaveLength(64);
    expect(digestA).toBe(digestB);
    expect(digestA).not.toBe(digestC);

    const code = generateActivationCode(10);
    expect(code).toHaveLength(10);
    expect(code).not.toMatch(/[01IO]/);
  });

  it('normalizes phone numbers, emails, and usernames consistently', () => {
    expect(normalizeIdentifier('0911223344')).toBe('+251911223344');
    expect(normalizeIdentifier(' 0712-34-56-78 ')).toBe('+251712345678');
    expect(normalizeIdentifier('251911223344')).toBe('+251911223344');
    expect(normalizeIdentifier(' Student.One@Example.COM ')).toBe('student.one@example.com');
    expect(normalizeIdentifier(' Dev.Admin ')).toBe('dev.admin');
  });
});
