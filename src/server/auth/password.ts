import { hash, verify } from '@node-rs/argon2';
import type { PasswordCodec } from './types';

const ARGON2ID_ALGORITHM = 2;
const ARGON2_OPTIONS = {
  algorithm: ARGON2ID_ALGORITHM,
  memoryCost: 65_536,
  timeCost: 3,
  parallelism: 1,
  outputLen: 32,
} as const;

export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  return verify(passwordHash, password);
}

export const argon2idPasswordCodec: PasswordCodec = {
  hashPassword,
  verifyPassword,
};
