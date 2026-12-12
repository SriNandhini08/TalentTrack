import { createInterface, emitKeypressEvents } from 'node:readline';
import {
  collectConfirmedAdminPasswords,
  formatLocalAdminPasswordProvisioningError,
  getLocalAdminPasswordApplyConfirmation,
  runLocalAdminPasswordProvisioning,
} from '../src/server/localAdminPasswordProvisioning';

function requireInteractiveTerminal(): void {
  if (
    !process.stdin.isTTY
    || !process.stdout.isTTY
    || typeof process.stdin.setRawMode !== 'function'
  ) {
    throw new Error('An interactive terminal is required.');
  }
}

function promptHidden(message: string): Promise<string> {
  requireInteractiveTerminal();
  const input = process.stdin;
  const output = process.stdout;
  emitKeypressEvents(input);
  output.write(message);
  input.setRawMode(true);
  input.resume();

  return new Promise((resolve, reject) => {
    let password = '';
    let finished = false;
    const cleanup = () => {
      input.removeListener('keypress', onKeypress);
      input.removeListener('end', onEnd);
      if (input.isTTY) input.setRawMode(false);
      input.pause();
      output.write('\n');
    };
    const finish = (error?: Error) => {
      if (finished) return;
      finished = true;
      cleanup();
      if (error) {
        password = '';
        reject(error);
      } else {
        resolve(password);
      }
    };
    const onEnd = () => finish(new Error('Interactive input ended.'));
    const onKeypress = (
      character: string,
      key?: { name?: string; ctrl?: boolean; meta?: boolean },
    ) => {
      if (key?.ctrl && key.name === 'c') {
        finish(new Error('Interactive input cancelled.'));
        return;
      }
      if (key?.name === 'return' || key?.name === 'enter') {
        finish();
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
    input.once('end', onEnd);
  });
}

async function confirmApply(): Promise<boolean> {
  requireInteractiveTerminal();
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const phrase = await new Promise<string>(resolve => {
      prompt.question(
        'A verified admin session is required and will be recorded as the audit actor. ' +
        `Type "${getLocalAdminPasswordApplyConfirmation()}" to continue: `,
        resolve,
      );
    });
    return phrase === getLocalAdminPasswordApplyConfirmation();
  } finally {
    prompt.close();
  }
}

async function main(): Promise<void> {
  await runLocalAdminPasswordProvisioning(process.argv.slice(2), {
    confirmApply,
    collectPasswords: () => collectConfirmedAdminPasswords(promptHidden),
  });
}

main().catch(error => {
  console.error(formatLocalAdminPasswordProvisioningError(error));
  process.exitCode = 1;
});
