import { createInterface } from 'node:readline/promises';
import {
  formatLocalAdminPasswordRecoveryError,
  getLocalAdminPasswordRecoveryConfirmation,
  runLocalAdminPasswordRecovery,
} from '../src/server/localAdminPasswordRecovery';

function requireInteractiveTerminal(): void {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error('An interactive terminal is required.');
  }
}

async function confirmApply(): Promise<boolean> {
  requireInteractiveTerminal();
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const phrase = await prompt.question(
      'This will reset only the existing approved local administrator and revoke that account active sessions. ' +
      `Type "${getLocalAdminPasswordRecoveryConfirmation()}" to continue: `,
    );
    return phrase === getLocalAdminPasswordRecoveryConfirmation();
  } finally {
    prompt.close();
  }
}

function outputTemporaryPassword(message: string): Promise<void> {
  requireInteractiveTerminal();
  return new Promise((resolve, reject) => {
    process.stdout.write(`${message}\n`, error => {
      if (error) reject(error);
      else resolve();
    });
  });
}

async function main(): Promise<void> {
  requireInteractiveTerminal();
  await runLocalAdminPasswordRecovery(process.argv.slice(2), {
    confirmApply,
    outputTemporaryPassword,
  });
}

main().catch(error => {
  console.error(formatLocalAdminPasswordRecoveryError(error));
  process.exitCode = 1;
});
