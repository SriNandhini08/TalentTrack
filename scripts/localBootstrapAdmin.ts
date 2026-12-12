import { createInterface, emitKeypressEvents } from 'node:readline';
import {
  assertLocalAdminDatabaseTarget,
  assertLocalPostgresServiceOwnership,
  bootstrapLocalAdminAccount,
  formatLocalAdminBootstrapError,
  LocalAdminBootstrapError,
} from '../src/server/localAdminBootstrap';

function requireInteractiveTerminal(): void {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
    throw new LocalAdminBootstrapError('Local admin bootstrap requires an interactive terminal.');
  }
}

async function promptLoginId(): Promise<string> {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await new Promise<string>((resolve) => {
      prompt.question('Admin login ID: ', resolve);
    });
  } finally {
    prompt.close();
  }
}

function promptHiddenPassword(): Promise<string> {
  const input = process.stdin;
  const output = process.stdout;
  requireInteractiveTerminal();
  emitKeypressEvents(input);
  output.write('Admin password (input hidden): ');
  input.setRawMode(true);
  input.resume();

  return new Promise((resolve, reject) => {
    let password = '';
    const cleanup = () => {
      input.removeListener('keypress', onKeypress);
      input.setRawMode(false);
      input.pause();
      output.write('\n');
    };
    const onKeypress = (character: string, key?: { name?: string; ctrl?: boolean; meta?: boolean }) => {
      if (key?.ctrl && key.name === 'c') {
        cleanup();
        reject(new LocalAdminBootstrapError('Local admin bootstrap was cancelled.'));
        return;
      }
      if (key?.name === 'return' || key?.name === 'enter') {
        cleanup();
        resolve(password);
        return;
      }
      if (key?.name === 'backspace') {
        password = Array.from(password).slice(0, -1).join('');
        return;
      }
      if (!key?.ctrl && !key?.meta && character && !/[\u0000-\u001f\u007f]/.test(character)) {
        password += character;
      }
    };

    input.on('keypress', onKeypress);
  });
}

function getSafeFailureMessage(error: unknown): string {
  if (error instanceof LocalAdminBootstrapError && error.diagnostic) {
    return formatLocalAdminBootstrapError(error);
  }
  if (error instanceof LocalAdminBootstrapError) return error.message;

  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = error.code;
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) {
      return `Local admin bootstrap failed (SQLSTATE ${code}); sensitive details were suppressed.`;
    }
  }

  return 'Local admin bootstrap failed; sensitive details were suppressed.';
}

async function main(): Promise<void> {
  assertLocalAdminDatabaseTarget();
  await assertLocalPostgresServiceOwnership();
  requireInteractiveTerminal();

  const loginId = await promptLoginId();
  let password = await promptHiddenPassword();
  const credentials = { loginId, password };
  password = '';

  try {
    await bootstrapLocalAdminAccount(process.env, credentials);
    console.log('Local TalentTrack administrator account created. Change its password after first sign-in.');
  } finally {
    credentials.password = '';
  }
}

main().catch(error => {
  console.error(getSafeFailureMessage(error));
  process.exitCode = 1;
});
