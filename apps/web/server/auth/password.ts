import { hash, verify } from "@node-rs/argon2";

// Argon2id is this library's default algorithm. The costs are OWASP's minimum.
const OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };

export function hashPassword(password: string): Promise<string> {
  return hash(password, OPTIONS);
}

let dummyHash: Promise<string> | undefined;

/**
 * Pass null when the phone is unknown: the work is the same, so the response
 * time does not reveal which phones are registered.
 */
export async function verifyPassword(storedHash: string | null, password: string) {
  if (storedHash === null) {
    await verify(await (dummyHash ??= hashPassword("no such user")), password);
    return false;
  }
  return verify(storedHash, password);
}
