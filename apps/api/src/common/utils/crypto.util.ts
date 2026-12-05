import { createHmac, randomBytes, randomInt } from 'node:crypto';
import * as argon2 from 'argon2';

const ACTIVATION_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Hashes a password with Argon2id tuned for security and low-memory container stability. */
export async function hashPassword(plainPassword: string): Promise<string> {
  return argon2.hash(plainPassword, {
    type: argon2.argon2id,
    memoryCost: 32768,
    timeCost: 3,
    parallelism: 1,
  });
}

/** Verifies an Argon2id password hash against candidate plaintext input. */
export async function verifyPassword(hash: string, plainPassword: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plainPassword);
  } catch {
    return false;
  }
}

/** Produces a 64-char hex HMAC-SHA256 digest for storing one-time codes and refresh tokens. */
export function hashSecretToken(rawToken: string, pepper: string): string {
  return createHmac('sha256', pepper).update(rawToken).digest('hex');
}

/** Generates a cryptographically strong opaque refresh/reset token. */
export function generateOpaqueToken(byteLength = 32): string {
  return randomBytes(byteLength).toString('base64url');
}

/** Generates a human-deliverable one-time activation code avoiding ambiguous characters. */
export function generateActivationCode(length = 10): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    const index = randomInt(0, ACTIVATION_ALPHABET.length);
    code += ACTIVATION_ALPHABET.charAt(index);
  }
  return code;
}

/** Hashes client IP addresses before persisting in session or audit tables. */
export function hashIpAddress(ipAddress: string | undefined, pepper: string): string | null {
  if (!ipAddress) return null;
  return hashSecretToken(ipAddress, pepper);
}

/** Normalizes login identifiers across email, username, and Ethiopian/international phone inputs. */
export function normalizeIdentifier(identifier: string): string {
  const trimmed = identifier.trim();
  if (trimmed.includes('@')) {
    return trimmed.toLowerCase();
  }
  if (/^[+\d\s()-]+$/.test(trimmed)) {
    const cleaned = trimmed.replace(/[\s()-]/g, '');
    if (cleaned.startsWith('09') && cleaned.length === 10) {
      return `+251${cleaned.slice(1)}`;
    }
    if (cleaned.startsWith('07') && cleaned.length === 10) {
      return `+251${cleaned.slice(1)}`;
    }
    if (cleaned.startsWith('251') && !cleaned.startsWith('+')) {
      return `+${cleaned}`;
    }
    return cleaned;
  }
  return trimmed.toLowerCase();
}
