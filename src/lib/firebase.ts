import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import type { UserCredential } from 'firebase/auth';

const viteEnvironment = (
  import.meta as unknown as { env?: Record<string, string | undefined> }
).env ?? {};

const firebaseEnvironment = {
  apiKey: viteEnvironment.VITE_FIREBASE_API_KEY,
  authDomain: viteEnvironment.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: viteEnvironment.VITE_FIREBASE_PROJECT_ID,
  appId: viteEnvironment.VITE_FIREBASE_APP_ID,
} as const;

const missingVariables = [
  ['VITE_FIREBASE_API_KEY', firebaseEnvironment.apiKey],
  ['VITE_FIREBASE_AUTH_DOMAIN', firebaseEnvironment.authDomain],
  ['VITE_FIREBASE_PROJECT_ID', firebaseEnvironment.projectId],
  ['VITE_FIREBASE_APP_ID', firebaseEnvironment.appId],
].filter(([, value]) => !value?.trim())
  .map(([name]) => name);

if (missingVariables.length > 0) {
  throw new Error(
    `Missing required Firebase environment variables: ${missingVariables.join(', ')}`,
  );
}

export const app = initializeApp({
  apiKey: firebaseEnvironment.apiKey,
  authDomain: firebaseEnvironment.authDomain,
  projectId: firebaseEnvironment.projectId,
  appId: firebaseEnvironment.appId,
});

export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();

export async function signInWithGoogle(): Promise<void> {
  await signInWithRedirect(auth, googleProvider);
}

export async function signInWithGooglePopup() {
  return signInWithPopup(auth, googleProvider);
}

export async function getGoogleRedirectResult() {
  return getRedirectResult(auth);
}

const GOOGLE_REDIRECT_EXCHANGE_GUARD_KEY =
  'talenttrack_google_redirect_exchange';

let googleRedirectResultPromise: Promise<UserCredential | null> | null = null;
let googleRedirectExchangePromise: Promise<void> | null = null;

function readRedirectExchangeGuard(): string | null {
  try {
    return sessionStorage.getItem(GOOGLE_REDIRECT_EXCHANGE_GUARD_KEY);
  } catch {
    return null;
  }
}

function writeRedirectExchangeGuard(value: 'exchanging' | 'processed'): void {
  try {
    sessionStorage.setItem(GOOGLE_REDIRECT_EXCHANGE_GUARD_KEY, value);
  } catch {
    // The module-level promise still prevents duplicate processing in this mount.
  }
}

export function clearGoogleRedirectExchangeGuard(): void {
  try {
    sessionStorage.removeItem(GOOGLE_REDIRECT_EXCHANGE_GUARD_KEY);
  } catch {
    // Session storage can be unavailable in restricted browser contexts.
  }
  googleRedirectResultPromise = null;
  googleRedirectExchangePromise = null;
}

export async function processGoogleRedirectResult(
  exchange: (idToken: string) => Promise<void>,
): Promise<'none' | 'processed' | 'failed'> {
  if (!googleRedirectResultPromise) {
    googleRedirectResultPromise = getRedirectResult(auth);
  }

  let result: UserCredential | null;
  try {
    result = await googleRedirectResultPromise;
  } catch (cause) {
    clearGoogleRedirectExchangeGuard();
    throw cause;
  }

  if (!result) return 'none';

  const guard = readRedirectExchangeGuard();
  if (guard === 'exchanging' || guard === 'processed') {
    if (guard === 'processed') return 'processed';
    if (googleRedirectExchangePromise) {
      await googleRedirectExchangePromise;
      return 'processed';
    }
    return 'none';
  }

  if (!googleRedirectExchangePromise) {
    writeRedirectExchangeGuard('exchanging');
    googleRedirectExchangePromise = (async () => {
      try {
        const idToken = await result.user.getIdToken();
        await exchange(idToken);
        writeRedirectExchangeGuard('processed');
      } catch (cause) {
        clearGoogleRedirectExchangeGuard();
        throw cause;
      }
    })();
  }

  try {
    await googleRedirectExchangePromise;
    return 'processed';
  } catch (cause) {
    throw cause;
  }
}
