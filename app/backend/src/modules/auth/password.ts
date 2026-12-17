import crypto from "node:crypto";

/**
 * OWASP Password Storage Cheat Sheet published scrypt combination:
 * https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
 *
 * Selected combination: N = 32768 (2^15), r = 8, p = 3 (~32 MiB memory).
 * Benchmarked on local Windows dev machine: ~940ms hash / ~899ms verify.
 */
export const CURRENT_SCRYPT_PARAMS = {
  N: 32768,
  r: 8,
  p: 3,
  keyLen: 64,
  saltBytes: 16,
} as const;

/**
 * Hard resource bounds for parsing and verifying stored hashes (R2).
 * Prevents untrusted/corrupted stored hashes from causing unbounded CPU/RAM consumption.
 * Supports legacy PBI-001 (N=16384, r=8, p=1), interim (N=32768, r=8, p=2),
 * current OWASP (N=32768, r=8, p=3), and OWASP (N=65536, r=8, p=2).
 */
export const SCRYPT_BOUNDS = {
  minN: 16384,
  maxN: 65536,
  minR: 8,
  maxR: 16,
  minP: 1,
  maxP: 5,
  maxScryptMemoryBytes: 64 * 1024 * 1024, // 64 MiB estimated scrypt working memory (128 * N * r)
  maxWorkFactor: 65536 * 8 * 2, // 1,048,576 cap on N * r * p
  hardMaxMemBytes: 128 * 1024 * 1024, // 128 MiB fixed Node.js scrypt maxmem ceiling
  expectedSaltHexLen: 32, // 16 bytes
  expectedDerivedHexLen: 128, // 64 bytes
} as const;

export type ScryptDeriveFn = (
  password: string,
  salt: string,
  keyLen: number,
  options: crypto.ScryptOptions,
) => Promise<Buffer>;

export interface ParsedScryptHash {
  N: number;
  r: number;
  p: number;
  saltHex: string;
  derivedHex: string;
}

const POSITIVE_INT_REGEX = /^[1-9]\d*$/;
const HEX_REGEX = /^[0-9a-fA-F]+$/;

export function defaultScryptDerive(
  password: string,
  salt: string,
  keyLen: number,
  options: crypto.ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keyLen, options, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

function isPowerOfTwo(n: number): boolean {
  return n > 0 && (n & (n - 1)) === 0;
}

/**
 * Strictly validates and parses a stored scrypt hash string against format and resource bounds.
 * Returns null for any malformed, out-of-bounds, or non-hex input without throwing.
 */
export function parseAndValidateStoredHash(
  storedHash: string,
): ParsedScryptHash | null {
  if (typeof storedHash !== "string") {
    return null;
  }
  const parts = storedHash.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") {
    return null;
  }

  const nStr = parts[1];
  const rStr = parts[2];
  const pStr = parts[3];
  const saltHex = parts[4];
  const derivedHex = parts[5];

  if (!nStr || !rStr || !pStr || !saltHex || !derivedHex) {
    return null;
  }

  if (
    !POSITIVE_INT_REGEX.test(nStr) ||
    !POSITIVE_INT_REGEX.test(rStr) ||
    !POSITIVE_INT_REGEX.test(pStr)
  ) {
    return null;
  }

  const N = Number(nStr);
  const r = Number(rStr);
  const p = Number(pStr);

  if (
    !Number.isSafeInteger(N) ||
    !Number.isSafeInteger(r) ||
    !Number.isSafeInteger(p)
  ) {
    return null;
  }
  if (!isPowerOfTwo(N) || N < SCRYPT_BOUNDS.minN || N > SCRYPT_BOUNDS.maxN) {
    return null;
  }
  if (r < SCRYPT_BOUNDS.minR || r > SCRYPT_BOUNDS.maxR) {
    return null;
  }
  if (p < SCRYPT_BOUNDS.minP || p > SCRYPT_BOUNDS.maxP) {
    return null;
  }

  const estimatedMemoryBytes = 128 * N * r;
  if (estimatedMemoryBytes > SCRYPT_BOUNDS.maxScryptMemoryBytes) {
    return null;
  }
  if (N * r * p > SCRYPT_BOUNDS.maxWorkFactor) {
    return null;
  }

  if (
    saltHex.length !== SCRYPT_BOUNDS.expectedSaltHexLen ||
    !HEX_REGEX.test(saltHex) ||
    derivedHex.length !== SCRYPT_BOUNDS.expectedDerivedHexLen ||
    !HEX_REGEX.test(derivedHex)
  ) {
    return null;
  }

  return { N, r, p, saltHex, derivedHex };
}

export async function hashPassword(
  plaintext: string,
  params: { N: number; r: number; p: number } = CURRENT_SCRYPT_PARAMS,
  deriveFn: ScryptDeriveFn = defaultScryptDerive,
): Promise<string> {
  const salt = crypto
    .randomBytes(CURRENT_SCRYPT_PARAMS.saltBytes)
    .toString("hex");
  const derived = await deriveFn(
    plaintext,
    salt,
    CURRENT_SCRYPT_PARAMS.keyLen,
    {
      N: params.N,
      r: params.r,
      p: params.p,
      maxmem: SCRYPT_BOUNDS.hardMaxMemBytes,
    },
  );
  return `scrypt$${params.N}$${params.r}$${params.p}$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(
  plaintext: string,
  storedHash: string,
  deriveFn: ScryptDeriveFn = defaultScryptDerive,
): Promise<boolean> {
  const parsed = parseAndValidateStoredHash(storedHash);
  if (!parsed) {
    return false;
  }

  const expectedBuf = Buffer.from(parsed.derivedHex, "hex");
  try {
    const derivedBuf = await deriveFn(
      plaintext,
      parsed.saltHex,
      expectedBuf.length,
      {
        N: parsed.N,
        r: parsed.r,
        p: parsed.p,
        maxmem: SCRYPT_BOUNDS.hardMaxMemBytes,
      },
    );
    if (derivedBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    // R2-C: Controlled failure — never crash authentication service or leak hash details
    return false;
  }
}

export function needsRehash(storedHash: string): boolean {
  const parsed = parseAndValidateStoredHash(storedHash);
  if (!parsed) {
    return false;
  }
  return (
    parsed.N !== CURRENT_SCRYPT_PARAMS.N ||
    parsed.r !== CURRENT_SCRYPT_PARAMS.r ||
    parsed.p !== CURRENT_SCRYPT_PARAMS.p
  );
}

// Precomputed valid dummy hash with current OWASP parameters to reduce username timing discrepancy (R-04)
let cachedDummyHash: Promise<string> | null = null;
export function getDummyPasswordHash(): Promise<string> {
  if (!cachedDummyHash) {
    cachedDummyHash = hashPassword("dummy-timing-equalization-value");
  }
  return cachedDummyHash;
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}
