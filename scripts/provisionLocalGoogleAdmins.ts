import { createInterface } from 'node:readline';
import {
  formatLocalGoogleAdminProvisioningError,
  getApplyConfirmationText,
  runLocalGoogleAdminProvisioning,
} from '../src/server/localGoogleAdminProvisioning';

async function confirmApply(): Promise<boolean> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return false;

  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const confirmation = await new Promise<string>(resolve => {
      prompt.question(
        `No application audit event will be written because this tool has no authenticated operator identity. Type "${getApplyConfirmationText()}" to continue: `,
        resolve,
      );
    });
    return confirmation === getApplyConfirmationText();
  } finally {
    prompt.close();
  }
}

async function main(): Promise<void> {
  await runLocalGoogleAdminProvisioning(process.argv.slice(2), {
    confirmApply,
  });
}

main().catch(error => {
  console.error(formatLocalGoogleAdminProvisioningError(error));
  process.exitCode = 1;
});
