import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export interface FirebaseAdminUserLookup {
  projectId: string | null;
  allowedAdminEmails: ReadonlySet<string>;
  getUserByEmail(email: string): Promise<{
    uid: string;
    email: string | null;
    emailVerified: boolean;
    disabled: boolean;
  }>;
}

export interface FirebaseAdminTokenVerifier {
  allowedAdminEmails: ReadonlySet<string>;
  verifyIdToken(idToken: string): Promise<{
    uid: string;
    email: string | null;
    emailVerified: boolean;
  }>;
}

interface FirebaseAdminContext {
  appProjectId: string | null;
  allowedAdminEmails: ReadonlySet<string>;
  auth: ReturnType<typeof getAuth>;
}

function createFirebaseAdminContext(
  env: NodeJS.ProcessEnv = process.env,
): FirebaseAdminContext | null {
  const projectId = env.FIREBASE_ADMIN_PROJECT_ID?.trim();
  const allowedAdminEmails = env.FIREBASE_ADMIN_ALLOWED_EMAILS
    ?.split(',')
    .map(email => email.trim().toLocaleLowerCase('en-US'));
  const clientEmail = env.FIREBASE_ADMIN_CLIENT_EMAIL?.trim();
  const privateKey = env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n').trim();

  if (!projectId) return null;

  if (
    !allowedAdminEmails
    || allowedAdminEmails.length !== 2
    || new Set(allowedAdminEmails).size !== 2
    || allowedAdminEmails.some(email => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  ) {
    throw new Error(
      'FIREBASE_ADMIN_ALLOWED_EMAILS must contain exactly two distinct email addresses.',
    );
  }

  const hasClientEmail = Boolean(clientEmail);
  const hasPrivateKey = Boolean(privateKey);
  if (hasClientEmail !== hasPrivateKey) {
    throw new Error(
      'Incomplete Firebase Admin service-account configuration.',
    );
  }

  const credential = hasClientEmail && privateKey && clientEmail
    ? cert({ projectId, clientEmail, privateKey })
    : applicationDefault();

  const app = getApps()[0] ?? initializeApp({ credential, projectId });
  const auth = getAuth(app);

  return {
    appProjectId: typeof app.options.projectId === 'string' ? app.options.projectId : null,
    allowedAdminEmails: new Set(allowedAdminEmails),
    auth,
  };
}

export function createFirebaseAdminTokenVerifier(
  env: NodeJS.ProcessEnv = process.env,
): FirebaseAdminTokenVerifier | null {
  const context = createFirebaseAdminContext(env);
  if (!context) return null;

  return {
    allowedAdminEmails: context.allowedAdminEmails,
    async verifyIdToken(idToken: string) {
      const decoded = await context.auth.verifyIdToken(idToken);
      return {
        uid: decoded.uid,
        email: typeof decoded.email === 'string' ? decoded.email : null,
        emailVerified: decoded.email_verified === true,
      };
    },
  };
}

export function createFirebaseAdminUserLookup(
  env: NodeJS.ProcessEnv = process.env,
): FirebaseAdminUserLookup | null {
  const context = createFirebaseAdminContext(env);
  if (!context) return null;

  return {
    projectId: context.appProjectId,
    allowedAdminEmails: context.allowedAdminEmails,
    async getUserByEmail(email: string) {
      const user = await context.auth.getUserByEmail(email);
      return {
        uid: user.uid,
        email: typeof user.email === 'string' ? user.email : null,
        emailVerified: user.emailVerified,
        disabled: user.disabled,
      };
    },
  };
}
