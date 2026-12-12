import { assertStagingDatabaseTarget, STAGING_DATABASE_TARGET } from '../src/server/stagingDatabaseTarget';

process.env.TALENTTRACK_ENV = 'staging';
assertStagingDatabaseTarget();

console.log(
  `Verified staging target ${STAGING_DATABASE_TARGET.projectId}/${STAGING_DATABASE_TARGET.branchId}/${STAGING_DATABASE_TARGET.databaseName}; connection values were not displayed.`,
);
