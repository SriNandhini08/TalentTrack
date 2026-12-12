import { bootstrapAdminAccount } from '../src/server/adminBootstrap';

void bootstrapAdminAccount().catch(error => {
  const message = error instanceof Error ? error.message : 'Unknown bootstrap failure.';
  console.error(`Administrator bootstrap failed: ${message}`);
  process.exitCode = 1;
});
