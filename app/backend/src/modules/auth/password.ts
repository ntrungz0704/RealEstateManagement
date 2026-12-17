import crypto from "node:crypto";

// OWASP Password Storage Cheat Sheet recommended scrypt configuration:
// N = 32768 (2^15), r = 8, p = 2 (~32 MiB RAM; maxmem set to 64 MiB for Node.js safety margin)
export const CURRENT_SCRYPT_PARAMS = {
  N: 32768,
  r: 8,
  p: 2,
  keyLen: 64,
  saltBytes: 16,
  maxmem: 64 * 1024 * 1024,
} as const;

function scryptAsync(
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

export async function hashPassword(
  plaintext: string,
  params: { N: number; r: number; p: number } = CURRENT_SCRYPT_PARAMS,
): Promise<string> {
  const salt = crypto
    .randomBytes(CURRENT_SCRYPT_PARAMS.saltBytes)
    .toString("hex");
  const maxmem = Math.max(
    CURRENT_SCRYPT_PARAMS.maxmem,
    128 * params.N * params.r * 2,
  );
  const derived = await scryptAsync(
    plaintext,
    salt,
    CURRENT_SCRYPT_PARAMS.keyLen,
    {
      N: params.N,
      r: params.r,
      p: params.p,
      maxmem,
    },
  );
  return `scrypt$${params.N}$${params.r}$${params.p}$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(
  plaintext: string,
  storedHash: string,
): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") {
    return false;
  }
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = parts[4];
  const expectedHex = parts[5];

  if (
    !Number.isInteger(N) ||
    !Number.isInteger(r) ||
    !Number.isInteger(p) ||
    N <= 0 ||
    r <= 0 ||
    p <= 0
  ) {
    return false;
  }
  if (!salt || !expectedHex) {
    return false;
  }

  const expectedBuf = Buffer.from(expectedHex, "hex");
  const maxmem = Math.max(CURRENT_SCRYPT_PARAMS.maxmem, 128 * N * r * 2);
  const derivedBuf = await scryptAsync(plaintext, salt, expectedBuf.length, {
    N,
    r,
    p,
    maxmem,
  });
  if (derivedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

export function needsRehash(storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") {
    return true;
  }
  return (
    Number(parts[1]) !== CURRENT_SCRYPT_PARAMS.N ||
    Number(parts[2]) !== CURRENT_SCRYPT_PARAMS.r ||
    Number(parts[3]) !== CURRENT_SCRYPT_PARAMS.p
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
