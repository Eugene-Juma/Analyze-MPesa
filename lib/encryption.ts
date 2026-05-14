import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;
const KEY_LENGTH = 32; // 256 bits

// =====================================================
// Derive encryption key from environment variable
// =====================================================
function getEncryptionKey(): Buffer {
  const rawKey = process.env.ENCRYPTION_KEY;
  if (!rawKey) {
    throw new Error('ENCRYPTION_KEY environment variable is not set');
  }

  // Accept either a 64-char hex string or a passphrase
  if (rawKey.length === 64 && /^[0-9a-f]+$/i.test(rawKey)) {
    return Buffer.from(rawKey, 'hex');
  }

  // Derive a 32-byte key from passphrase using SHA-256
  return createHash('sha256').update(rawKey).digest();
}

// =====================================================
// Encrypt a string value — returns base64-encoded ciphertext
// Format: IV (16 bytes) + AuthTag (16 bytes) + Ciphertext
// =====================================================
export function encrypt(plaintext: string): string {
  if (!plaintext) return '';

  const key = getEncryptionKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });

  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  // Concatenate: IV + AuthTag + Ciphertext
  const result = Buffer.concat([iv, authTag, encrypted]);
  return result.toString('base64');
}

// =====================================================
// Decrypt a base64-encoded ciphertext — returns plaintext
// =====================================================
export function decrypt(ciphertext: string): string {
  if (!ciphertext) return '';

  try {
    const key = getEncryptionKey();
    const data = Buffer.from(ciphertext, 'base64');

    if (data.length < IV_LENGTH + AUTH_TAG_LENGTH) {
      throw new Error('Invalid ciphertext: too short');
    }

    const iv = data.subarray(0, IV_LENGTH);
    const authTag = data.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
    const encrypted = data.subarray(IV_LENGTH + AUTH_TAG_LENGTH);

    const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);

    return decrypted.toString('utf8');
  } catch (err) {
    console.error('Decryption failed:', err);
    return '[decryption error]';
  }
}

// =====================================================
// Encrypt a number as a string
// =====================================================
export function encryptNumber(value: number): string {
  return encrypt(value.toString());
}

// =====================================================
// Decrypt a number
// =====================================================
export function decryptNumber(ciphertext: string): number {
  const str = decrypt(ciphertext);
  const num = parseFloat(str);
  return isNaN(num) ? 0 : num;
}

// =====================================================
// Encrypt a transaction object's sensitive fields
// =====================================================
export function encryptTransactionFields(txn: {
  txn_id: string;
  party: string;
  description: string;
}): {
  txn_id_enc: string;
  party_enc: string;
  description_enc: string;
} {
  return {
    txn_id_enc: encrypt(txn.txn_id),
    party_enc: encrypt(txn.party),
    description_enc: encrypt(txn.description),
  };
}

// =====================================================
// Decrypt a transaction object's sensitive fields
// =====================================================
export function decryptTransactionFields(enc: {
  txn_id_enc?: string | null;
  party_enc?: string | null;
  description_enc?: string | null;
}): {
  txn_id: string;
  party: string;
  description: string;
} {
  return {
    txn_id: enc.txn_id_enc ? decrypt(enc.txn_id_enc) : '',
    party: enc.party_enc ? decrypt(enc.party_enc) : '',
    description: enc.description_enc ? decrypt(enc.description_enc) : '',
  };
}

// =====================================================
// Hash a value (one-way, for device fingerprints etc.)
// =====================================================
export function hashValue(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

// =====================================================
// Generate a secure random token
// =====================================================
export function generateSecureToken(bytes = 32): string {
  return randomBytes(bytes).toString('hex');
}
