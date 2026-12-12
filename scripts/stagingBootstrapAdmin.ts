import {
  bootstrapStagingAdminAccount,
  formatStagingAdminBootstrapError,
} from '../src/server/adminBootstrap';

void bootstrapStagingAdminAccount().catch(error => {
  console.error(formatStagingAdminBootstrapError(error));
  process.exitCode = 1;
});